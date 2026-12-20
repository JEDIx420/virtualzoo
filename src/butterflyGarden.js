import * as T from 'three'
import { compact } from './resources.js'
import { plant } from './botany.js'
import { aviaryNet, distanceToWalk } from './aviaryLandscape.js'

const { sin, cos, PI, hypot } = Math
const tau = 2 * PI

// Focal beds sit just outside the handrails, with a second layer behind them.
// Each flower tip is also an exact landing coordinate for the flight solver.
const beds = [
  [
    [-4.6, -2.7],
    [2.3, -4.6],
    [1.6, -9.1],
    [6.1, -7.8],
  ],
  [
    [-9.1, -9.2],
    [-10.6, -13.7],
    [-5.9, -15.4],
    [-14.3, -18.7],
  ],
  [
    [-0.4, -20.3],
    [-3.4, -24.2],
    [1.3, -25.3],
    [-8.1, -25.6],
  ],
  [
    [10.7, -26.8],
    [8.8, -20.8],
    [12.2, -17.4],
    [7.5, -14.7],
  ],
]
const petals = [0xf93460, 0xff8844, 0xffc929, 0xe265b9, 0xfff6db, 0xa889ff]
export const blooms = beds.map((pairs, j) =>
  pairs.map(([x, z], k) => {
    const tips = []
    for (let i = 0; i < 33; i++) {
      const a = 2.4 * i + k + j * 12,
        r = 0.236 * Math.sqrt(i + 0.3)
      const px = x + r * cos(a),
        pz = z + r * sin(a)
      if (distanceToWalk(px, pz) < 2.25) continue
      const y = 1.82 + 0.32 * sin(a * 3.7) - 0.48 * r + 0.28 * sin(2 * x + z)
      tips.push(new T.Vector3(px, y, pz))
    }
    return tips
  })
)

// Slender bending stems carry alternating leaves with folded central veins.
// Both endpoints stay on the axis, so a rotated stem meets its own bloom.
function flowerStem() {
  const path = new T.CatmullRomCurve3([
    new T.Vector3(),
    new T.Vector3(0.066, 0.48, -0.023),
    new T.Vector3(0, 1, 0),
  ])
  const g = new T.TubeGeometry(path, 6, 0.006, 5)
  const p = Array.from(g.attributes.position.array),
    ix = Array.from(g.index.array)
  const colors = Array(p.length).fill(0.62)
  for (let k = 0; k < 8; k++) {
    const f = 0.12 + k * 0.1,
      a = k * 2.4,
      base = path.getPointAt(f)
    for (let j = 0; j <= 4; j++) {
      const u = j / 4,
        size = 0.35 - 0.17 * f,
        d = size * u
      for (let rib = -1; rib <= 1; rib++) {
        const w = rib * size * 0.21 * sin(PI * u)
        p.push(
          base.x + cos(a) * d + sin(a) * w,
          base.y + d * (0.9 - u + 0.32 * sin(k)) + 0.24 * Math.abs(w),
          base.z + sin(a) * d - cos(a) * w
        )
        const c = (rib === 0 ? 1 : 0.44) * (0.45 + 0.55 * u)
        colors.push(c * 0.87, c, c * 0.64)
        const n = p.length / 3 - 1
        if (j && rib > -1) ix.push(n - 4, n - 1, n, n - 4, n, n - 3)
      }
    }
  }
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

// A cupped central ridge and ribbed pigmentation keep the ray florets
// legible at the short focal distance of the Macro camera.
function blossom() {
  const p = [],
    col = [],
    ix = []
  for (let k = 0; k < (compact ? 12 : 16); k++) {
    const a = k * 2.4,
      r = 0.76 + 0.16 * cos(k * 7)
    const hue = 0.8 + 0.16 * sin(k * 11)
    for (let j = 0; j <= 5; j++) {
      const f = j / 5,
        d = 0.13 + f * r
      for (const side of [-1, 0, 1]) {
        const w = side * [0.05, 0.104, 0.148, 0.168, 0.14, 0.045][j]
        const cup = f * (0.46 - 0.61 * f + 0.21 * sin(k)) + k * 0.005 + Math.abs(w) * 0.36
        p.push(cos(a) * d - sin(a) * w, cup, sin(a) * d + cos(a) * w)
        const rim = hue * (side ? 0.99 : 0.83)
        col.push(rim * (0.33 + f * 0.85), rim * (0.14 + f), rim * (0.31 + 0.91 * f))
        const n = p.length / 3 - 1
        if (j && side > -1) ix.push(n - 4, n - 1, n, n - 4, n, n - 3)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  return g
}

// Darken the base of the pollen cup. The spiral of seed heads only
// needs fragment detail on the few flowers at the front of the bed.
function pollen() {
  const m = new T.MeshLambertMaterial({ color: 0xffb72c })
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec3 seed;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      seed = position;
    `
      )
    s.fragmentShader =
      'varying vec3 seed;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float r = length(seed.xz);
      float t = atan(seed.z,seed.x+.00001);
      float pin = sin(13.*t + 32.*r)*sin(21.*t - 46.*r);
      float disc = smoothstep(-.48,.84,seed.y);
      float light = .8 + .36*pin*(1.-smoothstep(.025,.15,fwidth(r)));
      diffuseColor.rgb *= mix(vec3(.37,.16,.09),vec3(1.,.94,.53),disc)*light;
    `
      )
  }
  return m
}

export function butterflyLandscape(parent, h, data, batch, random) {
  const { add, finish } = batch(parent, data)
  const rnd = random(7138)
  const { mats, geo } = data
  geo.daisy ??= blossom()
  geo.pollen ??= new T.IcosahedronGeometry(1, compact ? 1 : 2)
  geo.stalk ??= flowerStem()
  mats.stalk ??= new T.MeshLambertMaterial({ color: 0x73943e, vertexColors: true, side: T.DoubleSide })
  mats.pollen ??= pollen()
  mats.daisy ??= new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  for (const [b, tips] of blooms.flat().entries()) {
    const palette = petals[(b * 5 + Math.floor(b / 4)) % petals.length]
    for (const { x, y, z } of tips) {
      const r = rnd(0.082, 0.148)
      add('stalk', x, 0, z, 1, y, 1, rnd(0, tau), rnd() < 0.55 ? 0xacc5a6 : 0xffffff)
      add('daisy', x, y, z, r, r, r, rnd(0, tau), rnd() < 0.8 ? palette : 0xffde80, rnd(-0.24, 0.24))
      add('pollen', x, y + 0.017, z, r * 0.29, 0.019, r * 0.29)
      if (rnd() < 0.33) add('fern', x, 0, z, 0.74, y * 1.34, 0.74, rnd(0, tau), 0xa1cd76)
    }
  }
  // Tall palms form a graduated canopy against the curved mesh. Keep
  // clear, sunlit air above the flowers so the small silhouettes read.
  const tips = blooms.flat().map((t) => t[0])
  for (let i = 0; i < 32; i++) {
    const x = i < 12 ? -19 + i * 3.5 : (i % 2 ? -1 : 1) * rnd(17, 21.4)
    const z = i < 12 ? rnd(-40, -36) : rnd(-36, -3)
    const r = rnd(1.54, 2.68)
    plant(add, i % 3 ? 'palm' : 'tree', x, -0.2, z, r, r * 1.25, r, i, 0xc5ed9c)
    add('cliff', x, -0.62, z, 3.5, r * 1.48, 2.9, i, 0x9aa58d)
  }
  for (let j = 0; j < 1080; j++) {
    const x = rnd(-22, 22),
      z = rnd(-42, -1.5),
      d = distanceToWalk(x, z)
    if (d < 2.21) continue
    const edge = d < 4 || tips.some((t) => hypot(x - t.x, z - t.z) < 2.43)
    const r = rnd(0.65, 1.51),
      size = edge ? r * 0.63 : r
    const green = new T.Color(0x8cbd4f).multiplyScalar(rnd(0.63, 1.33))
    if (!edge && j % 7 === 0) {
      const s = rnd(0.072, 0.13)
      add('stalk', x, 0, z, 1, size, 1, j)
      add('daisy', x, size, z, s, s, s, j, petals[j % petals.length], rnd(-0.6, 0.6))
      add('pollen', x, size + 0.014, z, s * 0.26, s * 0.21, s * 0.26)
    } else if (j % 9 === 2) {
      plant(add, 'ginger', x, 0, z, size, size, size, j, green)
      add('bloom', x, 0, z, size, size * 1.55, size, j)
    } else if (!edge && j % 5 === 1) {
      plant(add, 'bush', x, 0, z, r, r * 1.66, r, j, green)
    } else if (j % 6 === 3) add('stone', x, -0.15, z, r, size * 0.54, r, j, 0xa6a38a)
    else add(j % 3 ? 'blades' : 'fern', x, 0, z, r, size * 1.59, r, j, green)
  }
  // Surround each bed with low groundcover. Keep the flower heads and
  // flight lanes clear at eye height, including the telephoto view.
  for (const [cx, cz] of beds.flat()) {
    for (let i = 0; i < 28; i++) {
      const a = i * 2.4,
        d = 0.52 * Math.sqrt(i + 0.64)
      const x = cx + cos(a) * d,
        z = cz + sin(a) * d
      if (distanceToWalk(x, z) < 2.06) continue
      const r = rnd(0.56, 1.09)
      add(i % 3 ? 'fern' : 'blades', x, 0, z, r, r * 0.96, r, a, i % 2 ? 0x8cab5a : 0xbdd978)
    }
  }
  aviaryNet(parent, mats.iron)
  finish()
}
