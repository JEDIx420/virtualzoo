import { angle, clamp, damp, ground, smooth } from './simulation.js'
import { sharkMotion } from './swim.js'

const { sin, cos, hypot, atan2, abs, max, min, PI } = Math
// The jaw stops on the surface of the prey. A deer presents much less
// depth to a side-on attack than to an approach from behind.
export function contactDistance(h, hunter, meal) {
  const scale = hunter.scale || 1
  if (h.id === 'tiger' || h.id === 'lion') {
    const depth =
      meal.food === 'Deer' || meal.food === 'Goat' ? 0.15 + 0.28 * abs(cos(meal.yaw - hunter.yaw)) : 0.09
    return 1.12 * scale + depth
  }
  return h.reach * scale
}

// Leave room for a turn between a release and the edge of the run.
// The two exposed sandbars flank the crocodile pool. Never ask a goat to
// cross the channel or a fish to swim over the planted island.
const zones = {
  pool: [3.8, 12.1, -22.6, -7.9],
  bank: [-13.6, -0.4, -5.8, -3.92],
  sandbar: [-7, -2.35, -26.8, -25.05],
  range: [-13.7, 13.7, -22.5, -4.8],
  ocean: [-18, 18, -31, -9.4],
}

function releaseSite(a, food, seed) {
  const zone = a.h.ocean ? 'ocean' : a.h.wet ? (food === 'Live fish' ? 'pool' : 'bank') : 'range'
  const hunters = [a, ...(a.hunters || [])]
  const clearance = { pool: 4.4, bank: 5.2, range: 5.8, ocean: 8 }[zone]
  // Sample across the open terrain, taking the first clear site instead of
  // always driving the prey into the corner farthest from the hunters.
  let best,
    bestGap = -Infinity
  for (let n = 0; n < 24; n++) {
    const u = (0.78 + seed * 0.41 + n * 0.754878) % 1
    const v = (0.52 + seed * 0.63 + n * 0.56984) % 1
    const area = zone === 'bank' && cos(seed + n * 2.4) < -0.25 ? 'sandbar' : zone
    const [left, right, back, front] = zones[area]
    const land = zone === 'bank'
    const x = left + (right - left) * (0.09 + 0.82 * u)
    const z = back + (front - back) * (land ? 0.2 + 0.6 * v : 0.09 + 0.82 * v)
    const gap = min(
      ...hunters.map((hunter) => hypot(x - hunter.x, z - hunter.z) - a.h.reach * (hunter.scale || 1))
    )
    if (gap <= bestGap) continue
    bestGap = gap
    const yaw = land ? (u < 0.5 ? 0 : PI) : atan2(0.5 - v, 0.5 - u) + 0.94 * sin(seed + n)
    best = { zone: area, x, z, yaw }
    if (gap >= clearance) break
  }
  return best
}

export function release(a, food) {
  const seed = a.time * 0.7 + a.meals * 2.38
  const { zone, x, z, yaw } = releaseSite(a, food, seed)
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
    seed,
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
  else if (m.zone === 'ocean') {
    const deep = a.h.id === 'hammerhead'
    const lagoon = a.h.id === 'tigerShark'
    const depth = deep ? -1.65 : lagoon ? 0.47 : 1.52
    const dodge = smooth(m.escape / 0.9) * (deep ? -1.64 : lagoon ? -0.83 : 0.67)
    m.y = depth + dodge + 0.55 * sin(m.age * 1.37) + 0.16 * cos(m.age * 2.33)
  } else m.y = ground(a.h, m.x, m.z)
}
function evade(a, m, dt) {
  const ocean = m.zone === 'ocean',
    fish = m.zone === 'pool'
  const goat = m.food === 'Goat'
  const deer = m.food === 'Deer' || goat
  const [left, right, back, front] = zones[m.zone]
  const { x, z, age: t, seed } = m
  const dx = x - a.x,
    dz = z - a.z
  // Compute the escape direction from all approaching bodies, with a
  // stronger response to the closest jaws. A flanker can turn a deer
  // back across the pride even if the playable male is standing still.
  let gap = hypot(dx, dz) - a.h.reach
  let fx = 0,
    fz = 0,
    closing = 0,
    crossing = Infinity,
    evadeTo
  const threat = (hunter) => {
    const distance = max(0.01, hypot(x - hunter.x, z - hunter.z))
    const near = distance - a.h.reach * (hunter.scale || 1)
    const vx = (x - hunter.x) / distance,
      vz = (z - hunter.z) / distance
    // Commit to one side before running head-on into a blocker.
    if (
      deer &&
      m.zone === 'range' &&
      distance < 3.1 &&
      distance < crossing &&
      -vx * cos(m.yaw) - vz * sin(m.yaw) > 0.84
    ) {
      const cross = vx * sin(m.yaw) - vz * cos(m.yaw)
      const side = abs(cross) > 0.05 ? -Math.sign(cross) : sin(seed) > 0 ? 1 : -1
      crossing = distance
      evadeTo = m.yaw + side * 1.42
    }
    const approach = max(0, (cos(hunter.yaw) * vx + sin(hunter.yaw) * vz) * hunter.speed)
    const weight = (1 + 0.21 * approach) / max(0.5, near + 0.65) ** 2
    fx += vx * weight
    fz += vz * weight
    gap = min(gap, near)
    closing = max(closing, approach * smooth((6.4 - near) / 2.2))
  }
  threat(a)
  a.hunters?.forEach(threat)
  const alarm = ocean ? 4.6 : fish ? 2.4 : deer ? 3.85 : 3
  const startled = gap < alarm || t > 5.9 || (closing > a.h.pace * 1.8 && gap < alarm + 2)
  if (startled || m.escape > 0) m.escape += dt
  const fatigue = smooth((m.escape - 1.2) / 6)
  const bolt = m.escape > 0
  const burst = ocean
    ? a.h.id === 'hammerhead'
      ? 4.1
      : 4.56
    : fish
      ? 2.66
      : goat
        ? 3.58
        : deer
          ? 4.15
          : 2.92
  const cruise = ocean ? 1.18 : fish ? 0.52 : 0.32 * smooth(cos(t * 2.1 + seed) + 0.25)
  const desired = bolt ? burst * (1 - 0.68 * fatigue) * (0.91 + 0.09 * cos(m.escape * 6.1)) : cruise
  // Steer away from the hunter, choosing a flanking run when a boundary
  // cuts off the direct escape. Arc into the turn before reaching the wall.
  const away = atan2(fz, fx)
  // Tuna turn in sweeps with brief evasive kicks. Keep their speed up
  // through the turn so a shark can lead a moving target.
  const weave = ocean
    ? sin(t * 1.68 + seed) + 0.24 * sin(t * 3.78 + seed)
    : sin(t * 2.46 + seed) + 0.26 * sin(t * 5.16 + seed)
  const aim = bolt ? away + 0.56 * weave : m.course + 0.52 * weave
  let vx = cos(aim),
    vz = sin(aim)
  const margin = min(3.7, 0.62 + m.speed * 0.78)
  const repel = (d) => 2.54 * smooth(1 - d / margin)
  vx += repel(x - left) - repel(right - x)
  vz += repel(z - back) - repel(front - z)
  if (m.zone === 'bank' || m.zone === 'sandbar') {
    vz = clamp(vz * 0.23 + ((front + back) * 0.5 - z) * 2, -0.6, 0.6)
    if (abs(vx) < 0.28) vx = cos(m.yaw)
  } else if (bolt && hypot(vx, vz) < 0.72) {
    // If the escape vector points straight into a boundary, peel off
    // sideways before the forward and repulsion forces cancel out.
    const side = sin(seed) > 0 ? 1 : -1
    vx -= side * sin(aim)
    vz += side * cos(aim)
  }
  if (evadeTo !== undefined && (!m.dodgeUntil || t > m.dodgeUntil + 0.28)) {
    m.dodgeUntil = t + 0.38
    m.dodgeYaw = evadeTo
  }
  const desiredYaw = t < m.dodgeUntil ? m.dodgeYaw : atan2(vz, vx)
  const err = angle(desiredYaw - m.yaw),
    agility = fish ? 6.8 : goat ? 4.8 : deer ? 3.95 : ocean ? 2.02 : 6.4
  m.turn = damp(m.turn, clamp(err * (ocean ? 4 : 7), -agility, agility), ocean ? 7 : 12, dt)
  m.yaw = angle(m.yaw + m.turn * dt)
  const speed = damp(m.speed, desired * (0.37 + 0.63 * smooth(1.83 - abs(err))), 7.5, dt)
  m.x = clamp(x + cos(m.yaw) * speed * dt, left, right)
  m.z = clamp(z + sin(m.yaw) * speed * dt, back, front)
  m.speed = hypot(m.x - x, m.z - z) / dt
  level(a, m)
}

// Resolve one bite against the leading edge of the prey. An animal
// crossing the escape line cannot claim the catch with its shoulder.
function intercept(a, m, canBite) {
  const h = a.h
  let score = Infinity,
    winner
  function consider(hunter) {
    if (hunter === a.player && hunter.manual > 0 && !hunter.snapping) return
    const dx = m.x - hunter.x,
      dz = m.z - hunter.z
    const reach = contactDistance(h, hunter, m)
    const gap = hypot(dx, dz) - reach
    const err = abs(angle(atan2(dz, dx) - hunter.yaw))
    if (err > (h.ocean ? 0.19 : h.wet ? 0.23 : 0.245)) return
    if (gap > (h.ocean ? 0.19 : h.wet ? 0.14 : 0.05)) return
    if (h.ocean && (gap < -0.18 || abs(a.y - m.y - sharkMotion[h.id].mouth) > 0.36)) return
    const miss = abs(gap) + err * reach * 0.8
    if (miss < score) {
      score = miss
      winner = hunter
    }
  }
  if (m.auto || canBite) consider(a)
  a.hunters?.forEach(consider)
  if (!winner) return false
  if (winner !== a) m.winner = winner
  m.stage = 'eat'
  m.phase = 'Feeding'
  m.age = 0
  m.strike = 1
  return true
}

// Limit compression before the bite. A deer can turn broadside or
// reverse into an approaching cat during the same simulation step.
export function keepClear(a, m) {
  if (a.h.ocean) return
  const dx = a.x - m.x,
    dz = a.z - m.z
  const gap = hypot(dx, dz)
  const facing = abs(angle(atan2(-dz, -dx) - a.yaw))
  const distance = contactDistance(a.h, a, m)
  const margin = distance * (1 - 0.44 * smooth((facing - 0.28) / 1.25))
  if (gap < margin) {
    a.x = m.x + (gap ? dx / gap : -cos(a.yaw)) * margin
    a.z = m.z + (gap ? dz / gap : -sin(a.yaw)) * margin
  }
}

// Return motion intent. The regular simulator applies inertia, tests bounds
// and advances the skeleton. Capture requires real contact and facing.
export function pursue(a, m, dt, steerTo, manualSpeed, manualTurn, canBite) {
  evade(a, m, dt)
  if (!a.h.ocean) {
    keepClear(a, m)
    a.hunters?.forEach((hunter) => {
      // Project the target away from the muzzle if it has turned back
      // between substeps. Companion movement is constrained in groups.js.
      const dx = m.x - hunter.x,
        dz = m.z - hunter.z
      const d = hypot(dx, dz),
        reach = contactDistance(a.h, hunter, m)
      if (d < reach && d > 0 && abs(angle(atan2(dz, dx) - hunter.yaw)) < 0.25) {
        const [left, right, back, front] = zones[m.zone]
        m.x = clamp(hunter.x + (dx * reach) / d, left, right)
        m.z = clamp(hunter.z + (dz * reach) / d, back, front)
        level(a, m)
      }
    })
  }
  const h = a.h,
    sea = h.ocean,
    croc = h.id === 'crocodile'
  const dx = m.x - a.x,
    dz = m.z - a.z,
    dist = hypot(dx, dz),
    gap = dist - contactDistance(h, a, m)
  const bearing = angle(atan2(dz, dx) - a.yaw)
  // A missed strike leaves the tuna beside the head. Continue past it
  // and bank for another pass instead of swimming forever with the prey
  // inside the turning radius.
  if (sea && m.auto && gap < -0.34 && m.age > (m.passUntil || 0)) {
    m.passUntil = m.age + 1.31
    m.bank = bearing < 0 ? -1 : 1
  }
  const passing = sea && m.auto && m.age < m.passUntil
  const watch = m.age < 0.62 && !sea
  const chase = m.escape > 0
  const strikeDistance = sea ? 2.6 : croc ? 1.95 : 1.47
  m.stalk = !chase
  m.strike = damp(
    m.strike,
    passing ? 0 : smooth((strikeDistance - gap) / strikeDistance) * smooth(1.21 - abs(bearing)),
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
  const lead = clamp(gap / max(2, h.sprint - (sea ? 0.25 : -0.24) * m.speed), 0, sea ? 1.16 : 0.52)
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
    if (!chase && croc && m.zone === 'pool' && a.hunters?.length) {
      const rival = a.hunters[0]
      const behind = dist - hypot(m.x - rival.x, m.z - rival.z)
      speed *= 1 + 0.62 * smooth((behind - 0.25) / 1.25)
    }
    if (watch) speed *= smooth((m.age - 0.26) / 0.36)
    if (!chase && !sea) speed *= 0.9 + 0.1 * sin(m.age * 3.3)
    if (chase && gap < 1.22) speed = min(speed, max(sea ? 1.2 : 0.39, m.speed + max(0, gap) * 2.74 + 0.69))
    // Yield before the physical separation pass when another hunter
    // is cutting across the pursuit line.
    for (const other of a.hunters || []) {
      const dx = other.x - a.x,
        dz = other.z - a.z
      const ahead = dx * cos(a.yaw) + dz * sin(a.yaw)
      if (ahead <= 0 || ahead > dist || ahead > 4.5) continue
      const lateral = abs(dx * sin(a.yaw) - dz * cos(a.yaw))
      const near = smooth(1 - lateral / (croc ? 1.72 : 1.13)) * smooth((4.4 - ahead) / 2.36)
      const closing = speed - other.speed * cos(a.yaw - other.yaw)
      speed *= 1 - 0.87 * near * smooth(closing / 2.2)
    }
    if (sea) {
      // Make a broad approach, then accelerate up through the target.
      // Bleed speed when the tuna evades instead of orbiting at full power.
      const aligned = smooth((1.04 - err) / 0.84)
      const depthGap = abs(m.y + sharkMotion[h.id].mouth - a.y)
      const diveBrake = smooth((gap - depthGap * 2.35 + 1.25) / 1.52)
      speed = 1.91 + max(0, speed - 1.91) * aligned * diveBrake
      const flank = abs(bearing) > 1.36 && gap < 3
      if (flank) speed = h.pace * 1.15
    } else if (chase && gap < 1.75) {
      const radial = m.speed * cos(m.yaw - a.yaw)
      // Brake before contact, conserving forward travel if the prey is
      // still running in the same direction.
      speed = min(speed, max(0.28, radial + 0.48 + max(0, gap) * 2.18))
    }
  }
  if (sea) {
    const { approach, mouth } = sharkMotion[h.id]
    const target = m.y + mouth - approach * smooth((gap - 0.7) / 4.6)
    a.depth += clamp((target - a.y) * 4.3, -1.85, 1.85) * dt
  }
  if (passing) {
    speed = h.pace * 1.63
    turn = m.bank * 1.04
    a.depth -= dt * 0.61
    return { speed, turn, snap: false, bearing }
  }
  const snap = abs(bearing) < 0.57 && gap < (sea ? 1.71 : croc ? 1.12 : 0.76)
  if (intercept(a, m, canBite)) {
    speed = sea ? 2.22 : 0
    turn = 0
  }
  return { speed, turn, snap, bearing }
}
