import * as T from 'three'
import { loadAnimal } from './resources.js'
import { bearCoat } from './bearCoat.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { makeSupport, makeLeg } from './megaik.js'
import { clamp, damp, smooth } from './simulation.js'

const { abs, sin, cos, PI, max } = Math
let source
export async function createBear(h) {
  // Share the source mesh and textures. Every occupant has its own skeleton.
  source ??= loadAnimal('bear')
  return rigBear(h, clone((await source).scene))
}

function pelage(scene, h, blink) {
  const black = h.id === 'blackBear'
  const grizzly = h.id === 'grizzly'
  scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    if (!mesh.material.map) return
    // Redistribute mass along the back, chest and flanks without changing
    // paw heights or the lip seam. The black bear's rump sits above its
    // withers. The brown bear keeps a broad muscular shoulder crest.
    const geo = (mesh.geometry = mesh.geometry.clone())
    const { position: p, skinIndex, skinWeight } = geo.attributes
    const torso = mesh.skeleton.bones.map(({ name }) => ['Spine', 'Chest', 'Hip'].includes(name))
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const shoulder = smooth((x + 0.23) / 0.45) * smooth((0.8 - x) / 0.43)
      const crest = shoulder * smooth((y - 0.61) / 0.8)
      const ears = smooth((y - 1.196) / 0.113) * smooth((abs(z) - 0.105) / 0.055) * smooth((x - 0.63) / 0.125)
      const hip = smooth((-x + 0.14) / 0.65) * smooth((y - 0.72) / 0.52)
      const bridge =
        smooth((x - 0.927) / 0.127) *
        smooth((1.182 - x) / 0.095) *
        smooth((y - 0.99) / 0.12) *
        smooth((0.106 - abs(z)) / 0.046)
      const trunk = smooth((0.95 - x) / 0.32) * smooth((y - 0.24) / 0.44)
      const abdomen = smooth((x + 0.6) / 0.32) * smooth((0.28 - x) / 0.28)
      const under = abdomen * smooth((0.93 - y) / 0.49)
      // Short, rounded pinnae on the broader brow. Narrower cheeks and
      // tall oval ears give the smaller black bear a distinct silhouette.
      const cheeks = smooth((x - 0.45) / 0.31) * smooth((0.993 - x) / 0.13) * smooth((y - 0.59) / 0.27)
      const ruff = smooth((x - 0.08) / 0.47) * smooth((0.92 - x) / 0.18)
      const throat = ruff * smooth((y - 0.38) / 0.26) * smooth((1.02 - y) / 0.23)
      const top = black
        ? -0.229 * crest + 0.044 * hip + 0.031 * ears + 0.032 * bridge
        : grizzly
          ? -0.037 * crest + 0.011 * hip
          : -0.103 * crest + 0.027 * hip + 0.008 * ears
      const girth = black
        ? -(0.116 + 0.138 * shoulder) * trunk - 0.079 * cheeks + 0.099 * ears
        : (grizzly ? -0.065 * shoulder * trunk : (0.035 - 0.119 * shoulder) * trunk) +
          (grizzly ? 0.128 : 0.082) * cheeks
      const belly = under * (black ? 0.011 : grizzly ? 0.012 : 0.046) * smooth((y - 0.21) / 0.2)
      const chin = (black ? 0.024 : grizzly ? 0.067 : 0.052) * throat
      // Fold the long hanging tail into a short, downturned stump. Keep
      // the outer thighs fixed where they meet the rump.
      const stump = smooth((-x - 0.949) / 0.26)
      const recess = smooth((y - 1.054) / 0.18) * cheeks
      p.setXYZ(
        i,
        x + 0.132 * stump + (black ? -0.024 : 0.015) * recess,
        y + top - belly - chin + (0.905 - y) * 0.7 * stump,
        (z + 0.106 * stump) * (1 + girth)
      )
      // Some underside vertices were weighted to the shins. Keep their
      // volume under the spine instead of pulling it into the next stride.
      if (abdomen && y > 0.39 && y < 0.78 && abs(z) < 0.28) {
        const blend =
          abdomen * smooth((0.28 - abs(z)) / 0.17) * smooth((0.78 - y) / 0.21) * smooth((y - 0.39) / 0.07)
        let support = -1,
          influence = 0
        for (let j = 0; j < 4; j++) {
          const value = skinWeight.getComponent(i, j)
          if (torso[skinIndex.getComponent(i, j)] && value > influence) {
            support = j
            influence = value
          }
        }
        if (support === -1) continue
        for (let j = 0; j < 4; j++) {
          if (torso[skinIndex.getComponent(i, j)]) continue
          const value = skinWeight.getComponent(i, j)
          skinWeight.setComponent(i, j, value * (1 - blend))
          influence += value - skinWeight.getComponent(i, j)
        }
        skinWeight.setComponent(i, support, influence)
      }
    }
    p.needsUpdate = true
    bearCoat(mesh, h, blink)
  })
}

function face(bones, blink) {
  const { Head, Jaw } = bones
  const round = new T.SphereGeometry(1, 18, 12)
  const make = (parent, color, x, y, z, w, h, d, roughness) => {
    const shape = new T.Mesh(round, new T.MeshStandardMaterial({ color, roughness }))
    shape.position.set(x, y, z)
    shape.scale.set(w, h, d)
    parent.add(shape)
    return shape
  }
  const tongue = make(Jaw, 0x813941, 0.091, -0.008, 0, 0.089, 0.014, 0.046, 0.51)
  const throat = make(Jaw, 0x341419, 0.024, 0.007, 0, 0.062, 0.055, 0.059, 0.79)
  const teeth = []
  const ivory = new T.MeshStandardMaterial({ color: 0xe9d6b4, roughness: 0.32 })
  const tooth = new T.CylinderGeometry(0.009, 0.002, 0.039, 9)
  for (const side of [-1, 1]) {
    for (const upper of [true, false]) {
      const canine = new T.Mesh(tooth, ivory)
      if (upper) {
        Head.add(canine)
        canine.position.set(0.331, -0.161, side * 0.043)
        canine.rotation.z = -0.16
      } else {
        Jaw.add(canine)
        canine.scale.set(0.75, 0.69, 0.75)
        canine.position.set(0.14, 0.005, side * 0.032)
        canine.rotation.z = PI + 0.16
      }
      teeth.push(canine)
    }
  }
  const feedPoint = new T.Object3D()
  feedPoint.position.set(0.337, -0.171, 0)
  Head.add(feedPoint)
  return {
    feedPoint,
    pose(t, gape) {
      for (const part of teeth) part.visible = gape > 0.12
      tongue.visible = throat.visible = gape > 0.12
      // Vary the interval between blinks while keeping the closure brief.
      const beat = Math.floor(t / 4.38)
      const phase = t - beat * 4.38 - 2.09 - 0.86 * sin(beat * 1.17) - 0.78 * sin(beat * 2.73)
      blink.value = smooth(phase / 0.068) * smooth((0.222 - phase) / 0.139)
    },
  }
}

function paws(model, bones, width) {
  const plants = []
  for (const fore of [true, false])
    for (const left of [false, true]) {
      const id = (fore ? 'Fore' : 'Hind') + (left ? 'L' : 'R')
      const paw = bones[id + 'Paw']
      const plant = makeLeg(
        model,
        paw,
        fore,
        new T.Vector3(0.036, -0.13, 0),
        fore ? 0.412 : -0.657,
        width * (fore ? 0.295 : 0.276) * (left ? -1 : 1)
      )
      plants.push({ plant, fore, left, stance: paw.userData.stance, contact: {} })
    }
  return plants
}

export function rigBear(h, model) {
  const root = new T.Group(),
    size = new T.Group()
  const s = h.id === 'grizzly' ? 1.073 : h.id === 'brownBear' ? 0.98 : 0.845
  size.scale.setScalar(s)
  root.add(size)
  size.add(model)
  const bones = {}
  model.traverse((node) => {
    if (node.isBone) bones[node.name] = node
  })
  const blink = { value: 0 }
  pelage(model, h, blink)
  const muzzle = face(bones, blink)
  const { Spine, Hip, Chest, Neck, Head, Jaw, EarL, EarR, Tail } = bones
  const black = h.id === 'blackBear'
  const width = black ? 0.86 : h.id === 'brownBear' ? 0.94 : 1
  const legs = paws(model, bones, width)
  const support = makeSupport(0.412, -0.657, 0.291 * width)
  const goal = new T.Vector3(),
    tip = new T.Vector3()
  const inverse = new T.Quaternion()
  const neckRest = Neck.position.clone()
  const local = { h: { terrain: h, rigScale: s }, swim: 0 }
  let cycle = 0,
    last = -1,
    weight = 0,
    lean = 0,
    gaze = 0,
    dip = 0,
    forage = 0,
    open = 0
  function update(dt, a) {
    const { time: t, speed, turn, bite, eat: u, meal: m } = a
    const reset = last <= 0 || t < last || t - last > 0.225
    last = t
    local.x = a.x / s
    local.y = a.y / s
    local.z = a.z / s
    local.yaw = a.yaw
    local.turn = turn
    local.speed = speed / s
    local.footing = a.footing
    const j = (local.leap = a.leap)
    const plane = support(local, dt, reset)
    model.rotation.set(plane.roll, 0, plane.pitch, 'ZXY')
    model.position.y = plane.y
    const pace = max(abs(local.speed), abs(turn) * 0.72)
    // Plantigrade bears use a lateral sequence walk and a running walk
    // before the split fore/hind contacts of a canter.
    const canter = smooth((abs(local.speed) - 2.28) / 1.31)
    const quick = smooth((pace - 0.92) / 1.65)
    const effort = smooth(pace / 0.48)
    const stride = 1.025 + 0.27 * quick + 0.59 * canter + 0.034 * (1 - quick) * sin(t * 1.57)
    const rate = max(0.58, (pace / stride) * (a.footing?.cadence ?? 1), abs(turn) * 1.19)
    cycle = reset ? ((a.distance || 0) / 1.24) % 1 : (cycle + dt * rate) % 1
    weight = reset ? effort : damp(weight, effort, effort > weight ? 16 : 7, dt)
    lean = reset ? 0 : damp(lean, clamp((a.acceleration || 0) * 0.008, -0.038, 0.05), 6.5, dt)
    const step = cycle * 2 * PI
    const strideWeight = weight * (1 - (j?.lift || 0))
    const bound = strideWeight * canter
    const walk = strideWeight - bound
    const balance = cos(step + 0.19)
    const heft = cos(step * 2 - 1.21)
    const breathing = sin(t * 1.58 + 0.6 * sin(0.57 * t))
    const attention = clamp((a.gaze || 0) * 0.55 + 0.16 * turn, -0.54, 0.54)
    gaze = reset ? attention : damp(gaze, attention, 6, dt)
    const angle = sin(t * 0.73 + 0.24 * cos(1.66 * t))
    const sniff = max(0, sin(t * 0.94 - 0.4)) ** 6
    const feeding = m?.stage === 'eat'
    const range = m ? Math.hypot(m.x - a.x, m.z - a.z) : Infinity
    const approach = m?.stage === 'hunt' ? smooth((h.reach + 2.04 - range) / 1.51) : 0
    const search = m ? 0 : (a.forage || 0) * (1 - weight)
    forage = reset ? search : damp(forage, search, 6, dt)
    const lower = feeding
      ? 1 - smooth((u - 0.146) / 0.227)
      : approach + forage * (0.89 + 0.054 * sin(3.8 * t))
    dip = reset ? lower : damp(dip, lower, 14, dt)
    const chew = feeding ? smooth((u - 0.21) / 0.13) * smooth((0.96 - u) / 0.21) : 0
    const chewBeat = 0.5 + 0.5 * cos(13 * PI * u)
    const held = feeding ? 1 - smooth((u - 0.38) / 0.15) : 0
    const gape = feeding
      ? (1 - smooth((u - 0.056) / 0.065)) * 0.48 + 0.38 * held + chew * (0.14 + 0.32 * chewBeat)
      : bite * 0.93
    open = reset ? gape : damp(open, gape, 20, dt)
    const swivel =
      (0.04 * angle - gaze * 0.7) * (1 - dip) + forage * 0.18 * sin(1.83 * t + 0.37 * sin(2.7 * t))
    const flex = clamp(turn * 0.062, -0.12, 0.12)
    const headLift = 0.086 * chew - 0.022 * chewBeat * chew
    const relaxed = 1 - weight
    const ready = (a.prepare || 0) * relaxed
    Spine.position.set(
      0.092 * dip + 0.032 * ready,
      0.832 +
        0.011 * breathing -
        0.022 * ready -
        0.061 * dip -
        0.038 * walk -
        0.049 * bound +
        0.017 * walk * heft +
        0.046 * bound * sin(step - 0.75),
      0.037 * walk * balance + 0.038 * flex + 0.022 * ready * gaze
    )
    Spine.rotation.set(
      0.041 * walk * sin(step) - flex * 0.52,
      -0.026 * walk * balance + 0.23 * flex,
      -0.198 * dip + lean + 0.072 * bound * cos(step - 0.32),
      'ZXY'
    )
    Hip.rotation.set(
      -0.034 * walk * balance,
      0.054 * walk * sin(step) + 0.45 * flex,
      0.085 * bound * sin(step + 0.58)
    )
    Chest.rotation.set(
      0.036 * walk * sin(step + 0.8),
      -0.055 * walk * sin(step) - flex,
      0.011 * breathing + 0.017 * walk * heft - 0.064 * bound * cos(step) - 0.065 * dip
    )
    if (j) {
      Spine.position.y -= 0.097 * j.load + 0.108 * j.impact
      Spine.rotation.z += 0.139 * j.pitch + 0.047 * j.load - 0.054 * j.impact
      Chest.rotation.z += 0.058 * j.pitch
      Hip.rotation.z -= 0.062 * j.pitch
    }
    Neck.position.copy(neckRest)
    Neck.position.x += 0.057 * dip
    Neck.position.y -= 0.1 * forage
    // The muzzle hangs forward of the shoulders and follows the ground
    // while walking. Relinquish this offset to the feeding solve on approach.
    const posture = black ? 0.25 : h.id === 'brownBear' ? 0.179 : 0.073
    const carriage = (posture + 0.097 * walk + 0.031 * relaxed * angle) * (1 - dip) * (1 - chew)
    Neck.rotation.set(
      0.018 * angle,
      swivel,
      0.018 * breathing +
        0.029 * walk * heft -
        carriage -
        0.22 * forage -
        0.092 * bound * sin(step) -
        0.49 * dip -
        (0.13 * relaxed + 0.09 * walk) * sniff * (1 - dip) +
        headLift,
      'YXZ'
    )
    Head.rotation.set(
      0.032 * sin(t * 1.25) - 0.38 * Spine.rotation.x,
      0.56 * swivel + 0.066 * walk * sin(step),
      0.024 * cos(1.74 * t) -
        0.068 * dip -
        0.023 * walk * heft +
        0.41 * carriage +
        0.055 * bound * sin(step) -
        0.027 * chewBeat * chew,
      'YXZ'
    )
    if (j) {
      Neck.rotation.z -= 0.137 * j.pitch - 0.07 * j.impact
      Head.rotation.z -= 0.094 * j.lift
    }
    // Cradle the serving between the open jaws, then pull the bite
    // back towards the tongue before the food disappears.
    muzzle.feedPoint.position.set(0.344 - 0.087 * smooth((u - 0.31) / 0.22), -0.167 - 0.038 * open, 0)
    // Aim the incisors through the final fraction of the reach. Solve
    // in the chest frame so both hillside pitch and braking are included.
    if ((m?.stage === 'hunt' || feeding) && dip > 0.6) {
      const dx = m.x - a.x,
        dz = m.z - a.z,
        c = cos(a.yaw),
        sn = sin(a.yaw)
      goal.set((dx * c + dz * sn) / s, (m.y - a.y) / s, (dz * c - dx * sn) / s)
      for (const node of [model, Spine, Chest]) {
        goal.sub(node.position).applyQuaternion(inverse.copy(node.quaternion).invert())
      }
      tip
        .copy(muzzle.feedPoint.position)
        .applyQuaternion(Head.quaternion)
        .add(Head.position)
        .applyQuaternion(Neck.quaternion)
        .add(Neck.position)
      const correction = smooth((dip - 0.6) / 0.4) * (1 - smooth((u - 0.108) / 0.086))
      Neck.position.addScaledVector(goal.sub(tip).clampLength(0, 0.184), correction)
    }
    Jaw.rotation.z = -0.48 * open
    Tail.rotation.y = 0.17 * walk * sin(step - 0.65) + 0.08 * breathing
    Tail.rotation.z = -0.06 * weight * sin(step * 2 + 0.43)
    for (const ear of [EarL, EarR]) {
      const side = ear === EarL ? -1 : 1
      const flick = max(0, sin(t * 1.4 + side * 0.37)) ** 16
      ear.rotation.x = side * (0.037 * breathing + 0.32 * flick * sin(t * 27))
      ear.rotation.y = clamp(0.52 * swivel + side * (0.08 * angle + 0.28 * flick), -0.35, 0.35)
      ear.rotation.z = 0.095 * weight * cos(step + 0.41 * side) + 0.16 * flick
    }
    const duty = 0.655 - 0.121 * quick - 0.171 * canter
    for (const leg of legs) {
      const { left, fore, stance, contact } = leg
      const lag = (left ? 0.5 - 0.35 * canter : 0) + (fore ? 0.214 + 0.252 * canter : 0)
      leg.plant(
        local,
        dt,
        reset,
        (cycle + 1 - lag) % 1,
        duty,
        rate,
        weight,
        0.104 + 0.036 * quick + 0.066 * canter
      )
      // Terrain shading uses enclosure metres, not native skeleton units.
      contact.x = stance.x * s
      contact.z = stance.z * s
      contact.load = stance.load
    }
    muzzle.pose(t, open)
  }
  return { root, update, feedPoint: muzzle.feedPoint, contacts: legs.map((leg) => leg.contact) }
}
