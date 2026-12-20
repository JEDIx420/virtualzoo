import { offer, stepGrazers } from './grazing.js'
import { steerClear, limitTravel } from './social.js'
import { footingPace } from './footing.js'
import { advanceDive, crocWaterline } from './dive.js'
import { leapSpeed, updateLeap } from './leap.js'
import { finishMeal, remaining } from './feeding.js'
import { destination, arrive, foraging } from './activity.js'
import { initSnake, stepSnake, feedSnake, snakeLabel } from './snakes.js'
import { cruise, sharkMotion, swimArc } from './swim.js'
import { placeAnimal, onLedge } from './life.js'
import { release, pursue, keepClear } from './hunt.js'
import config from '../zoo.config.js'
import { buildZoo } from './exhibits.js'
export { extent } from './exhibits.js'

export const { title, cover, habitats, trail, nearest } = buildZoo(config)
export const clamp = (a, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, a))
export const smooth = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t))
export const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a))
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-dt * k))
const { sin, cos, abs, hypot, atan2, PI } = Math
// Footprints of the planted islands include clearance for the animal's shoulders.
export const grove = { x: -8.6, z: -15.4, r: 3.9 }
export function pondRadius(x, z) {
  return hypot((x + 10 + 0.25 * sin(z * 1.5)) / 3.95, (z + 10 + 0.23 * cos(x * 1.7)) / 3.15)
}
export function ground(h, x, z) {
  // Keep the slithering shelf level. Beyond it, carve a shallow cove
  // with two submerged sandbars and a meandering waterline.
  if (h.id === 'anaconda') {
    const u = x + 0.6 + 0.28 * sin(z * 1.9)
    const v = z + 13.93 + 0.57 * sin(x * 1.23) + 0.21 * cos(x * 2.68)
    const bowl = smooth((1.04 - hypot(u / 8.55, v / 5.16)) * 2.29)
    return -bowl * (0.83 + 0.18 * sin(1.34 * x + z) + 0.14 * cos(z * 1.41)) * smooth((-z - 9.31) * 1.4)
  }
  if (h.snake || h.aviary) return 0
  // A smaller animal poses in its rig's native units. Convert probes to
  // enclosure metres, then return terrain height in the same rig units.
  if (h.rigScale) return ground(h.terrain, x * h.rigScale, z * h.rigScale) / h.rigScale
  const detail = 0.021 * sin(z * 2 + x) * cos(1.7 * x) + 0.015 * sin(2.9 * z - x * 0.4)
  if (h.ocean) return -9.7 + 0.59 * sin(x * 0.43 + z * 0.12) + 0.35 * cos(z * 0.57) + detail
  const edge = Math.max(
    smooth((abs(x) / (h.grazer ? 1.5 : 1) - 16) / 7),
    smooth((-z * (h.grazer ? 44 / 60 : 1) - 30) / 10)
  )
  const slope = smooth((-z - 6) / 14)
  const mound = edge * (2.3 + 1.15 * sin(0.56 * x + 0.32 * z) + 0.66 * cos(z * 0.71))
  if (!h.wet) {
    const dunes = 0.36 * sin(0.38 * x + z * 0.17) + 0.52 * cos(0.22 * z - 0.13 * x)
    const base = 0.12 + detail * 0.76 + mound + slope * (dunes + 0.51) + 0.049 * sin(0.64 * x + z * 0.71)
    if (h.grazer) {
      const r = pondRadius(x, z)
      return base + (0.24 + detail - 0.71 * smooth((1.14 - r) * 2.8) - base) * smooth((1.4 - r) * 3.4)
    }
    // A broad stone shelf. The visible rock, planted paws, and prey use
    // the same surface. Flatten the crown so a resting cat can fold its legs.
    if (h.id === 'lion' || h.id === 'tiger') {
      const r = hypot((x + 2.75) / 3.55, (z + 6.2) / 2.5)
      return base + (0.48 + detail * 0.27 - base) * smooth((1 - r) * 1.89)
    }
    return base
  }
  const curve = x + 0.56 * sin(z * 0.96) + 0.3 * cos(x * 0.48 + z * 0.62) + (h.id === 'hippo' ? -0.27 : -1.02)
  const shoreline = smooth((curve + 0.25) / 3.46)
  const basin = Math.max(
    shoreline,
    smooth((-z - 6.1 + 1.25 * cos(x * 0.56)) / 3.6),
    smooth((z + 3.95 + 0.27 * x) / 2.5)
  )
  const farBank = Math.max(
    smooth((-z - 23 - 3.7 * sin(0.31 * x)) / 7),
    smooth((abs(x) - 12.4 + sin(0.4 * z)) / 4.3)
  )
  const island = smooth(1.65 - Math.hypot((x - grove.x) / 5.3, (z - grove.z) / 3.6))
  const weir = h.id === 'hippo' ? -3.6 : 5.8
  const pool = smooth(2 - Math.hypot((x - weir) / 4.5, (z + 27) / 5.1))
  const depth = basin * (1 - Math.max(farBank * (1 - pool), island))
  // Retain the old wading shelf and its gentle slope. A deeper channel
  // behind it gives full-size adults room to slip beneath the waterline.
  const channel = smooth(Math.max((x - 2.75) / 3.6, (-z - 7.8) / 4.3)) * smooth((depth - 0.72) / 0.28)
  return (
    0.18 +
    detail +
    mound -
    depth * (h.id === 'hippo' ? 1.48 : 1.02) -
    channel * (h.id === 'hippo' ? 0.79 : 0.46) +
    slope * (1 - depth) * (0.33 + 0.19 * cos(x * 0.42))
  )
}
export function bounds(h) {
  if (h.grazer) return { width: 24, back: -39, front: -Math.max(1.58, h.reach + 0.48) }
  if (h.rigScale) return h.rigBounds
  if (h.ocean) return { width: 28, back: -54, front: -4.1 }
  if (h.id === 'elephant') return { width: 15.5, back: -27.5, front: -4 }
  return { width: 16, back: -27.5, front: h.id === 'crocodile' ? -3.5 : -3 }
}
// Local areas of interest and typical pause weights for each species.
const sites = {
  crocodile: [
    [3.1, -5.4, 1],
    [7.5, -8.5, 0],
    [9.2, -13.5, 1],
    [4.3, -16, 0],
    [-0.5, -13.4, 2],
    [-4.75, -7.5, 0],
    [-2.5, -5.35, 5],
    [0.2, -5.2, 6],
  ],
  alligator: [
    [3.88, -6.03, 3.8],
    [8.36, -9.4, 1.6],
    [7.01, -13.16, 0],
    [3.26, -15.3, 2.5],
    [-0.75, -11.54, 0],
    [-2.79, -8.65, 3.7],
    [-2.5, -5.35, 4.4],
    [0.55, -5.62, 0],
  ],
  mugger: [
    [2.3, -5.57, 0],
    [6.84, -8.84, 1],
    [7.11, -13.61, 1],
    [2.12, -15.2, 0],
    [-2.4, -12.26, 0],
    [-5.55, -6.07, 4],
    [-2.5, -5.35, 6.2],
    [0.21, -5.61, 3],
  ],
  gharial: [
    [7.3, -6.1, 0],
    [10.24, -8.43, 0],
    [10.92, -14.71, 2],
    [5.17, -17.04, 0],
    [-0.19, -13.66, 1],
    [-1.48, -9.11, 3],
    [-2.5, -5.35, 7],
    [1.65, -6.21, 0],
  ],
  tiger: [
    [3, -3.95, 0],
    [6.3, -6.3, 1],
    [7, -10, 0],
    [3.5, -13.2, 0],
    [-4, -11.2, 1],
    [-7, -7.2, 2],
    [-2.75, -6.2, 7],
    [-0.3, -4.1, 4],
  ],
  lion: [
    [3.4, -4.2, 2],
    [6.4, -6.9, 0],
    [5.4, -11, 0],
    [-1, -13.6, 3],
    [-6.5, -9.2, 0],
    [-2.75, -6.2, 9],
    [0, -4.3, 5],
  ],
  grizzly: [
    [2.5, -5, 0],
    [5.8, -6.9, 2],
    [8.2, -11.6, 0],
    [3.7, -15.7, 3],
    [-4.8, -14.3, 0],
    [-7.3, -8.4, 2],
    [-4.2, -5.8, 0],
    [-0.6, -4.9, 5],
  ],
  brownBear: [
    [3.4, -6.1, 2],
    [7.6, -9.1, 0],
    [5.8, -13.4, 0],
    [1.2, -15.7, 1],
    [-5.2, -12.4, 2],
    [-6.1, -8.2, 0],
    [-3.6, -5.8, 4],
    [0.2, -5.4, 0],
  ],
  blackBear: [
    [2.6, -4.9, 3],
    [6, -6.4, 0],
    [7.2, -10.2, 2],
    [3.1, -13.5, 0],
    [-1.3, -12.2, 1],
    [-6.2, -11.7, 0],
    [-7.2, -7.2, 3],
    [-2.1, -4.7, 5],
  ],
  elephant: [
    [4, -6.1, 6],
    [8.2, -9.1, 0],
    [8.3, -14, 0],
    [3, -17, 2],
    [-5.4, -15.3, 0],
    [-8.8, -10, 1],
    [-6.4, -6.8, 0],
    [-0.75, -6.4, 7],
  ],
  hippo: [
    [4.3, -5.4, 1],
    [7.4, -8, 0],
    [5.8, -14, 2],
    [0.9, -17, 0],
    [-4, -13, 1],
    [-6, -7.7, 0],
    [-4.1, -5, 1],
    [-1, -5.2, 6],
  ],
}
export function newAnimal(h) {
  const a = {
    h,
    time: 0,
    distance: 0,
    acceleration: 0,
    gaze: 0,
    pitch: 0,
    drift: 0,
    rest: 0,
    x: h.reef ? -2.3 : h.ocean ? -1.5 : -0.5,
    z: h.z,
    y: 0,
    yaw: h.reef ? 0.23 : h.ocean ? 0.05 : h.id === 'crocodile' ? 0.27 : h.id === 'tiger' ? 0.39 : 0.29,
    turn: 0,
    speed: 0,
    swim: 0,
    bite: 0,
    eat: 0,
    roll: 0,
    action: 0,
    meal: null,
    meals: 0,
    wait: h.id === 'elephant' ? 5 : 4,
    waypoint: 0,
    manual: 0,
    depth: 1.75,
  }
  if (h.snake) initSnake(a)
  else position(a, 0)
  return a
}
export function startLife(h, random = Math.random) {
  const a = newAnimal(h)
  if (h.snake) return initSnake(a, random)
  if (h.aviary) return a
  if (h.grazer) {
    a.x = (random() - 0.5) * 5
    a.yaw = a.x > 0 ? 2.84 : 0.31
    a.time = random() * 15
    a.wait = 0.45 + random() * 3.2
    position(a, 0)
    return a
  }
  if (h.bear) {
    a.x = (random() - 0.5) * 8
    a.yaw = a.x > 0 ? 2.8 : 0.24
    a.time = random() * 17
    a.wait = random() * 4
  } else placeAnimal(a, random)
  position(a, 0)
  return a
}
// The same waterline drives the actor, the shoreline IK and the camera.
// Scale in enclosure metres for calves. Ease into buoyancy over the last
// few centimetres of wading instead of hitting a hard vertical stop.
export function hippoWaterline(a, floor, dt, scale = 1, playing = true, meal = a.meal) {
  const depth = -floor / scale
  a.swim = smooth((depth + 0.03) / 1.04)
  const breath = 0.51 * a.time + 0.48 * sin(0.18 * a.time)
  const settle = 0.088 + 0.105 * smooth((sin(breath) + 0.32) / 1.26)
  advanceDive(a, floor, dt, playing, meal)
  const sink = settle + a.submersion * Math.max(0, Math.min(depth - 0.98, 1.12) - settle)
  a.drift = damp(a.drift, scale * sink * smooth((depth - 0.45) / 0.45), meal ? 7 : 2.6, dt)
  const surface = -0.98 * scale - a.drift
  const band = 0.23 * scale
  const blend = Math.max(0, band - abs(surface - floor))
  a.y = Math.max(floor, surface) + (blend * blend) / (4 * band)
}

// Shorten the stride before the front pair reaches a steep bank. A
// running animal should not carry its land sprint down into the pool.
export function hippoPace(h, a, speed) {
  if (abs(speed) < 1) return speed
  const dx = 1.21 * cos(a.yaw),
    dz = 1.21 * sin(a.yaw)
  const grade = abs(ground(h, a.x + dx, a.z + dz) - ground(h, a.x - dx, a.z - dz)) / 2.42
  const open = h.sprint * (1 - 0.36 * a.swim)
  const limit = open + (1.02 - open) * smooth((grade - 0.06) / 0.33)
  return clamp(speed, -limit, limit)
}

function position(a, dt, playing = false) {
  const { x, z, h, time } = a
  if (h.ocean) {
    const y = a.depth + 0.16 * sin(time * 0.73)
    if (dt > 0)
      a.pitch = damp(a.pitch, clamp(Math.atan2(y - a.y, dt * Math.max(a.speed, 1)), -0.31, 0.31), 3, dt)
    a.y = y
    a.swim = 1
    return
  }
  const floor = ground(h, x, z)
  if (h.id === 'hippo') return hippoWaterline(a, floor, dt, 1, playing)
  if (h.id === 'crocodile') return crocWaterline(a, floor, dt, playing, a.meal)
  a.y = floor
}
// Give the selected animal a clear approach to a keeper throw. Test a fan
// in front of its head against the island, walls and moving herd before
// committing the trajectory. A small calf may need a much shorter toss.
function openThrow(a) {
  const animal = a.player || a
  const { x, z, yaw, scale = 1 } = animal
  const { width, front, back } = bounds(a.h)
  const herd = [a, ...a.hunters].filter((other) => other !== animal)
  let best = -Infinity,
    point
  for (const reach of [2.85, 1.64]) {
    const length = animal.h.reach + reach * Math.sqrt(scale)
    for (let i = 0; i < 20; i++) {
      const theta = yaw + (Math.PI * i) / 10
      const dx = length * cos(theta),
        dz = length * sin(theta)
      const u = x + dx,
        v = z + dz
      if (Math.abs(u) > width || v > front || v < back) continue
      let space = 4
      for (const other of herd) {
        const advance = Math.max(0, other.speed) * 0.75
        const ox = other.x + cos(other.yaw) * advance - x,
          oz = other.z + sin(other.yaw) * advance - z
        const along = clamp((ox * dx + oz * dz) / (length * length), 0.3, 1)
        space = Math.min(space, hypot(ox - along * dx, oz - along * dz) - (other.scale || 1) * a.h.reach)
      }
      if (a.h.wet) {
        const along = clamp(((grove.x - x) * dx + (grove.z - z) * dz) / (length * length))
        if (hypot(x + along * dx - grove.x, z + along * dz - grove.z) < grove.r + 0.34) continue
      }
      // A broad adult needs room to turn as well as a free landing spot.
      // Prefer the open sector facing its nose over a pivot across a calf.
      const alignment = a.h.id === 'elephant' || a.h.id === 'hippo' ? 2.3 : 1.12
      const score = space + alignment * cos(theta - yaw) - 0.13 * Math.abs(v + 8) + reach * 0.23
      if (score > best) {
        best = score
        point = [u, v]
      }
    }
  }
  return point
}

export function toss(a, food) {
  if (a.meal || a.h.aviary || !remaining(a)) return false
  if (a.h.snake) return feedSnake(a, food)
  if (a.h.live?.includes(food)) return release(a, food)
  if (!a.h.food.includes(food)) return false
  if (a.h.grazer) return offer(a, food)
  const { h, meals } = a
  const { x, z } = a.player || a
  const side = x > 1.4 ? -1 : 1
  // Land keeper throws on the level track beyond the sloping rock shelf.
  const avoidLedge = side < 0 && (h.id === 'lion' || h.id === 'tiger')
  let targetX = h.ocean ? side * 8 : h.wet ? 5.55 + (meals % 3) * 0.36 : avoidLedge ? -7.51 : side * 5.45
  let targetZ = h.ocean ? -9 : h.wet ? -10.2 : -6.8
  if (hypot(x - targetX, z - targetZ) < h.reach + 2) targetZ = z < -8 ? -4 : -12.8
  // The keeper needs a clear lane for the lead animal too. Throwing
  // through a tight group can pin it behind resting adults or calves.
  if (a.player || a.hunters?.length) [targetX, targetZ] = openThrow(a) || [targetX, targetZ]
  const lift = food === 'Melon' ? 0.17 : food === 'Chicken' ? 0.088 : 0.1
  a.meal = {
    recipient: a.player || null,
    food,
    x: targetX,
    z: targetZ,
    y: h.ocean ? 1.86 : Math.max(0.045, ground(h, targetX, targetZ) + lift),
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
// One clock for both residents, the bite marker and the meal. Whole goats
// need a roll even if captured on the bank. Fish and cut portions do not.
function crocodileBite(food, u) {
  const large = food === 'Goat'
  const beat = clamp((u - 0.14) / 0.3)
  // Start with a sharp wrench and let the last reversal lose momentum.
  const shake = smooth(beat * 5) * smooth((1 - beat) * 3) * sin(PI * beat * (5.9 - 1.35 * beat))
  const roll = large && u > 0.44 && u < 0.78 ? smooth((u - 0.44) / 0.34) : 0
  const gulp = clamp(large ? (u - 0.78) / 0.22 : (u - 0.45) / 0.46)
  const swallow = smooth((gulp - 0.14) / 0.66)
  const lift = smooth(gulp / 0.35) * smooth((1 - gulp) / 0.44)
  // Keep pressure on the prey through the shake and roll, then re-grip
  // as the throat lifts. Never reopen the jaws in the middle of a roll.
  const grip = (large ? 0.19 : 0.056) * (1 - swallow)
  const jaw = grip + (1 - grip) * (1 - smooth((u - 0.025) / 0.084)) + 0.23 * lift
  const phase = u < 0.14 ? 'Grabbing' : u <= 0.44 ? 'Head shake' : roll ? 'Death roll' : 'Feeding'
  return { large, shake, roll, lift, swallow, jaw, phase }
}
export function label(a) {
  if (a.h.snake) return snakeLabel(a)
  const m = a.meal
  if (m?.hand) return m.stage === 'eat' ? 'Feeding' : 'Approaching'
  if (m?.bite) return m.bite.phase
  if (a.eat > 0) return 'Feeding'
  if (m) {
    if (m.stage === 'flight') return 'Keeper feeding'
    if (!m.auto) return m.food + ' · ' + hypot(a.x - m.x, a.z - m.z).toFixed(1) + ' m'
    if (m.live) return m.phase
    if (m.stalk && hypot(a.x - m.x, a.z - m.z) > a.h.reach + 1.9) return 'Stalking'
    return a.h.id === 'elephant' || a.h.id === 'hippo' ? 'Approaching' : 'Chasing'
  }
  if (a.browse || a.forage > 0.25) return a.h.id === 'hippo' ? 'Grazing' : 'Foraging'
  if (a.bite > 0.2) return a.h.id === 'elephant' ? 'Reaching' : 'Biting'
  if (a.diving) return a.submersion < 0.85 ? 'Diving' : 'Submerged'
  if (a.submersion > 0.13) return 'Surfacing'
  if (a.swim > 0.5) return abs(a.speed) > 0.15 ? 'Swimming' : 'Floating'
  if (a.h.id === 'kangaroo' && a.speed > 1.85 * Math.sqrt(a.scale || 1))
    return a.speed > 4.5 * Math.sqrt(a.scale || 1) ? 'Bounding' : 'Hopping'
  if (abs(a.speed) > 0.15) return abs(a.speed) > 2 ? 'Running' : 'Walking'
  return a.h.id === 'crocodile' ? 'Basking' : 'Resting'
}
// Advance with short fixed-size steps. Steering temporarily takes over an automatic hunt.
export function step(a, dt, playing = false, drive = 0, steer = 0, held = false, fast = false, owner = a) {
  if (a.h.grazer) return stepGrazers(a, dt, playing, drive, steer, held, fast)
  if (a.h.snake) return stepSnake(a, dt)
  if (a.h.aviary) {
    a.time += dt
    return
  }
  const { h, x, z, yaw } = a
  // Only the recipient advances a prepared throw. Live prey are still
  // simulated once by the lead, with every hunter eligible for the catch.
  const m = (owner.meal?.recipient || owner) === a ? owner.meal : null
  const b = bounds(h)
  const elephant = h.id === 'elephant'
  const patrol = !m && !playing && !h.ocean && h.id !== 'crocodile'
  const heavy = elephant || h.id === 'hippo'
  const windup = elephant ? 1.05 : h.bear || heavy ? 0.8 : 0.64
  a.prepare = 0
  const inertia = elephant ? 3.9 : h.id === 'hippo' ? 4.8 : h.ocean ? 3.4 : 6.3
  let gaze = 0
  a.time += dt
  a.action = Math.max(0, a.action - dt)
  let speed = drive * (fast ? h.sprint : h.pace),
    turn = steer * (h.ocean ? 0.83 : elephant ? 0.86 : h.id === 'hippo' ? 1.02 : 1.48),
    mouth = held ? 1 : smooth(a.action / 0.36)
  const steerTo = (tx, tz, rate) => {
    let direction = atan2(tz - z, tx - x)
    // Steer to the nearer tangent when trees block the direct route.
    if (h.wet) {
      const dx = grove.x - x,
        dz = grove.z - z
      const d = hypot(dx, dz),
        toTrees = atan2(dz, dx)
      const side = angle(direction - toTrees)
      const limit = Math.asin(Math.min(1, (grove.r + 0.51) / d))
      if (abs(side) < limit && d * cos(side) < hypot(tx - x, tz - z)) {
        direction = toTrees + (side < 0 ? -limit : limit)
      }
    }
    const err = angle(direction - yaw)
    gaze = clamp(err, -1.2, 1.2)
    turn = clamp(err * 3.25, -rate, rate)
    return abs(err)
  }
  if (m || playing) {
    a.plan = null
    a.pause = null
  }
  if (m) {
    m.age += dt
    if (m.stage === 'flight') gaze = clamp(angle(atan2(m.z - z, m.x - x) - yaw), -1.2, 1.2)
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
      if (m.live) {
        const aim = (tx, tz, rate) => ({ error: steerTo(tx, tz, rate), turn })
        const hunt = pursue(a, m, dt, aim, speed, turn, held || a.action > 0)
        speed = hunt.speed
        turn = hunt.turn
        gaze = clamp(hunt.bearing, -1, 1)
        if (hunt.snap) mouth = 1
      } else {
        const dist = hypot(m.x - x, m.z - z)
        let err = abs(angle(atan2(m.z - z, m.x - x) - yaw))
        if (m.auto) {
          err = steerTo(m.x, m.z, h.ocean ? 1.45 : elephant ? 0.94 : h.id === 'hippo' ? 1.08 : 1.86)
          const gap = dist - h.reach
          const rate = m.stalk && gap > 1.9 ? (gap > 10 ? 1.92 : 1.09) : h.sprint
          const arc = smooth((1.6 - err) / 1.24)
          // Brake over the last body length. Approach on a curve while turning.
          speed = clamp(gap * (elephant ? 1.96 : 2.6), 0.14, rate) * arc
          if (err > 1.1 && dist > h.reach + 1.6) speed = Math.max(speed, h.pace * 0.29)
          if (h.ocean) {
            const jaw = sharkMotion[h.id].mouth
            a.depth = damp(a.depth, m.y + jaw - 0.16 * sin(a.time * 0.73), 3, dt)
            // On a missed pass the fish can lie inside the turning circle.
            // Run out into open water before lining up a second approach.
            if (gap < -0.16 || (gap < 1.6 && err > 0.69)) m.regroup = true
            if (gap > 4.8) m.regroup = false
            if (m.regroup) {
              speed = h.pace * 1.33
              steerTo(m.x * 0.42, m.z - 12, 1.11)
            }
          }
        }
        const ready = h.ocean
          ? err < 0.19 && abs(dist - h.reach) < 0.19 && abs(a.y - m.y - sharkMotion[h.id].mouth) < 0.36
          : err < 0.39 && dist < h.reach + (elephant ? 0.3 : 0.41)
        if (err < 0.45 && dist < h.reach + 1.24) mouth = 1
        if (ready && (m.auto || held || a.action > 0)) {
          m.stage = 'eat'
          m.age = 0
          speed = turn = 0
        }
      }
    }
    if (m.stage === 'eat') {
      const u = clamp(m.age / (m.live ? (h.ocean ? 3.6 : h.wet ? 4.12 : 5.2) : h.id === 'elephant' ? 6 : 3))
      a.eat = u
      speed = h.ocean ? (m.live ? 2.18 - 0.56 * sin(u * PI) : h.pace * 0.54) : 0
      turn = h.ocean && m.live ? 0.34 * sin(u * PI) * (m.x > 0 ? -1 : 1) : 0
      if (m.live) {
        m.strike = 1 - smooth(u * 6)
        if (h.ocean) {
          const side = m.x > 0 ? -1 : 1
          // Carry momentum past the bite, glide out and bank back to open water.
          speed = h.pace + (h.sprint * 0.56 - h.pace) * (1 - smooth(u * 2.2))
          turn = side * 0.59 * sin(PI * u)
          const through = sharkMotion[h.id].through
          a.depth += dt * (through * cos(u * PI) - 0.15 * sin(PI * u))
        }
        if (m.winner) {
          // Watch from outside the space needed for the takedown or roll.
          const err = steerTo(m.x, m.z, 1.04)
          const space = h.wet ? 3.65 : 2.24
          const clearance = Math.min(
            hypot(m.x - x, m.z - z) - space,
            hypot(m.winner.x - x, m.winner.z - z) - space
          )
          speed = clamp(clearance * 0.73, -0.46, h.pace) * smooth(1.32 - err) * smooth((1 - u) * 5)
        }
      }
      if (h.id === 'crocodile') {
        m.bite = crocodileBite(m.food, u)
        mouth = m.bite.jaw
        a.roll = m.bite.roll
      } else {
        mouth = 1 - smooth((u - 0.04) * 10) + 0.29 * Math.max(0, sin(u * PI * 7)) * smooth((1 - u) * 4)
      }
      if (u >= 1) {
        a.eat = 0
        finishMeal(owner, m.food)
        a.wait = 3
        a.waypoint = 0
      }
    }
  } else if (!playing && h.ocean) {
    const path = cruise(a, dt)
    speed = path.speed
    turn = path.turn
    gaze = path.gaze
  } else if (!playing) {
    a.wait -= dt
    const goal = destination(a, h, sites[h.variant] || sites[h.id] || sites.elephant, ground)
    const { x: nx, z: nz, via } = goal
    const tx = via ? goal.viaX : nx,
      tz = via ? goal.viaZ : nz
    const hold = via ? 0 : goal.hold
    const dist = hypot(tx - x, tz - z)
    if (a.wait <= 0) {
      const lead = via ? smooth((4.6 - dist) / 3.17) * 0.47 : 0
      const err = steerTo(
        tx + (nx - tx) * lead,
        tz + (nz - tz) * lead,
        elephant ? 0.72 : h.id === 'hippo' ? 0.83 : 1.26
      )
      const curve = 0.24 + 0.76 * smooth((1.85 - err) / 1.6)
      const brake = !hold
        ? 1
        : patrol
          ? 0.16 + 0.84 * smooth((dist - 0.2) / (heavy ? 1.73 : 1.41))
          : clamp(dist * 0.97, 0.32, 1)
      speed =
        h.pace *
        curve *
        goal.speed *
        brake *
        (0.96 + 0.09 * sin(a.time * 1.47) + 0.063 * cos(0.73 * a.time)) *
        (a.swim > 0.6 && h.id === 'crocodile' ? 1.45 : 1)
      if (patrol) {
        // Lean into a new line of travel before taking a full stride.
        // The head checks the outside of the bend before the body follows.
        a.launch = Math.min(windup, (a.launch ?? windup) + dt)
        speed *= smooth(a.launch / windup)
        const check = hold ? smooth((1.7 - dist) / 1.36) : 0
        const next = clamp(angle(atan2(nz - z, nx - x) - yaw), -0.8, 0.8)
        gaze += (next - gaze) * check * 0.45
      }
      if (!via && dist < (hold ? 0.37 : 1.38)) {
        arrive(a, goal)
        if (hold) turn = speed = 0
      }
    } else {
      const idle = 0.64 * sin(a.time * 0.94) + 0.38 * sin(0.47 * a.time + 1)
      gaze = idle * 0.75 + clamp(angle(atan2(-z, -x) - yaw), -0.82, 0.82) * 0.36
      if (patrol) {
        a.launch = 0
        const cue = smooth(1 - a.wait / windup)
        const next = clamp(angle(atan2(tz - z, tx - x) - yaw), -1.12, 1.12)
        gaze += (next - gaze) * cue
        a.prepare = sin(PI * cue)
      }
    }
  }
  if (playing && h.ocean && !m) {
    const targetDepth = 1.7 + 1.28 * sin(a.time * 0.33) + 0.62 * sin(a.time * 0.74)
    a.depth += clamp((targetDepth - a.depth) * 0.62, -0.54, 0.54) * dt
  }
  speed = leapSpeed(a, speed)
  if (h.ocean) {
    if (playing || m) a.cursor = undefined
    const arc = swimArc(a, b, speed, turn, playing && (!m || !m.auto))
    speed = arc.speed
    turn = arc.turn
  }
  if (h.id === 'hippo') speed = hippoPace(h, a, speed)
  speed = footingPace(h, a, speed, dt)
  a.forage = playing ? 0 : foraging(a)
  if (elephant && !h.model) {
    // During long breaks the trunk sweeps for vegetation. Crossfade back
    // to idle when the keeper calls or a player starts to steer.
    if (playing || m || a.wait <= 0) a.browse = 0
    else if (a.wait >= 5.5 && (!a.pause || a.pause.forage) && abs(a.speed) < 0.11 && !a.browse)
      a.browse = 0.001
    if (a.browse) {
      a.browse += dt / 5.3
      if (a.browse >= 1) a.browse = 0
    }
  }
  if (h.variant === 'gharial') {
    // A long-snouted river specialist belly-slides ashore. It can only
    // accelerate into a full chase once the tail is working in water.
    const land = clamp(speed, -0.66, 1.11)
    speed = land + (speed - land) * a.swim
  }
  if (a.rest || (!playing && !m && a.wait > 0 && (onLedge(a) || a.pause?.rest))) {
    // Fold after decelerating and rise in anticipation of the next stride.
    // A sound or scent from the feeder brings the animal up much faster.
    const alert = !!m || playing || held || a.action > 0
    const settle = !alert && a.wait > 1.14 && abs(a.speed) < 0.09
    a.rest = clamp(a.rest + dt * (settle ? 0.69 : alert ? -2.36 : -0.96))
    const stance = 1 - smooth(a.rest * 4)
    speed *= stance
    turn *= stance
  }
  if (owner.hunters?.length && !a.leap && m?.stage !== 'eat') {
    const manual = playing && (!m || !m.auto)
    ;({ speed, turn, gaze } = steerClear(owner, a, speed, turn, gaze, manual))
  }
  a.gaze = damp(a.gaze, gaze + steer * 0.37, 4, dt)
  if (h.ocean) {
    const chase = m?.stage === 'hunt'
    const desired = damp(a.turn, turn, chase ? 5.47 : 3.7, dt)
    const acceleration = chase ? 3.75 : 1.42
    a.turn += clamp(desired - a.turn, -acceleration * dt, acceleration * dt)
  } else if (patrol) {
    // Limit angular acceleration independently of forward speed. A large
    // mammal should take several short steps to come round after stopping.
    const desired = damp(a.turn, turn, heavy ? 4.6 : 5.7, dt)
    const limit = (heavy ? 1.65 : h.bear ? 2.33 : 2.94) * dt
    a.turn += clamp(desired - a.turn, -limit, limit)
  } else a.turn = damp(a.turn, turn, elephant ? 5 : 7.8, dt)
  const planted = m?.live && !m.winner && m.stage === 'eat' && !h.ocean
  if (planted) a.turn = 0
  if (a.turn && !h.ocean) a.yaw = angle(a.yaw + a.turn * dt)
  const oldSpeed = a.speed
  const target = damp(a.speed, speed, m?.stage === 'eat' ? 8 : inertia, dt)
  const maxAccel = elephant
    ? 2.85
    : h.ocean
      ? 3.85
      : h.id === 'hippo'
        ? 4.6
        : h.id === 'crocodile'
          ? 9.2
          : 7.6
  const start = patrol ? (heavy ? 1.41 : h.bear ? 1.74 : 2.08) : maxAccel
  const stop = patrol ? (heavy ? 1.78 : 2.37) : Math.max(maxAccel, abs(oldSpeed) * 6)
  a.speed += clamp(target - a.speed, -stop * dt, start * dt)
  if (planted) a.speed = 0
  if (h.ocean) {
    // Integrate along the tangent halfway through this stroke.
    const half = 0.5 * a.turn * dt
    a.x += cos(a.yaw + half) * a.speed * dt
    a.z += sin(a.yaw + half) * a.speed * dt
    a.yaw = angle(a.yaw + 2 * half)
  } else {
    a.x += cos(a.yaw) * a.speed * dt
    a.z += sin(a.yaw) * a.speed * dt
  }
  if (m?.live && m.stage === 'hunt') keepClear(a, m)
  if (m?.winner) {
    // Permit backing away but do not coast through the winner.
    const dx = a.x - m.winner.x,
      dz = a.z - m.winner.z,
      d = hypot(dx, dz)
    if (d < (h.wet ? 3.58 : 1.87) && (a.x - x) * dx + (a.z - z) * dz < 0) {
      a.x = x
      a.z = z
    }
  }
  a.x = clamp(a.x, -b.width, b.width)
  a.z = clamp(a.z, b.back, b.front)
  if (h.wet) {
    const dx = a.x - grove.x,
      dz = a.z - grove.z,
      d = hypot(dx, dz)
    if (d < grove.r) {
      a.x = grove.x + grove.r * (d ? dx / d : 1)
      a.z = grove.z + grove.r * (d ? dz / d : 0)
    }
  }
  if (owner.hunters?.length) limitTravel(owner, a, x, z, yaw)
  a.bite = damp(a.bite, clamp(mouth), mouth > a.bite ? 13 : 21, dt)
  updateLeap(a, dt)
  // Companions measure their final travel and pose after group separation.
  if (owner !== a) return
  const delta = hypot(a.x - x, a.z - z)
  a.distance += delta
  if (dt > 0) {
    a.speed = (Math.sign(a.speed) * delta) / dt
    a.acceleration = damp(a.acceleration, (a.speed - oldSpeed) / dt, 7, dt)
  }
  position(a, dt, playing)
}
