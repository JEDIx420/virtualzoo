// Distances in metres. Positive approach offsets place a hunter below
// the tuna before it strikes. Follow through in the same vertical direction.
export const sharkMotion = {
  shark: {
    lead: 3.86,
    curvature: 0.19,
    minimum: 1.52,
    radius: 2.58,
    mouth: 0.18,
    approach: 1.22,
    through: 0.56,
  },
  hammerhead: {
    lead: 3.42,
    curvature: 0.205,
    minimum: 1.39,
    radius: 2.45,
    mouth: 0.18,
    approach: -0.59,
    through: -0.41,
  },
  bullShark: {
    lead: 3.17,
    curvature: 0.23,
    minimum: 1.42,
    radius: 2.3,
    mouth: 0.175,
    approach: 0.46,
    through: 0.26,
  },
  tigerShark: {
    lead: 4.15,
    curvature: 0.18,
    minimum: 1.29,
    radius: 2.63,
    mouth: 0.205,
    approach: 1.13,
    through: 0.49,
  },
}
const { sin, cos, abs, min, max, hypot, atan2 } = Math
const limit = (x, b) => min(b, max(-b, x))

// Keep only a short stretch ahead of each animal. A crossing can follow
// the glass, sweep the far water or cut diagonally into a different lane.
// Changing lanes reverses the next bank without turning the shark on the spot.
function extend(path, id) {
  const { knots, track } = path
  const draw = () => {
    path.seed = (Math.imul(1664525, path.seed) + 1013904223) >>> 0
    return path.seed / 4294967296
  }
  const bull = id === 'bullShark',
    tiger = id === 'tigerShark'
  const side = path.side
  const diagonal = path.straight > 2 || (path.straight > 0 && draw() < 0.43)
  path.straight = diagonal ? 0 : path.straight + 1
  const back = path.back !== diagonal
  const layer = (deep) => {
    if (!deep) return 1.1 + 1.85 * draw()
    if (bull) return -1.23 + draw() * 1.96
    if (tiger) return -4.89 + draw() * 0.85
    if (id === 'hammerhead') return -4.55 + draw() * 1.88
    return -3.73 + draw() * 6.5
  }
  const lane = (deep) =>
    deep ? -(bull ? 15.8 : 16.8) - draw() * (bull ? 4.25 : 5.75) : -6.05 - draw() * 1.86
  const edge = () => (bull ? 14.8 : 15.65) + draw() * (tiger ? 2.85 : 3.85)
  if (!knots.length) {
    knots.push(
      [-side * edge(), lane(!path.back), layer(!path.back)],
      [-side * edge(), lane(path.back), layer(path.back)]
    )
  }
  const far = lane(back)
  const depth = layer(back)
  const opposite = lane(!back)
  const arc = diagonal && path.back && draw() < 0.65
  const first = layer(path.back)
  const second = !diagonal && draw() < 0.37 ? first : layer(back)
  // Leave paired controls on each flank for a body-length turning radius.
  // A nearly level stretch alternates with searches above and below it.
  knots.push(
    [-side * (3 + draw() * 5), arc ? -9 - draw() * 4 : lane(path.back), first],
    [side * (3 + draw() * 5), lane(back), second],
    [side * edge(), far, tiger ? 0.85 + draw() : depth],
    [side * edge(), opposite, tiger ? 0.48 : layer(!back)]
  )
  path.side = -side
  path.back = !back
  // Uniform cubic B-spline. Retain the last three knots so that both
  // tangent and curvature are continuous when the next crossing is added.
  for (let k = 0; k < knots.length - 3; k++) {
    const [p, q, r, s] = knots.slice(k, k + 4)
    for (let i = 0; i < 32; i++) {
      const u = i / 32
      const w = (1 - u) ** 3,
        v = 4 - 6 * u * u + 3 * u ** 3,
        m = 1 + 3 * u + 3 * u * u - 3 * u ** 3,
        n = u ** 3
      const point = []
      for (let j = 0; j < 3; j++) point.push((p[j] * w + q[j] * v + r[j] * m + s[j] * n) / 6)
      track.push(point)
    }
  }
  knots.splice(0, knots.length - 3)
}

// Link propulsion and speed. A group of loaded beats precedes a softer
// glide. Two periods keep consecutive surges from being identical.
export function cruiseEffort(time) {
  return 0.5 + 0.5 * sin(0.79 * time + 0.78 * sin(0.34 * time))
}

export function cruise(a, dt) {
  const { h, x, z, yaw, time: t } = a
  const c = cos(yaw),
    s = sin(yaw)
  const joining = a.cursor === undefined
  if (joining) {
    // A feed or manual swim can finish anywhere. Pick up the closest
    // forward line in the animal's current half of the enclosure.
    a.swimPath = {
      seed: Math.round((t - dt + x * 0.8 + z * 1.7) * 100003),
      side: c < 0 ? -1 : 1,
      back: z < -14,
      straight: 0,
      knots: [],
      track: [],
    }
    extend(a.swimPath, h.id)
    a.cursor = 0
  }
  const { track } = a.swimPath
  if (track.length - a.cursor < 75) {
    track.splice(0, a.cursor)
    a.cursor = 0
    extend(a.swimPath, h.id)
  }
  let best = Infinity,
    idx = a.cursor,
    along = 0
  // Project locally so crossing an older trail never switches the animal
  // to the wrong branch. Only the first projection searches the full span.
  for (let j = a.cursor; j < (joining ? track.length - 1 : a.cursor + 9); j++) {
    const [px, pz] = track[j],
      [nx, nz] = track[j + 1]
    const vx = nx - px,
      vz = nz - pz
    const u = max(0, min(1, ((x - px) * vx + (z - pz) * vz) / (vx * vx + vz * vz)))
    const d = (px + vx * u - x) ** 2 + (pz + vz * u - z) ** 2
    if (d < best) {
      best = d
      idx = j
      along = u
    }
  }
  if (!joining && Math.floor(idx / 16) !== Math.floor(a.cursor / 16)) a.waypoint++
  a.cursor = idx
  if (joining && track.length - idx < 60) extend(a.swimPath, h.id)
  const motion = sharkMotion[h.id]
  let lead = motion.lead + 0.37 * a.speed + min(4, 0.53 * Math.sqrt(best))
  let j = idx
  while (j < track.length - 2) {
    const [px, pz] = track[j],
      [qx, qz] = track[j + 1]
    const length = hypot(qx - px, qz - pz)
    if (lead < length * (1 - along)) {
      along += lead / length
      break
    }
    lead -= length * (1 - along)
    along = 0
    j++
  }
  const here = track[j],
    next = track[j + 1]
  const dx = here[0] + along * (next[0] - here[0]) - x
  const dz = here[1] + along * (next[1] - here[1]) - z
  const depth = here[2] + along * (next[2] - here[2])
  const signed = dz * c - dx * s
  const forward = dx * c + dz * s
  const bearing = atan2(signed, forward)
  // Pure pursuit expresses turning as curvature, in radians per metre.
  const curvature = forward > 0 ? (2 * signed) / max(1, dx * dx + dz * dz) : Math.sign(bearing) * 0.24
  const wave = 0.094 * sin(0.37 * t + cos(0.22 * t)) + 0.185 * (cruiseEffort(t - 0.66) - 0.5)
  const speed = h.pace * (1 + wave + 0.115 * limit(a.y - depth, 1) - 0.047 * min(1, 5 * abs(curvature)))
  const target = depth + 0.26 * sin(t * 0.48)
  a.depth += limit((target - a.depth) * 0.5, 0.52) * dt
  const maxCurve = motion.curvature + 0.036 * min(1, best * 0.32)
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
  const { minimum, radius: huntRadius } = sharkMotion[h.id]
  speed = max(speed, minimum)
  const rate = hunting ? 1.24 : 0.81
  const r = hunting ? huntRadius : 3.32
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
