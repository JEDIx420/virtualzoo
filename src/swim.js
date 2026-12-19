// Closed cubic B-splines in enclosure metres [horizontal, back, height].
// The control polygon shapes the circuit. No point is a target the animal
// must hit, avoiding the about-faces of a waypoint missed by a few metres.
const loops = {
  shark: [
    [-7, -6.2, 1.9],
    [7, -6.3, 1.4],
    [17, -6.7, 0.45],
    [20.7, -17.2, -3.8],
    [10, -21, -1.6],
    [1, -14.9, 2.9],
    [-10, -16.2, 3.95],
    [-17.5, -20.8, 1.75],
    [-21, -9.7, 1.9],
  ],
  hammerhead: [
    [-6, -6.7, 2.4],
    [5, -6.3, 1.1],
    [15, -7.2, -0.4],
    [17, -16.7, -2.53],
    [8.5, -24.5, -3.72],
    [-8, -24, -4.25],
    [-18, -14.9, -2.14],
    [-14, -8, 1.4],
  ],
}
const { sin, cos, abs, min, max, hypot, atan2 } = Math
const limit = (x, b) => min(b, max(-b, x))

// First integrate the length of a cubic spline, then resample from that
// distance table. A fixed look-ahead in metres works even at the seam,
// where the first control point is also the last one.
function sampleCircuit(knots) {
  const points = []
  const lengths = [0]
  for (let i = 0; i <= knots.length * 72; i++) {
    const k = Math.floor(i / 72),
      u = i / 72 - k
    const w = [(1 - u) ** 3, 4 - 6 * u * u + 3 * u ** 3, 1 + 3 * u + 3 * u * u - 3 * u ** 3, u ** 3]
    const p = [0, 0, 0]
    for (let j = 0; j < 4; j++) {
      const q = knots[(k + j) % knots.length]
      for (let c = 0; c < 3; c++) p[c] += (q[c] * w[j]) / 6
    }
    if (i) {
      const prev = points[i - 1]
      lengths.push(lengths[i - 1] + hypot(p[0] - prev[0], p[1] - prev[1]))
    }
    points.push(p)
  }
  const total = lengths.at(-1)
  const count = Math.ceil(total / 0.25)
  let j = 0
  const track = Array.from({ length: count }, (_, i) => {
    const distance = (total * i) / count
    while (lengths[j + 1] < distance) j++
    const u = (distance - lengths[j]) / (lengths[j + 1] - lengths[j])
    return points[j].map((x, k) => x + (points[j + 1][k] - x) * u)
  })
  return { track, spacing: total / count }
}
for (const [key, points] of Object.entries(loops)) loops[key] = sampleCircuit(points)

// Link propulsion and speed. A group of loaded beats precedes a softer
// glide. Two periods keep consecutive surges from being identical.
export function cruiseEffort(time) {
  return 0.5 + 0.5 * sin(0.79 * time + 0.78 * sin(0.34 * time))
}

export function cruise(a, dt) {
  const { h, x, z, yaw, time: t } = a
  const { track, spacing } = loops[h.id]
  const n = track.length
  const c = cos(yaw),
    s = sin(yaw)
  const joining = a.cursor === undefined
  const start = joining ? 0 : a.cursor - 4
  let best = Infinity,
    idx = 0,
    along = 0
  // Project the centre of the animal onto each candidate segment. This
  // gives a fractional cursor even when swimming the loop in reverse.
  for (let i = start; i < start + (joining ? n : 9); i++) {
    const j = (i + n) % n
    const [px, pz] = track[j]
    const [nx, nz] = track[(j + 1) % n]
    const vx = nx - px,
      vz = nz - pz
    const u = max(0, min(1, ((x - px) * vx + (z - pz) * vz) / (vx * vx + vz * vz)))
    const d = (px + vx * u - x) ** 2 + (pz + vz * u - z) ** 2
    if (d < best) {
      idx = j
      best = d
      along = u
    }
  }
  const previous = a.cursor
  a.cursor = idx
  const [gx, gz] = track[idx]
  const [nx, nz] = track[(idx + 1) % n]
  // Rejoin a forward tangent after a feeding pass, with more lead while
  // returning from a detour. This avoids overshooting the route on entry.
  if (joining) a.course = (nx - gx) * c + (nz - gz) * s < 0 ? -1 : 1
  const lead = (h.reef ? 3.42 : 3.86) + 0.37 * a.speed + min(4, 0.53 * Math.sqrt(best))
  const goal = (idx + along + (a.course * lead) / spacing + n) % n
  const j = Math.floor(goal),
    f = goal - j
  const here = track[j],
    next = track[(j + 1) % n]
  const dx = here[0] + f * (next[0] - here[0]) - x
  const dz = here[1] + f * (next[1] - here[1]) - z
  const depth = here[2] + f * (next[2] - here[2])
  const signed = dz * c - dx * s
  const forward = dx * c + dz * s
  const bearing = atan2(signed, forward)
  // Pure pursuit expresses turning as curvature, in radians per metre.
  const curvature = forward > 0 ? (2 * signed) / max(1, dx * dx + dz * dz) : Math.sign(bearing) * 0.24
  const wave = 0.094 * sin(0.37 * t + cos(0.22 * t)) + 0.185 * (cruiseEffort(t - 0.66) - 0.5)
  const speed = h.pace * (1 + wave + 0.115 * limit(a.y - depth, 1) - 0.047 * min(1, 5 * abs(curvature)))
  const target = depth + 0.26 * sin(t * 0.48)
  a.depth += limit((target - a.depth) * 0.5, 0.52) * dt
  if (!joining && idx !== previous && idx % 25 === 0) a.waypoint++
  const maxCurve = (h.reef ? 0.205 : 0.19) + 0.036 * min(1, best * 0.32)
  return { speed, turn: speed * limit(curvature, maxCurve), gaze: limit(bearing, 0.8) }
}

// A swimming animal needs room to finish a turn. Forecast the centre of
// the bend and bank away from the glass while there is still room to glide.
export function swimArc(a, b, speed, turn, manual) {
  const { x, z, yaw, h, meal } = a
  const hunting = meal?.stage === 'hunt'
  // Depth control lives upstream of the horizontal steering update.
  // Begin rising as the keeper releases a prepared fish. Limit vertical
  // travel per metre of forward motion so a deep animal cannot shoot
  // straight up under a meal or slide sideways through a steep descent.
  const dt = min(0.1, max(0, a.time - (a.swimTime ?? a.time)))
  const depth = a.swimDepth ?? a.depth
  if (dt && (hunting || meal?.stage === 'flight')) {
    const desired = meal.stage === 'flight' && !manual ? meal.y + 0.12 : a.depth
    const climb = dt * max(0.55, a.speed) * (meal.live ? 0.57 : 0.43)
    a.depth = depth + limit(desired - depth, climb)
  }
  a.swimTime = a.time
  a.swimDepth = a.depth
  const minimum = h.reef ? 1.39 : 1.52
  speed = max(speed, minimum)
  const rate = hunting ? 1.24 : 0.81
  const r = hunting ? (h.reef ? 2.45 : 2.58) : 3.32
  const current = max(a.speed, speed)
  const radius = max(r, current / rate)
  const c = cos(yaw),
    s = sin(yaw)
  const dx = b.width - abs(x),
    dz = min(b.front - z, z - b.back)
  const outwardX = x > 0 ? 1 : -1,
    outwardZ = z - b.back > b.front - z ? 1 : -1
  const margin = (dot) => 0.24 + radius * (1 - Math.sqrt(max(0, 1 - dot * dot))) + 0.46 * current * dot
  const edge = (dot, d) => (dot > 0 ? max(0, min(1, margin(dot) + 1 - d)) : 0)
  const wallX = edge(c * outwardX, dx),
    wallZ = edge(s * outwardZ, dz)
  let danger = max(wallX, wallZ)
  // If both faces of a corner are close, choose a single way out.
  // Commit to the bank until the nose is pointed away from both walls.
  const clear = radius * 2.26 + 2
  const corner = dx < clear && dz < clear
  if ((manual || (!meal && dx < 7.1)) && corner && c * outwardX > 0 && s * outwardZ > 0) {
    // Bending away from one wall uses more clearance along the other
    // wall. Start at least one full turn diameter ahead in the corner.
    danger = max(danger, min(1, clear - max(dx, dz)))
  }
  if (!a.bankAway && danger > 0) {
    const vx = corner ? -outwardX / max(0.1, dx) : wallX ? -outwardX : 0
    const vz = corner ? -outwardZ / max(0.1, dz) : wallZ ? -outwardZ : 0
    const cross = c * vz - s * vx
    const towardCenter = s * x - c * (z + 18)
    a.bankAway = Math.sign(abs(cross) < 0.06 ? towardCenter : cross) || 1
  }
  if (a.bankAway) {
    const exit = corner ? max(c * outwardX, s * outwardZ) : dx < dz ? c * outwardX : s * outwardZ
    if (exit < -0.18 || min(dx, dz) > clear) a.bankAway = 0
    else if (corner || a.bankEngaged || danger > 0.34) {
      a.bankEngaged = true
      danger = max(danger, min(1, 1 + exit * 4))
    } else if (!danger) a.bankAway = 0
    if (!a.bankAway) a.bankEngaged = false
  }
  if (danger > 0) {
    speed += danger * (max(minimum, h.pace) - speed)
    turn += danger * (a.bankAway * rate - turn)
  }
  // If placed facing out of the tank exactly on a boundary, forward
  // displacement is clamped to zero. Reserve steering to clear that wall.
  const pinned = danger > 0 && min(dx, dz) < 0.02
  const cap = min(rate, max(pinned ? minimum : 0, a.speed) / r)
  return { speed, turn: limit(turn, cap) }
}
