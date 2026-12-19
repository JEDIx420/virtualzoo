// Local coordinates in metres. Positive X runs along the path, -Z into each exhibit.
export const habitats = [
  {
    id: 'crocodile',
    name: 'Saltwater crocodile',
    latin: 'Crocodylus porosus',
    place: 'Mangrove estuary',
    x: 0,
    z: -5.25,
    height: 0.49,
    reach: 2.15,
    pace: 1.1,
    sprint: 3.9,
    wet: true,
    food: ['Fish', 'Chicken', 'Mutton'],
  },
  {
    id: 'tiger',
    name: 'Bengal tiger',
    latin: 'Panthera tigris tigris',
    place: 'Bamboo forest',
    x: 24,
    z: -4,
    height: 0.79,
    reach: 1.15,
    pace: 1.22,
    sprint: 4.7,
    food: ['Chicken', 'Mutton', 'Fish'],
  },
  {
    id: 'lion',
    name: 'African lion',
    latin: 'Panthera leo',
    place: 'Golden savanna',
    x: 48,
    z: -4.25,
    height: 0.86,
    reach: 1.15,
    pace: 1.16,
    sprint: 4.3,
    food: ['Mutton', 'Chicken'],
  },
  {
    id: 'elephant',
    name: 'African elephant',
    latin: 'Loxodonta africana',
    place: 'Acacia plains',
    x: 72,
    z: -6.65,
    height: 1.65,
    reach: 1.0,
    pace: 1.25,
    sprint: 4,
    food: ['Melon', 'Leaves', 'Apples'],
  },
  {
    id: 'hippo',
    name: 'Hippopotamus',
    latin: 'Hippopotamus amphibius',
    place: 'River shallows',
    x: 96,
    z: -5.3,
    height: 1.03,
    reach: 1.85,
    pace: 1.2,
    sprint: 3.1,
    wet: true,
    food: ['Grass', 'Melon', 'Apples'],
  },
  {
    id: 'shark',
    name: 'Great white shark',
    latin: 'Carcharodon carcharias',
    place: 'Open ocean',
    x: 132,
    z: -6.2,
    height: 0,
    reach: 2.3,
    pace: 2.15,
    sprint: 5.6,
    ocean: true,
    food: ['Tuna', 'Mackerel'],
  },
]
export const clamp = (a, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, a))
export const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k))
const { sin, cos, abs, hypot, atan2, PI } = Math
export function nearest(x) {
  let i = 0
  while (i < habitats.length - 1 && x > (habitats[i].x + habitats[i + 1].x) / 2) i++
  return i
}
export function ground(h, x, z) {
  const detail = 0.021 * sin(z * 2 + x) * cos(1.7 * x) + 0.015 * sin(2.9 * z - x * 0.4)
  const fringe = smooth((abs(x) - 7.6) / 4) + smooth((-z - 15) / 5)
  if (h.ocean) return -9 + 0.8 * sin(x * 0.43 + z * 0.12) + 0.35 * cos(z * 0.57) + detail
  const mound = fringe * (1.25 + 0.8 * sin(x * 0.83) * cos(z * 0.55))
  if (!h.wet) return 0.09 + detail + mound + 0.045 * sin(x * 0.8 + z)
  let edge = x + 0.66 * sin(z * 1.2) + 0.46 * cos(x + z * 0.68) + (h.id === 'hippo' ? 0.2 : -1.2)
  const depth = Math.max(
    smooth((edge + 0.25) / 3.2),
    smooth((-z - 5.5 + 1.1 * cos(x * 0.56)) / 3.5),
    smooth((z + 4 + 0.32 * x) / 2.2)
  )
  return 0.18 + detail + fringe * 0.6 + mound - depth * (h.id === 'hippo' ? 1.34 : 0.97)
}
export function bounds(h) {
  return h.ocean
    ? { width: 19, back: -37, front: -3.9 }
    : { width: h.id === 'elephant' ? 6.9 : 7.6, back: -14.6, front: h.id === 'elephant' ? -3.75 : -2.65 }
}
export function newAnimal(h) {
  const a = {
    h,
    time: 0,
    x: h.ocean ? -1.5 : -0.5,
    z: h.z,
    y: 0,
    yaw: h.ocean ? 0.05 : h.id === 'crocodile' ? 0.27 : h.id === 'tiger' ? 0.39 : 0.29,
    turn: 0,
    speed: 0,
    swim: 0,
    bite: 0,
    eat: 0,
    roll: 0,
    action: 0,
    meal: null,
    meals: 0,
    wait: 8,
    waypoint: 0,
    manual: 0,
    depth: 1.75,
  }
  position(a, 0)
  return a
}
function position(a, dt) {
  const { x, z, h, time } = a
  if (h.ocean) {
    a.y = a.depth + 0.29 * sin(time * 0.82)
    a.swim = 1
    return
  }
  const floor = ground(h, x, z)
  const sink = h.id === 'hippo' ? 0.98 : 0.42
  a.swim = h.wet ? smooth((0.03 - floor) / (sink + 0.06)) : 0
  a.y = Math.max(floor, -sink + 0.017 * sin(time * 2))
}
export function toss(a, food) {
  if (a.meal || !a.h.food.includes(food)) return false
  const { x, h, z, meals } = a
  const side = x > 1.4 ? -1 : 1
  const targetX = h.ocean ? side * 8 : h.wet ? 5.55 + (meals % 3) * 0.36 : side * 5.45
  let targetZ = h.ocean ? -9 : h.wet ? -9.6 : -6.8
  if (hypot(x - targetX, z - targetZ) < h.reach + 2) targetZ = z < -8 ? -4 : -12.8
  a.meal = {
    food,
    x: targetX,
    z: targetZ,
    y: h.ocean ? 1.86 : Math.max(0.045, ground(h, targetX, targetZ) + 0.105),
    stage: 'flight',
    age: 0,
    stalk: h.id === 'crocodile' && food !== 'Chicken',
    auto: true,
  }
  a.wait = 0
  return true
}
export function act(a) {
  if (!a.eat) a.action = 0.55
}
export function label(a) {
  const m = a.meal
  if (a.roll > 0) return 'Death roll'
  if (a.eat > 0) return 'Feeding'
  if (m) {
    if (m.stage === 'flight') return 'Keeper feeding'
    if (!m.auto) return m.food + ' · ' + hypot(a.x - m.x, a.z - m.z).toFixed(1) + ' m'
    if (m.stalk && hypot(a.x - m.x, a.z - m.z) > a.h.reach + 1.9) return 'Stalking'
    return a.h.id === 'elephant' || a.h.id === 'hippo' ? 'Approaching' : 'Chasing'
  }
  if (a.bite > 0.2) return a.h.id === 'elephant' ? 'Reaching' : 'Biting'
  if (a.swim > 0.5) return abs(a.speed) > 0.15 ? 'Swimming' : 'Floating'
  if (abs(a.speed) > 0.15) return abs(a.speed) > 2 ? 'Running' : 'Walking'
  return a.h.id === 'crocodile' ? 'Basking' : 'Resting'
}
// Advance with short fixed-size steps. Steering temporarily takes over an automatic hunt.
export function step(a, dt, playing = false, drive = 0, steer = 0, held = false, fast = false) {
  const { h, x, z, yaw, meal: m } = a
  const b = bounds(h)
  a.time += dt
  a.action = Math.max(0, a.action - dt)
  let speed = drive * (fast ? h.sprint : h.pace),
    turn = steer * (h.ocean ? 1 : 1.48),
    mouth = held ? 1 : smooth(a.action / 0.36)
  const steerTo = (tx, tz, rate) => {
    const err = angle(atan2(tz - z, tx - x) - yaw)
    turn = clamp(err * 3.7, -rate, rate)
    return abs(err)
  }
  if (m) {
    m.age += dt
    if (m.stage === 'flight' && m.age >= 1.35) {
      m.stage = 'hunt'
      m.age = 0
    }
    if (abs(steer) + abs(drive) > 0.09 && m.stage !== 'eat') {
      m.auto = false
      a.manual = 6
    }
    if (m.stage === 'hunt') {
      a.manual -= dt
      if (!playing || a.manual <= 0) m.auto = true
      const dist = hypot(m.x - x, m.z - z)
      let err = abs(angle(atan2(m.z - z, m.x - x) - yaw))
      if (m.auto) {
        err = steerTo(m.x, m.z, h.ocean ? 1.7 : 2.2)
        const rate = m.stalk && dist > h.reach + 1.9 ? 1.08 : h.sprint
        speed = err < 0.5 ? clamp((dist - h.reach) * 3, 0.2, rate) : 0
        if (h.ocean) a.depth = damp(a.depth, 1.98, 2, dt)
      }
      const ready = err < 0.39 && dist < h.reach + 0.44
      if (err < 0.45 && dist < h.reach + 1.24) mouth = 1
      if (ready && (m.auto || held || a.action > 0)) {
        m.stage = 'eat'
        m.age = 0
        speed = turn = 0
      }
    }
    if (m.stage === 'eat') {
      const u = clamp(m.age / (h.id === 'elephant' ? 6 : 3))
      a.eat = u
      speed = h.ocean ? h.pace * 0.54 : 0
      turn = 0
      mouth = 1 - smooth((u - 0.04) * 10) + 0.29 * Math.max(0, sin(u * PI * 7)) * smooth((1 - u) * 4)
      if (h.id === 'crocodile' && a.swim > 0.45 && u > 0.1 && u < 0.8) a.roll = smooth((u - 0.1) / 0.7)
      else a.roll = 0
      if (u >= 1) {
        a.eat = 0
        a.meal = null
        a.meals++
        a.wait = 3
        a.waypoint = 0
      }
    }
  } else if (!playing) {
    a.wait -= dt
    if (h.ocean) {
      // An elongated current brings the shark back past the glass on every circuit.
      const route = [
        [10, -6.7],
        [14, -10],
        [12, -15],
        [-9, -14],
        [-14, -10],
        [-11, -6.3],
      ]
      const [tx, tz] = route[a.waypoint % route.length]
      steerTo(tx, tz, 0.79)
      speed = h.pace
      a.depth = damp(a.depth, tz < -10 ? 3 : 1.7, 0.75, dt)
      if (hypot(tx - x, tz - z) < 3.2) a.waypoint++
    } else if (a.wait <= 0) {
      const points = [
        [2.9, h.z - 0.45],
        [1.8, h.z - 2.9],
        [-2.55, h.z - 2.3],
        [-2.6, h.z],
        [-0.4, h.z],
      ]
      const [tx, tz] = points[a.waypoint % points.length]
      const err = steerTo(tx, tz, 1.32)
      speed = err > 0.65 ? 0 : h.pace
      if (hypot(tx - x, tz - z) < 0.48) {
        a.waypoint++
        a.wait = 3 + 2 * (a.waypoint % 3)
        turn = speed = 0
      }
    }
  }
  if (h.ocean && m) speed = Math.max(m.stage === 'flight' ? 1.6 : 0.68, speed)
  if (h.ocean && !m) {
    speed = Math.max(1.12, speed)
    if (
      (x > b.width - 3 && cos(yaw) > 0.15) ||
      (x < 3 - b.width && cos(yaw) < -0.15) ||
      (z > b.front - 2.4 && sin(yaw) > 0.12) ||
      (z < b.back + 2.4 && sin(yaw) < -0.12)
    ) {
      steerTo(0, -13, 1.34)
      speed = 1.55
    }
  }
  a.turn = damp(a.turn, turn, 9, dt)
  a.yaw = angle(a.yaw + a.turn * dt)
  a.speed = damp(a.speed, speed, 8, dt)
  a.x = clamp(x + cos(a.yaw) * a.speed * dt, -b.width, b.width)
  a.z = clamp(z + sin(a.yaw) * a.speed * dt, b.back, b.front)
  a.bite = damp(a.bite, clamp(mouth), mouth > a.bite ? 13 : 21, dt)
  position(a, dt)
}
