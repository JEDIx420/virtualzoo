import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { blooms } from './butterflyGarden.js'
import { viewsFor } from './aviaryLayout.js'
import { compact } from './resources.js'
export { butterflyLandscape } from './butterflyGarden.js'

const { sin, cos, PI, atan2, hypot } = Math
const tau = 2 * PI
const { smoothstep } = T.MathUtils
const species = [
  ['Monarch', 0.068, 0xff7a16],
  ['Blue morpho', 0.093, 0x18bcff],
  ['Swallowtail', 0.079, 0xffdc4b],
]

// Map scales, veins and the marginal spots in polar coordinates around the
// wing root. Fore and hind wings occupy opposite halves of the same texture.
function pattern(kind) {
  const W = 128,
    H = 256
  const pixels = new Uint8Array(W * H * 4)
  const color = new T.Color(species[kind][2]).convertLinearToSRGB()
  for (let i = 0; i < W * H; i++) {
    const f = (i % W) / W,
      r = (Math.floor(i / W) % W) / W
    const hind = i >= W * W
    const angle = f * (hind ? 9 : 8) + 0.36 * sin(r * 4 + 4 * f)
    const cell = Math.abs(angle - Math.round(angle))
    const rim = 0.84 + 0.047 * sin(6 * f) + 0.018 * cos(2 * PI * angle)
    const vein = cell < 0.037 || (kind === 0 && Math.abs(r - 0.42 + 0.18 * cos(8 * f)) < 0.021)
    const tip = !hind && kind === 0 && f < 0.32 && r > 0.59 + 0.4 * f
    const stripe = kind === 2 && ((r < 0.68 && (f * 5) % 1 < 0.29) || (r > 0.68 && r < 0.77))
    let ink = r > rim || f < 0.042 || f > 0.961 || tip || stripe || r < 0.1
    const spot =
      (r > rim && hypot((r - rim - 0.069) * 9, cell - 0.47) < 0.29) || (tip && r < rim - 0.045 && cell > 0.24)
    const light =
      (0.83 + 0.08 * sin(54 * angle + 22 * r) + 0.12 * cos(i * 731.167)) *
      (vein ? (kind === 1 ? 0.6 : 0.085) : 1)
    const j = i * 4
    if (kind === 1 && r < rim) ink = f < 0.03 || f > 0.94
    for (const [k, channel] of [color.r, color.g, color.b].entries())
      pixels[j + k] = spot
        ? kind === 2
          ? [255, 196, 65][k]
          : 248
        : ink
          ? [27, 21, 26][k]
          : Math.min(255, 255 * light * channel)
    pixels[j + 3] = 255
  }
  const tex = new T.DataTexture(pixels, W, H)
  tex.colorSpace = T.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

function wings(kind) {
  const pos = [],
    uv = [],
    ix = []
  for (const hind of [false, true]) {
    const outline = hind
      ? [
          [0.51, 0.06],
          [0.72, -0.17],
          [0.63, -0.39],
          [0.46, -0.55],
          [0.25, -0.54],
          [0.09, -0.32],
        ]
      : [
          [0.13, 0.21],
          [0.48, 0.5],
          [0.94, kind === 1 ? 0.47 : 0.64],
          [0.99, 0.4],
          [0.86, 0.11],
          [0.62, -0.082],
          [0.24, -0.13],
        ]
    const arc = new T.CatmullRomCurve3(outline.map(([x, z]) => new T.Vector3(x, 0, z)))
    for (let i = 0; i <= 32; i++) {
      const f = i / 32,
        p = arc.getPoint(f)
      const scallop = 1 - 0.023 * sin(9 * PI * f) ** 2
      if (kind === 2 && hind) p.z -= 0.32 * Math.exp(-1200 * (f - 0.51) ** 2)
      for (const r of [0, 0.52, 1]) {
        pos.push(
          0.019 + p.x * r * scallop,
          0.058 * r * r + (hind ? -0.014 : 0.01),
          p.z * r * scallop + (hind ? -0.04 : 0.08) * (1 - r)
        )
        uv.push(f, (hind ? 0.5 : 0) + 0.005 + r * 0.49)
        const n = pos.length / 3 - 1
        if (i && r) ix.push(n - 4, n - 1, n, n - 4, n, n - 3)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

function bodyShape() {
  const parts = [
    new T.SphereGeometry(1, 7, 5).scale(0.041, 0.043, 0.295).translate(0, 0, -0.056),
    new T.SphereGeometry(0.061, 7, 5).translate(0, 0, 0.18),
  ]
  for (const d of [-1, 1]) {
    parts.push(
      new T.CylinderGeometry(0.011, 0.005, 0.278, 4)
        .rotateX(1.28)
        .rotateY(0.47 * d)
        .translate(0.062 * d, 0.045, 0.31)
    )
    for (let k = 0; k < 3; k++)
      parts.push(
        new T.CylinderGeometry(0.005, 0.008, 0.144, 3)
          .rotateZ(-2.32 * d)
          .translate(0.05 * d, -0.042, 0.135 - k * 0.092)
      )
  }
  return mergeGeometries(parts)
}

function swarm(parent, geometry, material, count, name) {
  const group = new T.InstancedMesh(geometry, material, count)
  group.name = name
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.frustumCulled = false
  parent.add(group)
  return group
}

// Pick a different plant across the gap on each visit. Index by trip so
// even after a long time off-camera the next departure starts on a flower.
function waypoint(m, trip) {
  return m.targets[(trip & 1) * 2 + Number(sin(m.f + trip * 7.19) > 0)]
}

export function createButterflies(h) {
  const root = new T.Group()
  root.name = h.place
  const count = compact ? 10 : 16
  const insects = []
  const views = viewsFor(h)
  const bodies = swarm(
    root,
    bodyShape(),
    new T.MeshLambertMaterial({ color: 0x251719 }),
    count * species.length * blooms.length,
    'Bodies'
  )
  const carriers = species.map(([name, size], kind) => {
    const mat = new T.MeshLambertMaterial({ map: pattern(kind), side: T.DoubleSide, emissive: 0x0d0908 })
    const carrier = swarm(root, wings(kind), mat, count * blooms.length * 2, name)
    for (const [bed, banks] of blooms.entries()) {
      for (let j = 0; j < count; j++) {
        const id = insects.length,
          f = id * 15.371 + 0.25
        const slot = j * 3 + kind
        const targets = banks.map((bank, b) => bank[(Math.floor(slot / 2) + 5 * b) % bank.length])
        const [a, b, c, d] = targets
        const longest = Math.max(a.distanceTo(c), a.distanceTo(d), b.distanceTo(c), b.distanceTo(d))
        const lift = j % 5 === 1 ? 4.2 + 1.92 * cos(f) : 0.76 + 0.48 * sin(f)
        const { eye, target } = views[bed]
        const sweep = j % 3 === 0 ? 0 : 0.74 + 0.22 * sin(id)
        const flybyX = eye[0] * 0.46 + target[0] * 0.54
        const flybyZ = eye[2] * 0.46 + target[2] * 0.54
        insects.push({
          flybyX,
          flybyZ,
          sweep,
          carrier,
          wing: (bed * count + j) * 2,
          id,
          targets,
          radius: size * (1 + 0.105 * sin(id * 1.9)),
          f,
          // The high crossings are slower and longer. Other insects make
          // short nectar runs, opening and closing their wings at the flowers.
          lift,
          duration: longest * 0.36 + 1.9 + 0.53 * cos(f) + 0.47 * lift,
          rest: 2.05 + 1.28 * sin(4 * f),
        })
      }
    }
    return carrier
  })
  const body = new T.Object3D(),
    flap = new T.Matrix4()
  function update(dt, a) {
    for (const m of insects) {
      const { id, radius, f, duration, rest, lift } = m
      const t = a.time + id * 17.141,
        beat = t * (32 + 4 * sin(f)) + 1.4 * sin(t * 4 + f)
      const trip = Math.floor(t / (duration + rest))
      const u = Math.min(1, (t - trip * (duration + rest)) / duration),
        ease = u * u * (3 - 2 * u)
      const from = waypoint(m, trip),
        to = waypoint(m, trip + 1)
      const bendX = (m.flybyX - (from.x + to.x) * 0.5) * m.sweep
      const bendZ = (m.flybyZ - (from.z + to.z) * 0.5) * m.sweep
      // Flatten the travel velocity before the feet touch. The lateral
      // meander changes on every crossing and the bank leads each turn.
      const airborne = sin(PI * u) ** 2
      const glide = smoothstep(sin(3.1 * t + f), 0.65, 0.99) * airborne
      const side = t * 2.79 + sin(0.77 * t + f)
      const yaw = atan2(to.x - from.x, to.z - from.z)
      const drift = airborne * (0.66 * sin(side) + 0.19 * cos(t * 7.61))
      body.position.lerpVectors(from, to, ease)
      body.position.x += drift * cos(yaw) + airborne * bendX
      body.position.z += -drift * sin(yaw) + airborne * bendZ
      body.position.y += 0.026 + airborne * (lift + 0.24 * sin(t * 4 + 0.4 * f) + 0.031 * cos(beat))
      const turn = smoothstep(u, 0, 0.18)
      const tangent = PI * sin(tau * u)
      const forward = 6 * u * (1 - u) + 0.001
      const heading = atan2(
        forward * (to.x - from.x) + bendX * tangent,
        forward * (to.z - from.z) + bendZ * tangent
      )
      const prev = waypoint(m, trip - 1)
      const incoming = atan2(from.x - prev.x, from.z - prev.z)
      const facing =
        yaw +
        atan2(sin(incoming - yaw), cos(incoming - yaw)) * (1 - turn) +
        Math.atan2(sin(heading - yaw), cos(heading - yaw)) * airborne +
        airborne * 0.47 * cos(side)
      body.rotation.set(0.32 * airborne * (2 * u - 1), facing, -0.51 * airborne * sin(side), 'YXZ')
      body.scale.setScalar(radius)
      body.updateMatrix()
      bodies.setMatrixAt(id, body.matrix)
      const motion = smoothstep(Math.min(u, 1 - u), 0, 0.088)
      const open = 0.95 + 0.43 * sin(t * 2 + f)
      const angle = open + motion * (0.39 + (1 - glide) * 0.85 * sin(beat) - open)
      for (let k = 0; k < 2; k++) {
        flap.makeRotationZ(k ? PI - angle : angle).premultiply(body.matrix)
        m.carrier.setMatrixAt(m.wing + k, flap)
      }
    }
    for (const group of carriers) group.instanceMatrix.needsUpdate = true
    bodies.instanceMatrix.needsUpdate = true
  }
  update(0, { time: 0 })
  return { root, update, audio() {} }
}
