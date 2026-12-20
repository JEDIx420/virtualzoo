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
  ['Monarch', 0.068, 42],
  ['Blue morpho', 0.093, 35],
  ['Swallowtail', 0.079, 48],
]

// One atlas per species, dorsal and ventral side by side. The wing's radial
// coordinates follow the veins out from the shoulder, including the scallops.
function pattern(kind) {
  const size = compact ? 128 : 192
  const width = 2 * size
  const pixels = new Uint8Array(width * width * 4)
  const black = [24, 19, 24],
    cream = [252, 239, 195]
  for (let i = 0; i < width * width; i++) {
    const f = (i % size) / size,
      r = (Math.floor(i / width) % size) / size
    const hind = i >= width * size,
      ventral = i % width >= size
    const branch = (hind ? 9 : 11) * f + 0.25 * sin(7 * f + 3 * r)
    const cell = Math.abs(branch - Math.round(branch))
    const rim = 0.85 + 0.033 * cos(5 * f) + 0.012 * cos(tau * branch)
    const margin = r - rim
    const edge = f < 0.026 || f > 0.966 || r < 0.055
    const spot = hypot((margin - 0.071) * 10, cell - 0.44) < 0.257
    const vein = cell < 0.032 + 0.012 * r
    const light = 0.95 + 0.07 * cos(i * 371.6) + 0.04 * sin(47 * branch + 29 * r)
    let rgb = black
    if (kind === 0) {
      // Monarch. One closed discal cell with radial forks along its rim,
      // amber crescents at the apex, two rows of ivory spots in the border.
      const disk = hypot((r - 0.29) / 0.286, (f - 0.55) / 0.211)
      const apex = !hind && r > 0.48 + 2.65 * (f - 0.39) ** 2 && f < 0.64
      if (spot || hypot((margin - 0.127) * 13, cell) < 0.19) rgb = cream
      else if (!edge && margin < -0.007) {
        if (apex) {
          if (cell > 0.21 && r > 0.7 && r < 0.805) rgb = cream
          else if (cell > 0.12 && r > 0.54 && r < 0.66) rgb = [255, 163, 48]
        } else if (disk < 0.91 || (disk > 1.09 && !vein)) {
          rgb = ventral && hind ? [226, 162, 78] : [255, 97 + 38 * r, 12]
        }
      }
    } else if (kind === 1) {
      // Blue morphos flash blue in flight. Folded wings expose the
      // concentric eyespots of the entirely different brown underside.
      if (ventral) {
        const arc = f * (hind ? 4 : 3) + 0.09
        const eye = hypot((r - 0.645 - 0.066 * sin(5 * f)) * 8.1, ((arc % 1) - 0.5) * 2.46)
        if (eye < 0.15) rgb = cream
        else if (eye < 0.57) rgb = [43, 25, 19]
        else if (eye < 0.73) rgb = [201, 141, 63]
        else if (eye < 0.95) rgb = [73, 42, 23]
        else if (eye < 1.05 || spot || Math.abs(margin) < 0.019) rgb = [239, 214, 155]
        else rgb = r > rim || vein ? [86, 45, 27] : [135, 82, 47]
      } else if (!edge && margin < 0) {
        rgb = [18, 104 + 101 * r + 14 * sin(branch * 6), 239]
        if (vein) rgb = [19, 86, 160]
      } else if (!hind && f > 0.32 && spot) rgb = cream
    } else {
      // Tiger swallowtail. Stripes taper away from the leading edge and
      // the hindwing has blue scales and a red spot near the inner corner.
      const band = 4.4 * r - 0.98 * f + 0.46 * sin(3 * f)
      const stripe = !hind && Math.abs(band - Math.round(band)) < 0.23 - 0.33 * f
      if (hind && hypot(f - 0.808, r - 0.774) < 0.066) rgb = [253, 75, 17]
      else if (hind && r > 0.674 && margin < -0.03 && cell > 0.14) rgb = [61, 155, 237]
      else if (spot || (!stripe && !vein && !edge && margin < (hind ? -0.21 : -0.046)))
        rgb = ventral ? [255, 238, 158] : [255, 207, 67]
    }
    const j = i * 4
    for (let k = 0; k < 3; k++) pixels[j + k] = Math.min(255, light * rgb[k])
    pixels[j + 3] = 255
  }
  const tex = new T.DataTexture(pixels, width, width)
  tex.colorSpace = T.SRGBColorSpace
  tex.generateMipmaps = true
  tex.minFilter = T.LinearMipMapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}

// Use a mirrored camber, a flexible tip and a lagging hindwing. Rotating
// the right wing through pi flips its local up axis, so compensate on both
// the skin and the underside lookup, without negatively scaled instances.
function wingMaterial(kind) {
  const mat = new T.MeshLambertMaterial({ map: pattern(kind), side: T.DoubleSide })
  mat.customProgramCacheKey = () => 'butterfly-' + kind
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec3 stroke; varying float sideSign;\n' +
      s.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
        #include <beginnormal_vertex>
        sideSign = stroke.x;
        float lag = uv.y > .5 ? 1. : 0.;
        float twist = (stroke.y * (position.x - position.z + lag * .29) + stroke.z) * sideSign;
        objectNormal.xz *= sideSign;
        objectNormal.x -= twist * objectNormal.y;
      `
        )
        .replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        transformed.y = position.y * sideSign + twist * position.x;
        transformed.z -= stroke.y * .43 * position.x;
      `
        )
    s.fragmentShader =
      'varying float sideSign;\n' +
      s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        bool dorsal = gl_FrontFacing == (sideSign > 0.);
        diffuseColor *= texture2D(map, vMapUv + vec2(dorsal ? 0. : .5, 0.));
      `
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        ${
          kind === 1
            ? `if (dorsal) {
          float flash = pow(abs(dot(normal,normalize(vViewPosition))), 1.7);
          diffuseColor.rgb *= mix(vec3(.7,.48,.92),vec3(1.,1.52,1.1),flash);
        }`
            : ''
        }
      `
        )
  }
  return mat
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
          hind ? -0.016 : 0.009,
          p.z * r * scallop + (hind ? -0.04 : 0.08) * (1 - r)
        )
        uv.push(0.005 + 0.49 * f, (hind ? 0.5 : 0) + 0.005 + r * 0.49)
        const n = pos.length / 3 - 1
        if (i && r) ix.push(n - 4, n, n - 1, n - 4, n - 3, n)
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

// Keep the body, clubbed antennae, jointed legs and proboscis together in
// a single draw. The dark abdomen tapers away from the thorax.
function bodyShape() {
  const parts = []
  function add(g, color) {
    g.deleteAttribute('uv')
    const c = new T.Color(color)
    const colors = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < colors.count; i++) colors.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', colors)
    parts.push(g)
  }
  function segment(a, b, r, s) {
    const from = new T.Vector3(...a),
      to = new T.Vector3(...b)
    const line = to.clone().sub(from)
    const g = new T.CylinderGeometry(s, r, line.length(), 4, 1, true)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), line.normalize()))
    add(g.translate(...from.lerp(to, 0.5)), 0x322018)
  }
  add(new T.SphereGeometry(1, 8, 5).scale(0.042, 0.044, 0.22).translate(0, -0.017, -0.152), 0x281f1f)
  add(new T.SphereGeometry(1, 8, 5).scale(0.054, 0.056, 0.103).translate(0, 0, 0.066), 0x362625)
  add(new T.SphereGeometry(0.055, 6, 4).translate(0, 0.01, 0.18), 0x181416)
  for (const d of [-1, 1]) {
    add(new T.SphereGeometry(0.024, 5, 3).translate(d * 0.039, 0.022, 0.197), 0x574338)
    segment([d * 0.022, 0.043, 0.21], [d * 0.08, 0.107, 0.348], 0.006, 0.004)
    segment([d * 0.08, 0.107, 0.348], [d * 0.15, 0.113, 0.478], 0.004, 0.01)
    for (let k = 0; k < 3; k++) {
      const z = 0.126 - 0.063 * k
      const elbow = [0.105 * d, -0.038, z - 0.041 * k]
      segment([0.014 * d, -0.024, z], elbow, 0.008, 0.006)
      segment(elbow, [d * 0.153, -0.134, z + 0.085 - 0.091 * k], 0.006, 0.004)
    }
  }
  segment([0, -0.028, 0.212], [0, -0.074, 0.256], 0.007, 0.006)
  segment([0, -0.074, 0.256], [0, -0.167, 0.188], 0.006, 0.004)
  return mergeGeometries(parts)
}

// Draw the legs back underneath the abdomen while flying. At a flower,
// extend the proboscis and probe the disc without disturbing the feet.
function bodyMaterial() {
  const mat = new T.MeshLambertMaterial({ vertexColors: true })
  mat.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec2 posture;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float limb = smoothstep(.038, .134, -position.y);
      float mouth = step(.16, position.z) * (1. - step(.055,abs(position.x)));
      transformed.y += limb * posture.x * .069;
      transformed.z -= limb * posture.x * .102;
      transformed.x += mouth * limb * posture.y * .031;
      transformed.x *= 1. - limb * posture.x * .48;
    `
      )
  }
  return mat
}

function swarm(parent, geometry, material, count, name) {
  const group = new T.InstancedMesh(geometry, material, count)
  group.name = name
  group.instanceMatrix.setUsage(T.DynamicDrawUsage)
  group.frustumCulled = false
  parent.add(group)
  return group
}

// Reserve a separate pair of near/far flowers for each butterfly. Spare
// blossoms provide alternate landings. No two animals share a pollen disc.
function assignBeds(count) {
  const n = count * species.length
  return blooms.map(([a, b, c, d]) => {
    // Leave a few short nectar runs at each rail, within the portrait
    // lens. Other insects cross the whole garden between feedings.
    const pairs = [
      [0, 7],
      [1, 3],
      [2, 15],
    ]
    const local = pairs.map(([i, j]) => [a[i], a[j], a[i], a[j]])
    const near = [...a, ...b].filter((p) => !local.some((t) => t.includes(p)))
    const far = [...c, ...d]
    const total = n - local.length
    const crossings = Array.from({ length: total }, (_, i) => {
      const q = (i * 7 + 13) % total
      return [near[i], far[q], near[total + i] || near[i], far[total + q] || far[q]]
    })
    return [...local, ...crossings]
  })
}

function waypoint(m, trip) {
  return m.targets[(trip & 1) + 2 * Number(sin(m.f + trip * 7.19) > 0)]
}

function arc(from, to, f, blend) {
  const a = atan2(to.x - from.x, to.z - from.z)
  return a + atan2(sin(f - a), cos(f - a)) * blend
}

export function createButterflies(h) {
  const root = new T.Group()
  root.name = h.place
  const count = compact ? 10 : 16
  const insects = []
  const flowers = assignBeds(count)
  const views = viewsFor(h)
  const bodies = swarm(root, bodyShape(), bodyMaterial(), count * species.length * blooms.length, 'Bodies')
  const posture = new T.InstancedBufferAttribute(new Float32Array(bodies.count * 2), 2).setUsage(
    T.DynamicDrawUsage
  )
  bodies.geometry.setAttribute('posture', posture)
  const carriers = species.map(([name, size], kind) => {
    const n = count * blooms.length * 2
    const carrier = swarm(root, wings(kind), wingMaterial(kind), n, name)
    carrier.geometry.setAttribute(
      'stroke',
      new T.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)
    )
    for (const bed of blooms.keys()) {
      for (let j = 0; j < count; j++) {
        const id = insects.length,
          f = id * 15.371 + 0.25
        const slot = j * 3 + kind
        const targets = flowers[bed][slot]
        const [a, b, c, d] = targets
        const longest = Math.max(a.distanceTo(b), a.distanceTo(d), c.distanceTo(b), c.distanceTo(d))
        const lift = j === 0 ? 0.19 : j % 5 === 1 ? 4.2 + 1.92 * cos(f) : 0.55 + 0.36 * sin(f)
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
          kind,
          offset: id * 17.141,
          targets,
          radius: size * (1 + 0.105 * sin(id * 1.9)),
          f,
          // The high crossings are slower and longer. Other insects make
          // short nectar runs, opening and closing their wings at the flowers.
          lift,
          duration: longest * 0.36 + 1.9 + 0.53 * cos(f) + 0.47 * lift,
          rest: 3.37 + 1.37 * sin(4 * f),
        })
      }
    }
    return carrier
  })
  const body = new T.Object3D(),
    flap = new T.Matrix4()
  function update(dt, a) {
    for (const m of insects) {
      const { id, radius, f, duration, rest, lift, kind } = m
      const clock = a.time + m.offset
      const trip = Math.floor(clock / (duration + rest))
      const elapsed = clock - trip * (duration + rest)
      const travel = duration + 0.57 * sin(f + trip * 4.19)
      const u = Math.min(1, elapsed / travel),
        ease = u * u * (3 - 2 * u)
      const from = waypoint(m, trip),
        to = waypoint(m, trip + 1)
      const dx = to.x - from.x,
        dz = to.z - from.z
      const heading = atan2(dx, dz)
      const t = a.time
      const pulse = sin(t * 2.58 + f)
      const beat = t * (species[kind][2] + 2.8 * sin(f)) + 1.23 * pulse + f
      const envelope = sin(PI * u) ** 2
      const flight = smoothstep(u, 0, 0.11) * smoothstep(1 - u, 0, 0.126)
      const glide = smoothstep(pulse, 0.42, 0.94) * envelope * (kind === 2 ? 0.51 : 0.96)
      const side = t * 2.42 + sin(0.77 * t + f) + f
      const drift = 0.44 * sin(side) + 0.071 * cos(t * 6.27 + f)
      // Project the fly-by onto the cross-track axis. A camera beyond
      // either end of a short hop must not cause a mid-air U-turn.
      const distance = hypot(dx, dz)
      const cross =
        ((m.flybyX - (from.x + to.x) * 0.5) * dz - (m.flybyZ - (from.z + to.z) * 0.5) * dx) / distance
      const short = Math.min(1, distance / 3)
      const bend = T.MathUtils.clamp(m.sweep * cross, -3.1, 3.1) * short + drift * short
      const bendX = bend * cos(heading),
        bendZ = -bend * sin(heading)

      // The climb and final descent are steeper than the crossing. Taper the
      // drift twice at both ends to arrive pointing along the flight path.
      const arch = envelope * envelope
      body.position.lerpVectors(from, to, ease)
      body.position.x += arch * bendX
      body.position.z += arch * bendZ
      const perched = 0.036 + 0.134 * radius
      const wave = 0.144 * sin(t * 3.34 + f) + 0.098 * sin(1.72 * t + f * 0.61)
      body.position.y +=
        perched +
        (0.21 + 0.31 * short) * flight +
        envelope * (lift + wave) -
        flight * 0.019 * cos(beat) * (1 - glide)

      // Differentiate the path, including the crosswind. Turn only after
      // lifting clear of the flower. Bank into lateral acceleration.
      const forward = (6 * u * (1 - u) + 0.0001) / travel
      const tangent = (tau * sin(tau * u) * envelope) / travel
      const sway =
        arch * short * (0.44 * cos(side) * (2.42 + 0.77 * cos(0.77 * t + f)) - 0.445 * sin(t * 6.27 + f))
      const correction = atan2(tangent * bend + sway, forward * distance)
      const facing =
        arc(waypoint(m, trip - 1), from, heading, smoothstep(elapsed, 0, 0.49 + 0.065 * travel)) + correction
      const bank = -0.43 * envelope * (sin(side) + 0.32 * cos(t * 6.27 + f))
      const pitch =
        flight * (0.25 * (2 * u - 1) + 0.105 * sin(beat - 0.7) * (1 - glide)) - 0.18 * flight * (1 - envelope)
      body.rotation.set(pitch, facing, bank, 'YXZ')
      body.scale.setScalar(radius)
      body.updateMatrix()
      bodies.setMatrixAt(id, body.matrix)
      posture.setXY(id, flight, sin(t * 5.18 + f) * (1 - flight))
      // Flutter builds rapidly at lift-off. The upstroke folds more tightly
      // than the downstroke. The trailing edges lag behind the leading edge.
      const motion = smoothstep(u, 0, 0.037) * smoothstep(1 - u, 0, 0.049)
      const open = 0.87 + 0.47 * sin(t * (1.45 + 0.44 * sin(f)) + f) + 0.12 * cos(t * 3.8 + f)
      const stroke = 0.39 + (1 - glide) * (0.91 * sin(beat) - 0.095 * cos(2 * beat))
      const angle = open + motion * (stroke - open)
      const flex = -0.16 * motion * (1 - glide) * cos(beat)
      const flapData = m.carrier.geometry.attributes.stroke
      for (let k = 0; k < 2; k++) {
        const tilt = angle + (k ? 1 : -1) * 0.105 * bank
        flap.makeRotationZ(k ? PI - tilt : tilt).premultiply(body.matrix)
        m.carrier.setMatrixAt(m.wing + k, flap)
        flapData.setXYZ(m.wing + k, k ? -1 : 1, flex, 0.047 - 0.053 * motion * sin(beat))
      }
    }
    for (const group of carriers) {
      group.instanceMatrix.needsUpdate = true
      group.geometry.attributes.stroke.needsUpdate = true
    }
    posture.needsUpdate = true
    bodies.instanceMatrix.needsUpdate = true
  }
  update(0, { time: 0 })
  return { root, update, audio() {} }
}
