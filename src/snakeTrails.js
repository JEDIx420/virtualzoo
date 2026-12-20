import * as T from 'three'
import { climate } from './climate.js'

const { cos, sin, atan2 } = Math
const { smoothstep, euclideanModulo } = T.MathUtils

// Paths run through the clearings between the rocks. Following the head's
// track by distance lets every small change of direction reach the tail
// without translating a fixed pose across the ground.
const tracks = {
  anaconda: [
    [-1.84, -4.1],
    [-0.42, -4.29],
    [1.2, -3.43],
    [2.97, -3.96],
    [3.47, -5.33],
    [2.7, -6.34],
    [3.17, -7.94],
    [1.79, -8.41],
    [0.13, -7.39],
    [-1.91, -8.53],
    [-3.56, -7.59],
    [-2.89, -6.4],
    [-1.41, -6.34],
    [-1.18, -5.44],
    [-3.19, -5.18],
    [-3.12, -4.13],
  ],
  reticulated: [
    [0.19, -6],
    [1.74, -5.22],
    [1.67, -3.83],
    [2.86, -3.29],
    [3.59, -4.35],
    [2.85, -5.8],
    [3.41, -7.53],
    [2.37, -8.67],
    [0.64, -8.21],
    [-0.86, -8.63],
    [-2.24, -7.47],
    [-3.59, -7.12],
    [-3.03, -5.72],
    [-3.29, -4.09],
    [-1.5, -3.35],
    [0.07, -4.17],
    [-0.99, -5.57],
  ],
  rockpython: [
    [-0.74, -5.6],
    [0.5, -5.4],
    [1.8, -5.85],
    [3.09, -5.14],
    [2.79, -3.89],
    [1.29, -3.51],
    [0.44, -4.38],
    [-1.09, -3.81],
    [-3.06, -3.59],
    [-3.63, -5.07],
    [-3.21, -7.05],
    [-2.1, -8.4],
    [0.37, -8.8],
    [2.19, -8.05],
    [2.09, -7.1],
    [0.91, -6.7],
    [-1.28, -7.29],
    [-2.16, -6.27],
  ],
  cobra: [
    [0.09, -3.9],
    [1.22, -3.33],
    [2.27, -3.81],
    [1.85, -5.01],
    [2.76, -6.01],
    [2.48, -7.12],
    [0.45, -7.35],
    [-0.69, -8.39],
    [-1.78, -7.78],
    [-1.55, -6.18],
    [-2.91, -5.24],
    [-2.83, -3.9],
    [-1.46, -3.64],
    [-1.32, -4.76],
    [-0.44, -5.44],
    [0.31, -5.07],
    [-0.37, -4.44],
  ],
}
// Each species has two forks off the outer trail. The inner routes
// approach different basking sites, cutting across the clearing or
// weaving through the shade. They share the first and last bends so
// a choice at the junction never moves vertebrae already on the trail.
const forks = {
  anaconda: [
    [
      3,
      11,
      [
        [1.97, -4.58],
        [0.41, -5.65],
        [1.52, -6.84],
        [0.82, -7.86],
        [-1.36, -8.35],
        [-3.26, -7.52],
      ],
    ],
    [
      5,
      12,
      [
        [1.86, -6.21],
        [0.89, -5.54],
        [-0.45, -6.19],
        [-0.57, -7.41],
        [-2.11, -8.36],
        [-3.46, -7.26],
        [-2.87, -6.21],
      ],
    ],
  ],
  reticulated: [
    [
      3,
      12,
      [
        [2.99, -4.34],
        [2.11, -6.41],
        [0.66, -7.41],
        [-0.41, -6.98],
        [-1.19, -7.96],
        [-2.98, -7.58],
      ],
    ],
    [
      6,
      14,
      [
        [1.86, -6.83],
        [0.97, -6.83],
        [-0.49, -7.48],
        [-1.84, -6.23],
        [-1.96, -4.94],
        [-3.04, -4.33],
      ],
    ],
  ],
  rockpython: [
    [
      2,
      9,
      [
        [1.29, -4.86],
        [0.55, -3.67],
        [-1.33, -4.22],
        [-3.16, -3.94],
      ],
    ],
    [
      4,
      14,
      [
        [1.38, -3.79],
        [-0.43, -4.5],
        [-2.3, -4.18],
        [-3.09, -5.64],
        [-2.41, -7.42],
        [-1.02, -8.2],
        [0.42, -8.11],
        [1.91, -7.9],
      ],
    ],
  ],
  cobra: [
    [
      3,
      10,
      [
        [1.64, -4.82],
        [0.77, -5.8],
        [-0.51, -6.22],
        [-1.33, -5.43],
        [-1.87, -6.1],
      ],
    ],
    [
      4,
      12,
      [
        [1.54, -5.71],
        [0.24, -6.68],
        [-1.53, -7.32],
        [-2.52, -6.6],
        [-2.21, -5.61],
        [-3.26, -4.22],
      ],
    ],
  ],
}
const trails = {}
for (const [name, nodes] of Object.entries(tracks)) {
  const options = [
    nodes,
    ...forks[name].map(([from, to, waypoints]) => [
      ...nodes.slice(0, from),
      ...waypoints,
      ...nodes.slice(to),
    ]),
  ]
  const paths = options.map((points) => {
    const line = new T.CatmullRomCurve3(
      points.map(([x, z]) => new T.Vector3(x, 0, z)),
      true
    )
    line.arcLengthDivisions = 750
    return { length: line.getLength(), points: line.getSpacedPoints(640) }
  })
  trails[name] = paths
}

function trailSample(out, a, travel) {
  const paths = trails[a.h.id]
  const length = paths[0].length
  const lap = Math.floor(travel / length)
  // The phase offset avoids consecutive copies of a route. Index
  // by travelled distance so the tail still takes the previous passage.
  const uSeed = euclideanModulo((a.feeding.seed ?? 0) + lap * 0.438447, 1)
  const { points } = paths[Math.floor(uSeed * paths.length)]
  const u = (euclideanModulo(travel, length) * 640) / length
  const i = Math.min(639, Math.floor(u))
  out.lerpVectors(points[i], points[i + 1], u - i)
}
// Tangent-aligned, distance-driven bends. Filtering the guide route before
// introducing the travelling wave avoids hard corners in the heavy trunk.
// Every segment reaches the same side of a bend when the head has passed.
const left = new T.Vector3(),
  right = new T.Vector3(),
  before = new T.Vector3(),
  after = new T.Vector3()
const strideBySpecies = {
  anaconda: [0.14, 3.94],
  reticulated: [0.205, 3.41],
  rockpython: [0.144, 3.56],
  cobra: [0.176, 2.33],
}
export function trace(out, a, travel) {
  const [amplitude, wavelength] = strideBySpecies[a.h.id]
  trailSample(left, a, travel - 0.26)
  trailSample(right, a, travel + 0.26)
  trailSample(before, a, travel - 0.51)
  trailSample(after, a, travel + 0.51)
  trailSample(out, a, travel)
  const x = right.x - left.x,
    z = right.z - left.z
  const stretch = Math.hypot(x, z)
  const dx = x / Math.max(0.01, stretch),
    dz = z / Math.max(0.01, stretch)
  const turn = Math.hypot(before.x + after.x - 2 * out.x, before.z + after.z - 2 * out.z)
  const blend = 1 - smoothstep(turn, 0.094, 0.51)
  const phase = (travel * 2 * Math.PI) / wavelength + 0.44 * sin(travel * 0.93) + a.h.slot
  const drift = 0.116 * sin(0.61 * travel) + 0.051 * sin(1.27 * travel)
  const wave = amplitude * (sin(phase) + 0.19 * sin(1.82 * phase + 0.73)) * blend
  const offset = wave + drift * blend
  out.x = out.x * 0.34 + (left.x + right.x) * 0.23 + (before.x + after.x) * 0.1 - offset * dz
  out.z = out.z * 0.34 + (left.z + right.z) * 0.23 + (before.z + after.z) * 0.1 + offset * dx
  return out
}

const p = new T.Vector3(),
  q = new T.Vector3()
// Set up the individual once. Returning to this habitat leaves its head,
// tail history, route choice and digestive state untouched.
export function startTrail(a, random) {
  const f = a.feeding
  f.seed = random()
  f.phase = random() * 23
  const length = trails[a.h.id][0].length
  for (let i = 0; i < 30; i++) {
    const d = random() * length
    trace(p, a, d)
    trace(q, a, d + 0.25)
    if (Math.abs(p.x) < 2.71 && p.z > -7.78 && q.z > p.z - 0.04) {
      a.distance = d
      break
    }
  }
}
export function moveHead(a, spec, dt) {
  const id = a.h.id,
    cobra = id === 'cobra'
  const f = a.feeding,
    t = a.time + spec.offset + (f.phase ?? 0)
  // Long rests alternate with active scent checks and deliberate advances.
  // A rising cobra stops and opens the hood before settling back to travel.
  const sun = smoothstep(sin(((climate.hour - 6) * Math.PI) / 12), -0.22, 0.3)
  const awake = cobra ? sun : id === 'anaconda' ? 0.81 - 0.44 * sun : 1 - 0.85 * sun
  const sated = 1 - smoothstep(a.time, (f.fullUntil ?? -2) - 2, f.fullUntil ?? -2)
  const rhythm = spec.rate * t + spec.phase + 0.55 * sin(0.091 * t) + 0.37 * cos(0.043 * t)
  const activity = 0.47 + 0.37 * cos(rhythm) + 0.13 * cos(0.59 * t) + 0.32 * (awake - 0.5) - 0.78 * sated
  const travel = smoothstep(activity, 0.21, 0.76)
  const alert =
    (1 - 0.8 * sated) *
    (cobra
      ? sun * (1 - travel)
      : smoothstep(0.48 + 0.38 * sin(0.59 * t) + 0.16 * sin(0.91 * t), 0.31, 0.93) * (0.46 + 0.54 * awake))
  const target = a.meal ? 0 : spec.speed * travel * (0.53 + 0.47 * awake) * (0.92 + 0.08 * cos(1.34 * t))
  a.speed = a.meal ? 0 : a.speed + (target - a.speed) * (1 - Math.exp(-dt * 4.3))
  f.drive = (f.drive || 0) + (a.speed / spec.speed - (f.drive || 0)) * (1 - Math.exp(-dt * 2.1))
  // Keep a separate muscle phase so the flank continues moving slightly
  // while braking, but a resting animal does not tread in place.
  f.wave = (f.wave || 0) + dt * f.drive * spec.speed * 2.8
  f.activity =
    sated > 0.5
      ? 'Digesting'
      : a.speed > 0.06
        ? 'Exploring'
        : cobra && alert > 0.6
          ? 'Surveying'
          : sun > 0.63 && !cobra
            ? 'Basking'
            : 'Resting'
  a.distance = (a.distance || 0) + dt * a.speed
  trace(p, a, a.distance - 0.18)
  trace(q, a, a.distance + 0.23)
  const bearing = atan2(q.z - p.z, q.x - p.x)
  trace(p, a, a.distance)
  const scan = sin(0.84 * t + 0.54 * cos(0.73 * t)) * 0.78 + 0.22 * sin(1.44 * t)
  const lift = cobra ? 1.47 : id === 'anaconda' ? 0.154 : 0.198
  const side = scan * (0.016 + 0.034 * travel + 0.081 * alert + (cobra ? 0.052 : 0))
  const stretch = (0.011 + 0.043 * travel + 0.024 * alert) * sin(0.67 * t)
  a.x = p.x + stretch * cos(bearing) - side * sin(bearing)
  a.z = p.z + stretch * sin(bearing) + side * cos(bearing)
  a.yaw = bearing + (0.072 + 0.28 * alert) * scan
  a.y = spec.size * 0.115 + lift * alert + 0.009 * (1 + sin(1.13 * t)) + 0.023 * travel
  a.pitch = 0.037 * cos(0.89 * t) - 0.046 - (cobra ? 0.046 : 0.025) * alert
  a.roll = 0.049 * sin(0.62 * t)
  f.hood = cobra ? smoothstep(alert, 0.14, 0.79) : 0
  f.brace = 0
}

// Pick a strike corridor at the actual head position. Avoid launching a
// catch through the glass, even if the snake is turning at the boundary.
export function strikeSite(a, anchor) {
  const yaw = a.yaw
  let angle = yaw
  for (const delta of [0, 0.52, -0.52, 1, -1, 1.47, -1.47, 2, -2]) {
    angle = yaw + delta
    const x = a.x + 1.74 * cos(angle),
      z = a.z + 1.74 * sin(angle)
    if (Math.abs(x) < 4.28 && z > -9.21 && z < -2.41) break
  }
  const x = a.x + 1.02 * cos(angle),
    z = a.z + 1.02 * sin(angle)
  // Approach the ambush point from open soil. Bias the path away from
  // the head and shorten it near the edge of the slithering shelf.
  const seed = a.time * 0.74 + a.meals * 2.4 + (a.feeding.seed ?? 0) * 6.28
  const target = 2.65 + 0.91 * sin(seed * 1.58)
  const px = x + anchor * cos(angle),
    pz = z + anchor * sin(angle)
  let best,
    bestScore = -Infinity
  for (let n = 0; n < 24; n++) {
    const approach = seed + n * 2.4
    const ux = cos(approach),
      uz = sin(approach)
    const length = Math.min(
      target,
      (4.22 - Math.sign(ux) * px) / Math.abs(ux),
      (uz > 0 ? -2.51 - pz : pz + 9.1) / Math.abs(uz)
    )
    const score = length + Math.min(0, cos(approach - angle) + 0.42) * 3
    if (score > bestScore) {
      best = { originX: a.x, originZ: a.z, yaw: angle, approach, length, x, z }
      bestScore = score
    }
    if (score === target) break
  }
  return best
}
