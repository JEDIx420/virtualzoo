import { ink } from './resources.js'
import * as T from 'three'

const { cos, sin, PI, sqrt, pow, abs } = Math
const tau = PI * 2
const vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const radial = (a, r, h) => vec(r * cos(a), h, r * sin(a))

// Four botanical tiles. UV spans from the stem at (0.5, 0) to the tip.
// Pigment changes at the midrib, vein strokes and missing leaflets keep
// the close plants legible at the rail without downloading another atlas.
function foliageTexture(random) {
  const s = 768
  const ctx = ink(s * 2, s * 2)
  if (!ctx) return null
  const c = ctx.canvas
  ctx.lineCap = 'round'
  function stem(x, y, X, Y, w) {
    ctx.lineWidth = w
    ctx.strokeStyle = '#857849'
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(X, Y)
    ctx.stroke()
  }
  function leaf(x, y, X, Y, width, v, veins = 0) {
    const length = Math.hypot(X - x, Y - y)
    const arc = width * random(-0.35, 0.35)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(Y - y, X - x))
    const color = (f) => `rgb(${124 * v * f},${158 * v * f},${81 * v * f})`
    for (const side of [-1, 1]) {
      const w = width * side
      const g = ctx.createLinearGradient(0, 0, 0, w)
      g.addColorStop(0, color(1.17))
      g.addColorStop(0.1, color(side < 0 ? 0.74 : 0.89))
      g.addColorStop(0.72, color(side < 0 ? 0.94 : 1.06))
      g.addColorStop(1, color(1.29))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(length * 0.04, w * 0.86 + arc, length * 0.56, w * 1.48 + arc, length, 0)
      ctx.quadraticCurveTo(length * 0.5, arc, 0, 0)
      ctx.fill()
      if (veins) {
        ctx.save()
        ctx.clip()
        for (let j = 1; j <= veins; j++) {
          const u = j / (veins + 1)
          const t = length * u
          ctx.beginPath()
          ctx.moveTo(t, 2 * arc * u * (1 - u))
          ctx.quadraticCurveTo(t + 0.07 * length, w * 0.58 + arc, t + 0.19 * length, w * 1.2 + arc)
          ctx.strokeStyle = j % 2 ? '#f0ffbf42' : '#23390e2b'
          ctx.lineWidth = Math.max(1, width * 0.022)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(length * 0.5, arc, length, 0)
    ctx.strokeStyle = '#dacc8b83'
    ctx.lineWidth = Math.max(1, width * 0.033)
    ctx.stroke()
    ctx.restore()
  }
  // A branching spray for the crown of each tree. All leaves attach to
  // secondary twigs, which in turn connect to a branch in the 3D model.
  function spray(x, y, X, Y, w, n) {
    stem(x, y, X, Y, w)
    const a = Math.atan2(Y - y, X - x)
    for (let j = 1; j < n; j++) {
      const t = j / n
      const A = a + (j % 2 ? 1 : -1) * random(0.61, 1.41)
      const l = random(49, 105) * (1.1 - 0.33 * t)
      const u = x + (X - x) * t,
        v = y + (Y - y) * t
      leaf(u, v, u + cos(A) * l, v + sin(A) * l, l * random(0.17, 0.26), random(0.5, 1.09) + 0.22 * t, 6)
    }
    leaf(X, Y, X + cos(a) * 76, Y + sin(a) * 76, 22, 1.03)
  }
  stem(384, 767, 384, 85, 9)
  for (let j = 0; j < 20; j++) {
    const u = j / 20
    const side = j % 2 ? 1 : -1
    const y = 700 - 533 * u
    const w = (90 + 188 * sqrt(1 - u)) * random(0.67, 1)
    spray(384, y, 384 + side * w, y - random(40, 159) * (1 - 0.62 * u), 3.3, 17)
  }
  spray(384, 210, 384, 92, 4, 8)
  // Pinnate palm, split banana blade and tapered bamboo spray.
  ctx.translate(s, 0)
  stem(384, 767, 384, 20, 11)
  for (let j = 0; j < 105; j++) {
    if (random() < 0.05) continue
    const t = j / 105
    const w = 330 * pow(sin(0.31 + 2.81 * t), 0.53) * random(0.82, 1.1) * (j % 2 ? -1 : 1)
    const y = 714 - 655 * t
    leaf(384, y, 384 + w, y - (40 + 104 * sin(PI * t)), random(7.7, 13.1), random(0.66, 1.09))
  }
  ctx.translate(-s, s)
  stem(384, 767, 384, 558, 15)
  leaf(384, 650, 384, 18, 300, 1, 99)
  ctx.globalCompositeOperation = 'destination-out'
  for (let j = 0; j < 25; j++) {
    const y = random(160, 636),
      side = j % 2 ? 1 : -1
    ctx.beginPath()
    ctx.moveTo(384 + side * random(81, 234), y)
    ctx.lineTo(384 + side * 373, y - 114)
    ctx.lineTo(384 + side * 373, y - 144)
    ctx.fill()
  }
  ctx.globalCompositeOperation = 'source-over'
  ctx.translate(s, 0)
  stem(384, 767, 384, 126, 9)
  for (let j = 0; j < 32; j++) {
    const t = j / 32,
      y = 624 - 423 * t
    const w = random(193, 353) * (1 - 0.39 * t) * (j % 2 ? -1 : 1)
    leaf(384, y, 384 + w, y - random(11, 184), random(10, 21), random(0.56, 1.13))
  }
  leaf(384, 251, 360, 22, 22, 1.16)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
function surface() {
  const points = [],
    uv = [],
    indices = [],
    colors = []
  function vertex(p, u, v, b) {
    points.push(p.x, p.y, p.z)
    uv.push(u, v)
    colors.push(b, b, b)
    return points.length / 3 - 1
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, c, d, a)
  }
  function geometry() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    return geo
  }
  return { vertex, quad, geometry }
}
// Build shared meshes once rather than tessellating individual trees on
// every visit. Each branch ends on a fork or a bent, lit leaf spray.
function specimen(kind, random) {
  const bark = surface(),
    foliage = surface()
  function branch(start, end, base, tip, n = 5) {
    const axis = end.clone().sub(start).normalize()
    const r = vec(1, 0.1, -0.2).cross(axis).normalize()
    const s = axis.clone().cross(r)
    const u = random(),
      v = random()
    for (let i = 0; i <= n; i++) {
      const a = (tau * i) / n
      const d = r.clone().multiplyScalar(cos(a)).addScaledVector(s, sin(a))
      const j = bark.vertex(start.clone().addScaledVector(d, base), u + (i / n) * 0.54, v, 0.67)
      bark.vertex(
        end.clone().addScaledVector(d, tip),
        u + (i / n) * 0.54,
        v + end.distanceTo(start) * 0.79,
        1
      )
      if (i) bark.quad(j - 2, j, j + 1, j - 1)
    }
    return end
  }
  function limb(path, base, tip, n) {
    const curve = new T.CatmullRomCurve3(path)
    const steps = path.length * 2
    const points = curve.getPoints(steps)
    const { normals, binormals } = curve.computeFrenetFrames(steps, false)
    const phase = random(0, tau)
    let v = 0
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      const width = base * (1 - t) + tip * t
      if (j) v += points[j].distanceTo(points[j - 1]) * 0.91
      for (let i = 0; i <= n; i++) {
        const a = (tau * i) / n
        const r = width * (1 + 0.091 * sin(3 * a + t * 5 + phase) + 0.06 * cos(a * 5 + phase))
        const p = points[j]
          .clone()
          .addScaledVector(normals[j], r * cos(a))
          .addScaledVector(binormals[j], r * sin(a))
        const k = bark.vertex(p, i / n, v, 0.81 + 0.19 * t)
        if (i && j) bark.quad(k - n - 2, k - n - 1, k, k - 1)
      }
    }
    return path.at(-1)
  }
  function spray(tile, start, a, reach, rise, drop, width, tilt, n, light) {
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = reach * t,
        y = rise * t - drop * t * t
      const ctr = start.clone().add(radial(a, x, y))
      for (let k = -1; k <= 1; k++) {
        const edge = k * width
        const p = ctr
          .clone()
          .add(radial(a + PI / 2, edge * cos(tilt), edge * sin(tilt) - Math.abs(edge) * 0.26))
        const u = ((tile % 2) + 0.5 + k * 0.49) * 0.5
        const v = (1 - (tile >> 1) + 0.012 + 0.976 * t) * 0.5
        const idx = foliage.vertex(p, u, v, light * (0.33 + 0.89 * t))
        if (i && k > -1) foliage.quad(idx - 4, idx - 1, idx, idx - 3)
      }
    }
  }
  if (kind === 'palm') {
    const start = limb(
      [vec(0, -0.22, 0), vec(0.22, 0.92, 0.16), vec(0.4, 1.94, 0.3), vec(0.16, 3.04, 0.39)],
      0.142,
      0.061,
      8
    )
    for (let i = 0; i < 19; i++) {
      const t = i / 19,
        a = i * 2.4
      const l = random(1.19, 1.86)
      spray(
        1,
        start,
        a,
        l * (1 - 0.53 * t * t),
        0.08 + t * 3.9,
        1.21 + t * 1.1,
        0.41,
        random(-0.45, 0.45),
        8,
        0.78 + t * 0.48
      )
    }
  } else if (kind === 'ginger') {
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4,
        t = i / 11
      const l = random(0.8, 1.27)
      const base = branch(radial(a, 0.08, -0.06), radial(a, 0.18, 0.15 + 0.4 * t), 0.039, 0.024)
      spray(
        2,
        base,
        a,
        l * (1.14 - 0.68 * t),
        l * (1.4 + 1.27 * t),
        l * 1.32,
        l * 0.19,
        sin(7 * i) * 0.87,
        6,
        0.56 + 0.69 * t
      )
    }
  } else if (kind === 'bush') {
    for (let i = 0; i < 8; i++) {
      const t = i / 8
      spray(
        i % 3 === 0 ? 3 : 0,
        vec(0, -0.04, 0),
        i * 2.4,
        0.69 - 0.45 * t,
        0.65 + 0.61 * t,
        0.55,
        0.34,
        0.46 * sin(i * 7),
        2,
        0.56 + 0.64 * t
      )
    }
  } else if (kind === 'bamboo') {
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4
      spray(
        3,
        vec(0, -0.27, 0),
        a,
        random(0.7, 1.64),
        random(-0.24, 1.64),
        0.24,
        0.52,
        sin(a * 6) * 1.23,
        2,
        1.22
      )
    }
  } else {
    const umbrella = kind === 'acacia',
      short = kind === 'scrub',
      cypress = kind === 'cypress',
      tidal = kind === 'mangrove'
    const root = vec(0, -0.21, 0)
    const lean = umbrella ? 0.23 : tidal ? 0.37 : cypress ? 0.04 : -0.19
    const main = limb(
      [root, vec(0.03, 0.23, 0.12), vec(0.11, 0.72, 0.15), vec(lean, 1.24, 0.08), vec(0.16, 1.65, -0.14)],
      short ? 0.18 : cypress ? 0.16 : 0.25,
      0.094,
      8
    )
    if (cypress) {
      // Fluted buttresses and clusters of exposed root knees.
      for (let i = 0; i < 9; i++) {
        const a = 2.4 * i
        const r = random(0.26, 0.49)
        limb([radial(a, r, -0.2), radial(a, r * 0.69, 0.09), vec(0.11, 0.72, 0.15)], 0.13, 0.03, 5)
        const foot = radial(a, random(0.54, 0.87), -0.13)
        const knee = branch(foot, foot.clone().add(radial(a + 0.6, 0.05, random(0.2, 0.42))), 0.07, 0.036)
        branch(knee, knee.clone().add(vec(0.02, 0.06, 0)), 0.036, 0.001)
      }
    }
    if (tidal) {
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4
        const anchor = radial(a, 0.134, random(0.35, 0.74)).add(vec(0.13, 0, 0.17))
        const r = random(0.73, 1.29)
        limb(
          [anchor, radial(a + 0.1, r * 0.52, 0.46), radial(a - 0.08, r * 0.81, 0.21), radial(a, r, -0.31)],
          0.079,
          0.024,
          5
        )
      }
    }
    const axes = short ? 5 : umbrella ? 6 : 7
    for (let i = 0; i < axes; i++) {
      const a = 2.4 * i + random(-0.53, 0.43),
        t = i / axes
      const r = (umbrella ? 1.51 - t * 0.87 : 1.09 - t * 0.76) * random(0.73, 1.21)
      const node =
        i % 3 === 1 && !cypress
          ? vec(0.11, 0.72, 0.15)
          : i % 3 === 0 || cypress
            ? vec(lean, 1.24, 0.08)
            : main
      const y = umbrella ? 2.22 + t * 0.35 : 1.86 + t * 1.22
      const tip = radial(a, r, y + random(-0.21, 0.12))
      limb(
        [
          node,
          radial(a + 0.29, r * 0.48, node.y + (tip.y - node.y) * 0.47),
          radial(a - 0.16, r * 0.75, tip.y - 0.23),
          tip,
        ],
        0.099,
        0.027,
        5
      )
      for (let j = -1; j <= 1; j++) {
        const A = a + j * 1.26
        const twig = branch(tip, tip.clone().add(radial(A, 0.41, random(0.12, 0.31))), 0.029, 0.011, 4)
        // Spanish moss hangs from the outstretched limbs in loose curtains.
        if (cypress && i < 5) {
          for (let k = 0; k < 4; k++) {
            const start = tip.clone().lerp(twig, k / 4)
            spray(1, start, A + k, 0.034, -random(0.39, 1.41), 0.04, 0.062, 0.14, 3, 1.04)
          }
        }
        for (let k = 0; k < (short ? 3 : 6); k++) {
          const az = A + 2.4 * k
          const R = (umbrella ? 1.02 : 0.81) * random(0.81, 1.13)
          const tilt = random(-0.94, 0.94)
          const dip = (umbrella ? 0.34 : 0.62) * random(0.82, 1.2)
          spray(
            0,
            twig,
            az,
            R,
            random(0.11, 0.81),
            dip,
            R * 0.58,
            tilt,
            2,
            0.73 + 0.51 * t + random(-0.17, 0.19)
          )
        }
      }
    }
  }
  return { bark: bark.geometry(), foliage: foliage.geometry() }
}
// Alternating waxy bracts emerge above the broad leaves beside the path.
function heliconia() {
  const { vertex, quad, geometry } = surface()
  const pigment = []
  function point(p, c) {
    pigment.push(...c.toArray())
    return vertex(p, 0, 0, 1)
  }
  const stem = (t) => vec(0.13 * t * t, t, 0)
  const green = new T.Color(0x566829),
    red = new T.Color(0xc33212),
    gold = new T.Color(0xffbd32)
  for (let j = 0; j <= 8; j++)
    for (let k = 0; k <= 5; k++) {
      const i = point(stem((1.45 * j) / 8).add(radial((tau * k) / 5, 0.011, 0)), green)
      if (j && k) quad(i - 7, i - 1, i, i - 6)
    }
  for (let j = 0; j < 7; j++) {
    const root = stem(1.16 + 0.044 * j)
    const a = j * PI + 0.12 * j
    const length = 0.194 - 0.014 * j
    for (let k = 0; k <= 5; k++) {
      const t = k / 5
      const center = root.clone().add(radial(a, t * length, 0.084 * t + 0.041 * t * t))
      const w = 0.023 * sin(PI * t) ** 0.74
      const tint = red.clone().lerp(gold, t ** 3)
      for (let s = -1; s <= 1; s++) {
        const p = center.clone().add(radial(a + PI / 2, w * s, abs(s) * w * 1.44))
        const i = point(p, tint)
        if (k && s > -1) quad(i - 4, i - 1, i, i - 3)
      }
    }
  }
  const result = geometry()
  result.setAttribute('color', new T.Float32BufferAttribute(pigment, 3))
  return result
}
export function makeBotany({ geo, mats, textures }, random, breeze) {
  geo.bloom = heliconia()
  mats.bloom = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, emissive: 0x120a00 })
  const foliage = foliageTexture(random)
  const crown = new T.MeshLambertMaterial({
    map: foliage || textures.fern_02_diff_1k,
    alphaMap: foliage ? null : textures.fern_02_alpha,
    side: T.DoubleSide,
    alphaTest: 0.39,
    vertexColors: true,
  })
  const bark = new T.MeshLambertMaterial({
    map: textures.island_tree_02_diff_1k,
    color: 0xe2d3bd,
    vertexColors: true,
  })
  crown.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 p=mat3(instanceMatrix)*position+instanceMatrix[3].xyz;
      float tip=fract(2.*uv.y);
      float wave=sin(breeze*1.73 + dot(p.xz,vec2(.74,.56)))+.4*cos(breeze*2.89+p.y*1.4);
      transformed.xz+=vec2(.021,-.009)*tip*tip*wave;
    `
      )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float luma=dot(diffuseColor.rgb,vec3(.24,.59,.17));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma),.17);
    `
      )
      .replace(
        '#include <opaque_fragment>',
        `
      outgoingLight+=diffuseColor.rgb*vec3(.27,.32,.36);
      #include <opaque_fragment>
    `
      )
  }
  for (const kind of ['tree', 'acacia', 'palm', 'ginger', 'bamboo', 'scrub', 'mangrove', 'bush']) {
    const shape = specimen(kind, random)
    geo[kind] = shape.foliage
    mats[kind] = crown
    if (shape.bark.attributes.position.count) {
      geo[kind + 'Bark'] = shape.bark
      mats[kind + 'Bark'] = bark
    }
  }
}
export function plant(add, kind, x, y, z, w, h, d, spin, color) {
  if (kind !== 'bamboo' && kind !== 'bush') add(kind + 'Bark', x, y, z, w, h, d, spin)
  add(kind, x, y, z, w, h, d, spin, color)
}

// Build these only for collections that need them. Like trees, a single
// specimen is shared across all the instances of that species.
export function wetlandPlants({ geo, mats }, variant, random) {
  if (variant === 'alligator' && !geo.cypress) {
    const shape = specimen('cypress', random)
    geo.cypress = shape.foliage
    geo.cypressBark = shape.bark
    mats.cypress = mats.tree
    mats.cypressBark = mats.treeBark
    const reed = surface()
    const bands = [
      [0, 0.008],
      [0.81, 0.006],
      [0.82, 0.018],
      [1, 0.016],
      [1.01, 0.004],
      [1.05, 0.001],
    ]
    for (const [j, [y, r]] of bands.entries()) {
      for (let k = 0; k <= 6; k++) {
        const i = reed.vertex(radial((tau * k) / 6, r, y), 0, 0, j < 2 ? 1 : 0.24)
        if (j && k) reed.quad(i - 8, i - 1, i, i - 7)
      }
    }
    geo.cattail = reed.geometry()
    mats.cattail = mats.bloom
  }
  if (variant === 'gharial' || geo.lily) return
  const leaf = surface()
  for (let k = 0; k <= 28; k++) {
    const a = 0.21 + ((tau - 0.42) * k) / 28
    const r = 1 + 0.04 * sin(9 * a) + 0.025 * cos(13 * a)
    for (let j = 0; j <= 2; j++) {
      const t = j / 2
      const p = radial(a, r * t, t * t * (0.075 + 0.032 * sin(a * 5)))
      const i = leaf.vertex(p, 0, 0, 0.43 + 0.55 * t + (k % 2 ? 0.08 : 0))
      if (j && k) leaf.quad(i - 4, i - 1, i, i - 3)
    }
  }
  geo.lily = leaf.geometry()
  mats.lily = mats.bloom
  const petals = surface()
  for (let k = 0; k < 18; k++) {
    const a = k * 2.4,
      f = k / 18
    for (let j = 0; j <= 4; j++) {
      const t = j / 4
      const p = radial(a, (1 - 0.84 * f) * t, t * t * 0.43 + t * f)
      for (let s = -1; s <= 1; s++) {
        const w = sin(t * PI) * 0.24
        const i = petals.vertex(
          p.clone().add(radial(a + PI / 2, w * s, w * abs(s) * 0.57)),
          0,
          0,
          0.37 + 1.29 * t
        )
        if (j && s > -1) petals.quad(i - 4, i - 1, i, i - 3)
      }
    }
  }
  geo.lotus = petals.geometry()
  mats.lotus = mats.bloom
}
