import * as T from 'three'

const { sin, cos, hypot, min, max, abs, PI, exp } = Math
const blend = (a, b, t) => a + (b - a) * t
const ramp = (a, b, x) => T.MathUtils.smoothstep(x, a, b)

// Longitudinal sections in the unscaled cat's rest pose, in metres.
// x, crest, underside, half-width, axis height. The lower chest merges
// into the moving forelegs, the throat rises behind the angles of the jaw.
const sections = [
  [0.163, 1.018, 0.467, 0.188, 0.75],
  [0.265, 1.019, 0.488, 0.199, 0.76],
  [0.356, 1.04, 0.49, 0.204, 0.769],
  [0.421, 1.066, 0.488, 0.209, 0.785],
  [0.494, 1.078, 0.486, 0.2, 0.807],
  [0.558, 1.074, 0.49, 0.184, 0.83],
  [0.601, 1.076, 0.536, 0.173, 0.872],
  [0.654, 1.087, 0.66, 0.161, 0.897],
  [0.696, 1.106, 0.753, 0.153, 0.934],
  [0.752, 1.131, 0.81, 0.146, 0.973],
  [0.81, 1.169, 0.843, 0.143, 0.997],
  [0.875, 1.186, 0.872, 0.144, 1.016],
  [0.921, 1.186, 0.88, 0.135, 1.015],
  [0.97, 1.183, 0.864, 0.126, 1.024],
  [1.025, 1.146, 0.857, 0.104, 1.031],
]
function section(x, k) {
  let i = 0
  while (i < sections.length - 2 && sections[i + 1][0] < x) i++
  const a = sections[max(0, i - 1)][k],
    b = sections[i][k]
  const c = sections[i + 1][k],
    d = sections[min(sections.length - 1, i + 2)][k]
  const t = T.MathUtils.clamp((x - sections[i][0]) / (sections[i + 1][0] - sections[i][0]), 0, 1)
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
}

// The scanned mane is a continuous, folded surface. Weld the UV splits
// while relaxing its tufts, then write back to each original vertex so
// the shared pelt atlas, paw contacts and jaw rig remain intact.
function smoothSurface(geometry, bind) {
  const { position } = geometry.attributes
  const welded = new Map(),
    links = [],
    lookup = [],
    vertices = []
  const quantized = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const v = quantized.fromBufferAttribute(position, i).multiplyScalar(32767).round()
    const key = (v.x * 65536 + v.y) * 65536 + v.z
    let id = welded.get(key)
    if (id === undefined) {
      id = vertices.length
      welded.set(key, id)
      vertices.push(new T.Vector3().fromBufferAttribute(position, i).applyMatrix4(bind))
      links.push([])
    }
    lookup.push(id)
  }
  const index = geometry.index.array
  for (let i = 0; i < index.length; i += 3) {
    const a = lookup[index[i]],
      b = lookup[index[i + 1]],
      c = lookup[index[i + 2]]
    links[a].push(b, c)
    links[b].push(a, c)
    links[c].push(a, b)
  }
  const weight = vertices.map(({ x, y, z }) => {
    const plane = x - 0.165 * z
    return (
      ramp(0.2, 0.32, x) *
      ramp(0.39, 0.625, y) *
      max(1 - ramp(0.905, 0.993, plane), ramp(1.128, 1.223, y) * (1 - ramp(0.975, 1.019, plane)))
    )
  })
  const prev = vertices.map((v) => v.clone())
  for (let n = 0; n < 11; n++) {
    for (let i = 0; i < vertices.length; i++)
      if (weight[i] && links[i].length) {
        const p = vertices[i].set(0, 0, 0)
        for (const j of links[i]) p.add(prev[j])
        p.multiplyScalar(1 / links[i].length).lerp(prev[i], 1 - 0.681 * weight[i])
      }
    for (let i = 0; i < vertices.length; i++) if (weight[i]) prev[i].copy(vertices[i])
  }
  return { vertices, lookup }
}

export function sculptLioness(mesh, individual) {
  const { skeleton: s } = mesh
  const bind = s.bones[0].matrixWorld.clone().multiply(s.boneInverses[0]).multiply(mesh.bindMatrix)
  const inverse = bind.clone().invert()
  const geo = (mesh.geometry = mesh.geometry.clone())
  const { position, normal, skinIndex, skinWeight } = geo.attributes
  const chestJoint = s.bones.findIndex((b) => b.name === 'Chest')
  const { vertices, lookup } = smoothSurface(geo, bind)
  const n = new T.Vector3(),
    axial = new T.Vector3(),
    p = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    p.copy(vertices[lookup[i]])
    const { x, y, z } = p
    // A shallower belly line rises into the flank ahead of the hind leg.
    const waist = ramp(-0.396, -0.172, x) * (1 - ramp(0.049, 0.369, x)) * ramp(0.333, 0.476, y)
    p.y += waist * (1 - ramp(0.509, 0.771, y)) * (individual ? 0.026 : 0.044)
    p.z *= 1 - waist * 0.072
    if (x < 0.138 || x > 1.17 || y < 0.318) {
      if (waist) {
        p.applyMatrix4(inverse)
        position.setXYZ(i, p.x, p.y, p.z)
      }
      continue
    }
    const head = ramp(0.704, 0.935, x)
    // The skull in the scan is turned a little relative to the spine.
    const u = x - 0.163 * (z + 0.008) * head
    const rear = ramp(0.161, 0.347, x) * ramp(0.354, 0.668, y)
    const face = max(
      1 - ramp(0.882, 0.995, u),
      ramp(1.116, 1.23, y) * (1 - ramp(0.982, 1.026, u)),
      (1 - ramp(0.764, 0.868, y)) * (1 - ramp(0.969, 1.009, u))
    )
    const amount = rear * face
    // Tuck the white chin beard up against the lower jaw.
    const beard = ramp(0.952, 1.021, u) * (1 - ramp(0.86, 0.918, y))
    if (!amount && !waist && !beard) continue
    const oldAxis = 0.781 + 0.219 * ramp(0.3, 0.779, x)
    const side = z - 0.029 * ramp(0.49, 0.782, x) * (1 - ramp(0.78, 0.98, x))
    const a = (y - oldAxis) / (y > oldAxis ? 0.387 : 0.419)
    const b = side / 0.281
    const radius = max(0.001, hypot(a, b))
    const sv = a / radius,
      cw = b / radius
    const axis = section(u, 4)
    const width = section(u, 3) * (individual ? 1.022 : 0.988)
    const dy = section(u, sv > 0 ? 1 : 2) - axis
    const centreZ = blend(0.011, 0.154 - 0.163 * x, head)
    const throat = ramp(0.611, 0.731, x)
    const shoulder = ramp(0.26, 0.411, x) * (1 - ramp(0.485, 0.654, x))
    // The top of each scapula is palpable. A slight hollow separates
    // the two sides along the spine. Preserve weight on the upper legs.
    const ridge = shoulder * max(0, sv) * exp(-(((abs(cw) - 0.406) / 0.251) ** 2))
    const cheek = head * exp(-(((sv + 0.255) / 0.36) ** 2))
    const height = axis + abs(sv) * dy + 0.019 * ridge - 0.007 * cheek
    const depth = centreZ + cw * (width + 0.011 * cheek + 0.009 * ridge)
    const chest = ramp(0.503, 0.75, y)
    const wrap = amount * max(throat, chest)
    p.y = blend(p.y, height, wrap) + beard * (0.872 - y) * 0.427
    // The long mane descends in front of the jaw hinge. Let only the
    // articulated chin continue below that line.
    const hinge = ramp(0.828, 0.905, u) * (1 - ramp(0.97, 1.013, u))
    p.y += max(0, 0.907 - p.y) * 0.938 * hinge
    const brow = ramp(1.086, 1.173, p.y) * ramp(0.819, 0.932, u) * (1 - ramp(0.94, 1.033, u))
    p.y += 0.012 * brow
    p.x += 0.007 * brow
    const temple = ramp(1.09, 1.141, p.y) * ramp(0.818, 0.886, u) * (1 - ramp(0.932, 0.993, u))
    p.z = blend(p.z, depth, 0.918 * temple)
    p.y = blend(p.y, height + 0.011 * brow, 0.836 * temple)
    p.z = blend(p.z, depth, amount * (0.693 + 0.307 * max(throat, chest)))
    const lip = ramp(0.973, 1.049, u) * (1 - ramp(1.082, 1.145, u)) * (1 - ramp(0.909, 0.978, y))
    p.z += 0.096 * lip * (-0.016 - p.z)
    // Keep the foreleg from continuing up into the underside of the throat.
    p.x -= 0.065 * ramp(0.546, 0.697, x) * (1 - ramp(0.677, 0.807, x)) * (1 - ramp(0.473, 0.762, y))
    // The lowest fringe of the mane reaches down between the moving
    // forearms. Draw the sternum back into the chest, leaving both elbows
    // free to pass on either side when the stride opens.
    const brisket =
      ramp(0.442, 0.614, x) *
      (1 - ramp(0.688, 0.812, x)) *
      ramp(0.306, 0.444, y) *
      (1 - ramp(0.546, 0.741, y)) *
      (1 - ramp(0.068, 0.217, abs(z)))
    p.y += brisket * max(0, 0.574 - p.y) * 0.892
    p.x -= brisket * 0.039
    const sternum =
      ramp(0.464, 0.563, x) *
      (1 - ramp(0.649, 0.76, x)) *
      ramp(0.287, 0.359, y) *
      (1 - ramp(0.546, 0.601, y)) *
      (1 - ramp(0.048, 0.119, abs(z)))
    if (sternum > 0) {
      p.y += sternum * max(0, 0.559 - p.y)
      // Hair at the bottom of the mane had been pinned to alternating
      // elbows. Reassign just this central strip to the breastbone.
      let k = 0
      for (let j = 0; j < 4; j++) {
        if (skinIndex.getComponent(i, j) === chestJoint) {
          k = j
          break
        }
        if (skinWeight.getComponent(i, j) < skinWeight.getComponent(i, k)) k = j
      }
      skinIndex.setComponent(i, k, chestJoint)
      // Store the quantization residue on the strongest joint so the
      // 8-bit weights always total exactly one, including at UV seams.
      let largest = 0,
        sum = 0
      for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(i, j)
        skinWeight.setComponent(i, j, blend(w, j === k ? 1 : 0, sternum))
        const stored = skinWeight.getComponent(i, j)
        if (stored > skinWeight.getComponent(i, largest)) largest = j
        sum += stored
      }
      skinWeight.setComponent(i, largest, skinWeight.getComponent(i, largest) + 1 - sum)
    }
    axial
      .set(
        (-(section(u + 0.012, sv > 0 ? 1 : 2) - section(u - 0.012, sv > 0 ? 1 : 2)) * sv) / 0.024,
        sv,
        cw * 1.19
      )
      .normalize()
    n.fromBufferAttribute(normal, i).lerp(axial, 0.983 * wrap)
    if (brisket) n.lerp(axial.set(0.44, -0.813, z * 3).normalize(), 0.965 * brisket)
    if (temple) n.lerp(axial, 0.918 * temple)
    n.normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    p.applyMatrix4(inverse)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  geo.computeBoundingBox()
  geo.computeBoundingSphere()
  mesh.material.normalMap = null
}

// Curved pinnae pivot around the root of the cartilage. Ear backs have
// dark signal patches, with lighter down along the rim and the inner fold.
export function pinnae(head, individual) {
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.91 })
  const down = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 1 })
  return [-1, 1].map((side) => {
    const vertices = [],
      colors = [],
      indices = [],
      hairs = [],
      tints = []
    const rings = [
      [0, -0.031, 0x2f211b],
      [0.39, -0.027, 0x211b18],
      [0.716, -0.021, 0x261914],
      [0.878, -0.012, 0x553019],
      [0.972, -0.003, 0x8c6436],
      [1, 0.004, 0xb78046],
      [0.98, 0.009, 0xbd8454],
      [0.927, 0.014, 0xb88249],
      [0.86, 0.015, 0xcca16a],
      [0.785, 0.013, 0xa67b51],
      [0.67, 0.005, 0x74543c],
      [0.562, -0.003, 0x564030],
      [0.411, -0.012, 0x664938],
      [0.27, -0.017, 0x594133],
      [0.003, -0.021, 0x372621],
    ]
    const steps = 58
    const shape = (r, a, x) => {
      const h = r * cos(a),
        w = r * sin(a)
      const curl = 0.008 * w * w - 0.014 * w - 0.012 * h + 0.011 * r * r * max(0, -h)
      const fold = 0.021 * exp(-(((w + 0.28) / 0.191) ** 2 + ((h + 0.26) / 0.32) ** 2))
      return [
        x + curl + fold,
        0.026 + 0.056 * h + 0.001 * w,
        side * (0.059 * w * (1 + 0.121 * h) + 0.005 * h),
      ]
    }
    for (let j = 0; j < rings.length; j++) {
      const [r, x, color] = rings[j]
      for (let i = 0; i < steps; i++) {
        const a = (i * 2 * PI) / steps
        const nick = individual && side > 0 ? 0.083 * exp(-(((a - 0.691) / 0.089) ** 2)) : 0
        const edge =
          1 -
          0.064 * max(0, -sin(a)) * max(0, cos(a)) +
          0.028 * sin(3 * a) +
          0.011 * sin(a * 9) +
          0.008 * cos(a * 14) +
          0.003 * cos(a * 5) -
          nick
        vertices.push(...shape(r * edge, a, x))
        const shade = (0.658 + 0.28 * sin(i * 12) + 0.191 * cos(i * 17)) * (0.738 + 0.262 * cos(a))
        colors.push(...new T.Color(color).multiplyScalar(shade).toArray())
        const t = j * steps + i,
          k = j * steps + ((i + 1) % steps)
        if (j) indices.push(t - steps, t, k, k, k - steps, t - steps)
      }
    }
    const earGeo = new T.BufferGeometry()
    earGeo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    earGeo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    earGeo.setIndex(indices)
    earGeo.computeVertexNormals()
    const ear = new T.Mesh(earGeo, material)
    for (let i = 0; i < 713; i++) {
      const a = i * 2.3999,
        inside = i % 4,
        r = inside ? 0.81 + 0.132 * sin(i * 3.114) : 0.97 + 0.039 * cos(3 * a)
      const len = inside ? 0.238 + 0.198 * sin(4.7 * i) : -0.049 - 0.034 * sin(9 * i)
      const root = shape(r, a, inside ? 0.014 : 0.007)
      const tip = shape(r - len, a + (0.767 + 0.337 * sin(i)) * len, inside ? 0.009 + 0.005 * sin(i) : 0.01)
      hairs.push(
        ...root,
        root[0],
        root[1] + 0.00073 * cos(a + 0.91),
        root[2] + 0.0012 * sin(a + 1.14),
        ...tip
      )
      const tone = new T.Color(inside ? 0xdcb986 : 0xc8985c).multiplyScalar(0.586 + 0.31 * sin(i * 12))
      for (let j = 0; j < 3; j++) tints.push(...tone.toArray())
    }
    const tufts = new T.BufferGeometry()
    tufts.setAttribute('position', new T.Float32BufferAttribute(hairs, 3))
    tufts.setAttribute('color', new T.Float32BufferAttribute(tints, 3))
    tufts.computeVertexNormals()
    ear.add(new T.Mesh(tufts, down))
    ear.position.set(0.083 + 0.016 * side, 0.181 + 0.002 * individual, 0.099 * side + 0.014)
    ear.castShadow = ear.receiveShadow = true
    head.add(ear)
    return ear
  })
}
