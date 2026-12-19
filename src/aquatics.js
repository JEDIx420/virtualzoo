import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { ground } from './simulation.js'

const { sin, cos, PI, abs, min, max } = Math
const TAU = PI * 2
const clamp = T.MathUtils.clamp
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// The GLBs contain the bind poses and skin weights. Drive the skeleton from
// actual distance and steering so a change of speed never restarts a cycle.
export async function createAquatic(id) {
  const { scene } = await loader.loadAsync(`${import.meta.env.BASE_URL}animals/${id}.glb`)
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
  const scale = croc ? 5.6 / 4.5 : 5.4 / 5
  scene.scale.setScalar(scale)
  scene.position.set(croc ? -0.46 : 0, croc ? -0.012 : -0.82 * scale, 0)
  root.add(scene)
  // The neck lies on the jaw hinge's parent chain. Its marker follows the
  // midpoint of the bite through a roll without pitching with either jaw.
  const feedPoint = new T.Object3D()
  feedPoint.position.set(croc ? 0.93 : 0.94, croc ? -0.028 : -0.21, 0)
  bones.Neck.add(feedPoint)
  const update = croc ? crocodile(bones, root) : greatWhite(bones)
  update(0, { time: 0, speed: 0, turn: 0, swim: 0, bite: 0, eat: 0, roll: 0 })
  return { root, update, feedPoint }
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
  const limbs = []
  for (const s of [-1, 1])
    for (const front of [true, false]) {
      const name = (front ? 'Fore' : 'Hind') + (s === 1 ? 'R' : 'L')
      limbs.push({ s, front, hip: bones[name], knee: bones[name + 'B'], foot: bones[name + 'C'] })
    }
  let stride = 0,
    wave = 0
  return (dt, { time: t, speed, turn, swim, bite, eat, roll, x, y = -0.42, z, yaw = 0, h }) => {
    splash(eat, swim, -y)
    const v = abs(speed)
    const move = min(1, v * 1.46 + 0.46 * abs(turn))
    const walk = move * (1 - swim)
    const spin = sin(roll * PI)
    const fold = max(swim, spin)
    const breath = sin(t * 1.39) + 0.17 * sin(t * 2.78)
    const chew = sin(eat * PI)
    stride += dt * (clamp(speed * 8.1, -13, 17) + 3.5 * abs(turn))
    wave += dt * (1.46 + min(6, v * 2.1) + spin * 3)
    const sway = 0.048 * sin(stride) * walk + 0.043 * sin(wave) * swim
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
    Body.position.y = 0.25 + rise / 1.244 + 0.046 * walk + 0.016 * cos(stride * 2) * walk + 0.032 * swim
    Body.rotation.set(TAU * roll + lean + 0.032 * sin(stride) * walk, sway, slope, 'YXZ')
    Chest.rotation.set(0.016 * breath, -sway * 1.4, 0.013 * breath + 0.025 * chew)
    Neck.rotation.set(
      0.035 * sin(t * 0.92),
      -0.066 * turn + 0.024 * sin(t * 0.81),
      0.123 + 0.048 * swim + 0.015 * sin(t * 1.1) + 0.042 * chew + nod
    )
    Skull.rotation.z = 0.005 * breath + 0.43 * bite
    Jaw.rotation.z = -0.012 - 0.28 * bite - 0.006 * breath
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
      const amp = 0.012 + 0.053 * walk + swim * (0.055 + move * 0.127)
      tail[i].rotation.y = amp * (0.58 + 0.9 * f) * sin(wave - i * 0.54) + 0.072 * turn * (1 - 0.5 * f)
      bend += tail[i].rotation.y
      tx -= 0.305 * cos(bend)
      tz += 0.305 * sin(bend)
      const base = floor(tx, tz) + 0.093 * swim
      const incline = clamp((ty - base) / 0.46, -0.46, 0.46)
      tail[i].rotation.z = clamp(incline - pitch, -0.23, 0.23)
      pitch += tail[i].rotation.z
      ty -= 0.305 * sin(pitch)
    }
    // Diagonal stance pairs support the body. In water the feet trail behind.
    for (const { s, front, hip, knee, foot } of limbs) {
      const phase = stride + (front ? 0 : PI) + (s > 0 ? PI : 0)
      const lift = max(0, cos(phase)) * walk
      const swing = sin(phase) * walk
      const u = (front ? 1.28 : -0.2) + 0.2 * swing
      const v = (front ? 0.75 : 0.84) * s
      const gap = floor(u, v) - (rise + slope * (u - 0.16) - lean * v)
      const adjust = clamp((gap - 0.008) / 0.46, -0.21, 0.22) * (1 - fold)
      hip.rotation.set(
        s * (0.096 * walk - 0.3 * lift - 0.21 * fold - adjust),
        s * (0.49 * swing - fold * (front ? 0.7 : 0.85)),
        0,
        'YXZ'
      )
      knee.rotation.set(
        -s * (0.16 * lift + 0.18 * fold),
        s * (0.16 * swing - (front ? 0.69 : 0.22) * fold),
        (front ? 1 : -1) * (0.2 * lift - 0.079 * walk)
      )
      foot.rotation.set(0.1 * s * lift, -s * 0.29 * swing, -0.28 * lift - 0.075 * swing)
    }
  }
}

function greatWhite(bones) {
  const { Body, Chest, Neck, Skull, Jaw, FinL, FinR, GillL, GillR } = bones
  const tail = Array.from({ length: 10 }, (_, i) => bones['Tail' + i])
  let phase = 0
  return (dt, { time: t, speed, turn, bite, eat }) => {
    const activity = min(1, abs(speed) / 5.6)
    phase += dt * (1.23 + 1.15 * abs(speed))
    const bank = -0.22 * turn
    const glide = sin(phase) * 0.048
    const swallow = sin(PI * eat)
    Body.rotation.set(bank + 0.021 * sin(phase), glide, 0.047 * cos(t * 0.82) + swallow * 0.038, 'YXZ')
    Chest.rotation.y = -0.45 * glide - 0.061 * turn
    Neck.rotation.y = -0.033 * turn - 0.38 * glide
    Skull.rotation.z = 0.07 * bite
    Jaw.rotation.z = 0.16 - 0.53 * bite + 0.032 * cos(t * 2.25)
    const flare = 0.006 * (1 + sin(t * 2.25)) + 0.012 * bite
    GillL.position.z = -0.41 - flare
    GillR.position.z = 0.41 + flare
    const fin = 0.042 * sin(phase * 0.5) - 0.042 * swallow
    FinL.rotation.x = -fin - 0.11 * turn
    FinR.rotation.x = fin - 0.11 * turn
    for (let i = 0; i < tail.length; i++) {
      const f = i / (tail.length - 1)
      const bend = (0.011 + f * f * (0.139 + activity * 0.1)) * sin(phase - i * 0.39)
      tail[i].rotation.y = bend + 0.096 * turn * (1 - f * 0.65)
    }
  }
}
