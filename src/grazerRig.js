import { kangarooTail } from './kangarooTail.js'
import * as T from 'three'
import { coatAndEars } from './grazerCoat.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { grazerStride } from './grazerStride.js'
import { loadAnimal } from './resources.js'
import { clamp, damp, ground, newAnimal } from './simulation.js'

const { sin, cos, PI, min, max } = Math
const tau = PI * 2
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

// Angles relative to the articulated neck, mid-neck and skull. The
// feeding rail and low browse poses are independent of speed and camera.
const reach = {
  zebra: [-0.24, -0.09, 0.05, -1.39, -0.28, 0.62],
  giraffe: [-0.51, -0.27, 0.55, 0.135, 0.072, -0.13],
  stag: [-0.13, -0.045, 0.04, -1.944, -0.43, 0.829],
  panda: [0.24, 0.05, -0.04, -0.794, -0.18, 0.426],
  kangaroo: [-0.14, -0.07, 0.07, -0.185, -0.072, 0.136],
  camel: [-0.36, -0.13, 0.23, -1.68, -0.39, 0.524],
}

function spine(b, h) {
  const [neck, mid, head, down, curve, look] = reach[h.id]
  const roo = h.id === 'kangaroo',
    long = h.id === 'giraffe',
    panda = h.id === 'panda',
    zebra = h.id === 'zebra',
    camel = h.id === 'camel'
  const balanceTail = roo && kangarooTail(b, h)
  const chest = b.Chest.position.clone(),
    hip = b.Hip.position.clone()
  const torsoY = b.Torso.position.y
  const size = min(1.6, torsoY)
  const stride = grazerStride(b, h)
  const [fl, fr, hl, hr] = stride.contacts
  let bank = 0,
    slope = 0,
    front = 0,
    rear = 0,
    swivel = 0,
    drive = 0,
    browse = 0
  function update(dt, a) {
    const t = a.time
    const food = a.offer || 0
    const j = a.leap
    const target = (a.forage || 0) * (1 - food)
    const g = stride.advance(a, dt, target)
    browse = g.reset ? target : damp(browse, target, food ? 11 : 8, dt)
    const graze = browse * (1 - g.lift)
    const chew = max(a.chew || 0, 0.69 * graze) * (1 - (a.browseGrip || 0))
    const { phase, run, trot, motion, brace, lift } = g
    const wave = tau * phase,
      body = motion * (1 - lift)
    const gallop = panda || h.id === 'camel' ? 0 : run
    const load = (j?.load || 0) + (j?.impact || 0)
    const breathe = sin(t * 2.08 + 0.56 * sin(t * 0.73))
    const sway = sin(t * 0.68 + 0.57 * sin(t * 1.12))
    const shift = (a, b, rate) => (g.reset ? b : damp(a, b, rate, dt))
    const cross = a.footing?.bank || 0
    bank = shift(bank, clamp(a.speed * a.turn * 0.023, -0.166, 0.166) + cross, 7.3)
    const grade = (x) => ground(h, a.x + x * g.c * g.s, a.z + x * g.t * g.s)
    slope = shift(
      slope,
      clamp((grade(chest.x) - grade(hip.x)) / g.s / (chest.x - hip.x), -0.27, 0.27) * (1 - food),
      9
    )
    const swaySize = panda ? 0.057 : h.id === 'camel' ? 0.042 : 0.027
    front = shift(front, (fr.weight - fl.weight) * body * swaySize, 15)
    rear = shift(rear, (hr.weight - hl.weight) * body * swaySize, 15)
    drive = shift(drive, clamp((a.acceleration || 0) * 0.01, -0.055, 0.045), 5.8)
    swivel = shift(swivel, clamp(a.turn * 0.12, -0.17, 0.17), 6)
    const balance = drive + 0.14 * (j?.pitch || 0)
    const hipBob = -cos(wave - (zebra ? 1.13 : 0.99)),
      chestBob = -cos(wave - (zebra ? 3.2 : 3.39))
    const flex = sin(wave * 2 - 1.36)
    const step = body * ((0.012 + 0.012 * trot) * flex * (1 - gallop) - 0.029 - 0.024 * trot - 0.022 * run)
    const air = g.air
    const compress = roo ? g.compression : 0
    const settle = graze * (h.id === 'stag' ? 0.151 : panda ? 0.089 : h.id === 'camel' ? 0.081 : 0.025)
    b.Torso.position.y =
      torsoY + size * (step + 0.0045 * breathe - 0.084 * load) - settle + air - 0.084 * brace - compress
    b.Torso.position.z = (front + rear) * size * 0.39
    b.Hip.position.copy(hip)
    b.Chest.position.copy(chest)
    const push = roo ? 0 : body * gallop
    const pitch = slope + balance
    b.Hip.position.y += hip.x * pitch + 0.061 * push * size * hipBob
    b.Chest.position.y += chest.x * pitch + 0.058 * push * size * chestBob
    b.Hip.position.z += size * rear * 0.51
    b.Chest.position.z += size * front * 0.51
    b.Hip.rotation.set(
      bank + rear,
      swivel * 0.28 + clamp((hr.reach - hl.reach) * 0.16, -0.125, 0.125),
      pitch + 0.033 * push * flex
    )
    b.Chest.rotation.set(
      bank + front,
      -swivel * 0.42 + clamp((fr.reach - fl.reach) * 0.165, -0.13, 0.13),
      pitch - 0.041 * push * flex + 0.005 * breathe
    )
    // A stride travels from pelvis to withers, then along the neck.
    // These offsets move the limb anchors *before* solving the chains.
    let liftNeck = 0,
      recoil = 0,
      scan = 0
    if (panda) {
      const rocking = body * (1 - 0.55 * run) * sin(wave - 0.52)
      const roll = body * (0.5 + 0.5 * run) * sin(2 * wave - 1.54)
      b.Hip.position.z += 0.018 * rocking
      b.Chest.position.z -= 0.011 * rocking
      b.Hip.rotation.x += 0.047 * rocking
      b.Chest.rotation.x -= 0.051 * rocking
      b.Hip.position.y += 0.014 * roll
      b.Chest.position.y += body * 0.013 * sin(2 * wave - 0.34)
      b.Torso.position.y += body * 0.012 * sin(2 * wave - 1.02)
      const nose = sin(4.71 * t + 0.82 * sin(t * 1.95))
      liftNeck = (-0.226 * body + 0.044 * roll + 0.027 * nose) * (1 - graze) * (1 - food)
      recoil = 0.055 * body * (1 - food) - 0.012 * nose
      scan = (0.075 * rocking + 0.026 * sin(t * 3.6)) * (1 - food)
    } else if (camel) {
      const roll = body * sin(wave - 0.33)
      const crest = body * cos(wave * 2 - 0.82)
      b.Chest.position.z += 0.044 * roll
      b.Hip.position.z += 0.038 * body * sin(wave + 0.22)
      b.Chest.rotation.x += 0.045 * roll
      b.Hip.rotation.x += 0.054 * body * sin(wave + 0.17)
      b.Chest.position.y += 0.019 * crest
      b.Hip.position.y += 0.018 * body * cos(wave * 2 + 0.31)
      b.Torso.position.y += 0.012 * body * cos(wave * 2 + 0.7)
      // The long neck leads the turn, then takes up the side-to-side pace.
      liftNeck = (0.056 * body * sin(wave * 2 - 0.38) - 0.027 * crest) * (1 - graze)
      recoil = -0.057 * body * sin(wave * 2 - 1.47) * (1 - graze)
      scan = 0.072 * body * sin(wave - 1.08)
    } else if (zebra) {
      const collect = body * run * cos(wave - 1.48)
      const pushOff = body * run * sin(wave - 0.5)
      const trotLift = body * (1 - run) * trot
      b.Hip.rotation.z += 0.086 * collect
      b.Chest.rotation.z -= 0.041 * collect
      b.Hip.position.x += 0.034 * collect
      b.Chest.position.x -= 0.019 * collect
      b.Torso.position.y +=
        body * run * (0.009 - 0.034 * cos(wave - 2.35)) - 0.014 * trotLift * cos(wave * 2 - 1.1)
      b.Chest.position.y += 0.018 * pushOff
      b.Hip.position.y -= 0.012 * pushOff
      liftNeck =
        (body * (1 - trot) * 0.055 * sin(wave * 2 - 0.72) + 0.084 * body * run * sin(wave - 1.91)) *
        (1 - graze)
      recoil = -0.052 * body * run * sin(wave - 2.24)
    }
    if (roo) {
      // Pitch about the pelvis. Moving just the arms leaves the short
      // forelimbs reaching for the ground from a standing shoulder.
      const hop = max(lift, run * motion)
      const gather = cos(wave - 0.84)
      const lean = brace * (1.266 + 0.045 * sin(wave - 0.6)) + (0.61 + 0.101 * gather) * hop
      b.Hip.position.y += 0.018 * g.tailLoad
      const x = chest.x - hip.x,
        y = chest.y - hip.y
      b.Chest.position.x = hip.x + x * cos(lean) + y * sin(lean)
      b.Chest.position.y = b.Hip.position.y - x * sin(lean) + y * cos(lean)
      b.Chest.rotation.z = pitch - lean
      b.Hip.rotation.z = pitch * 0.38 - 0.24 * lean
      liftNeck = 0.54 * lean * (1 - graze)
      liftNeck += hop * (0.095 + 0.046 * cos(wave + 0.26))
      recoil = hop * (0.221 + 0.048 * gather)
      balanceTail(a, g, hop)
    } else b.Tail.rotation.z = -0.32 * run - 0.071 * body * sin(wave - 0.25) - 0.048 * sin(3.23 * t)
    b.Tail.rotation.x = (roo ? 0.032 : 0.144) * sin(2.19 * t + sin(2 * t)) + 0.086 * body * sin(wave)
    b.Tail.rotation.y =
      (roo ? 0.06 : 0.174) * sway + swivel + (roo ? 0 : 0.325 * max(0, sin(0.78 * t)) ** 8 * sin(6 * t))

    // Stabilise the head relative to the horizon as the weight moves
    // between girdles. Let the lag travel up the long neck on each stride.
    const nod =
      body * ((0.024 + 0.011 * trot) * flex * (1 - run) + (long ? 0.085 : 0.051) * run * sin(wave - 0.74))
    const stretch = j?.kind === 'browse' ? j.lift : 0
    const chewing = sin(t * 10.28 + 0.49 * sin(2.61 * t))
    const relaxed = (1 - food) * (1 - 0.86 * graze)
    const gaze = a.gaze * (1 - food)
    b.Neck.rotation.z =
      neck * food +
      down * graze +
      nod +
      0.014 * breathe -
      (roo ? 0.014 : 0.153) * run +
      0.19 * stretch +
      liftNeck -
      0.39 * pitch
    b.Mid.rotation.z = mid * food + curve * graze + 0.34 * nod + 0.091 * stretch
    b.Head.rotation.z =
      head * food + look * graze + recoil - 0.79 * nod + 0.116 * run + 0.019 * chew * chewing - 0.51 * pitch
    b.Neck.rotation.y = -0.31 * gaze + 0.041 * sway * relaxed
    b.Head.rotation.y = scan - 0.46 * gaze + relaxed * (0.092 * sin(1.18 * t) + 0.121 * sway)
    b.Head.rotation.x = -0.68 * bank + 0.034 * relaxed * sin(0.83 * t)
    b.Jaw.rotation.z = -0.21 * a.bite - chew * (0.089 + 0.072 * chewing)
    b.Jaw.rotation.y = chew * 0.043 * sin(t * 10.28 + 0.81 + 0.49 * sin(2.61 * t))
    if (long) b.Jaw.rotation.z -= 0.148 * (a.browseGrip || 0)
    g.bank = bank
    stride.solve(g)
  }
  return { update, contacts: stride.contacts }
}

export function rigGrazer(root, h, member = -1) {
  let skin
  const b = {}
  root.traverse((j) => {
    if (j.name) b[j.name] = j
    if (j.isSkinnedMesh) {
      j.frustumCulled = false
      j.castShadow = j.receiveShadow = true
      skin = j
    }
  })
  const detail = coatAndEars(skin, b, h.id, member)
  const motion = spine(b, h)
  return {
    root,
    contacts: motion.contacts,
    update(dt, a) {
      motion.update(dt, a)
      detail(dt, a)
    },
    feedPoint: b.Muzzle,
  }
}

export async function createGrazer(h) {
  const { scene } = await loadAnimal(h.id)
  const root = new T.Group()
  root.position.x = h.x
  const members = herd[h.id].map(([name, scale], index) => {
    const rig = rigGrazer(clone(scene), h, index)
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
  const lead = rigGrazer(scene, h)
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
