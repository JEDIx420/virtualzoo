// Closed cubic B-splines in enclosure metres [horizontal, back, height].
// The control polygon shapes the circuit. No point is a target the animal
// must hit, avoiding the about-faces of a waypoint missed by a few metres.
const loops = {
  shark: [
    [-7, -6.2, 1.9],
    [7, -6.3, 1.4],
    [17, -6.7, 0.45],
    [20, -16, -3.8],
    [10, -21, -1.6],
    [1, -14.9, 2.9],
    [-11, -13.7, 3.95],
    [-19, -17, 1.75],
    [-21, -8.6, 1.9],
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

// Blend neighboring cubic sections once, then resample at near-uniform
// distances. The steering distance stays the same through the tight bends.
function sampleCircuit(knots) {
  const points = []
  for (let i = 0; i <= knots.length * 72; i++) {
    const k = Math.floor(i / 72),
      u = i / 72 - k
    const w = [(1 - u) ** 3, 4 - 6 * u * u + 3 * u ** 3, 1 + 3 * u + 3 * u * u - 3 * u ** 3, u ** 3]
    const p = [0, 0, 0]
    for (let j = 0; j < 4; j++) {
      const q = knots[(k + j) % knots.length]
      for (let c = 0; c < 3; c++) p[c] += (q[c] * w[j]) / 6
    }
    if (!i || hypot(p[0] - points.at(-1)[0], p[1] - points.at(-1)[1]) > 0.25) points.push(p)
  }
  return points
}
for (const [key, points] of Object.entries(loops)) loops[key] = sampleCircuit(points)

export function cruise(a, dt) {
  const { h, x, z, yaw, time: t } = a
  const track = loops[h.id],
    n = track.length
  const joining = a.cursor === undefined
  // Rejoin the patrol on the nearest reachable tangent after steering.
  const start = joining ? 0 : a.cursor - 4
  let best = Infinity,
    idx = 0
  for (let i = start; i < start + (joining ? n : 8); i++) {
    const j = (i + n) % n
    const [px, pz] = track[j]
    const d = (px - x) ** 2 + (pz - z) ** 2
    if (d < best) {
      idx = j
      best = d
    }
  }
  const previous = a.cursor
  a.cursor = idx
  const [gx, gz] = track[idx]
  const [nx, nz] = track[(idx + 1) % n]
  // The route works in either direction. After a chase, pick the tangent
  // that preserves forward momentum instead of undoing the whole turn.
  if (joining) a.course = (nx - gx) * cos(yaw) + (nz - gz) * sin(yaw) < 0 ? -1 : 1
  const look = n + a.course * (h.reef ? 13 : 14)
  const u = limit(
    ((x - gx) * (nx - gx) + (z - gz) * (nz - gz)) / max(0.001, (nx - gx) ** 2 + (nz - gz) ** 2),
    1
  )
  const here = track[(idx + look) % n]
  const next = track[(idx + look + (u < 0 ? -1 : 1)) % n]
  const tx = here[0] + (next[0] - here[0]) * abs(u)
  const tz = here[1] + (next[1] - here[1]) * abs(u)
  const depth = here[2] + (next[2] - here[2]) * abs(u)
  const dx = tx - x,
    dz = tz - z
  const signed = dz * cos(yaw) - dx * sin(yaw)
  const forward = dx * cos(yaw) + dz * sin(yaw)
  const bearing = atan2(signed, forward)
  // Pure pursuit. The circular arc through the guide point starts tangent
  // to the current heading. Rate scales with travel, never with time alone.
  const wave = 0.12 * sin(0.37 * t + cos(t * 0.22)) + 0.075 * sin(0.73 * t)
  const speed = h.pace * (1 + wave + 0.12 * limit(a.y - depth, 1))
  const curvature = forward > 0 ? (2 * signed) / max(1, dx * dx + dz * dz) : Math.sign(bearing) * 0.24
  const target = depth + 0.29 * sin(t * 0.48)
  a.depth += limit((target - a.depth) * 0.55, 0.52) * dt
  if (!joining && idx !== previous && idx % 25 === 0) a.waypoint++
  return { speed, turn: speed * limit(curvature, 0.235), gaze: limit(bearing, 0.8) }
}

// A swimming animal needs room to finish a turn. Forecast the centre of
// the bend and bank away from the glass while there is still room to glide.
export function swimArc(a, b, speed, turn, manual) {
  const { x, z, yaw, h, meal } = a
  const hunting = meal?.stage === 'hunt'
  const minimum = h.reef ? 1.39 : 1.52
  speed = max(speed, minimum)
  const rate = hunting ? 1.32 : 0.81
  const r = hunting ? 2.14 : 3.32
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
  const cap = min(rate, max(minimum, a.speed) / r)
  return { speed, turn: limit(turn, cap) }
}
