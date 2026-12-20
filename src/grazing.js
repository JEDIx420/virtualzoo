import { angle, bounds, clamp, damp, ground, pondRadius, smooth } from './simulation.js'
import { climate } from './climate.js'
import { steerClear, limitTravel } from './social.js'
import { leapSpeed, updateLeap } from './leap.js'
import { footingPace } from './footing.js'
import { finishMeal } from './feeding.js'

const { cos, sin, hypot, atan2, abs, max, min, PI } = Math

// Horizontal reach and lip height at the feeding rail, in adult metres.
// The final pose is tracked at the skinned jaw, not these estimates.
const reach = {
  zebra: [1.32, 0.85],
  giraffe: [2.88, 3.31],
  stag: [0.94, 1],
  panda: [0.94, 0.68],
  kangaroo: [0.61, 1.16],
  camel: [1.82, 1.36],
}
export function offer(a, food) {
  const b = a.player || a,
    s = b.scale || 1,
    [length, y] = reach[a.h.id]
  const yaw = 1.27
  const x = -cos(yaw) * length * s,
    z = -1.14 - sin(yaw) * length * s
  a.meal = {
    food,
    recipient: a.player || null,
    hand: true,
    auto: true,
    stage: 'hunt',
    age: 0,
    elapsed: 0,
    x,
    z,
    yaw,
    y: ground(a.h, x, z) + y * s,
  }
  b.plan = null
  b.wait = 0
  return true
}

function choose(a, owner, random) {
  const { h } = a
  const herd = owner !== a && h.id !== 'stag'
  const hot = max(0, sin(((climate.hour - 6) * PI) / 12)) ** 2 * (1 - climate.cloud * 0.8)
  const dash =
    h.id !== 'panda' && (!a.excursions || (herd && owner.speed > 3) || random() < 0.46 - 0.18 * hot)
  a.excursions = (a.excursions || 0) + 1
  const side = a.x > 0 ? -1 : 1
  const follow = herd && owner.plan && random() < 0.56
  let x = follow
    ? owner.plan.x + (a.index === 0 ? 4 : -4)
    : dash
      ? side * (13 + random() * 9)
      : random() * 35 - 17.5
  let z = follow ? owner.plan.z - 3 - a.index * 2 : -5 - random() * (dash ? 30 : 18)
  if (!dash && random() < 0.15 + 0.2 * hot) {
    x = -4.4
    z = -10.2
  }
  if (pondRadius(x, z) < 1.31) z = -17.5
  return {
    x: clamp(x, -22, 22),
    z: clamp(z, -36, -4),
    pace: dash ? h.sprint * (0.68 + 0.27 * random()) : h.pace * (0.56 + 0.48 * random()),
    until: a.time + (dash ? 13 : 24),
    pause: (1.7 + random() * 6) * (1 + 0.57 * hot),
  }
}

// Guide a turn around either bank. Keep one side for the entire crossing so
// small changes in the tangent to the pond can't make the body oscillate.
function bearing(a, g) {
  const x = a.x + 10,
    z = a.z + 10
  const dx = g.x - a.x,
    dz = g.z - a.z
  const yaw = atan2(dz, dx)
  const along = -(x * cos(yaw) + z * sin(yaw))
  const cross = x * sin(yaw) - z * cos(yaw)
  const r = hypot(x, z)
  if (along > 0 && along < hypot(dx, dz) + 1 && abs(cross) < 5.1) {
    g.side ??= -Math.sign(cross) || 1
    return atan2(-z, -x) + g.side * (Math.asin(min(1, 5.1 / r)) + smooth((5 - r) / 2) * 0.34)
  }
  return yaw
}

function move(owner, a, dt, controlled, drive, steer, held, fast) {
  const { h, x, z, yaw } = a
  const m = (owner.meal?.recipient || owner) === a ? owner.meal : null
  a.time += dt
  updateLeap(a, dt)
  a.action = max(0, a.action - dt)
  const random = () =>
    (a.seed = (Math.imul(a.seed ?? Math.round(a.time * 1e5), 1664525) + 1013904223) >>> 0) / 4294967296
  let speed = 0,
    turn = 0,
    gaze = 0,
    nibble = 0
  const b = bounds(h)
  if (controlled && !m) {
    a.wait = 0
    a.plan = null
    speed = drive * (fast ? h.sprint : h.pace)
    turn = steer * 1.43
  } else if (!m && a.wait > 0) {
    a.wait -= dt
    nibble = smooth(a.wait * 2) * (0.88 + 0.12 * sin(a.time * 3.54))
    gaze = 0.23 * sin(a.time * 0.91)
  } else {
    const g = m || (a.plan ??= choose(a, owner, random))
    const d = hypot(x - g.x, z - g.z)
    const arrived = m ? d < 0.145 : d < 0.58 || a.time > g.until
    if (arrived && !m) {
      a.plan = null
      a.wait = g.pause
    } else {
      const error = angle((arrived ? g.yaw : bearing(a, g)) - yaw)
      gaze = clamp(error, -0.71, 0.71)
      turn = clamp(error * 3.7, -1.8, 1.8)
      const pace = m ? min(h.sprint * 0.67, h.pace + max(0, d - 4) * 0.37) : g.pace
      speed = arrived ? 0 : min(pace, d * 2.4, Math.sqrt(8 * d)) * smooth((1.63 - abs(error)) / 1.23)
      if (m) {
        m.elapsed += dt
        if (arrived && m.elapsed > 1.08 && abs(error) < 0.09 && m.stage === 'hunt') m.stage = 'eat'
        if (m.stage === 'eat') {
          speed = turn = gaze = 0
          m.age += dt
          if (m.age > 3.5) {
            finishMeal(owner, m.food)
            a.wait = 2
          }
        }
      }
    }
  }
  if (owner.hunters?.length && m?.stage !== 'eat') {
    // After a switch the new player may be standing in the previous
    // recipient's way. Let it sidestep until the visitor takes the controls.
    const manual = controlled && !m && (!owner.meal?.hand || !!drive || !!steer)
    ;({ speed, turn, gaze } = steerClear(owner, a, speed, turn, gaze, manual))
  }
  speed = leapSpeed(a, footingPace(h, a, speed, dt))
  a.turn = damp(a.turn, turn, 9, dt)
  a.gaze = damp(a.gaze, gaze, 5, dt)
  a.yaw = angle(yaw + dt * a.turn)
  const old = a.speed
  const braking = abs(speed) < abs(old)
  const change = dt * (braking ? 7.8 : h.id === 'giraffe' ? 2.9 : 4.4)
  a.speed += clamp(damp(old, speed, braking ? 12 : 5, dt) - old, -change, change)
  const forward = yaw + a.turn * 0.5 * dt
  a.x = clamp(x + a.speed * dt * cos(forward), -b.width, b.width)
  a.z = clamp(z + a.speed * dt * sin(forward), b.back, b.front)
  if (owner.hunters?.length) limitTravel(owner, a, x, z, yaw)
  const delta = hypot(a.x - x, a.z - z)
  if (dt > 0) a.speed = (Math.sign(a.speed) * delta) / dt
  a.distance += delta
  a.y = ground(h, a.x, a.z)
  a.forage = damp(a.forage || 0, nibble * (1 - smooth(abs(a.speed))), 2.1, dt)
  a.offer = damp(
    a.offer || 0,
    m ? smooth((2.8 - hypot(a.x - m.x, a.z - m.z)) * 0.48) * (1 - smooth((m.age - 2.3) / 1.1)) : 0,
    3.9,
    dt
  )
  if (h.model) a.eat = m?.stage === 'eat' ? clamp(m.age / 3.5) : 0
  a.chew = m?.stage === 'eat' ? smooth(m.age * 3) * smooth((3.5 - m.age) * 2) : 0
  a.bite = damp(a.bite, (controlled && held) || a.action > 0 ? 1 : 0, 7, dt)
}
export function stepGrazers(a, dt, playing, drive, steer, held, fast) {
  const focus = playing ? a.player || a : null
  move(a, a, dt, a === focus, drive, steer, held, fast)
  for (const b of a.hunters || []) move(a, b, dt, b === focus, drive, steer, held, fast)
}
