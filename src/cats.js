import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clamp, damp, smooth, ground } from './simulation.js'

import { takedown } from './takedown.js'
import { gait } from './catGait.js'
import { coat } from './catCoat.js'

const { sin, cos, PI } = Math
const tau = 2 * PI
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// The visible upper and lower teeth follow different parts of the rig.
function muzzle({ Head, Jaw }, tiger) {
  const ivory = new T.MeshStandardMaterial({ color: 0xeed7b3, roughness: 0.37 })
  const gum = new T.MeshStandardMaterial({ color: 0x9d5151, roughness: 0.52 })
  const teeth = new T.CylinderGeometry(0.008, 0.0015, 0.04, 10, 6)
  const points = teeth.attributes.position
  for (let i = 0; i < points.count; i++) {
    const u = (0.02 - points.getY(i)) / 0.04
    points.setX(i, points.getX(i) - 0.008 * u ** 3)
  }
  teeth.computeVertexNormals()
  const incisors = new T.InstancedMesh(teeth, ivory, 8)
  const lower = new T.InstancedMesh(teeth, ivory, 2)
  const round = new T.SphereGeometry(1, 16, 8)
  const tongue = new T.Mesh(round, gum)
  const throat = new T.Mesh(round, new T.MeshStandardMaterial({ color: 0x451a22, roughness: 0.73 }))
  const upperY = Jaw.position.y - 0.033
  const z = tiger ? -0.024 : -0.012
  const temp = new T.Object3D()
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? -1 : 1
    const small = i > 1
    const gap = small ? 0.006 + Math.floor((i - 2) / 2) * 0.01 : 0.038
    temp.position.set(small ? 0.302 : 0.286, upperY - (small ? 0.001 : 0.015), z + side * gap)
    if (small) temp.scale.set(0.45, 0.23, 0.45)
    else temp.scale.setScalar(1)
    temp.rotation.set(0.055 * side, 0, -0.14)
    temp.updateMatrix()
    incisors.setMatrixAt(i, temp.matrix)
    if (!small) {
      temp.scale.setScalar(0.61)
      temp.position.set(0.112, -0.024, z + 0.01 + side * 0.029)
      temp.rotation.set(-0.08 * side, 0, PI + 0.11)
      temp.updateMatrix()
      lower.setMatrixAt(i, temp.matrix)
    }
  }
  tongue.position.set(0.076, -0.033, z + 0.01)
  tongue.scale.set(0.058, 0.014, 0.032)
  throat.position.set(0.032, -0.03, z + 0.01)
  throat.scale.set(0.041, 0.025, 0.047)
  Head.add(incisors)
  Jaw.add(tongue, lower, throat)

  const strands = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const u = ((i * 7) % 11) / 10
      for (let j = 0; j < 6; j++) {
        for (const t of [j / 6, (j + 1) / 6]) {
          strands.push(
            0.31 - 0.028 * u - (0.088 + 0.066 * u) * t * t,
            upperY + 0.017 + 0.021 * u + 0.032 * t * sin(i * 1.83) - 0.027 * t * t,
            z + side * (0.043 + (0.084 + 0.027 * u) * t)
          )
        }
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(strands, 3))
  const material = new T.LineBasicMaterial({
    color: 0xfff0d8,
    transparent: true,
    opacity: 0.27,
    depthWrite: false,
  })
  Head.add(new T.LineSegments(geometry, material))

  return function revealTeeth(open) {
    incisors.visible = lower.visible = tongue.visible = throat.visible = open > 0.04
  }
}

// Pin the upper canines to the near edge of the hide. Solve from the
// chest down the neck chain in the unscaled cat's own frame, after
// gait and breathing. The lower jaw can still close around the bite.
function gripSolver({ Spine, Chest, Neck, Head, Jaw }) {
  const canine = new T.Vector3(0.295, Jaw.position.y - 0.049, Jaw.position.z)
  const target = new T.Vector3(),
    aim = new T.Vector3(),
    muzzle = new T.Vector3(),
    base = Neck.position.clone()
  const inverse = new T.Quaternion(),
    rotation = new T.Quaternion()
  const jawAngle = new T.Euler()
  return function pin(a, contact) {
    const { weight, fall, mx, my, mz } = contact
    if (!weight) return
    const t = a.eat
    const unit = a.h.rigScale || 1
    const pull = smooth((t - 0.205) / 0.13) * (1 - smooth((t - 0.645) / 0.1))
    const tug = pull * sin(t * 33.5) * (0.57 + 0.43 * sin(t * 19))
    // A closed bite, two short pulls, then a release. Keep the work in
    // the neck and jaw rather than shifting the planted paws.
    const bite = 0.525 - 0.315 * smooth(t / 0.049) + 0.069 * tug
    Jaw.rotation.z += (-bite - Jaw.rotation.z) * weight
    jawAngle.set(0.067 * tug, -0.045 * tug, 0.05 + 0.18 * fall - 0.034 * tug)
    rotation.setFromEuler(jawAngle)
    Head.quaternion.slerp(rotation, weight)
    target.set(mx / unit - a.x, my / unit - a.y, mz / unit - a.z)
    target.applyAxisAngle(Spine.up, a.yaw)
    target.x -= 0.012 * tug
    target.y += 0.014 * tug
    target
      .sub(Spine.position)
      .sub(Chest.position)
      .applyQuaternion(inverse.copy(Chest.quaternion).invert())
      .divide(Chest.scale)
    muzzle.copy(canine).applyQuaternion(Head.quaternion).add(Head.position)
    const length = muzzle.length()
    aim.subVectors(target, base).normalize()
    rotation.setFromUnitVectors(muzzle.normalize(), aim)
    Neck.quaternion.slerp(rotation, weight)
    // Distribute forward reach between the shoulders and soft neck.
    // A bound also keeps the head stable on an unusually steep bank.
    target.addScaledVector(aim, -length).sub(base).clampLength(0, 0.236).add(base)
    Neck.position.lerp(target, weight)
  }
}

export async function createCat(id) {
  const { scene } = await loader.loadAsync('./animals/' + id + '.glb')
  return rigCat(id, scene)
}

export function rigCat(id, root, keepTemplate = true, lioness = false) {
  const template = keepTemplate ? clone(root) : null
  const bones = {}
  root.traverse((node) => {
    if (node.isBone) bones[node.name] = node
    if (node.isMesh) {
      node.castShadow = node.receiveShadow = true
      if (node.material.map) node.material.map.anisotropy = 4
    }
  })
  const { Spine, Chest, Hip, Neck, Head, Jaw } = bones
  const revealTeeth = muzzle(bones, id === 'tiger')
  const feet = gait(bones)
  const pin = gripSolver(bones)
  const tiger = id === 'tiger'
  const updateCoat = coat(root, tiger, lioness)
  const chestRest = Chest.position.clone(),
    hipRest = Hip.position.clone()
  const neckRest = Neck.position.clone(),
    spineY = Spine.position.y
  const tail = Array.from({ length: 7 }, (_, i) => bones['Tail' + i])
  const mouth = new T.Object3D()
  mouth.position.set(0.133, -0.035, -0.003)
  Jaw.add(mouth)

  // Keep the head steady while the shoulders and pelvis bear weight in turn.
  // A short glance leads a turn. The neck and then the spine catch up later.
  const trailingTurn = new Float32Array(tail.length)
  let glance = 0,
    neckTurn = 0,
    tension = 0,
    bank = 0,
    previous = -1,
    slope = 0
  function update(dt, a) {
    const { time: t, turn, bite, eat, meal } = a
    if (t < previous || t - previous > 0.24) {
      glance = neckTurn = tension = bank = slope = 0
      trailingTurn.fill(0)
    }
    previous = t
    const g = feet.advance(a, dt)
    const j = a.leap
    const grounded = 1 - (j?.lift || 0)
    const motion = g.motion * grounded,
      run = g.run * grounded,
      phase = g.phase
    // Settle on the hindquarters first. Lower the chest between extended
    // forelegs, leaving the head free to scan the enclosure and breathe.
    const folded = smooth((a.rest || 0) / 0.87)
    const reclining = smooth(((a.rest || 0) - 0.18) / 0.82)
    const step = phase * tau,
      still = 1 - motion
    const live = meal?.live
    const launch = live ? meal.strike || 0 : 0
    const stalking = g.prowl * (1 - launch)
    const grip = live && (meal.food === 'Deer' || meal.food === 'Goat') ? takedown(a) : null
    const brace = grip ? grip.fall * grip.weight : 0
    const lean = smooth(eat * 10)
    const swallow = smooth((eat - 0.46) * 4.3)
    const reach = grip
      ? brace * (0.86 + 0.034 * sin(eat * 31))
      : lean * (1 - 0.37 * smooth((eat - 0.26) * 6.3)) * (1 - swallow)
    const slopeAt = (x) => (a.h ? ground(a.h, a.x + x * cos(a.yaw), a.z + x * sin(a.yaw)) - a.y : 0)
    const pitch = clamp(slopeAt(0.56) - slopeAt(-0.55), -0.25, 0.25)
    slope = damp(slope, pitch, 8, dt)
    const chew = smooth((eat - 0.13) * 7) * smooth((0.9 - eat) * 6)
    const anticipating = meal && !eat ? 1 : 0
    tension = damp(tension, anticipating, anticipating ? 4 : 7, dt)
    const breath = sin(t * (tiger ? 1.91 : 1.67) + 0.45 * sin(t * 0.52))
    const sigh = 0.5 + 0.5 * cos(t * 0.86)
    const inhale = 0.006 * breath * (0.7 + 0.6 * sigh)
    const scan = t * (tiger ? 0.67 : 0.49) + (tiger ? 0 : 2.9)
    const idle = smooth((sin(scan - 0.89) + 0.9) * 3) * (0.31 + 0.18 * sin(scan * 1.5)) - 0.147
    const rotate = clamp(a.gaze ?? 0, -1, 1)
    const desired =
      clamp(idle * still * (1 - tension) + rotate * 0.73 + 0.15 * turn, -0.78, 0.78) * (1 - reach)
    glance = damp(glance, desired, 9 + 5 * tension, dt)
    neckTurn = damp(neckTurn, glance, 5.2, dt)
    bank = damp(bank, clamp(a.speed * turn * 0.021, -0.182, 0.182), 6.4, dt)
    const push = clamp((a.acceleration ?? 0) / 12, -1, 1)
    const ready = (a.prepare || 0) * still * (1 - folded)
    // A planted paw absorbs the impact on its own end of the body.
    // The diagonal trot lifts both girdles together. At gallop the spine
    // rounds as the hind feet gather, extending on the way into flight.
    const gather = -run * motion * cos(step + 0.72)
    const trot = g.trot * (1 - run)
    const rebound = motion * trot * 0.026 * cos(2 * step + 0.43)
    const foreDip = motion * (0.405 - g.frontLoad) * (0.074 + 0.076 * run)
    const hipDip = motion * (0.405 - g.rearLoad) * (0.059 + 0.072 * run)
    // The hindquarter rises just before push-off. The shoulder follows
    // the arriving paw, then compresses under the cat's weight.
    const walk = motion * (1 - g.trot) * (1 - 0.62 * stalking)
    const foreStride =
      rebound +
      foreDip -
      0.059 * motion * run * cos(step - 0.98) -
      0.013 * walk * sin(2 * step + 0.37) -
      0.016 * ready
    const hipStride =
      rebound +
      hipDip +
      0.064 * motion * run * cos(step - 0.96) +
      0.011 * walk * sin(2 * step - 0.39) -
      0.025 * ready
    let front =
      -(tiger ? 0.41 : 0.469) * reclining +
      0.098 * launch -
      0.074 * stalking -
      0.061 * brace +
      0.488 * slope +
      inhale -
      0.145 * reach -
      0.072 * tension -
      0.025 * motion -
      0.067 * run +
      foreStride +
      0.021 * push
    let back =
      -(tiger ? 0.479 : 0.529) * folded -
      0.045 * stalking -
      0.059 * launch -
      0.037 * brace +
      -0.43 * slope +
      0.003 * breath -
      0.025 * reach -
      0.019 * tension -
      0.026 * motion -
      0.061 * run +
      hipStride -
      0.029 * push
    if (j) {
      // Load the haunches, extend through take-off, then land shoulder
      // first. The forequarters flex more deeply as they take the weight.
      front += 0.107 * j.pitch - 0.124 * j.load - 0.187 * j.impact
      back -= 0.086 * j.pitch + 0.194 * j.load + 0.113 * j.impact
    }
    const sway = 0.009 * still * sin(t * 0.79) + 0.023 * ready * rotate
    const spineBob = (front + back) * 0.43 + 0.054 * gather
    g.spineBob = spineBob
    Spine.position.y = spineY + spineBob
    Chest.scale.set(1, 1 + 0.009 * breath, 1 + 0.024 * breath)
    Chest.position.set(
      chestRest.x -
        0.058 * gather +
        0.032 * reach +
        0.065 * brace +
        0.028 * ready -
        0.011 * walk * cos(2 * step + 0.46),
      chestRest.y + front - spineBob,
      g.foreSway + sway + 0.35 * bank
    )
    Hip.position.set(hipRest.x + 0.079 * gather, hipRest.y + back - spineBob, g.hindSway - sway + 0.22 * bank)
    Chest.rotation.set(
      bank - 0.82 * g.foreSway,
      g.frontTwist - 0.052 * turn - 0.09 * neckTurn,
      -0.097 * gather - 0.095 * reach
    )
    Hip.rotation.set(0.65 * bank - 0.91 * g.hindSway, g.rearTwist + 0.067 * turn, 0.119 * gather)
    if (j) {
      const arch = j.lift * cos(PI * (j.phase - 0.38)) - j.load - j.impact
      Chest.position.x += 0.046 * arch
      Hip.position.x -= 0.037 * arch
      Chest.rotation.z += 0.095 * j.pitch + 0.054 * arch
      Hip.rotation.z += 0.113 * j.pitch - 0.051 * arch
    }
    feet.solve(a, dt, front, back)

    // During a pounce, lead with the muzzle before curling the neck down.
    const tug =
      0.085 * chew * sin(eat * tau * 3.7) + 0.078 * brace * sin(eat * 42) * smooth(cos(eat * 16) + 0.4)
    const scent = walk * (1 - tension) * smooth((cos(scan * 1.46 + 1.31) - 0.72) * 3.6)
    const sniff =
      0.061 * sin(2.1 * t) * still +
      0.044 * sin(t * 6.5) * still * smooth((cos(0.92 * t) - 0.6) * 3) -
      scent * (0.078 + 0.014 * sin(t * 11.3))
    Neck.position.z = neckRest.z
    Neck.position.x =
      neckRest.x + 0.093 * launch + 0.034 * stalking + 0.257 * reach + 0.055 * tension + tug * 0.38
    Neck.position.y = neckRest.y - 0.04 * reach + reach * clamp(slopeAt(1.11) - slope * 0.52, -0.13, 0.13)
    // Stabilise the line of sight against the stepping shoulders, with
    // some remaining pitch during a bound. Let the head lead on turns.
    Neck.rotation.x = -0.54 * Chest.rotation.x
    Neck.rotation.z =
      -0.33 * reclining -
      0.075 * reclining * sigh +
      0.089 * launch -
      0.108 * scent -
      0.115 * stalking +
      0.56 * slope -
      0.674 * reach -
      0.157 * tension -
      0.078 * run +
      inhale +
      0.077 * gather -
      (1.28 - 0.59 * run) * foreStride -
      0.65 * (inhale - 0.41 * reclining + 0.098 * launch - 0.074 * stalking - 0.061 * brace + 0.021 * push)
    Neck.rotation.y = -0.39 * neckTurn - 0.78 * g.frontTwist
    Head.rotation.y = (tiger ? -0.15 : -0.115) * still * (1 - tension) - 0.83 * glance + 0.25 * neckTurn + tug
    Head.rotation.z =
      -0.25 * reach +
      sniff * (1 - reach) +
      0.09 * bite +
      tug * 0.72 +
      0.084 * tension +
      0.108 * sin(PI * swallow)
    Head.rotation.x = 0.054 * sin(0.95 * t) * still + 0.04 * neckTurn + 0.037 * chew * sin(t * 6.13)
    if (j) {
      Neck.position.x += 0.058 * j.lift
      Neck.rotation.z -= 0.12 * j.pitch - 0.052 * j.impact
      Head.rotation.z -= 0.09 * j.lift
      Head.rotation.y *= 1 - j.lift
    }
    Jaw.rotation.z = -0.52 * bite - 0.13 * chew * (0.5 + 0.5 * sin(eat * PI * 13.6))
    if (grip) pin(a, grip)
    revealTeeth(-Jaw.rotation.z)
    updateCoat(t, turn, motion, reach)

    // A weighted, delayed tail wave trails a turn. An isolated twitch of
    // the tip occasionally interrupts the slower arc while standing still.
    const curl = clamp(0.087 * turn - 0.71 * bank, -0.135, 0.135)
    const flick = smooth((cos(t * 1.26) - 0.53) * 2.3) * sin(t * 8.47) * still
    for (let i = 0; i < tail.length; i++) {
      const wave = t * (tiger ? 1.53 : 1.34) - i * 0.46
      const segment = tail[i]
      trailingTurn[i] = damp(trailingTurn[i], i ? trailingTurn[i - 1] : curl, 16 - i * 0.9, dt)
      segment.rotation.x = 0.114 * sin(wave) + 0.051 * motion * sin(step - i * 0.51)
      segment.rotation.y =
        (0.125 - 0.084 * motion) * cos(wave) +
        trailingTurn[i] +
        0.15 * flick * (i / 6) ** 3 +
        0.083 * motion * (1 - 0.65 * run) * sin(step - i * 0.39)
      segment.rotation.z =
        (tiger ? -0.079 : -0.012) -
        (i < 3 ? (tiger ? 0.206 : 0.15) * folded : 0) -
        (i < 3 ? 0.245 : 0.008) * run -
        (i === 0 ? Hip.rotation.z - 0.088 * run * cos(step - 0.96) : 0) -
        0.019 * run * cos(step - i * 0.52) -
        0.039 * motion -
        0.019 * sin(wave) -
        0.03 * reach -
        (i < 3 ? Math.max(0, slope) * 0.38 : 0)
      if (j && i < 4)
        segment.rotation.z -= (0.176 * j.lift + 0.084 * j.pitch + 0.086 * j.impact) * (1 - i * 0.16)
    }
  }
  update(0, { time: 0, speed: 0, turn: 0, bite: 0, eat: 0 })
  return { root, template, update, feedPoint: mouth, contacts: feet.contacts }
}
