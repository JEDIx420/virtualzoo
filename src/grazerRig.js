import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { loadAnimal } from './resources.js'
import { angle, clamp, damp, smooth, ground, newAnimal } from './simulation.js'

const { sin, cos, hypot, PI, atan2, abs, min, max } = Math
const tau = PI * 2
// Walking stride, gallop stride, lag between ipsilateral feet, neck angles
// for feeding, and a comfortable amount of lowering during foraging.
const gait = {
  zebra: [1.51, 4.31, 0.27, -0.24, -0.09, 0.05, -1.33],
  giraffe: [2.87, 5.27, 0.1, -0.51, -0.27, 0.55, 0.14],
  stag: [1.24, 3.56, 0.24, -0.13, -0.045, 0.04, -1.66],
  panda: [0.91, 1.77, 0.23, 0.24, 0.05, -0.04, -0.99],
  kangaroo: [0.69, 3.13, 0, -0.14, -0.07, 0.07, -0.39],
  camel: [1.94, 4.55, 0.07, -0.36, -0.13, 0.23, -1.36],
}
export const herd = {
  zebra: [
    ['Mare', 0.96],
    ['Yearling', 0.76],
  ],
  giraffe: [['Cow', 0.9]],
  stag: [['Younger buck', 0.92]],
  panda: [],
  kangaroo: [
    ['Doe', 0.82],
    ['Young kangaroo', 0.63],
  ],
  camel: [['Cow', 0.93]],
}

function leg(b, h, front, side, pad) {
  const roo = h.id === 'kangaroo'
  const prefix = (front ? 'Fore' : 'Hind') + (side < 0 ? 'L' : 'R')
  const bones = [0, 1, 2, 3].map((i) => b[prefix + i])
  const [hip, knee, hock, foot] = bones.map((j) => j.position.clone().add(b.Torso.position))
  const first = knee.clone().sub(hip),
    second = hock.clone().sub(knee),
    last = foot.clone().sub(hock)
  const [l1, l2, l3] = [first, second, last].map((v) => hypot(v.x, v.y))
  const [r1, r2, r3] = [first, second, last].map((v) => atan2(v.y, v.x))
  const stand = hip.y - foot.y
  const walk = (side < 0 ? 0.5 : 0) + (front ? 0 : gait[h.id][2])
  const gallop = (side < 0 ? (h.id === 'stag' ? 0.052 : 0.123) : 0) + (front ? 0.46 : 0)
  let anchor = null
  function put(i, x, y, z, rotation) {
    const bone = bones[i]
    bone.position.set(x, y - b.Torso.position.y, z)
    bone.rotation.z = rotation
  }
  return (a, cycle, motion, run, stride, bob, lean, air) => {
    const offset = roo ? 0 : walk + (gallop - walk) * run
    const phase = (cycle + offset + 2) % 1
    const duty = roo ? 0.65 - 0.39 * run : 0.63 - 0.32 * run
    const swing = clamp((phase - duty) / (1 - duty))
    const arc = sin(PI * swing) ** 2 * motion
    const lift = a.leap?.kind === 'browse' ? 0 : a.leap?.lift || 0
    const s = a.scale || 1,
      c = cos(a.yaw),
      t = sin(a.yaw)
    let x = foot.x + stride * (duty * 0.5 - phase + smooth(swing)) * motion
    let z = foot.z + side * (a.footing?.width || 0) * motion
    const swingFoot = swing > 0 || lift > 0.05 || air > 0.015 || motion < 0.035
    if (swingFoot || (roo && front)) anchor = null
    else {
      // Plant in the world, including through an arc. Drop a stale plant
      // after a camera cut, a hard pivot or changing between gaits.
      anchor ??= { x: a.x + (x * c - z * t) * s, z: a.z + (x * t + z * c) * s }
      const dx = (anchor.x - a.x) / s,
        dz = (anchor.z - a.z) / s
      const fx = dx * c + dz * t,
        fz = dz * c - dx * t
      if (hypot(fx - x, fz - z) > 0.19 * stand) anchor = null
      else {
        x = fx
        z = fz
      }
    }
    const xx = a.x + (x * c - z * t) * s,
      zz = a.z + (x * t + z * c) * s
    const terrain = clamp((ground(h, xx, zz) - a.y) / s, -0.23, 0.23)
    let y =
      foot.y + terrain + stand * (arc * (0.112 + 0.19 * run) * (a.footing?.lift || 1) + lift * 0.26) + air
    // Macropods advance their hind feet together. The forepaws lower in
    // the slow, tail-braced stride and tuck against the chest during hops.
    if (roo && front) {
      const angle = -lean * 1.15
      for (const [i, v] of [hip, knee, hock, foot].entries()) {
        put(
          i,
          v.x + 0.18 * lean - 0.081 * run + 0.046 * motion * sin(cycle * tau),
          v.y + bob - 0.57 * lean + 0.047 * run,
          v.z,
          angle * 0.37
        )
      }
      pad.load = 0
      return
    }
    if (roo) y = foot.y + terrain + arc * (0.102 + 0.035 * run) + lift * 0.19 + air
    const fold = (front ? 1 : -1) * (0.59 * arc * (1.3 - swing) + 0.56 * lift)
    const third = r3 + fold
    const u = x - l3 * cos(third),
      v = y - l3 * sin(third)
    const sx = hip.x + 0.049 * stand * motion * sin(tau * (phase + 0.15))
    const sy = hip.y + bob
    const bearing = atan2(v - sy, u - sx)
    const d = clamp(hypot(u - sx, v - sy), abs(l1 - l2) + 0.0001, l1 + l2 - 0.0001)
    const flex = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1))
    const upper = bearing + (front ? -flex : flex)
    const x0 = u - d * cos(bearing),
      y0 = v - d * sin(bearing)
    const x1 = x0 + l1 * cos(upper),
      y1 = y0 + l1 * sin(upper)
    put(0, x0, y0, hip.z, angle(upper - r1))
    put(1, x1, y1, (z + hip.z) * 0.5, angle(atan2(v - y1, u - x1) - r2))
    put(2, u, v, z, fold)
    put(3, x, y, z, -0.71 * arc * (1 - swing) - 0.32 * lift)
    pad.x = xx / s
    pad.z = zz / s
    pad.load = (1 - smooth(arc * 2.4)) * (1 - lift) * (1 - smooth(air * 18))
  }
}

export function rigGrazer(root, h) {
  const b = {}
  root.traverse((j) => {
    if (j.name) b[j.name] = j
    if (j.isSkinnedMesh) {
      j.frustumCulled = false
      j.castShadow = j.receiveShadow = true
      j.material.metalness = 0
      j.material.roughness = 0.91
    }
  })
  const [walkStride, runStride, , neck, mid, head, down] = gait[h.id]
  const roo = h.id === 'kangaroo',
    long = h.id === 'giraffe'
  const torsoY = b.Torso.position.y
  const contacts = Array.from({ length: 4 }, () => ({ x: 0, z: 0, load: 0 }))
  const legs = contacts.map((p, i) => leg(b, h, i < 2, i % 2 ? 1 : -1, p))
  let cycle = 0,
    motion = 0,
    run = 0
  function update(dt, a) {
    const t = a.time,
      s = a.scale || 1
    const speed = abs(a.speed) / s
    const stepping = max(speed, 0.49 * abs(a.turn))
    const food = a.offer || 0
    const graze = (a.forage || 0) * (1 - food)
    const chew = max(a.chew || 0, 0.69 * graze)
    const jump = a.leap
    motion = damp(motion, smooth(stepping / 0.68), 10, dt)
    run = damp(run, smooth((speed - h.pace * 1.14) / (h.pace * 1.33)), 6, dt)
    const stride = (walkStride + (runStride - walkStride) * run) / (a.footing?.cadence || 1)
    cycle = (cycle + dt * max(0.58 * motion, stepping / stride) * (a.speed < 0 ? -1 : 1) + 1) % 1
    const wave = tau * cycle
    const beat = sin(wave),
      weight = sin(2 * wave - 0.46)
    const air = roo ? run * motion * 0.39 * max(0, sin(PI * clamp((cycle - 0.23) / 0.77))) ** 1.4 : 0
    const lean = roo ? max(graze, 0.75 * motion * (1 - run) * (0.76 + 0.24 * beat)) : 0
    const compression = (jump?.load || 0) + (jump?.impact || 0)
    const bob =
      air +
      (motion * ((0.014 + 0.016 * run) * weight + 0.037 * run * beat) -
        0.008 * motion -
        0.073 * compression -
        (h.id === 'stag' ? 0.119 : 0.028) * graze) *
        min(1.45, torsoY) -
      lean * 0.18
    b.Torso.position.y = torsoY + bob
    const whorls = sin(0.7 * t + 0.4 * sin(0.67 * t))
    b.Chest.rotation.x = b.Hip.rotation.x = -(a.footing?.bank || 0)
    b.Hip.rotation.y = motion * 0.043 * beat
    b.Hip.rotation.z = -0.032 * motion * run * weight + (jump?.pitch || 0) * 0.071
    b.Chest.rotation.z =
      motion * 0.035 * run * weight + 0.006 * sin(t * 2.47) + 0.091 * (jump?.pitch || 0) - lean * 0.67
    b.Chest.rotation.y = -0.034 * motion * beat
    b.Tail.rotation.z = roo
      ? -0.21 * lean - 0.27 * run - 0.09 * beat * run
      : -0.19 * run - 0.041 * sin(3.23 * t)
    b.Tail.rotation.x = (roo ? 0.049 : 0.17) * sin(2.39 * t + sin(2.68 * t)) + 0.115 * motion * beat
    b.Tail.rotation.y = roo ? 0.06 * whorls : 0.17 * whorls + 0.33 * max(0, sin(1.24 * t)) ** 8 * sin(7 * t)
    const nod = motion * (0.028 * weight + 0.093 * run * sin(wave - 0.81))
    const stretch = jump?.kind === 'browse' ? jump.lift : 0
    b.Neck.rotation.z = neck * food + down * graze + nod + 0.017 * sin(t * 1.9) - 0.21 * run + 0.19 * stretch
    b.Mid.rotation.z = mid * food + down * 0.29 * graze + 0.33 * nod + 0.09 * stretch
    b.Head.rotation.z =
      head * food + 0.31 * graze * (long ? -0.71 : 1) - nod * 0.67 + 0.13 * run + 0.042 * chew * sin(t * 9.72)
    b.Neck.rotation.y = -0.31 * a.gaze + 0.037 * whorls * (1 - food)
    b.Head.rotation.y = -0.43 * a.gaze + (1 - food) * (0.13 * sin(1.28 * t) + 0.14 * whorls)
    b.Jaw.rotation.z = -0.21 * a.bite - chew * (0.095 + 0.076 * sin(t * 11.8))
    b.Jaw.rotation.y = chew * 0.051 * sin(t * 11.8 + 0.8)
    for (const solve of legs) solve(a, cycle, motion, run, Math.sign(a.speed) * stride, bob, lean, air)
  }
  return { root, update, contacts, feedPoint: b.Muzzle }
}

export async function createGrazer(h) {
  const { scene } = await loadAnimal(h.id)
  const lead = rigGrazer(scene, h)
  const root = new T.Group()
  root.position.x = h.x
  const members = herd[h.id].map(([name, scale], index) => {
    const rig = rigGrazer(clone(scene), h)
    rig.root.scale.setScalar(scale)
    root.add(rig.root)
    const x = index ? 5.4 : -4.4,
      z = h.z - (index ? 4.81 : 7.4)
    return {
      ...newAnimal(h),
      name,
      scale,
      index,
      rig,
      x,
      z,
      y: ground(h, x, z),
      yaw: index ? 2.26 : 0.66,
      time: Math.random() * 20,
      wait: 2 + Math.random() * 7,
    }
  })
  lead.group = {
    root,
    members,
    update(dt, a, visible = true) {
      if (!visible) return
      for (const b of members) {
        b.rig.root.position.set(b.x, b.y + (b.leap?.height || 0), b.z)
        b.rig.root.rotation.y = -b.yaw
        b.rig.update(dt, b)
      }
    },
  }
  return lead
}
