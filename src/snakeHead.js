import * as T from 'three'
import { scales } from './snakeSkin.js'

const { abs, sin, cos, PI, max, min, floor } = Math
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const sphere = new T.SphereGeometry(1, 22, 16)
const dark = new T.MeshStandardMaterial({ color: 0x170f08, roughness: 0.35 })
const iris = new T.MeshStandardMaterial({ color: 0x785322, roughness: 0.17, metalness: 0.16 })
const blackIris = new T.MeshStandardMaterial({ color: 0x36291e, roughness: 0.115, metalness: 0.14 })
const pupil = new T.MeshStandardMaterial({ color: 0x050607, roughness: 0.074 })
const pink = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, side: T.DoubleSide })
const ivory = new T.MeshStandardMaterial({ color: 0xbda98d, roughness: 0.53 })
const tongue = new T.MeshStandardMaterial({ color: 0x382335, roughness: 0.24 })
const skin = new T.MeshStandardMaterial({
  vertexColors: true,
  bumpMap: scales(true),
  bumpScale: 0.00191,
  roughness: 0.43,
})

// The larger shields on the crown pick up sediment in their seams.
// Preserve fine relief under the same light used on the moving body.
skin.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec2 shieldUv=vBumpMapUv;
    vec2 cell=floor(shieldUv*vec2(20.,12.));
    float mineral=fract(sin(dot(cell,vec2(41.73,71.61)))*1983.37);
    float scatter=fract(sin(dot(floor(shieldUv*vec2(129.,95.)),vec2(23.05,64.31)))*787.3);
    float relief=texture2D(bumpMap,shieldUv).r;
    float scale=texture2D(bumpMap,shieldUv*1.71+.256).r;
    float lip=abs(shieldUv.y-.5);
    diffuseColor.rgb*=mix(.47+.46*relief+.21*mineral,.76+.14*mineral+.14*scale,smoothstep(.32,.47,lip));
    diffuseColor.rgb*=.84+.117*scale+.16*scatter;
    // Larger interlocking plates on the crown give way to labial scales.
    vec2 grid=shieldUv*vec2(9.,8.);
    grid.x+=.5*mod(floor(grid.y),2.);
    vec2 edge=abs(fract(grid)-.5);
    float border=smoothstep(.411,.51,max(max(edge.x,edge.y),.64*(edge.x+edge.y)));
    diffuseColor.rgb*=1.-.42*border*(1.-smoothstep(.23,.39,lip));
  `
    )
    .replace(
      '#include <roughnessmap_fragment>',
      `
    #include <roughnessmap_fragment>
    roughnessFactor+=.14*(.79-relief)+.086*(mineral-.5);
  `
    )
}
function mesh(parent, geometry, material) {
  const object = new T.Mesh(geometry, material)
  object.castShadow = object.receiveShadow = true
  parent.add(object)
  return object
}
const colors = {
  prey: [0x82653f, 0x926634, 0xbd965f, 0x7e533a, 0x2b1d14],
  anaconda: [0x434c35, 0x30361e, 0x836a44, 0x945433, 0x191610],
  reticulated: [0x80674a, 0x422f21, 0xa69772, 0x895927, 0x23190e],
  rockpython: [0x67452e, 0x482d1f, 0xb69e70, 0xc79a55, 0x2f180f],
  cobra: [0x15171c, 0x1a1b1f, 0x484842, 0x2a2d31, 0x030406],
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
  [0.986, 0.068, 0.064, -0.007, 0.048],
  [0.997, 0.046, 0.046, -0.007, 0.036],
  [0.9998, 0.022, 0.024, -0.006, 0.018],
  [1, 0.00001, 0.00001, -0.006, 0.00001],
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
      const crown = Math.pow(max(y, 0), 0.68)
      const vertical = outside ? crown * (bottom ? depth * 0.77 : rise * 0.87) : y * 0.00066
      const orbit = Math.exp(
        -((x - 0.596) ** 2) / 0.0053 - (edge - (id === 'anaconda' ? 0.7 : 0.86)) ** 2 / 0.014
      )
      const arch = bottom ? 0 : 0.013 * orbit
      const pits = id === 'reticulated' || id === 'rockpython'
      const cobra = id === 'cobra'
      // Swollen jaw adductors in the constrictors, flatter wedge in the
      // elapid and an upward-facing orbital ridge in the aquatic species.
      const muscular = smooth(x, 0.02, 0.24) * (1 - smooth(x, 0.32, 0.58))
      const flare = pits ? (id === 'reticulated' ? 0.149 : 0.181) : cobra ? -0.032 : 0.105
      const snout = smooth(x, 0.71, 0.98)
      const cranium = 1 + (cobra ? 0.027 : id === 'anaconda' ? -0.052 : 0.012) * muscular
      const brow = bottom
        ? 0
        : 0.01 * smooth(x, 0.36, 0.53) * (1 - smooth(x, 0.65, 0.78)) * smooth(edge, 0.45, 0.79)
      const jawline = (pits ? 0.015 : 0.012) * (1 - smooth(x, 0.13, 0.65))
      const cheek = bottom ? 0.978 : 1
      const seam = line * 0.48 - jawline
      const axial = 0.466 * x - (bottom ? 0.0035 : 0) * smooth(x, 0.74, 0.92)
      const height = seam + (bottom ? -vertical * 0.866 - 0.00021 : vertical * cranium + arch + brow)
      const cheeks = 1 + flare * muscular + (cobra ? 0.046 : -0.021) * snout
      positions.push(axial, height, z * half * cheek * cheeks)
      uv.push(
        x + 0.014 * sin(x * 9 + angle) - 0.006 * sin(9 * angle),
        (angle / PI + 0.009 * sin(x * 12 + 5 * angle)) * (1 - smooth(x, 0.88, 0.999)) + 0.5
      )
      if (!outside)
        c.setHex(bottom ? 0x68303b : 0x542436)
          .multiplyScalar(0.83 + 0.14 * sin(32 * x + angle * 2.45))
          .lerp(black, smooth(edge, 0.86, 0.995))
      else {
        c.copy(dorsal).lerp(side, smooth(t, 0.5, 1.16))
        const distance = height / max(0.056, rise) + 0.036 * cos(x * 18)
        if (id === 'reticulated') {
          c.lerp(black, 0.93 * (1 - smooth(edge, 0.025, 0.067)))
          c.lerp(black, (1 - smooth(abs(distance - 0.48 - 0.12 * x), 0.04, 0.091)) * smooth(edge, 0.5, 0.94))
        }
        if (id === 'anaconda') {
          const band = distance - (0.1 + 0.69 * x)
          c.lerp(
            black,
            (1 - smooth(abs(band), 0.1, 0.2)) * smooth(edge, 0.4, 0.75) * (1 - smooth(x, 0.61, 0.81))
          )
          c.lerp(
            orange,
            (1 - smooth(abs(band), 0.05, 0.086)) * smooth(edge, 0.48, 0.74) * (1 - smooth(x, 0.56, 0.71))
          )
        }
        if (id === 'rockpython') {
          const arrow = abs(edge - 0.84 + 0.86 * x + 0.139 * sin(6 * x))
          c.lerp(lip, 1 - smooth(arrow, 0.07, 0.14))
          c.lerp(
            black,
            0.71 * (1 - smooth(abs(distance - 0.44 - 0.22 * x), 0.08, 0.15)) * smooth(edge, 0.45, 0.86)
          )
        }
        if (pits) {
          const count = id === 'reticulated' ? 12 : 9
          const tear = abs(((x * count + 0.054 * sin(x * 46)) % 1) - 0.46)
          c.lerp(
            black,
            0.77 * (1 - smooth(tear, 0.085, 0.169)) * smooth(edge, 0.914, 0.987) * (1 - smooth(x, 0.46, 0.73))
          )
        }
        if (id === 'cobra') {
          c.lerp(
            black,
            0.79 * (1 - smooth(abs(distance - 0.36 - 0.16 * x), 0.09, 0.17)) * smooth(edge, 0.51, 0.86)
          )
        }
        c.lerp(lip, bottom ? 0.76 + 0.1 * sin(6 * x) : 0.84 * (1 - smooth(y, 0.1, 0.244)))
        c.lerp(black, bottom ? 0 : 0.88 * orbit)
        c.multiplyScalar(0.92 + 0.082 * sin(x * 67 + sin(21 * angle) * 3) * cos(15 * angle))
        // Larger keratin plates along the closed lip, smaller scales aft.
        const sutures = abs(((x * 11 + 0.21 * y + 0.114 * sin(x * 13)) % 1) - 0.5)
        c.multiplyScalar(1 - 0.43 * (1 - smooth(sutures, 0.015, 0.096)) * (1 - smooth(y, 0.19, 0.34)))
        c.multiplyScalar(
          0.983 +
            0.058 * sin(134 * x + angle * 13) * cos(x * 49 + angle * 16) +
            0.057 * sin(32 * x + 21 * angle)
        )
        if (y < 0.041) c.lerp(black, 0.94)
      }
      if (x > 0.91 && outside) c.lerp(bottom ? lip : dorsal, 0.65 * smooth(x, 0.91, 0.988))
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
      const [x, w, , seam] = contour(((0.25 + 0.046 * i) * 11) / (rows.length - 1))
      const fang = cobra && !bottom && i === 11
      const size = fang ? 0.051 : 0.012 + 0.007 * sin(i * 0.21)
      const base = points.length / 3
      for (let j = 0; j <= 5; j++) {
        const u = j / 5
        for (let k = 0; k < 6; k++) {
          const radius = (1 - u) * (fang ? 0.009 : 0.0045)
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
  brow.position.set(0.277, water ? 0.102 : 0.078, s * (water ? 0.103 : 0.121))
  brow.rotation.order = 'YXZ'
  brow.rotation.set(water ? -0.78 : -0.406, s === 1 ? 0.24 : PI - 0.24, 0)
  brow.scale.setScalar(id === 'cobra' || id === 'prey' ? 0.86 : water ? 0.63 : 0.68)
  parent.add(brow)
  ellipsoid(brow, dark, 0, 0, 0, 0.037, 0.034, 0.019)
  ellipsoid(brow, id === 'cobra' ? blackIris : iris, 0, 0, 0.007, 0.026, 0.025, 0.014)
  ellipsoid(brow, pupil, 0, 0, 0.017, id === 'cobra' || id === 'prey' ? 0.017 : 0.0075, 0.02, 0.006)
  const nostril = ellipsoid(
    parent,
    dark,
    0.421,
    water ? 0.068 : 0.049,
    s * (water ? 0.062 : 0.08),
    0.01,
    0.004,
    0.0056
  )
  nostril.rotation.x = s * 0.64
  if (id === 'reticulated' || id === 'rockpython') {
    for (let n = 0; n < 5; n++) {
      const [x, w, , seam] = contour(((0.594 + 0.051 * n) * 11) / (rows.length - 1))
      ellipsoid(parent, dark, 0.466 * x, seam + 0.014, s * (w - 0.001), 0.0056, 0.006, 0.003)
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
  group.scale.set(
    size * (id === 'cobra' ? 0.91 : 0.934),
    size * (id === 'cobra' ? 0.89 : 0.922),
    width * (id === 'rockpython' ? 1.04 : 0.974)
  )
  mesh(upper, plate(id, false), skin)
  mesh(lower, plate(id, true), skin)
  const topRow = teeth(upper, false, id === 'cobra'),
    bottomRow = teeth(lower, true, id === 'cobra')
  for (const side of [-1, 1]) eyes(upper, id, side)
  const tongue = tongueRig(upper)
  // Stretch a soft commissure between the sides as the mandible moves.
  const cheek = new T.BufferGeometry()
  const columns = 11,
    rows = 9
  const strip = new T.BufferAttribute(new Float32Array(columns * rows * 2 * 3), 3).setUsage(
    T.DynamicDrawUsage
  )
  cheek.setAttribute('position', strip)
  const indices = [],
    tissueColors = []
  const throat = new T.Color(0x34151f),
    gum = new T.Color(0x9e6064),
    fold = new T.Color()
  for (let side = 0; side < 2; side++)
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const v = j / (rows - 1),
          u = i / (columns - 1)
        const n = (side * rows + j) * columns + i
        if (i < columns - 1 && j < rows - 1)
          indices.push(n, n + 1, n + columns, n + 1, n + columns + 1, n + columns)
        fold
          .copy(throat)
          .lerp(gum, 0.61 * u + 0.16 * abs(v * 2 - 1))
          .multiplyScalar(0.94 + 0.17 * cos(v * 22 + u * 5))
        tissueColors.push(fold.r, fold.g, fold.b)
      }
  cheek.setAttribute('color', new T.Float32BufferAttribute(tissueColors, 3))
  cheek.setIndex(indices)
  const tissue = mesh(group, cheek, pink)
  tissue.frustumCulled = false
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
    topRow.visible = bottomRow.visible = open > 0.19
    tissue.visible = open > 0.018
    tongue.visible = flick > 0.003
    tongue.scale.x = flick
    tongue.rotation.z = 0.094 * sin(41 * t) * flick
    tongue.rotation.y = 0.21 * sin(19 * t) * flick
    let k = 0
    for (const s of [-1, 1])
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < columns; i++) {
          const v = j / (rows - 1),
            u = i / (columns - 1)
          const angle = lower.rotation.z * (1 - v) + upper.rotation.z * v
          // A curved, folded commissure unfurls from the chin to the
          // upper lip. Its trailing edge stays tucked inside the gape.
          const arc = sin(PI * v)
          const reach = 0.038 + 0.169 * u - u * 0.063 * arc
          const ridge = 0.0042 * sin(27 * v + 4 * u) * (1 - 0.7 * open)
          const z = s * (0.063 + 0.064 * sin(PI * u * 0.74) - 0.023 * arc + ridge)
          strip.setXYZ(k++, reach * cos(angle), reach * sin(angle) - 0.011 + 0.009 * (v - 0.5), z)
        }
    strip.needsUpdate = true
    cheek.computeVertexNormals()
  }
  return { pose, group }
}
