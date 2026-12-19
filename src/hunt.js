import { angle, clamp, damp, ground, smooth } from './simulation.js'

const { sin, cos, hypot, atan2, abs, max, min, PI } = Math
// The wet enclosure has a narrow strip of dry land beside its main pool.
// Stay clear of the island and glass, including while the player is steering.
const zones = {
  pool: [4.4, 12.1, -17.5, -6.9],
  bank: [-13.6, -2.3, -5.1, -3.68],
  range: [-13.7, 13.7, -22.5, -3.8],
  ocean: [-22, 22, -26, -6.2],
}
export function release(a, food) {
  const zone = a.h.ocean ? 'ocean' : a.h.wet ? (food === 'Live fish' ? 'pool' : 'bank') : 'range'
  const side = a.x > 1 ? -1 : 1
  const [x, z, yaw] = {
    bank: [a.x < -6 ? -3.4 : -7.2, -4.48, a.x < -6 ? 0 : PI],
    pool: [a.x < 7 ? 6.1 : 10.9, a.z < -11 ? -7.6 : -10.3, -1.25],
    ocean: [side * 8.2, -8.3, side > 0 ? -0.69 : PI + 0.69],
    range: [side * 6.1, -7.7, side > 0 ? -0.62 : PI + 0.62],
  }[zone]
  const m = {
    live: true,
    food,
    zone,
    stage: 'hunt',
    auto: true,
    x,
    z,
    yaw,
    y: 0,
    speed: 0,
    age: 0,
    phase: 'Watching',
    stalk: true,
    escape: 0,
    course: yaw,
    seed: a.time * 0.7 + a.meals * 2.38,
    turn: 0,
    strike: 0,
  }
  level(a, m)
  a.meal = m
  a.wait = a.manual = 0
  return true
}

function level(a, m) {
  if (m.zone === 'pool') m.y = -0.04 + 0.041 * sin(m.age * 4.7)
  else if (m.zone === 'ocean') m.y = 1.53 + 0.56 * sin(m.age * 1.07) + 0.16 * cos(m.age * 2.33)
  else m.y = ground(a.h, m.x, m.z)
}
function evade(a, m, dt) {
  const ocean = m.zone === 'ocean',
    fish = m.zone === 'pool'
  const deer = m.food === 'Deer'
  const [left, right, back, front] = zones[m.zone]
  const { x, z, age: t, seed } = m
  const dx = x - a.x,
    dz = z - a.z
  const gap = hypot(dx, dz) - a.h.reach
  const alarm = ocean ? 4.6 : fish ? 2.4 : deer ? 3.85 : 3
  const startled = gap < alarm || t > 5.9 || (abs(a.speed) > a.h.pace * 1.8 && gap < alarm + 2)
  if (startled || m.escape > 0) m.escape += dt
  const fatigue = smooth((m.escape - 1.2) / 6)
  const bolt = m.escape > 0
  const burst = ocean ? 4.56 : fish ? 2.66 : deer ? 4.15 : 2.92
  const cruise = ocean ? 1.18 : fish ? 0.52 : 0.32 * smooth(cos(t * 2.1 + seed) + 0.25)
  const desired = bolt ? burst * (1 - 0.68 * fatigue) * (0.91 + 0.09 * cos(m.escape * 6.1)) : cruise
  // Steer away from the hunter, choosing a flanking run when a boundary
  // cuts off the direct escape. Arc into the turn before reaching the wall.
  const away = atan2(dz, dx)
  const weave = sin(t * 2.46 + seed) + 0.26 * sin(t * 5.16 + seed)
  const aim = bolt ? away + 0.56 * weave : m.course + 0.52 * weave
  let vx = cos(aim),
    vz = sin(aim)
  const margin = min(3.7, 0.62 + m.speed * 0.78)
  const repel = (d) => 2.54 * smooth(1 - d / margin)
  vx += repel(x - left) - repel(right - x)
  vz += repel(z - back) - repel(front - z)
  if (m.zone === 'bank') {
    vz = clamp(vz * 0.23 + (-4.47 - z) * 2, -0.6, 0.6)
    if (abs(vx) < 0.28) vx = cos(m.yaw)
  }
  const desiredYaw = atan2(vz, vx)
  const err = angle(desiredYaw - m.yaw),
    agility = fish ? 6.8 : deer ? 3.95 : ocean ? 2.8 : 6.4
  m.turn = damp(m.turn, clamp(err * 7, -agility, agility), 12, dt)
  m.yaw = angle(m.yaw + m.turn * dt)
  const speed = damp(m.speed, desired * (0.37 + 0.63 * smooth(1.83 - abs(err))), 7.5, dt)
  m.x = clamp(x + cos(m.yaw) * speed * dt, left, right)
  m.z = clamp(z + sin(m.yaw) * speed * dt, back, front)
  m.speed = hypot(m.x - x, m.z - z) / dt
  level(a, m)
}

// Return motion intent. The regular simulator applies inertia, tests bounds
// and advances the skeleton. Capture requires real contact and facing.
export function pursue(a, m, dt, steerTo, manualSpeed, manualTurn, canBite) {
  evade(a, m, dt)
  const h = a.h,
    sea = h.ocean,
    croc = h.id === 'crocodile'
  const dx = m.x - a.x,
    dz = m.z - a.z,
    dist = hypot(dx, dz),
    gap = dist - h.reach
  const bearing = angle(atan2(dz, dx) - a.yaw)
  const watch = m.age < 0.62 && !sea
  const chase = m.escape > 0
  const strikeDistance = sea ? 2.6 : croc ? 1.95 : 1.47
  m.stalk = !chase
  m.strike = damp(
    m.strike,
    smooth((strikeDistance - gap) / strikeDistance) * smooth(1.21 - abs(bearing)),
    10,
    dt
  )
  m.phase = watch
    ? 'Watching'
    : m.strike > 0.16
      ? sea
        ? 'Striking'
        : croc
          ? 'Lunging'
          : 'Pouncing'
      : chase
        ? 'Chasing'
        : sea
          ? 'Tracking'
          : 'Stalking'
  let speed = manualSpeed,
    turn = manualTurn
  const lead = clamp(gap / max(2, h.sprint + m.speed * 0.55), 0, sea ? 0.72 : 0.52)
  const tx = m.x + cos(m.yaw) * m.speed * lead,
    tz = m.z + sin(m.yaw) * m.speed * lead
  if (m.auto) {
    const rotation = steerTo(tx, tz, sea ? (gap < 1.7 ? 1.96 : 1.26) : croc ? 1.92 : 2.42)
    const err = rotation.error
    turn = rotation.turn
    const far = smooth((gap - 6) / 10)
    const stalk = sea ? 2.56 + far * 1.86 : croc ? 1.04 + far * 1.64 : 0.93 + far * 1.48
    const burst = h.sprint * (sea ? 1.24 : croc ? 1.17 : 1.2)
    const align = smooth((1.83 - err) / 1.45)
    speed = (chase ? burst : stalk) * (0.065 + 0.935 * align)
    if (watch) speed *= smooth((m.age - 0.26) / 0.36)
    if (!chase && !sea) speed *= 0.9 + 0.1 * sin(m.age * 3.3)
    if (chase && gap < 1.22) speed = min(speed, max(sea ? 1.2 : 0.39, m.speed + max(0, gap) * 2.74 + 0.69))
    if (sea) speed = max(1.18, speed)
  }
  if (sea) {
    const dive = (1 - smooth((m.age - 1.25) / 1.1)) * smooth(gap / 3.4)
    const target = m.y + 0.21 - dive * 1.13
    a.depth += clamp((target - a.depth) * 3.1, -1.32, 1.32) * dt
  }
  const facing = abs(bearing) < (sea ? 0.37 : 0.32)
  const ready = facing && gap < (sea ? 0.32 : croc ? 0.28 : 0.25) && (!sea || abs(a.y - m.y) < 0.81)
  const snap = abs(bearing) < 0.57 && gap < (sea ? 1.71 : croc ? 1.12 : 0.76)
  if (ready && (m.auto || canBite)) {
    m.stage = 'eat'
    m.phase = 'Feeding'
    m.age = 0
    m.strike = 1
    speed = sea ? 2.22 : 0
    turn = 0
  }
  return { speed, turn, snap, bearing }
}
