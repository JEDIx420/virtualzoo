import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clamp, damp, smooth, ground } from './simulation.js'

import { makeLeg, makeSupport } from './megaik.js'
const { abs, cos, PI, sin, max } = Math

export async function createMegafauna(id) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  return rigMegafauna(id, await loader.loadAsync('./animals/' + id + '.glb'))
}

export function rigMegafauna(id, { scene, animations }, keepTemplate = true) {
  const template = keepTemplate ? clone(scene) : null
  const root = new T.Group()
  root.add(scene)
  scene.traverse((node) => {
    if (!node.isMesh) return
    node.castShadow = node.receiveShadow = true
    if (node.material.map) node.material.map.anisotropy = 4
    // Rest-pose bounds exclude the tip of a swinging trunk.
    node.frustumCulled = false
  })
  const animal = id === 'elephant' ? elephant(scene, animations) : hippo(scene)
  animal.update(0, { time: 0, speed: 0, turn: 0, swim: 0, bite: 0, eat: 0 })
  return { root, template, animations, ...animal }
}

// A lateral sequence keeps at least one elephant foot grounded even in
// a fast stride. The forefoot follows the same-side hind foot by roughly
// one fifth of a stride, approaching a quarter as the animal speeds up.
function elephantLeg(scene, ankle, fore, side, sole) {
  const stance = makeLeg(scene, ankle, fore, sole, fore ? 1.14 : -1.04, side === 'L' ? -0.36 : 0.36)
  const offset = side === 'L' ? 0 : 0.5
  return (a, dt, reset, phase, rate, effort, running) => {
    const start = offset + (fore ? 0.19 + 0.055 * running : 0)
    const cycle = (phase + 1 - start) % 1
    const duty =
      0.641 -
      0.191 * running -
      (fore ? 0 : 0.021) -
      0.12 * (1 - running) * smooth((abs(a.turn) / rate) * 1.45)
    return stance(a, dt, reset, cycle, duty, rate, effort, (fore ? 0.18 : 0.158) + 0.083 * running)
  }
}

function elephant(scene, clips) {
  scene.rotation.set(0, PI / 2, 0, 'ZXY')
  const get = (name) => scene.getObjectByName('DEF-' + name)
  const mixer = new T.AnimationMixer(scene)
  const action = (name) => mixer.clipAction(T.AnimationClip.findByName(clips, name)).play()
  const idle = action('01_Idle')
  const walk = action('02_Walk')
  const run = action('03_Run')
  const graze = action('04_Eating')
  const feedPoint = get('trunk_finger_up')
  const jaw = get('jaw'),
    lip = get('lip_lower'),
    head = get('head'),
    neck = get('neck_02')
  const ears = ['L', 'R'].map((side) =>
    ['root', 'top_02', 'mid_02', 'low_02'].map((part) => get('ear_' + part + side))
  )
  const trunk = Array.from({ length: 16 }, (_, i) => get('trunk_' + String(i + 1).padStart(2, '0')))
  const sway = new Float32Array(trunk.length),
    swing = new Float32Array(trunk.length)
  const support = makeSupport(1.04, -1.04, 0.36)
  const legs = []
  const restore = [jaw, lip, head, neck, ...ears.flat(), ...trunk]
  // Calibrate the sole centers from this rig's animated standing pose. The
  // four foot-pad origins sit 13 cm above the ground in a neutral stance.
  walk.paused = run.paused = graze.paused = true
  walk.weight = run.weight = graze.weight = 0
  mixer.update(0)
  scene.updateMatrixWorld(true)
  for (const side of ['L', 'R'])
    for (const fore of [true, false]) {
      const pad = get((fore ? 'pad_fore' : 'pad_hind') + side)
      const ankle = pad.parent,
        shin = ankle.parent,
        hip = shin.parent
      restore.push(ankle, shin, hip)
      const sole = pad.getWorldPosition(new T.Vector3())
      sole.y = 0.003
      legs.push(elephantLeg(scene, ankle, fore, side, ankle.worldToLocal(sole)))
    }
  // Only the evaluated animation pose can be fed back to the mixer. Tracks
  // with a constant value aren't necessarily written again on every frame.
  const authored = restore.map((b) => b.quaternion.clone())
  let reach = 0,
    phase = 0,
    previous = -1,
    effort = 0,
    gaze = 0,
    browsing = 0,
    lastBrowse = 0,
    transferSide = 0,
    lean = 0
  function update(dt, a) {
    const { speed, turn, bite, eat, meal, time: t, distance } = a
    const reset = t < previous || previous <= 0 || t - previous > 0.24
    if (reset) {
      phase = ((distance || 0) / 2.25) % 2
      reach = 0
      transferSide = 0
      lean = 0
      gaze = 0
      idle.time = (t || 0) % idle.getClip().duration
      browsing = lastBrowse = 0
    }
    const pace = max(abs(speed), 1.11 * abs(turn))
    const young = 1 - (a.h?.rigScale ?? 1)
    const running = smooth((abs(speed) - 1.42) / 2.06)
    const moving = smooth(pace / 0.68)
    const stride =
      2.25 + (3.47 - 2.25) * running + (1 - running) * (0.086 * sin(t * 1.12) + 0.046 * sin(t * 2.37))
    const rate = max(0.416 + young * 0.21, pace / stride, abs(turn) * (1.29 + 0.18 * smooth(pace / 1.57)))
    const exertion = smooth(pace / 0.35)
    effort = reset ? exertion : damp(effort, exertion, exertion > effort ? 13 : 5.9, dt)
    // Each clip covers two strides. The same clock drives IK and body
    // motion through both the walk-to-run blend and a planted pivot.
    phase = (phase + dt * rate) % 2
    previous = t
    walk.time = walk.getClip().duration * phase * 0.5
    run.time = run.getClip().duration * phase * 0.5
    reach = damp(reach, meal || eat ? 0 : bite, 6, dt)
    if (a.browse) lastBrowse = a.browse
    browsing = damp(browsing, a.browse ? 1 : 0, 10, dt)
    const forage = !eat && browsing > 0.01
    const gesture = eat || (forage ? lastBrowse : reach * 0.25)
    graze.time = graze.getClip().duration * gesture
    const feeding =
      eat || forage
        ? smooth(gesture * 12) * smooth((1 - gesture) * 12) * (eat ? 1 : browsing)
        : smooth(reach) * (1 - moving)
    // In a pivot the pelvis steps in a smaller arc than in a full stride.
    const weight = moving * (1 - feeding) * (0.32 + 0.68 * smooth(abs(speed) / 0.98))
    graze.weight = feeding
    idle.weight = 1 - feeding - weight
    walk.weight = weight * (1 - running)
    run.weight = weight * running
    restore.forEach((b, i) => b.quaternion.copy(authored[i]))
    mixer.update(dt)
    restore.forEach((b, i) => authored[i].copy(b.quaternion))

    const floor = support(a, dt, reset)
    lean = damp(lean, clamp((a.acceleration || 0) * 0.006, -0.025, 0.025), 5, dt)
    const step = 2 * PI * phase
    const balance = effort * (1 - feeding)
    const ready = (a.prepare || 0) * (1 - feeding)
    // Carry the centre of mass over the feet that actually took the
    // load. The shoulders follow with a delay, particularly in a pivot.
    const side = transferSide * balance
    scene.rotation.set(floor.roll - 0.019 * turn * speed + 0.013 * side, PI / 2, floor.pitch - lean, 'ZXY')
    scene.position.x = 0.042 * ready - 0.013 * balance * cos(2 * step - 0.71)
    scene.position.y = floor.y - balance * (0.025 + 0.019 * sin(2 * step - 0.59)) - 0.021 * ready
    scene.position.z = -0.024 * balance * sin(step - 0.48) + 0.041 * side + 0.025 * ready * gaze
    let pressure = 0
    for (const plant of legs) pressure += plant(a, dt, reset, phase, rate, effort, running)
    transferSide = damp(transferSide, pressure, 6.2, dt)

    // The source idle and walking tracks leave the jaw dropped. Close it
    // while the trunk works, release only as the tip reaches the mouth.
    const mouthful = eat || (forage ? gesture : 0)
    const transfer = feeding * smooth((mouthful - 0.47) / 0.078) * smooth((0.695 - mouthful) / 0.074)
    const chew = feeding * smooth((mouthful - 0.61) / 0.1) * smooth((1 - mouthful) / 0.09)
    const opening = 0.07 * chew * (0.5 + 0.5 * cos(58 * mouthful))
    jaw.rotateX(-0.655 * (1 - transfer) + opening)
    lip.rotateX(-0.13 * (1 - transfer))
    gaze = damp(gaze, clamp((a.gaze || 0) * 0.26 + turn * 0.14, -0.39, 0.39), 4.4, dt)
    const glance = (1 - feeding) * gaze
    neck.rotateZ(glance * 0.43)
    head.rotateZ(glance * 0.57)
    head.rotateY(glance * 0.12)
    head.rotateX(balance * (0.017 * sin(2 * step - 1.27) + 0.37 * lean))
    // Elephants keep the feet in support. Lift the poll before the trunk,
    // passing a curl down its length and fanning both ears on the upswing.
    const j = a.leap
    const raise = j
      ? smooth((j.age / j.windup - 0.52) / 1.55) *
        smooth((j.windup + j.flight + j.settle - j.age) / (1.32 * j.settle))
      : 0
    if (j) {
      neck.rotateX(-0.072 * raise + 0.024 * j.load)
      head.rotateX(-0.207 * raise + 0.059 * j.load)
    }
    // The muscular root opens first. The outer margin folds back on the
    // downstroke and trails the return, independently on either side.
    const clock = t * (1 + young * 0.37)
    ears.forEach(([ear, top, middle, low], i) => {
      const fan = smooth((sin(0.92 * clock + 0.5) + 0.35 * sin(1.79 * clock + i * 0.82) - 0.32) * 1.63)
      const beat = clock * 5.93 + i * 0.39 + 0.25 * sin(t * 1.1)
      const amplitude = fan * (1 - 0.61 * running) * (1 - 0.42 * feeding)
      const bounce = balance * cos(2 * step - 0.44 * i)
      ear.rotateX((0.2 + 0.18 * sin(beat)) * amplitude + 0.045 * bounce + 0.28 * raise)
      top.rotateX(0.094 * amplitude * sin(beat - 0.64) + 0.024 * bounce)
      middle.rotateX(0.146 * amplitude * sin(beat - 0.95))
      low.rotateX(0.123 * amplitude * sin(beat - 1.36) - 0.047 * bounce)
    })
    // Pass acceleration and head motion down the full trunk chain.
    // Distal joints still curl as momentum carries the tip past centre.
    let lateral = -0.14 * turn - 0.26 * glance + 0.087 * balance * sin(step) - 0.071 * side
    let fore = 6.5 * lean + 0.071 * balance * cos(2 * step)
    const follow = reset ? 1 : 1 - Math.exp(-29 * dt)
    const curl = smooth((sin(clock * 0.71) + 0.47 * sin(clock * 1.23) - 0.34) * 1.44)
    const loose = (1 - feeding) * (1 - 0.4 * running) * (1 - raise)
    for (let i = 0; i < trunk.length; i++) {
      sway[i] += (lateral - sway[i]) * follow
      swing[i] += (fore - swing[i]) * follow
      lateral = sway[i]
      fore = swing[i]
      const tip = smooth((i - 8) / 7)
      trunk[i].rotateX(loose * (0.076 * fore + 0.012 * sin(1.65 * clock - i * 0.21) + tip * 0.099 * curl))
      trunk[i].rotateZ(loose * (0.077 * lateral + 0.012 * sin(1.28 * clock - i * 0.18)))
      if (j) {
        const delay = i / 15
        const wave =
          smooth((j.age / j.windup - 0.77 - 0.94 * delay) / 1.65) *
          smooth((j.windup + j.flight + j.settle - j.age) / j.settle - 0.5 * (1 - delay))
        trunk[i].rotateX(-(0.21 + 0.052 * cos(i * 0.41) + 0.023 * sin(6 * j.phase - i * 0.33)) * wave)
        trunk[i].rotateZ(wave * sin(PI * j.phase - delay) * 0.021)
      }
    }
  }
  return { update, feedPoint }
}

// Common hippos keep diagonal pairs at a walk and at a run. Water
// allows a much longer unloaded recovery between pushes from the bed.
function hippoLeg(scene, fore, left) {
  const name = (fore ? 'Fore' : 'Hind') + (left ? 'L' : 'R')
  const ankle = scene.getObjectByName(name + 'Ankle')
  const plant = makeLeg(
    scene,
    ankle,
    fore,
    new T.Vector3(0, -0.16, 0),
    fore ? 0.35 : -1.47,
    left ? 0.34 : -0.34,
    true
  )
  return (a, dt, reset, phase, freq, effort, trot, water) => {
    const offset = (left ? 0.5 - 0.084 * water : 0) + (fore ? 0.54 - 0.04 * trot + 0.102 * water : 0)
    const cycle = (phase + offset) % 1
    const pivot = (1 - water) * (1 - trot) * smooth((abs(a.turn) / freq) * 1.7)
    const duty = 0.647 - 0.213 * trot - 0.159 * pivot - water * (0.245 - 0.13 * trot)
    const lift = 0.113 + 0.044 * trot + 0.033 * pivot + water * 0.018
    // Reach back at the end of a push and fold the lower leg on recovery.
    // A foot too far from the bed stays tucked rather than chasing the bed.
    const afloat = 0.086 - 0.136 * effort * cos(2 * PI * (cycle - 0.28))
    return plant(a, dt, reset, cycle, duty, freq, effort, lift, afloat)
  }
}

function hippo(scene) {
  const skin = scene.getObjectByProperty('isSkinnedMesh', true).material
  const torso = scene.getObjectByName('Torso'),
    neck = scene.getObjectByName('Neck')
  const skull = scene.getObjectByName('Skull'),
    jaw = scene.getObjectByName('Jaw')
  const tail = scene.getObjectByName('Tail')
  const ears = ['EarL', 'EarR'].map((name) => scene.getObjectByName(name))
  const legs = [0, 1, 2, 3].map((i) => hippoLeg(scene, i < 2, i % 2 === 0))
  const feedPoint = new T.Object3D()
  feedPoint.position.set(0.676, 0.045, 0)
  jaw.add(feedPoint)
  const rest = torso.position.clone(),
    support = makeSupport(0.35, -1.47, 0.34)
  let phase = 0,
    prior = -1,
    gaze = 0,
    gape = 0,
    liftHead = 0,
    graze = 0,
    resting = 0,
    wet = 0,
    water = 0,
    bend = 0,
    supportTwist = 0,
    bodyHeight = 0,
    heave = 0,
    loading = 0,
    effort = 0
  function update(dt, a) {
    const { time: t, speed, turn, swim, bite, eat } = a
    const reset = t < prior || prior <= 0 || t - prior > 0.24
    prior = t
    if (reset) {
      phase = ((a.distance || 0) / 1.07) % 1
      gaze = 0
      gape = 0
      liftHead = 0
      graze = 0
      resting = 0
      wet = water = swim
      bend = 0
      supportTwist = 0
      heave = 0
      loading = 0
    }
    const floor = support(a, dt, reset)
    wet = damp(wet, swim, swim > wet ? 4 : 0.22, dt)
    water = damp(water, swim, 6.4, dt)
    skin.roughness = 0.91 - 0.365 * wet
    const pace = max(abs(speed), abs(turn) * 1.03)
    const young = 1 - (a.h?.rigScale ?? 1)
    const trot = smooth((abs(speed) - 1.23) / 1.72)
    const exertion = smooth(pace / 0.36)
    effort = reset ? exertion : damp(effort, exertion, exertion > effort ? 16 : 7, dt)
    const strideLength = 1.07 + trot * 0.72 + (1 - trot) * (0.041 * sin(t * 1.27) + 0.023 * cos(0.74 * t))
    const landRate = max(0.56 + 0.19 * young, abs(turn) * 1.66, pace / strideLength)
    const waterRate = Math.min(1.12 + 0.72 * young, landRate * 0.61)
    const freq = landRate + (waterRate - landRate) * water
    phase = (phase + dt * freq) % 1
    const stride = 2 * PI * phase
    const shift = (1 - 0.84 * water) * effort
    const bed = a.h ? a.y - ground(a.h, a.x, a.z) : 0
    const afloat = water * smooth((bed + 0.01) / 0.19)
    // A stride loads the torso through the two supporting diagonals.
    // Buoyancy spreads the impulse over a long glide. Unloaded legs are
    // free to recover without driving the entire animal up and down.
    const load = -(0.009 + 0.011 * trot) * shift * (1 + sin(2 * stride - 0.31))
    const thrust = 0.019 * water * (1 - afloat) * effort * sin(stride - 1.27)
    heave = damp(heave, load + thrust, 18 - 14 * water, dt)
    const breathing = sin(t * 1.49 + 0.34 * sin(t * 0.61))
    const gulp = eat ? sin(PI * smooth(eat * 1.45)) : 0
    const ready = (a.prepare || 0) * (1 - water)
    loading = damp(loading, clamp((a.acceleration || 0) * 0.008, -0.045, 0.04), 7, dt)
    bend = damp(bend, clamp(turn * 0.064, -0.092, 0.092), 5, dt)
    // Blend the support height in world space. Averaging only the offset
    // would still transmit every change in slope under the root to the head.
    const base = a.y || 0
    const height = base + floor.y
    bodyHeight = reset ? height : damp(bodyHeight, height, 22 - 14 * water, dt)
    scene.position.y = bodyHeight - base
    scene.rotation.set(floor.roll * (1 - 0.27 * water), 0, floor.pitch * (1 - 0.09 * water), 'ZXY')
    torso.position.x = rest.x + 0.026 * ready - 0.012 * shift * cos(2 * stride)
    torso.position.y = rest.y + heave + 0.006 * breathing - 0.014 * ready
    torso.position.z = rest.z + 0.026 * shift * cos(stride) + 0.55 * bend + 0.025 * supportTwist
    torso.rotation.x = 0.036 * sin(stride) * shift + 0.011 * breathing - bend * clamp(speed * 0.3, -1, 1)
    torso.rotation.y = bend * 0.58 + 0.029 * shift * sin(stride + 0.5) - 0.021 * supportTwist
    torso.rotation.z = -loading * (1 - 0.84 * water) + 0.006 * cos(stride * 2) * shift - 0.025 * gulp
    const j = a.leap
    if (j) {
      const push = j.kind === 'push'
      torso.position.y -= 0.049 * j.load + (push ? 0.025 : 0.059) * j.impact
      torso.rotation.z += (push ? 0.092 * j.pitch : 0.058 * j.lift) - 0.041 * j.impact
      if (!push) torso.position.z -= 0.052 * j.lift
    }
    // The loaded diagonal braces the forward shoulder while the opposite
    // hip pushes off. Buoyancy gradually unloads both feet.
    let diagonal = 0
    for (let i = 0; i < legs.length; i++) {
      const side = legs[i](a, dt, reset, phase, freq, effort, trot, water)
      diagonal += (i < 2 ? 0.62 : -0.38) * side
    }
    supportTwist = damp(supportTwist, diagonal, 8, dt)

    resting = effort > 0.06 || a.meal || bite > 0.04 || j ? 0 : resting + dt
    graze = damp(graze, (a.forage || 0) * (1 - swim), 5, dt)
    const yawn = (1 - graze) * smooth((resting - 2.2) / 1.14) * smooth((5.2 - resting) / 1.25) * (1 - swim)
    const chew = eat ? smooth((eat - 0.2) * 9) * smooth((1 - eat) * 6) : 0
    const open = eat ? 1 - smooth((eat - 0.045) / 0.14) + chew * (0.11 + 0.075 * sin(eat * 28)) : bite
    gape = damp(gape, max(yawn, open, graze * (0.095 + 0.048 * sin(7.67 * t))), open > gape ? 12 : 18, dt)
    // A yawn can end as the animal sets off. Let the much heavier skull
    // settle after the jaw closes, rather than snapping back in one frame.
    liftHead = damp(liftHead, gape, eat || bite ? 14 : 5.3, dt)
    const dip = eat ? smooth(eat / 0.09) * smooth((0.5 - eat) / 0.28) : 0
    const pitch =
      -0.73 -
      0.58 * scene.rotation.z * water +
      0.235 * water +
      (j ? 0.154 * j.lift - 0.079 * j.impact : 0) +
      0.53 * liftHead -
      0.24 * gulp -
      0.178 * dip -
      0.29 * graze +
      0.013 * breathing -
      0.74 * torso.rotation.z * (1 - gulp) +
      0.004 * shift * cos(stride * 2 - 0.46)
    gaze = damp(gaze, clamp((a.gaze || 0) * 0.45 + turn * 0.135, -0.53, 0.53), 6.3, dt)
    neck.rotation.z = pitch * 0.63
    skull.rotation.z = pitch * 0.37
    neck.rotation.y = -gaze * (1 - gulp) * 0.67 + 0.049 * sin(t * 0.74) - torso.rotation.y
    skull.rotation.y = -gaze * (1 - gulp) * 0.33
    skull.rotation.x = 0.043 * sin(t * 1.35) - 0.036 * turn - torso.rotation.x * 0.46
    jaw.rotation.z = 0.895 * (1 - gape)
    const swish = smooth((sin(t * 0.94) + 0.22 * sin(t * 2.4) - 0.46) * 2)
    tail.rotation.y =
      (0.135 + 0.57 * swish) * sin(t * 6.6) * (1 - 0.69 * water) +
      0.17 * sin(stride - 0.72) * effort -
      bend * 1.42
    tail.rotation.z = -0.27 * swish
    ears.forEach((ear, i) => {
      const surfacing = smooth(((a.drift || 0) - 0.015) * 13) * water
      const flick = max(0, sin(t * (1.69 + 0.32 * young) + i * 0.69)) ** 18
      ear.rotation.x = (i ? -1 : 1) * flick * 0.51 * sin(26 * t)
      ear.rotation.z =
        0.2 * flick * cos(21 * t) + 0.083 * shift * cos(2 * stride - 0.8 - 0.15 * i) + 0.27 * surfacing
    })
  }
  return { update, feedPoint }
}
