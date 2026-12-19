import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clamp, damp, smooth } from './simulation.js'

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

// The forward clips contain no side steps. During a pivot each sole
// describes an arc counter to the turn in stance, then lifts and advances.
function elephantLeg(scene, ankle, fore, side, sole) {
  const stance = makeLeg(scene, ankle, fore, sole)
  const x = fore ? 1.04 : -1.04,
    z = side === 'L' ? -0.36 : 0.36
  const start = (fore ? 0.22 : -0.035) + (side === 'L' ? 0 : 0.5)
  const goal = {}
  return (a, dt, reset, phase, rate) => {
    goal.pivot = smooth((abs(a.turn) - 0.05) / 0.53) * (1 - smooth(abs(a.speed) / 1.33))
    if (goal.pivot > 0) {
      const cycle = (phase + 1 - start) % 1
      const swing = clamp((cycle - 0.605) / 0.395)
      const arc = clamp(((0.3025 - cycle + smooth(swing)) * a.turn) / rate, -0.29, 0.29)
      goal.x = x * cos(arc) - z * sin(arc)
      goal.z = z + 0.48 * (x * sin(arc) + z * (cos(arc) - 1))
      goal.lift = 0.183 * sin(PI * swing) ** 1.55
    }
    stance(a, dt, reset, goal)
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
  const ears = [get('ear_rootL'), get('ear_rootR')]
  const trunk = [get('trunk_05'), get('trunk_08'), get('trunk_11'), get('trunk_14')]
  const support = makeSupport(1.04, -1.04, 0.36)
  const legs = []
  const restore = [jaw, lip, head, neck, ...ears, ...trunk]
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
    previousDistance = 0,
    gaze = 0,
    browsing = 0,
    lastBrowse = 0,
    lean = 0
  function update(dt, a) {
    const { speed, turn, bite, eat, meal, time: t, distance } = a
    const reset = t < previous || previous <= 0 || t - previous > 0.24
    if (reset) {
      phase = ((distance || 0) / 2.25) % 2
      reach = 0
      lean = 0
      gaze = 0
      idle.time = (t || 0) % idle.getClip().duration
      browsing = lastBrowse = 0
    }
    const pace = max(abs(speed), 1.06 * abs(turn))
    const running = smooth((pace - 1.42) / 2.06)
    const moving = smooth(pace / 0.68)
    const stride = 2.25 + (3.47 - 2.25) * running
    const travel = reset || distance == null ? abs(speed) * dt : max(0, distance - previousDistance)
    // Both authored clips contain two whole strides. Synchronize them by
    // distance and keep an independent stepping cadence for tight turns.
    const cycle = max(travel / stride, abs(turn) * dt * 0.74, dt * 0.42 * moving)
    phase = (2 + phase + (speed < -0.08 ? -cycle : cycle)) % 2
    previous = t
    previousDistance = distance || 0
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
    scene.rotation.set(floor.roll - 0.019 * turn * speed, PI / 2, floor.pitch - lean, 'ZXY')
    scene.position.y = floor.y
    for (const plant of legs) plant(a, dt, reset, phase, max(0.42, pace / stride, abs(turn) * 0.74))

    // The source idle and walking tracks leave the jaw dropped. Close it
    // while the trunk works, release only as the tip reaches the mouth.
    const transfer = smooth((eat - 0.47) / 0.078) * smooth((0.695 - eat) / 0.074)
    const chew = smooth((eat - 0.61) / 0.1) * smooth((1 - eat) / 0.09)
    const opening = 0.07 * chew * (0.5 + 0.5 * cos(58 * eat))
    jaw.rotateX(-0.655 * (1 - transfer) + opening)
    lip.rotateX(-0.13 * (1 - transfer))
    gaze = damp(gaze, clamp((a.gaze || 0) * 0.26 + turn * 0.14, -0.39, 0.39), 4.4, dt)
    const glance = (1 - feeding) * gaze
    neck.rotateZ(glance * 0.43)
    head.rotateZ(glance * 0.57)
    head.rotateY(glance * 0.12)
    // Ear fanning occurs in brief unequal bouts. Delayed bends travel down
    // the trunk when the head leads a turn.
    const fan = smooth((sin(0.92 * t + 0.5) + 0.35 * sin(1.79 * t) - 0.32) * 1.63)
    ears.forEach((ear, i) => {
      const beat = sin(t * 6.15 + i * 0.28)
      ear.rotateX((0.18 + 0.14 * beat) * fan * (1 - 0.45 * feeding))
    })
    trunk.forEach((bone, i) => {
      const loose = (1 - feeding) * (1 - 0.6 * weight)
      bone.rotateX(loose * (0.037 * sin(1.65 * t - i * 0.61) + 0.021 * sin(0.91 * t + 0.3 * i)))
      bone.rotateZ(loose * (0.048 * sin(1.28 * t - i * 0.57) - glance * 0.18))
    })
  }
  return { update, feedPoint }
}

// Four-beat walking transitions to diagonal pairs at speed. Swing endpoints
// retain the stance velocity so the pad rolls off and settles without a kick.
function hippoLeg(scene, fore, left) {
  const name = (fore ? 'Fore' : 'Hind') + (left ? 'L' : 'R')
  const upper = scene.getObjectByName(name)
  const lower = scene.getObjectByName(name + 'Knee')
  const ankle = scene.getObjectByName(name + 'Ankle')
  const x = fore ? 0.35 : -1.47,
    z = left ? 0.34 : -0.34
  const plant = makeLeg(scene, ankle, fore, new T.Vector3(0, -0.16, 0))
  const goal = {}
  return (a, dt, reset, phase, freq, effort, trot) => {
    const timing = (left ? 0.5 : 0) + (fore ? 0.74 - 0.24 * trot : 0)
    const cycle = (phase + timing) % 1,
      contact = 0.665 - 0.18 * trot
    const swing = clamp((cycle - contact) / (1 - contact))
    const lift = sin(PI * swing) ** 1.55
    const delta = (contact / 2 - cycle + smooth(swing)) / freq
    const twist = a.turn * delta
    const swim = a.swim
    const load = 1 - 0.39 * swim
    const dx = clamp((a.speed * delta + x * (cos(twist) - 1) - z * sin(twist)) * load, -0.4, 0.4)
    const dz = 0.156 * Math.tanh((x * sin(twist) + z * (cos(twist) - 1)) * load * 2.67)
    goal.x = x + dx
    goal.z = z + dz
    goal.lift = lift * effort * (0.13 + 0.066 * trot + swim * 0.045)
    goal.weight = 1 - smooth(swing * 3.8) * smooth((1 - swing) * 3.8)
    goal.roll = -sin(swing * PI * 2) * effort * (0.215 + 0.14 * trot) + swim * 0.12 * sin(2 * PI * cycle)
    goal.float = 0.058 + 0.032 * cos(PI * cycle * 2)
    upper.quaternion.identity()
    lower.quaternion.identity()
    ankle.quaternion.identity()
    plant(a, dt, reset, goal)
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
    resting = 0,
    wet = 0,
    loading = 0
  function update(dt, a) {
    const { time: t, speed, turn, swim, bite, eat } = a
    const reset = t < prior || prior <= 0 || t - prior > 0.24
    prior = t
    if (reset) {
      phase = ((a.distance || 0) / 1.07) % 1
      gaze = 0
      gape = 0
      resting = 0
      wet = swim
      loading = 0
    }
    const floor = support(a, dt, reset)
    wet = damp(wet, swim, swim > wet ? 4 : 0.22, dt)
    skin.roughness = 0.91 - 0.365 * wet
    const pace = max(abs(speed), abs(turn) * 1.03)
    const trot = smooth((pace - 1.23) / 1.72)
    const effort = smooth(pace / 0.49)
    const freq = clamp(pace / (1.07 + trot * 0.72), 0.55, 2.15)
    phase = (phase + dt * freq * (effort + 0.22 * swim * (1 - effort))) % 1
    const stride = 2 * PI * phase
    const shift = (1 - 0.53 * swim) * effort
    const bob = -(0.012 + 0.024 * trot) * shift * (0.55 + sin(2 * stride)) + 0.021 * swim * sin(t * 2.2)
    const breathing = sin(t * 1.49 + 0.34 * sin(t * 0.61))
    const gulp = eat ? sin(PI * smooth(eat * 1.45)) : 0
    loading = damp(loading, clamp((a.acceleration || 0) * 0.008, -0.045, 0.04), 7, dt)
    scene.position.y = floor.y * (1 - 0.6 * swim)
    scene.rotation.set(floor.roll * (1 - 0.86 * swim), 0, floor.pitch * (1 - 0.7 * swim), 'ZXY')
    torso.position.y = rest.y + bob + 0.008 * breathing
    torso.position.z = rest.z + 0.031 * shift * cos(stride) - 0.02 * turn
    torso.rotation.x = 0.036 * sin(stride) * shift + 0.011 * breathing - 0.017 * turn * speed
    torso.rotation.z = -loading + 0.013 * cos(stride * 2) * effort - 0.025 * gulp
    for (const leg of legs) leg(a, dt, reset, phase, freq, effort, trot)

    resting = effort > 0.06 || a.meal || bite > 0.04 ? 0 : resting + dt
    const yawn = smooth((resting - 2.2) / 1.14) * smooth((5.2 - resting) / 1.25) * (1 - swim)
    const chew = eat ? smooth((eat - 0.2) * 9) * smooth((1 - eat) * 6) : 0
    const open = eat ? 1 - smooth((eat - 0.045) / 0.14) + chew * (0.11 + 0.075 * sin(eat * 28)) : bite
    gape = damp(gape, max(yawn, open), open > gape ? 12 : 18, dt)
    const dip = eat ? smooth(eat / 0.09) * smooth((0.5 - eat) / 0.28) : 0
    const pitch =
      -0.73 +
      0.235 * swim +
      0.53 * gape -
      0.24 * gulp -
      0.178 * dip +
      0.022 * breathing +
      0.031 * effort * cos(stride * 2)
    gaze = damp(gaze, clamp((a.gaze || 0) * 0.45 + turn * 0.135, -0.53, 0.53), 6.3, dt)
    neck.rotation.z = pitch * 0.63
    skull.rotation.z = pitch * 0.37
    neck.rotation.y = -gaze * (1 - gulp) * 0.67 + 0.049 * sin(t * 0.74)
    skull.rotation.y = -gaze * (1 - gulp) * 0.33
    skull.rotation.x = 0.043 * sin(t * 1.35) - 0.036 * turn
    jaw.rotation.z = 0.895 * (1 - gape)
    const swish = smooth((sin(t * 0.94) + 0.22 * sin(t * 2.4) - 0.46) * 2)
    tail.rotation.y = (0.135 + 0.57 * swish) * sin(t * 6.6) + 0.17 * sin(stride) * effort
    tail.rotation.z = -0.27 * swish
    ears.forEach((ear, i) => {
      const flick = max(0, sin(t * 1.69 + i * 0.69)) ** 18
      ear.rotation.x = (i ? -1 : 1) * flick * 0.51 * sin(26 * t)
      ear.rotation.z = 0.2 * flick * cos(21 * t)
    })
  }
  return { update, feedPoint }
}
