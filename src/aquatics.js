import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { hammerheadModel } from './hammerhead.js'
import { crocodileSteps } from './crocodileIK.js'
import { ground, damp, smooth } from './simulation.js'

const { sin, cos, PI, abs, min, max } = Math
const TAU = PI * 2
const clamp = T.MathUtils.clamp
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// The GLBs contain the bind poses and skin weights. Drive the skeleton from
// actual distance and steering so a change of speed never restarts a cycle.
export async function createAquatic(id) {
  if (id === 'hammerhead') return rigAquatic(id, hammerheadModel())
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}animals/${id}.glb`)
  return rigAquatic(id, scene)
}

export function rigAquatic(id, scene, keepTemplate = true) {
  const template = keepTemplate && id === 'crocodile' ? clone(scene) : null
  const root = new T.Group()
  const bones = {}
  scene.traverse((node) => {
    if (node.isBone) bones[node.name] = node
    if (node.isSkinnedMesh) {
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
      if (node.material.map) {
        node.material.map.anisotropy = 4
        node.material.normalScale.setScalar(id === 'crocodile' ? 0.82 : 0.64)
      }
    }
  })
  const croc = id === 'crocodile'
  const hammer = id === 'hammerhead'
  const scale = croc ? 5.6 / 4.5 : hammer ? 1 : 5.4 / 5
  scene.scale.setScalar(scale)
  scene.position.set(croc ? -0.46 : 0, croc ? -0.012 : hammer ? 0 : -0.82 * scale, 0)
  root.add(scene)
  // The neck lies on the jaw hinge's parent chain. Its marker follows the
  // midpoint of the bite through a roll without pitching with either jaw.
  const feedPoint = new T.Object3D()
  feedPoint.position.set(croc ? 0.93 : hammer ? 0.7 : 0.98, croc ? -0.028 : hammer ? -0.129 : -0.21, 0)
  bones.Neck.add(feedPoint)
  const update = croc ? crocodile(bones, root) : sharkSwim(bones, hammer, feedPoint)
  update(0, { time: 0, speed: 0, turn: 0, swim: 0, bite: 0, eat: 0, roll: 0 })
  return { root, template, update, feedPoint }
}

// A forward splash from the snap, then spray from the flanks as they break
// the surface. Sample ballistic arcs directly from meal time, even on pause.
function spray(root) {
  let seed = 123
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const drops = Array.from({ length: 720 }, (_, i) => {
    const snap = i < 150
    const side = random() > 0.54 ? -1 : 1
    const start = snap ? 0.19 + 0.13 * random() : 0.52 + random() * 1.55
    const energy = snap ? 0.62 : 0.55 + 0.52 * sin((start - 0.52) * 2.03)
    return {
      start,
      x: snap ? 1.8 + 0.42 * random() : -1.5 + 3.17 * random(),
      z: side * (snap ? 0.14 : 0.33 + random() * 0.19),
      vx: (random() - 0.5) * 2.3,
      vy: energy * (1.3 + 2.1 * random()),
      vz: side * energy * (0.47 + 1.84 * random()),
      size: 0.005 + 0.015 * random(),
    }
  })
  const mist = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: 0xd5f9f4,
      roughness: 0.13,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    drops.length
  )
  mist.frustumCulled = false
  mist.renderOrder = 3
  root.add(mist)
  const o = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3()
  return (eat, swim, level) => {
    mist.visible = false
    if (!eat || swim < 0.45) return
    let count = 0
    for (const { start, x, z, vx, vy, vz, size } of drops) {
      const u = 3 * eat - start
      if (u <= 0 || u >= vy / 4.905) continue
      const height = u * (vy - 4.905 * u)
      const radius = size * min(1, height * 24)
      o.position.set(x + vx * u, level + height, z + vz * u)
      direction.set(vx, vy - 9.81 * u, vz)
      o.scale.set(radius, radius * (0.9 + 0.62 * direction.length()), radius)
      o.quaternion.setFromUnitVectors(up, direction.normalize())
      o.updateMatrix()
      mist.setMatrixAt(count++, o.matrix)
    }
    mist.visible = count > 0
    mist.count = count
    mist.instanceMatrix.needsUpdate = true
  }
}

function crocodile(bones, root) {
  const { Body, Chest, Neck, Skull, Jaw, EyeL, EyeR } = bones
  const splash = spray(root)
  const tail = Array.from({ length: 10 }, (_, i) => bones['Tail' + i])
  const feet = crocodileSteps(bones)
  let stride = 0,
    wave = 0,
    support = 0,
    coil = 0,
    jaw = 0
  const history = new Float32Array(10)
  return (dt, a) => {
    const {
      time: t,
      speed,
      turn,
      swim,
      bite,
      eat,
      roll,
      x,
      y = -0.42,
      z,
      yaw = 0,
      h,
      gaze = 0,
      acceleration = 0,
    } = a
    splash(eat, swim, -y)
    const live = a.meal?.live
    const strike = live ? a.meal.strike : 0
    const hold = live ? smooth(eat * 20) * (1 - smooth((eat - 0.83) * 6)) : 0
    const tilt = live ? smooth((eat - 0.64) * 10) * (1 - smooth((eat - 0.84) * 7)) : 0
    const v = abs(speed)
    const move = min(1, v * 1.46 + 0.46 * abs(turn))
    support = damp(support, move, 7, dt)
    const walk = support * (1 - swim)
    const spin = sin(roll * PI)
    const fold = max(swim, spin)
    const breath = sin(t * 1.14 + 0.26 * sin(0.64 * t)) + 0.12 * sin(t * 2.31)
    const chew = sin(eat * PI)
    const reach = smooth(eat * 12) * (1 - smooth((eat - 0.13) * 6))
    stride += (dt * TAU * Math.hypot(speed, turn * 0.95)) / (0.585 + 0.27 * smooth((v - 0.33) / 1.52))
    wave += dt * (1.05 + min(6.8, v * 1.83) + spin * 3)
    const sway = 0.092 * sin(stride + 0.36) * walk + 0.056 * sin(wave) * swim
    coil = damp(coil, turn, 4.2, dt)
    jaw = damp(jaw, bite, bite > jaw ? 16 : 32, dt)
    const alert = smooth(0.5 + 0.5 * sin(0.62 * t + 0.78 * sin(0.91 * t)))
    const gape = (live ? 0 : 0.16) * alert * (1 - support) * (1 - swim) * (1 - chew)
    // Sample the banks beneath the hip, shoulder and snout. The head can
    // level independently when the animal slides off a bank into the pool.
    const dx = cos(yaw),
      dz = sin(yaw)
    function floor(u, v = 0) {
      if (!h) return 0
      const height = ground(h, x + u * dx - v * dz, z + u * dz + v * dx)
      return clamp(max(height, -0.42) - y, -0.58, 0.58) * (1 - spin)
    }
    const rear = floor(-0.22),
      front = floor(1.03)
    const slope = clamp((front - rear) / 1.25, -0.23, 0.23)
    const rise = clamp(0.65 * rear + 0.35 * front, 0, 0.21)
    const lean = clamp((floor(0.36, -0.48) - floor(0.36, 0.48)) * 0.56, -0.09, 0.09) * (1 - swim)
    const snout = max(floor(2.15) - 0.19, -0.22 * (1 - swim))
    const nod = clamp((snout - (rise + 2 * slope)) * 0.8, -0.04, 0.29)
    Body.position.y = 0.25 + rise / 1.244 + 0.062 * walk + 0.017 * cos(stride * 2) * walk + 0.032 * swim
    Body.position.z = 0.037 * walk * cos(stride)
    Body.position.x = 0.5 + 0.056 * reach + 0.094 * strike
    Body.rotation.set(
      TAU * roll + lean + 0.053 * sin(stride) * walk,
      sway + 0.048 * coil,
      slope - 0.009 * clamp(acceleration, -4, 4),
      'YXZ'
    )
    Chest.rotation.set(
      0.022 * breath - 0.08 * spin,
      -sway * 1.66 - 0.06 * coil,
      0.013 * breath + 0.025 * chew
    )
    Neck.rotation.set(
      0.035 * sin(t * 0.92),
      hold * 0.079 * sin(37 * eat) - 0.09 * coil - 0.23 * gaze + 0.036 * sin(t * 0.73 + 0.4 * breath),
      0.192 * tilt +
        0.065 * strike +
        0.082 +
        0.1 * swim +
        0.085 * alert * (1 - support) +
        0.022 * breath +
        0.128 * chew -
        0.092 * reach +
        nod
    )
    Skull.rotation.z = 0.005 * breath + (live ? 0.58 : 0.46) * jaw + gape + 0.125 * tilt
    Jaw.rotation.z = -0.012 - 0.31 * jaw - 0.006 * breath - 0.19 * gape
    const blink = max(spin, Math.pow(max(0, cos(t * 1.13 + 2.7)), 208))
    EyeL.scale.y = EyeR.scale.y = 1 - 0.85 * blink
    EyeL.position.z = -0.109 + 0.015 * blink
    EyeR.position.z = 0.109 - 0.015 * blink
    // Combine a lateral wave with a chain of short floor probes so the tip
    // trails along the shore even while the front half is already afloat.
    let tx = -0.36,
      tz = 0,
      ty = rise - 0.52 * slope + 0.057 * walk
    let bend = sway,
      pitch = slope
    for (let i = 0; i < tail.length; i++) {
      const f = i / (tail.length - 1)
      const amp = 0.013 + 0.088 * walk + swim * (0.073 + move * 0.112)
      history[i] = damp(history[i], i ? history[i - 1] : turn, 6.3 + v * 3, dt)
      tail[i].rotation.y =
        amp *
          (0.65 + 0.79 * f) *
          ((1 - swim) * sin(stride * 0.5 - i * 0.38 + 0.32 * t) + swim * sin(wave - i * 0.58)) -
        0.112 * history[i] * (1 - 0.35 * f)
      bend += tail[i].rotation.y
      tx -= 0.305 * cos(bend)
      tz += 0.305 * sin(bend)
      const base = floor(tx, tz) + 0.093 * swim
      const incline = clamp((ty - base) / 0.46, -0.46, 0.46)
      tail[i].rotation.z = clamp(incline - pitch, -0.23, 0.23)
      pitch += tail[i].rotation.z
      ty -= 0.305 * sin(pitch)
    }
    feet(dt, a, fold)
  }
}

function sharkSwim(bones, hammer, feedPoint) {
  const { Body, Chest, Neck, Skull, Jaw, FinL, FinR, GillL, GillR } = bones
  const tail = Array.from({ length: 10 }, (_, i) => bones['Tail' + i])
  let phase = 0,
    bank = 0,
    flex = 0,
    amplitude = 0,
    power = 0,
    lastTime = 0,
    dorsum = 0,
    lock = 0,
    trim = 0,
    aim = 0
  const arc = new Float32Array(10)
  const gillBase = GillR.position.z
  return (dt, a) => {
    const { time: t, speed, turn, bite, eat, pitch = 0, acceleration = 0, gaze = 0, meal } = a
    if (t < lastTime) {
      arc.fill(0)
      power = bank = flex = phase = amplitude = dorsum = aim = lock = trim = 0
    }
    lastTime = t
    const strike = meal?.live ? meal.strike : 0
    const feeding = meal?.stage === 'eat'
    // Approach with the jaw at prey depth. Shifting the body pitch before
    // contact avoids pitching the head through the fish as the shark rises.
    if (meal?.stage === 'hunt' || (feeding && meal.age === 0)) {
      const range = Math.hypot(meal.x - a.x, meal.z - a.z)
      const dy = meal.y - a.y + (hammer ? 0.17 : 0.27)
      trim = damp(trim, clamp(Math.atan2(dy, max(0.45, range - (hammer ? 0.34 : 0.43))), -0.29, 0.29), 28, dt)
      const bearing = Math.atan2(meal.z - a.z, meal.x - a.x) - a.yaw
      // Track the actual bearing through a jink. Fade the steering wave
      // along the front vertebrae while leaving thrust in the tail.
      const headTurn = Math.atan2(sin(bearing), cos(bearing))
      lock = damp(lock, smooth((5.1 - range) / 2.45) * smooth((1.73 - abs(headTurn)) / 1.08), 13, dt)
      aim = damp(aim, clamp(headTurn, -0.29, 0.29), 35, dt)
    } else {
      lock = damp(lock, 0, 4.7, dt)
    }
    // The hammerhead periodically glides banked, using its large dorsal
    // fin for lift. Level the cephalofoil when homing on a target.
    const roll =
      hammer && !meal ? Math.tanh(2.1 * sin(t * 0.28 + 0.36 * sin(t * 0.13))) * smooth((t - 1.5) / 2.8) : 0
    dorsum = damp(dorsum, roll * (1 - smooth(abs(turn) / 0.73)), meal ? 2.25 : 0.8, dt)
    power = damp(power, clamp(acceleration * 0.19 + abs(turn) * 0.34 + strike * 0.7, 0, 1), 5.6, dt)
    const surge = smooth(0.5 + 0.5 * cos(0.81 * t + 0.74 * sin(0.64 * t)))
    const shake = meal?.live
      ? sin(38 * eat + 2.1 * cos(12 * eat)) * smooth((eat - 0.054) * 14) * (1 - smooth((eat - 0.39) * 3.6))
      : 0
    const activity = min(1, abs(speed) / (hammer ? 4.75 : 5.6))
    const coast = smooth(0.5 + 0.5 * cos(t * 0.99 + 0.4 * sin(0.68 * t))) * (1 - activity)
    amplitude = damp(
      amplitude,
      (1 - 0.72 * coast) * (0.79 + activity * 0.52) + 0.39 * power + 0.12 * surge,
      4,
      dt
    )
    phase += dt * (1.55 + (hammer ? 1.17 : 0.94) * abs(speed) + 1.08 * power) * (1 - 0.31 * coast)
    bank = damp(bank, clamp(-0.52 * turn - 0.067 * gaze, -0.69, 0.69), 3.3, dt)
    flex = damp(flex, turn, 5.7, dt)
    const glide = sin(phase) * 0.061 * amplitude
    const swallow = sin(PI * eat)
    const sweep = hammer ? 0.097 * sin(0.83 * phase - 0.73) * (1 - lock) * (1 - smooth(abs(turn))) : 0
    const pitchTarget = pitch + 0.022 * cos(t * 0.82) + 0.044 * swallow
    const free = 1 - lock
    const target = lock * aim * (hammer ? 1.12 : 1)
    Body.rotation.set(
      bank * (1 - 0.74 * lock) + dorsum * 0.91 + 0.026 * sin(phase * 0.57) + 0.054 * shake,
      (glide + 0.13 * flex) * free - 0.44 * target,
      pitchTarget + (trim - pitchTarget) * lock,
      'YXZ'
    )
    Chest.rotation.y = (-0.68 * glide - 0.16 * flex - 0.036 * gaze) * free - 0.395 * target + 0.034 * shake
    Neck.rotation.y =
      sweep + 0.112 * shake - (0.14 * flex + 0.39 * glide + 0.087 * gaze) * free - 0.77 * target
    // Clamp once at contact, then compress the throat in two smaller pulses.
    const grip = feeding ? smooth(11 * eat) * (1 - smooth((eat - 0.43) * 4)) : 0
    const gulp = grip * (0.5 + 0.5 * cos(PI * eat * 8))
    const gape = clamp(bite * (1 - 0.62 * grip) + 0.102 * grip + 0.094 * gulp, 0, 1)
    Skull.rotation.z = (hammer ? 0.045 : 0.107) * gape + 0.023 * strike
    Jaw.rotation.z =
      (hammer ? 0 : 0.16) - (hammer ? 0.75 : 0.57) * gape + (hammer ? 0.009 : 0.026) * cos(t * 2.25)
    feedPoint.position.y = (hammer ? -0.094 : -0.191) - (hammer ? 0.08 : 0.068) * gape
    feedPoint.position.x = (hammer ? 0.703 : 0.98) - (hammer ? 0.08 : 0.108) * gulp
    const flare = (0.006 * (1 + sin(t * 2.25)) + 0.012 * gape + 0.018 * gulp) * (hammer ? 0.38 : 1)
    GillL.position.z = -gillBase - flare
    GillR.position.z = gillBase + flare
    const fin = 0.042 * sin(phase * 0.5) - 0.042 * swallow + 0.41 * pitch - 0.06 * power + 0.04 * shake
    FinL.rotation.x = -fin - 0.11 * turn + 0.12 * dorsum
    FinR.rotation.x = fin - 0.11 * turn + 0.12 * dorsum
    for (let i = 0; i < tail.length; i++) {
      const f = i / (tail.length - 1)
      arc[i] = damp(arc[i], i ? arc[i - 1] : turn, 7 + speed * 3, dt)
      const bend = (0.012 + f * f * 0.144) * amplitude * sin(phase - i * 0.47)
      tail[i].rotation.y = bend - 0.108 * arc[i] * (1 - f * 0.32)
      tail[i].rotation.z = 0.032 * pitch * cos(0.24 * i) + 0.006 * sin(phase * 0.56 - i * 0.35)
    }
  }
}
