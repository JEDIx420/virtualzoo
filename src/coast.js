import * as T from 'three'

const { sin, cos, PI, abs, exp } = Math
const { smoothstep } = T.MathUtils

// The estuary has broad sand waves and a shallow outer bank. At the reef,
// two shelves of sand fall away towards a deeper channel between them.
export function bedHeight(x, z, estuary) {
  const edge = smoothstep(abs(x) + 1.35 * sin(z * 0.32), 24, 35)
  const bend = x + cos(0.28 * z) * 2.44
  const bars = 0.5 + 0.5 * sin(0.64 * z + 0.14 * x + 0.32 * sin(0.7 * x))
  if (estuary)
    return (
      -9.25 + 6.8 * edge + 1.15 * bars * bars + 0.55 * sin(0.37 * bend + 0.22 * z) + 0.6 * cos(0.51 * bend)
    )
  return -12.9 + 3.17 * smoothstep(abs(bend), 2, 13) + 0.42 * bars + 0.31 * cos(0.77 * x + 0.23 * z)
}

export function shapeBed(geo, estuary) {
  const { position, color } = geo.attributes
  const sand = new T.Color(estuary ? 0xc4d9a8 : 0x93e6df),
    silt = new T.Color(estuary ? 0x668465 : 0x1e7599)
  const c = new T.Color()
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i)
    const height = bedHeight(x, z, estuary)
    position.setY(i, height)
    const field = estuary ? 0.4 + 0.15 * (height + 9) : 0.24 * (-height - 9)
    c.copy(sand).lerp(silt, smoothstep(field + 0.08 * sin(0.94 * x + z), 0.12, 1.25))
    color.setXYZ(i, c.r, c.g, c.b)
  }
  geo.computeVertexNormals()
}

// Sweep tapering cross sections along a curved axis. Parallel transport
// keeps the flutes down a root continuous as the axis bends and forks.
function sweep(g, points, radius, color, n = 14, sides = 7) {
  const curve = new T.CatmullRomCurve3(points)
  const frames = curve.computeFrenetFrames(n, false)
  const p = new T.Vector3()
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const center = curve.getPointAt(t)
    for (let j = 0; j < sides; j++) {
      const angle = (j * 2 * PI) / sides
      const r = radius(t) * (1 + 0.056 * sin(angle * 3 + t * 5))
      p.copy(center)
        .addScaledVector(frames.normals[i], cos(angle) * r)
        .addScaledVector(frames.binormals[i], sin(angle) * r)
      const k = g.point(p.x, p.y, p.z, color, 0.73 + 0.24 * cos(angle * 2 + t * 6) + 0.18 * sin(3 * angle))
      if (i) {
        const b = j === sides - 1 ? k - j : k + 1
        g.tri(k - sides, b - sides, k, b - sides, b, k)
      }
    }
  }
  return curve
}

export function mangrove(g, rng) {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const z = -12 - i * 8.4 + rng(-2, 2)
      const trunk = new T.Vector3(side * rng(29, 33), 13, z)
      const knee = new T.Vector3(side * rng(29.8, 32), rng(5.6, 8), z + 1)
      sweep(g, [trunk, new T.Vector3(side * 30.5, 9, z + 0.45), knee], (t) => 1.24 - 0.75 * t, 0x685239)
      for (let j = 0; j < 10; j++) {
        const angle = j * 2.4,
          reach = rng(2.2, 5.3)
        const footZ = z + 1 + sin(angle) * reach
        const footX = side * (31.9 + cos(angle) * 2.15)
        const rootBase = bedHeight(footX, footZ, true) - 0.34
        const start = knee.clone().lerp(trunk, rng(0, 0.93))
        const elbow = new T.Vector3(side * rng(29.9, 34), start.y - rng(0.99, 2.7), footZ)
        const foot = new T.Vector3(footX, rootBase, footZ)
        const r = rng(0.17, 0.51)
        const color = [0x726747, 0x514534, 0x665139][j % 3]
        const root = sweep(
          g,
          [
            start,
            elbow,
            elbow
              .clone()
              .lerp(foot, 0.55)
              .add(new T.Vector3(0.6 * side, -0.34, 0.33)),
            foot,
          ],
          (t) => r * (1 - 0.69 * t),
          color
        )
        for (let k = 0; k < 3; k++) {
          const from = root.getPointAt(rng(0.12, 0.71))
          const x = side * rng(29.8, 34.9),
            zz = from.z + rng(-2.7, 2.7)
          const end = new T.Vector3(x, bedHeight(x, zz, true) - 0.21, zz)
          const mid = from.clone().lerp(end, 0.46)
          mid.z += rng(-1, 1)
          sweep(g, [from, mid, end], (t) => r * (0.44 - 0.37 * t), color, 8, 5)
        }
      }
    }
  }
  return g.build()
}

// Folds and channels in the sand collect short, arching blades of eelgrass.
export function eelgrass(g, rng) {
  for (let i = 0; i < 18; i++) {
    const angle = i * 2.4,
      height = rng(0.46, 1.13)
    const x = rng(-0.19, 0.19),
      z = rng(-0.16, 0.16)
    const breadth = rng(0.019, 0.046),
      lean = rng(0.32, 0.76)
    for (let j = 0; j <= 6; j++) {
      const t = j / 6
      const width = breadth * (1 - 0.94 * t ** 3)
      const d = lean * t * t
      const y = height * (t - 0.24 * t ** 3)
      for (const sign of [-1, 1]) {
        const k = g.point(
          x + d * cos(angle) + width * sign * sin(angle),
          y,
          z + d * sin(angle) - width * sign * cos(angle),
          0x8cbb47,
          0.18 + t * 1.32
        )
        if (j && sign === 1) g.tri(k - 3, k - 2, k, k - 3, k, k - 1)
      }
    }
  }
  return g.build()
}

// Pectoral disc, projecting rostrum, raised eyes and a tapering whip tail.
// +X points forward. Chord and thickness diminish towards each swept tip.
export function eagleRay(g) {
  const n = 32
  for (let j = -32; j <= 32; j++) {
    const z = j / 32,
      span = abs(z)
    const skull = exp(-72 * z * z)
    const front = 0.49 + 0.21 * skull - 0.91 * span ** 1.49
    const back = -0.51 + 0.52 * span - 0.45 * span ** 3
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * PI) / n
      const x = back + (0.5 + 0.5 * cos(a)) * (front - back)
      const h = 0.035 * (1 - span) + 0.095 * exp(-24 * z * z) + 0.026 * (1 - span) ** 2
      const camber =
        0.037 * (1 - span) - 0.04 * span ** 2 + 0.015 * cos(a) - 0.073 * skull * smoothstep(x, 0.4, 0.7)
      const y = camber + h * sin(a) * (1 - 0.48 * skull * smoothstep(x, 0.26, 0.69))
      const k = g.point(x, y, z * 1.14, i <= n / 2 ? 0x364051 : 0xe3dac6)
      if (j > -32) {
        const b = i === n - 1 ? k - i : k + 1
        g.tri(k - n, b - n, k, b - n, b, k)
      }
    }
  }
  for (const side of [-1, 1]) {
    const eyeZ = side * 0.113
    sweep(
      g,
      [
        new T.Vector3(0.346, 0.11, eyeZ),
        new T.Vector3(0.435, 0.112, eyeZ),
        new T.Vector3(0.498, 0.053, eyeZ),
      ],
      (t) => 0.053 * sin(PI * t),
      0x44453c,
      8,
      10
    )
    sweep(
      g,
      [new T.Vector3(0.451, 0.118, eyeZ), new T.Vector3(0.451, 0.118, eyeZ + side * 0.044)],
      (t) => 0.024 * sin(PI * t),
      0x060e18,
      6,
      9
    )
  }
  sweep(
    g,
    [
      new T.Vector3(-0.41, 0.047, 0),
      new T.Vector3(-0.68, 0.033, 0),
      new T.Vector3(-1.14, -0.041, 0),
      new T.Vector3(-2.3, -0.082, 0),
    ],
    (t) => 0.005 + 0.013 * (1 - t) + 0.056 * exp(-t * 17),
    0x263034,
    25,
    8
  )
  const a = g.point(-0.41, 0.135, 0, 0x273035),
    b = g.point(-0.58, 0.2, 0, 0x334453),
    c = g.point(-0.59, 0.075, 0, 0x303947)
  g.tri(a, b, c)
  return g.build()
}
