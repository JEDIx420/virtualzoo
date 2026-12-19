import * as T from 'three'
import { scales } from './snakeSkin.js'

const { abs, sin, cos, PI, max, min, floor } = Math
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const sphere = new T.SphereGeometry(1, 22, 16)
const dark = new T.MeshStandardMaterial({ color: 0x170f08, roughness: 0.35 })
const iris = new T.MeshStandardMaterial({ color: 0x8e6728, roughness: 0.19, metalness: 0.27 })
const pupil = new T.MeshStandardMaterial({ color: 0x050607, roughness: 0.074 })
const glint = new T.MeshBasicMaterial({ color: 0xfef4d2 })
const pink = new T.MeshStandardMaterial({ color: 0x753344, roughness: 0.27, side: T.DoubleSide })
const ivory = new T.MeshStandardMaterial({ color: 0xe5cea4, roughness: 0.53 })
const tongue = new T.MeshStandardMaterial({ color: 0x382335, roughness: 0.24 })
const skin = new T.MeshStandardMaterial({
  vertexColors: true,
  bumpMap: scales(true),
  bumpScale: 0.00123,
  roughness: 0.41,
})

function mesh(parent, geometry, material) {
  const object = new T.Mesh(geometry, material)
  object.castShadow = object.receiveShadow = true
  parent.add(object)
  return object
}
const colors = {
  anaconda: [0x555d2c, 0x363919, 0xc3ad62, 0xa15420, 0x191610],
  reticulated: [0x998654, 0x715434, 0xe1c789, 0x895927, 0x23190e],
  rockpython: [0x785231, 0x865130, 0xe0be83, 0xc79a55, 0x2f180f],
  cobra: [0x786534, 0x4b4528, 0xbc975d, 0xa48649, 0x211b0c],
}
for (const id of Object.keys(colors)) colors[id] = colors[id].map((c) => new T.Color(c))

// Cross-sections through the skull from occipital scales to the rostrum.
// Forward, half-width, roof, lip seam, lower jaw. The eye bulge is a
// change in the supraocular contour, not a second spherical head.
const rows = [
  [-0.08, 0.018, 0.013, -0.01, 0.016],
  [0, 0.097, 0.088, -0.004, 0.078],
  [0.12, 0.143, 0.109, 0.002, 0.089],
  [0.26, 0.162, 0.112, 0.004, 0.093],
  [0.45, 0.154, 0.118, 0.001, 0.093],
  [0.56, 0.146, 0.129, -0.002, 0.091],
  [0.63, 0.143, 0.128, -0.006, 0.088],
  [0.72, 0.125, 0.108, -0.01, 0.082],
  [0.87, 0.112, 0.09, -0.012, 0.067],
  [0.957, 0.091, 0.077, -0.01, 0.052],
  [0.991, 0.054, 0.048, -0.007, 0.034],
  [1, 0.019, 0.033, -0.006, 0.023],
]
function contour(t) {
  const v = t * (rows.length - 1)
  const n = min(floor(v), rows.length - 2),
    f = v - n
  return rows[n].map((b, i) => {
    const a = rows[max(0, n - 1)][i],
      c = rows[n + 1][i],
      d = rows[min(n + 2, rows.length - 1)][i]
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
  })
}

function plate(id, bottom) {
  const geo = new T.BufferGeometry()
  const [dorsal, side, lip, orange, black] = colors[id]
  const positions = [],
    uv = [],
    colorsOut = [],
    indices = []
  const n = 96,
    stride = 97
  const c = new T.Color()
  for (let i = 0; i <= n; i++) {
    const [x, half, rise, line, depth] = contour(i / n)
    for (let j = 0; j < stride; j++) {
      const angle = (j / (stride - 1) - 0.5) * PI * 2
      const t = abs(angle)
      const outside = t < PI * 0.5
      const y = cos(angle),
        z = sin(angle)
      const edge = abs(z)
      const vertical = outside ? Math.pow(max(y, 0), 0.76) * (bottom ? depth : rise) : y * 0.014
      const cheek = bottom ? 0.978 : 1
      const seam = line - 0.009 * smooth(0.46 - x, 0, 0.29)
      const axial =
        0.466 * x - (bottom ? 0.006 : 0) * smooth(x, 0.74, 0.92) + (x > 0.975 ? 0.006 : 0) * (0.5 - abs(y))
      const height = seam + (bottom ? -vertical - 0.0015 : vertical)
      positions.push(axial, height, z * half * cheek)
      uv.push(x, angle / PI + 0.5)
      if (!outside)
        c.setHex(bottom ? 0x68303b : 0x542436).multiplyScalar(0.83 + 0.14 * sin(32 * x + angle * 2.45))
      else {
        c.copy(dorsal).lerp(side, smooth(t, 0.5, 1.16))
        const distance = height / rise + 0.05 * cos(x * 18)
        if (id === 'reticulated') {
          c.lerp(black, 0.93 * (1 - smooth(edge, 0.025, 0.067)))
          c.lerp(black, (1 - smooth(abs(distance - 0.48 - 0.12 * x), 0.04, 0.091)) * smooth(edge, 0.5, 0.94))
        }
        if (id === 'anaconda') {
          const band = distance - (0.1 + 0.69 * x)
          c.lerp(black, (1 - smooth(abs(band), 0.12, 0.19)) * smooth(edge, 0.4, 0.75))
          c.lerp(orange, (1 - smooth(abs(band), 0.066, 0.099)) * smooth(edge, 0.48, 0.74))
        }
        if (id === 'rockpython') {
          const arrow = abs(edge - 0.84 + 0.86 * x + 0.139 * sin(6 * x))
          c.lerp(lip, 1 - smooth(arrow, 0.07, 0.14))
          c.lerp(
            black,
            0.71 * (1 - smooth(abs(distance - 0.44 - 0.22 * x), 0.08, 0.15)) * smooth(edge, 0.45, 0.86)
          )
        }
        if (id === 'cobra') {
          c.lerp(
            black,
            0.79 * (1 - smooth(abs(distance - 0.36 - 0.16 * x), 0.09, 0.17)) * smooth(edge, 0.51, 0.86)
          )
        }
        c.lerp(lip, bottom ? 0.83 + 0.1 * sin(6 * x) : 1 - smooth(y, 0.11, 0.28))
        // Larger keratin plates along the closed lip, smaller scales aft.
        const sutures = abs(((x * 11 + 0.21 * y + 0.114 * sin(x * 13)) % 1) - 0.5)
        c.multiplyScalar(1 - 0.43 * (1 - smooth(sutures, 0.015, 0.096)) * (1 - smooth(y, 0.19, 0.34)))
        c.multiplyScalar(
          0.983 +
            0.058 * sin(134 * x + angle * 13) * cos(x * 49 + angle * 16) +
            0.057 * sin(32 * x + 21 * angle)
        )
        if (y < 0.067) c.lerp(black, 0.91)
      }
      colorsOut.push(c.r, c.g, c.b)
      const a = i * stride + j
      if (i < n && j < stride - 1) {
        const b = a + stride,
          c = a + 1,
          d = b + 1
        if (bottom) indices.push(a, b, c, c, b, d)
        else indices.push(a, c, b, c, d, b)
      }
    }
  }
  geo.setIndex(indices)
  for (const [name, arr, size] of [
    ['position', positions, 3],
    ['color', colorsOut, 3],
    ['uv', uv, 2],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(arr, size))
  geo.computeVertexNormals()
  return geo
}

function ellipsoid(parent, material, x, y, z, w, h, d) {
  const node = mesh(parent, sphere, material)
  node.position.set(x, y, z)
  node.scale.set(w, h, d)
  return node
}

function teeth(parent, bottom, cobra) {
  const geo = new T.BufferGeometry(),
    points = [],
    index = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const [x, w, , seam] = contour(0.25 + 0.046 * i)
      const fang = cobra && !bottom && i === 11
      const size = fang ? 0.061 : 0.018 + 0.009 * sin(i * 0.19)
      const base = points.length / 3
      for (let j = 0; j <= 5; j++) {
        const u = j / 5
        for (let k = 0; k < 6; k++) {
          const radius = (1 - u) * (fang ? 0.012 : 0.0057)
          const ang = (k * PI) / 3
          points.push(
            0.466 * x - size * 0.29 * u * u + radius * cos(ang),
            seam + (bottom ? 1 : -1) * (-0.006 + u * size),
            side * w * (0.926 - 0.067 * u) + radius * sin(ang)
          )
          const a = base + j * 6 + k,
            b = base + j * 6 + ((k + 1) % 6)
          if (j < 5) {
            if (bottom) index.push(a, a + 6, b, b, a + 6, b + 6)
            else index.push(a, b, a + 6, b, b + 6, a + 6)
          }
        }
      }
    }
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return mesh(parent, geo, ivory)
}

function eyes(parent, id, s) {
  const water = id === 'anaconda'
  const brow = new T.Group()
  brow.position.set(0.284, water ? 0.097 : 0.076, s * (water ? 0.093 : 0.122))
  brow.rotation.order = 'YXZ'
  brow.rotation.set(water ? -0.78 : -0.406, s === 1 ? 0.24 : PI - 0.24, 0)
  brow.scale.setScalar(id === 'cobra' ? 1.22 : 1)
  parent.add(brow)
  ellipsoid(brow, dark, 0, 0, 0, 0.037, 0.034, 0.014)
  ellipsoid(brow, iris, 0, 0, 0.007, 0.026, 0.025, 0.014)
  ellipsoid(brow, pupil, 0, 0, 0.017, id === 'cobra' ? 0.017 : 0.0075, 0.02, 0.006)
  ellipsoid(brow, glint, 0.006, 0.011, 0.022, 0.0041, 0.0034, 0.0024)
  const nostril = ellipsoid(
    parent,
    dark,
    0.421,
    water ? 0.067 : 0.053,
    s * (water ? 0.062 : 0.08),
    0.012,
    0.004,
    0.009
  )
  nostril.rotation.x = s * 0.64
  if (id === 'reticulated' || id === 'rockpython') {
    for (let n = 0; n < 5; n++) {
      const [x, w, , seam] = contour(0.594 + 0.051 * n)
      ellipsoid(parent, dark, 0.466 * x, seam + 0.014, s * (w - 0.001), 0.008, 0.009, 0.004)
    }
  }
}

function tongueRig(parent) {
  const root = new T.Group()
  parent.add(root)
  root.position.set(0.434, -0.007, 0)
  const shaft = new T.CylinderGeometry(0.003, 0.008, 0.153, 7)
  const axis = mesh(root, shaft, tongue)
  axis.rotation.z = -PI * 0.5
  axis.position.x = 0.076
  for (const side of [-1, 1]) {
    const tip = mesh(root, new T.CylinderGeometry(0.0005, 0.0031, 0.116, 6), tongue)
    tip.rotation.set(0, -side * 0.305, -PI * 0.5, 'YXZ')
    tip.position.set(0.207, 0, side * 0.017)
  }
  return root
}

export function jaws(parent, id, size, width) {
  const group = new T.Group(),
    upper = new T.Group(),
    lower = new T.Group()
  group.name = 'Head'
  upper.name = 'Upper jaws'
  lower.name = 'Lower jaw'
  parent.add(group)
  group.add(upper, lower)
  group.scale.set(size, size, width)
  mesh(upper, plate(id, false), skin)
  mesh(lower, plate(id, true), skin)
  const topRow = teeth(upper, false, id === 'cobra'),
    bottomRow = teeth(lower, true, id === 'cobra')
  for (const side of [-1, 1]) eyes(upper, id, side)
  const tongue = tongueRig(upper)
  // Stretch a soft commissure between the sides as the mandible moves.
  const cheek = new T.BufferGeometry()
  const strip = new T.BufferAttribute(new Float32Array(24 * 3), 3)
  cheek.setAttribute('position', strip)
  const indices = []
  for (let s = 0; s < 2; s++)
    for (let k = 0; k < 5; k++) {
      const n = s * 12 + 2 * k
      indices.push(n, n + 1, n + 2, n + 2, n + 1, n + 3)
    }
  cheek.setIndex(indices)
  mesh(group, cheek, pink).frustumCulled = false
  function pose(a, flick) {
    const { time: t, bite: open } = a
    group.position.set(a.x, a.y, a.z)
    group.rotation.set(a.roll, -a.yaw, a.pitch, 'YZX')
    const walk = a.feeding.pulse
    upper.rotation.z = 0.37 * open + 0.033 * walk
    lower.rotation.z = -0.53 * open - 0.049 * walk
    upper.rotation.y = 0.047 * walk
    lower.rotation.y = -0.038 * walk
    lower.position.x = 0.016 * walk + 0.005 * open
    lower.position.z = 0.005 * walk
    lower.scale.z = upper.scale.z = 1 + 0.134 * open
    topRow.visible = bottomRow.visible = open > 0.11
    tongue.visible = flick > 0.003
    tongue.scale.x = flick
    tongue.rotation.z = 0.094 * sin(41 * t) * flick
    tongue.rotation.y = 0.21 * sin(19 * t) * flick
    let k = 0
    for (const s of [-1, 1])
      for (let i = 0; i < 6; i++) {
        const f = i / 5,
          px = 0.034 + 0.184 * f
        const z = s * (0.059 + 0.062 * sin(PI * f * 0.78))
        strip.setXYZ(k++, px, px * (0.369 * open + 0.032 * walk) + 0.003, z)
        strip.setXYZ(k++, px, -px * (0.511 * open + 0.04 * walk) - 0.005, z)
      }
    strip.needsUpdate = true
    cheek.computeVertexNormals()
  }
  return { pose, group }
}
