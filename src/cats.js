import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clamp, damp, smooth, ground } from './simulation.js'

const { sin, cos, PI, atan2, hypot } = Math
const tau = 2 * PI
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

// Each paw follows a constant-speed contact phase and a smooth airborne return.
// The upper limb, knee and hock follow the paw, with opposite elbow and stifle flex.
function legRig(bones, fore, side) {
  const label = (fore ? 'Fore' : 'Hind') + (side < 0 ? 'L' : 'R')
  const joints = [0, 1, 2, 3].map((i) => bones[label + i])
  const rest = joints.map((j) => j.position.clone())
  const paw = rest[3]
  const angles = rest.slice(1).map((p, i) => atan2(p.x - rest[i].x, rest[i].y - p.y))
  const dx = fore ? 0.535 : -0.49

  return function moveLeg(a, phase, rate, motion, run, bob, crouch, spineBob) {
    const { speed, turn, h } = a
    const stance = 0.6 - 0.25 * run
    const u = (phase + (side < 0 ? 0.5 : 0) + (fore ? 0 : 0.19 + 0.29 * run)) % 1
    const lifting = clamp((u - stance) / (1 - stance))
    const swing = sin(PI * lifting) ** 2
    const timeOffset = (u < stance ? stance / 2 - u : (smooth(lifting) - 0.5) * stance) / rate
    const x = clamp((speed - turn * paw.z) * timeOffset, -0.47, 0.47) + (dx - paw.x) * motion
    const z = clamp(turn * paw.x * timeOffset, -0.085, 0.085)
    let y = (0.105 + 0.09 * run) * swing * motion
    if (h) {
      const c = cos(a.yaw),
        s = sin(a.yaw)
      const px = a.x + (paw.x + x) * c - (paw.z + z) * s
      const pz = a.z + (paw.x + x) * s + (paw.z + z) * c
      y += clamp(ground(h, px, pz) - a.y, -0.09, 0.09)
    }

    const bend = (fore ? -1 : 1) * (swing * motion * 0.052 + crouch * 0.082)
    const reach = 0.22 + 0.14 * run
    const [upper, knee, hock, foot] = joints
    upper.position.set(rest[0].x + x * reach, rest[0].y + bob, rest[0].z)
    knee.position.set(rest[1].x + x * 0.51 + bend, rest[1].y + bob * 0.64 + y * 0.43, rest[1].z + z * 0.46)
    hock.position.set(
      rest[2].x + x * 0.83 + 0.15 * bend,
      rest[2].y + bob * 0.16 + y * 0.78,
      rest[2].z + z * 0.83
    )
    foot.position.set(paw.x + x, paw.y + y, paw.z + z)
    for (const joint of joints) joint.position.y -= spineBob
    foot.rotation.z = -0.27 * sin(lifting * tau) * motion
    for (let i = 0; i < 3; i++) {
      const p = joints[i].position,
        q = joints[i + 1].position
      joints[i].rotation.z = atan2(q.x - p.x, p.y - q.y) - angles[i]
    }
  }
}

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

export async function createCat(id) {
  const { scene: root } = await loader.loadAsync('./animals/' + id + '.glb')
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
  const frontLegs = [-1, 1].map((side) => legRig(bones, true, side))
  const hindLegs = [-1, 1].map((side) => legRig(bones, false, side))
  const chestRest = Chest.position.clone(),
    hipRest = Hip.position.clone()
  const neckRest = Neck.position.clone(),
    spineY = Spine.position.y
  const tail = Array.from({ length: 7 }, (_, i) => bones['Tail' + i])
  const mouth = new T.Object3D()
  mouth.position.set(0.133, -0.035, -0.003)
  Jaw.add(mouth)

  let phase = 0,
    motion = 0
  function update(dt, a) {
    const { time: t, turn, speed, bite, eat } = a
    const pace = hypot(speed, 0.56 * turn)
    const run = smooth((pace - 1.4) / 2.6)
    const rate = Math.max(0.6, pace / (1.08 + run * 1.14))
    motion = damp(motion, smooth(pace / 0.52), 18, dt)
    phase = (phase + dt * rate * motion) % 1
    const step = phase * tau
    const chew = smooth(eat * 7) * smooth((1 - eat) * 5)
    const hunt = smooth(eat * 10) * smooth((1 - eat) * 4)
    const crouch = 0.18 * hunt + 0.029 * motion
    const bounce = (0.023 + run * 0.034) * motion
    const breathing = 0.008 * sin(t * (id === 'tiger' ? 2.44 : 2.08))
    const front = breathing - crouch - bounce * cos(2 * step - 0.68)
    const back = -0.17 * crouch + bounce * cos(2 * step + 0.61)
    const look = 0.24 * sin(0.77 * t) + 0.065 * sin(1.96 * t)
    const sway = 0.024 * motion * sin(step)

    // Keep the spine's vertical translation out of the independent leg targets.
    const spineBob = (front + back) * 0.4
    Spine.position.y = spineY + spineBob
    Chest.position.set(chestRest.x, chestRest.y + front - spineBob, sway)
    Hip.position.set(hipRest.x, hipRest.y + back - spineBob, -sway)
    Chest.rotation.y = -0.06 * turn - sway
    Hip.rotation.y = 0.05 * turn + sway
    for (const leg of frontLegs) leg(a, phase, rate, motion, run, front, hunt, spineBob)
    for (const leg of hindLegs) leg(a, phase, rate, motion, run, back, 0.16 * hunt, spineBob)

    // Head and jaw articulate independently. Reach down, hold, chew, then rise.
    Neck.position.x = neckRest.x + 0.29 * hunt
    Neck.position.y = neckRest.y - 0.069 * hunt
    Neck.rotation.z = -0.79 * hunt - 0.09 * run + breathing + 0.022 * motion * sin(2 * step)
    Neck.rotation.y = -0.09 * turn
    Head.rotation.y = -0.081 + look * (1 - motion) * (1 - hunt) - 0.052 * turn
    Head.rotation.z = -0.22 * hunt + 0.029 * sin(t * 1.71) + 0.106 * bite + 0.045 * chew * sin(t * 12)
    Head.rotation.x = 0.036 * sin(0.95 * t) + 0.032 * turn
    Jaw.rotation.z = -0.55 * bite - 0.13 * chew * (0.5 + 0.5 * sin(t * 13))

    revealTeeth(-Jaw.rotation.z)

    // A travelling wave, delayed from hip to tip, lets the tail follow a turn.
    for (let i = 0; i < tail.length; i++) {
      const wave = t * 1.51 - i * 0.51
      const segment = tail[i]
      segment.rotation.x = 0.11 * sin(wave) + 0.049 * motion * sin(step - i * 0.51)
      segment.rotation.y = 0.094 * cos(wave) + 0.053 * turn
      segment.rotation.z = (id === 'tiger' ? -0.048 : 0) - 0.12 * run - 0.025 * motion - 0.019 * sin(wave)
    }
  }
  update(0, { time: 0, speed: 0, turn: 0, bite: 0, eat: 0 })
  return { root, update, feedPoint: mouth }
}
