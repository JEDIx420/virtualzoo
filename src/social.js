import { angle, bounds, clamp, grove, smooth } from './simulation.js'

const { abs, cos, sin, min, max, hypot, atan2 } = Math

// Rear, nose and half-width of the load-bearing body. Exclude the flexible
// tail and trunk. The long snout on a gharial needs its own clearance.
const shapes = {
  crocodile: [-1.56, 1.76, 0.55],
  gharial: [-1.46, 2.16, 0.46],
  mugger: [-1.28, 1.31, 0.49],
  alligator: [-1.19, 1.21, 0.45],
  tiger: [-0.54, 0.9, 0.41],
  lion: [-0.54, 0.95, 0.44],
  elephant: [-1.02, 1.73, 1.01],
  hippo: [-1.26, 1.25, 0.88],
  zebra: [-0.74, 0.86, 0.325],
  giraffe: [-0.99, 1.21, 0.4],
  stag: [-0.52, 0.66, 0.26],
  camel: [-0.92, 1.09, 0.42],
  kangaroo: [-0.21, 0.35, 0.22],
  panda: [-0.34, 0.41, 0.325],
}

function shape(a) {
  return shapes[a.h.variant] || shapes[a.h.id]
}

// Distance between two oriented capsules. Clamp the closest point along
// the first spine, then solve again if the second point falls past an end.
export function clearance(a, b, x = a.x, z = a.z, yaw = a.yaw) {
  const [rear, front, radius] = shape(a)
  const s = a.scale || 1,
    t = b.scale || 1
  const cx = cos(yaw),
    cz = sin(yaw)
  const bx = cos(b.yaw),
    bz = sin(b.yaw)
  const dx = b.x - x,
    dz = b.z - z
  const u = dx * cx + dz * cz,
    v = dx * bx + dz * bz
  const dot = cx * bx + cz * bz
  const d = 1 - dot * dot
  let p = d > 1e-7 ? clamp((u - v * dot) / d, rear * s, front * s) : 0
  const q = clamp(dot * p - v, rear * t, front * t)
  p = clamp(u + q * dot, rear * s, front * s)
  return hypot(dx + bx * q - cx * p, dz + bz * q - cz * p) - radius * (s + t)
}

// Penalise a passing lane that exits the bank, or cuts through the island.
// Check this when choosing a side, not again halfway through a pass.
function room(a, yaw, distance) {
  const { width, front, back } = bounds(a.h)
  const x = a.x + cos(yaw) * distance,
    z = a.z + sin(yaw) * distance
  let edge = min(width - abs(x), front - z, z - back)
  if (a.h.wet) edge = min(edge, hypot(x - grove.x, z - grove.z) - grove.r)
  return clamp(edge - 0.7, -4, 0)
}

// A resident occupies a swept capsule rather than a single point. Steer
// towards the nearer tangent of its predicted outline before the bodies
// meet. Keep enough forward motion for a walking turn or a swimming arc.
export function steerClear(owner, a, speed, turn, gaze, manual) {
  const [rear, front, radius] = shape(a)
  const s = a.scale || 1
  const heavy = a.h.id === 'elephant' || a.h.id === 'hippo' || a.h.id === 'giraffe' || a.h.id === 'camel'
  const hunting = owner.meal?.stage === 'hunt'
  const assist = manual && speed > 0.02 && !turn
  a.advancing = manual && speed > 0.02
  if (!assist) a.course = null
  if (assist && a.course != null) {
    const error = angle(a.course - a.yaw)
    turn = clamp(error * 1.65, -1, 1)
    if (abs(error) < 0.02 && abs(a.turn) < 0.06) a.course = null
  }
  if (manual && !assist) a.escapeUntil = 0
  const cx = cos(a.yaw),
    cz = sin(a.yaw),
    nose = front * s
  const meal = owner.meal
  let vacate = false
  const subject = meal ? meal.recipient || owner : owner.player || owner
  const throwActive = meal && !meal.live && meal.stage !== 'eat'
  if ((throwActive || (!meal && subject.advancing)) && !manual && subject !== a && !a.rest) {
    const dx = subject.x - a.x,
      dz = subject.z - a.z
    const distance = hypot(dx, dz)
    const yielding = throwActive
      ? distance < (heavy ? 4.8 : 3.9) || hypot(meal.x - a.x, meal.z - a.z) < (heavy ? 3.25 : 2.75)
      : dx * cos(subject.yaw) + dz * sin(subject.yaw) < 0 && clearance(a, subject) < 0.53
    if (yielding) {
      // If a player comes too close or a throw lands inside the group,
      // walk clear diagonally under the companion's own drive.
      const flank = Math.sign(dx * cz - dz * cx) || 1
      const bearing = atan2(-dz, -dx)
      const theta = bearing - flank * 0.48
      const error = angle(theta - a.yaw)
      const departure = clamp(error * 1.8, -1.06, 1.06)
      if (!(a.time < a.escapeUntil)) {
        speed = a.h.pace * (0.23 + 0.78 * smooth((2.11 - abs(error)) / 1.64))
        vacate = true
        gaze = turn = departure
        a.wait = 0
      }
    }
  }
  if (speed <= 0.02 && (!hunting || abs(turn) < 0.05)) return { speed, turn, gaze }
  const rate = hunting && !vacate ? 2.04 : heavy ? 0.81 : 1.22
  if (a.time < a.escapeUntil && owner.meal?.stage !== 'eat')
    return {
      speed: min(0.8 * a.h.pace, max(0.4, speed)),
      turn: a.escapeTurn * rate,
      gaze: a.escapeTurn * 0.45,
      escaping: true,
    }
  const pace = max(a.speed, speed)
  const roam = !manual && (!meal || vacate)
  const feeding = hunting && !meal.live && (meal.recipient || owner) === a
  const lookAhead = clamp(1.65 * pace, 0.95, 2.1)
  if (roam && room(a, a.yaw, lookAhead) < -0.6) {
    const right = room(a, a.yaw + 0.96, lookAhead),
      left = room(a, a.yaw - 0.96, lookAhead)
    const sign = abs(right - left) < 0.12 ? Math.sign(turn) || 1 : right > left ? 1 : -1
    return { speed: min(speed, a.h.pace * 0.69), turn: sign * rate, gaze: sign * 0.52, escaping: vacate }
  }
  let pressure = 0,
    guide = turn,
    brake = 1,
    avoiding,
    side
  for (let i = -1; i < owner.hunters.length; i++) {
    const b = i < 0 ? owner : owner.hunters[i]
    if (a === b) continue
    const dx = b.x - a.x,
      dz = b.z - a.z
    const t = b.scale || 1
    const ahead = dx * cx + dz * cz
    if (dx * dx + dz * dz > 169) continue
    if (roam && a.plan) {
      const g = a.plan
      const dist = hypot(b.x - (g.via ? g.viaX : g.x), b.z - (g.via ? g.viaZ : g.z))
      if (dist < (front + radius) * (s + t) * 0.87 && b.speed < 0.29) {
        if (g.via) g.via = false
        else a.plan = null
      }
    }
    if (ahead < 0) continue
    const bx = cos(b.yaw),
      bz = sin(b.yaw)
    const dot = cx * bx + cz * bz
    const width = radius * (s + t)
    const closing = pace - b.speed * dot
    if (closing < 0.01) continue
    const gap = clearance(a, b)
    const margin = feeding ? 0.04 : width * (hunting ? 0.17 : 0.43) + 0.19
    const look = nose * 0.84 + width * 0.94 + closing * (hunting ? 0.75 : heavy ? 2.07 : 1.72)
    if (gap > look || (feeding && gap > 0.26)) continue
    const predict = clamp(gap / closing, 0, hunting ? 0.58 : 1.36)
    const cross = cx * bz - cz * bx
    const lateral = dz * cx - dx * cz
    // Project the two ends of the other spine to contact time, then
    // find both edges of the angular interval it blocks.
    const base = rear * t + b.speed * predict,
      tip = front * t + b.speed * predict
    const x = ahead + base * dot,
      z = lateral + base * cross
    const u = ahead + tip * dot,
      v = lateral + tip * cross
    if (max(x, u) < 0.1) continue
    const r = width + margin
    const da = Math.asin(min(1, r / max(0.01, hypot(x, z))))
    const db = Math.asin(min(1, r / max(0.01, hypot(u, v))))
    const heading1 = atan2(z, max(0.02, x)),
      heading2 = atan2(v, max(0.02, u))
    const lo = min(heading1 - da, heading2 - db),
      hi = max(heading1 + da, heading2 + db)
    const aim = turn * 0.44
    if (lo > max(aim, 0) || hi < min(aim, 0)) continue
    const strength = smooth((look - gap) / (look * 0.7))
    const parallel = dot > 0.64 && b.speed > 0.1
    const urgency = strength * (parallel ? 0.74 : 1) * smooth((ahead + 0.12) / width)
    if (urgency <= pressure) continue
    let direction
    if (a.passing === i && a.passUntil > a.time) direction = a.passSide
    else {
      const span = min(max(ahead + width, assist ? 3.5 : 0), 8)
      const left = room(a, a.yaw + max(-1.4, lo), span)
      const right = room(a, a.yaw + min(1.4, hi), span)
      // A near head-on meeting resolves to both animals' own right.
      // For crossing paths prefer to pass behind the moving animal.
      const bias = dot < -0.66 ? 0.19 : -cross * min(0.79, max(0, b.speed))
      direction = abs(hi - aim) - right < abs(lo - aim) - left + bias ? 1 : -1
    }
    const edge = direction > 0 ? hi : lo
    const desired = clamp(edge * 2.24, -rate, rate)
    if (manual && !assist) {
      brake = min(brake, 1 - smooth((0.53 * pace + 0.2 - gap) / (0.53 * pace + 0.2)))
      continue
    }
    pressure = urgency
    guide = direction > 0 ? max(turn, desired) : min(turn, desired)
    avoiding = i
    side = direction
    const tight = smooth((abs(edge) - 0.25) / 1.15)
    brake = 1 - urgency * (0.08 + 0.58 * tight)
  }
  if (pressure > 0) {
    if (assist && a.course == null) a.course = a.yaw
    a.passing = avoiding
    a.passSide = side
    a.passUntil = a.time + 0.63
    turn += (guide - turn) * pressure
    if (!hunting) gaze += (turn * 0.44 - gaze) * pressure
  }
  return { speed: speed * brake, turn, gaze, escaping: vacate || (roam && pressure > 0.23) }
}

// A late cut-in may leave the two bodies too close for a turn in place.
// Keep the nearer end planted and walk the other end around it. The
// centre describes an arc dictated by the turn, never a separation impulse.
function pivot(owner, a, x, z, yaw) {
  const [rear, front] = shape(a)
  const { width, back, front: shore } = bounds(a.h)
  const s = a.scale || 1
  for (const anchor of [0, rear * s, front * s]) {
    const px = x + anchor * (cos(yaw) - cos(a.yaw)),
      pz = z + anchor * (sin(yaw) - sin(a.yaw))
    if (
      abs(px) > width ||
      pz < back ||
      pz > shore ||
      (a.h.wet && hypot(px - grove.x, pz - grove.z) < grove.r)
    )
      continue
    let free = true
    for (let i = -1; i < owner.hunters.length; i++) {
      const b = i < 0 ? owner : owner.hunters[i]
      if (a === b || abs(px - b.x) > 7 || abs(pz - b.z) > 7) continue
      if (clearance(a, b, px, pz) < min(0.055, clearance(a, b, x, z, yaw)) - 1e-7) {
        free = false
        break
      }
    }
    if (free) {
      a.x = px
      a.z = pz
      return true
    }
  }
  return false
}

export function limitTravel(owner, a, x, z, yaw) {
  const edge = 0.055
  for (let i = -1; i < owner.hunters.length; i++) {
    const b = i < 0 ? owner : owner.hunters[i]
    if (a === b || abs(a.x - b.x) > 7 || abs(a.z - b.z) > 7) continue
    const gap = clearance(a, b)
    if (gap >= edge) continue
    const old = min(edge, clearance(a, b, x, z, yaw))
    if (gap >= old - 1e-7) continue
    if (!(a.time < a.escapeUntil)) {
      const left = clearance(a, b, x, z, yaw - 0.12)
      const right = clearance(a, b, x, z, yaw + 0.12)
      const ahead = clearance(a, b, x + 0.1 * cos(yaw), z + 0.1 * sin(yaw), yaw)
      const wall = room(a, yaw, 1.5) < -0.34
      const l = room(a, yaw - 1.37, 2),
        r = room(a, yaw + 1.37, 2)
      a.escapeTurn = right >= left ? 1 : -1
      if (wall && abs(l - r) > 0.1 && max(left, right) < old + 0.005) a.escapeTurn = r > l ? 1 : -1
      if (!wall && ahead >= max(left, right) - 0.01 && ahead >= old) a.escapeTurn = 0
      if (a.course != null && a.passUntil > a.time && room(a, yaw + a.passSide * 0.9, 2) > -0.5)
        a.escapeTurn = a.passSide
      a.escapeUntil =
        a.time + (wall ? 1.45 : a.escapeTurn ? (owner.meal?.stage === 'hunt' ? 0.59 : 0.9) : 0.72)
      if (a.course == null) a.passUntil = 0
      if (!owner.meal) a.plan = null
    }
    if (a.yaw !== yaw && pivot(owner, a, x, z, yaw)) return
    a.yaw = yaw
    a.turn = 0
    if (clearance(a, b) >= old - 1e-7) continue
    a.x = x
    a.z = z
    return
  }
}
