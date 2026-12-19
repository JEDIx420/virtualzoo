import * as T from 'three'

// Local metres, facing +X. Model the kid and its skeleton at the same
// measurements so the leg solver can work from the actual joint positions.
export function createGoat() {
  const root = new T.Group()
  const bones = [],
    centers = [],
    joints = {}
  function joint(name, parent, x, y, z = 0) {
    const b = new T.Bone(),
      p = new T.Vector3(x, y, z)
    b.name = name
    b.position.copy(p)
    if (parent) b.position.sub(centers[joints[parent]])
    ;(parent ? bones[joints[parent]] : root).add(b)
    joints[name] = bones.length
    bones.push(b)
    centers.push(p)
  }
  joint('Torso', null, 0, 0.54)
  joint('Chest', 'Torso', 0.269, 0.573)
  joint('Neck', 'Chest', 0.334, 0.671)
  joint('Head', 'Neck', 0.466, 0.861)
  joint('Hip', 'Torso', -0.292, 0.574)
  joint('Tail', 'Hip', -0.439, 0.676)

  const pos = [],
    indices = [],
    rgb = [],
    ids = [],
    weights = []
  const { sin, cos, PI, abs } = Math
  let seed = 35214
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const dark = 0x38261e,
    black = 0x211914,
    cream = 0xd8c8aa,
    caramel = 0x945831,
    rust = 0x6b3c23
  const tint = new T.Color()
  function point(p, color, skin, brightness) {
    const [a, b, f] = typeof skin === 'string' ? [skin, skin, 0] : skin
    ids.push(joints[a], joints[b], 0, 0)
    weights.push(1 - f, f, 0, 0)
    pos.push(p.x, p.y, p.z)
    tint.set(color).multiplyScalar(brightness)
    rgb.push(tint.r, tint.g, tint.b)
  }

  // A cross-section consists of the centre, two radii and the principal
  // joint. Interpolate skin weights through shoulders, hocks and cheeks.
  function loft(rows, color, segments = 16, fuzz = 0.002, axis = [0, 0, 1]) {
    const spine = new T.CatmullRomCurve3(
      rows.map((r) => new T.Vector3(...r.slice(0, 3))),
      false,
      'catmullrom',
      0.42
    )
    const radii = new T.CatmullRomCurve3(
      rows.map((r) => new T.Vector3(r[3], r[4], 0)),
      false,
      'catmullrom',
      0.42
    )
    const ref = new T.Vector3(...axis)
    const steps = (rows.length - 1) * 4
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      const center = spine.getPoint(t),
        r = radii.getPoint(t)
      const f = spine.getTangent(t)
      const up = new T.Vector3().crossVectors(ref, f).normalize()
      const side = new T.Vector3().crossVectors(f, up)
      const k = Math.min(rows.length - 2, Math.floor(i / 4))
      const skin = [rows[k][5], rows[k + 1][5], i / 4 - k]
      const start = pos.length / 3
      for (let j = 0; j < segments; j++) {
        const a = (2 * PI * j) / segments
        const hair = fuzz * (random() - 0.5)
        const p = center
          .clone()
          .addScaledVector(up, (r.x + hair) * cos(a))
          .addScaledVector(side, (r.y + hair) * sin(a))
        const c = typeof color === 'number' ? color : color(p, t, cos(a), sin(a))
        point(p, c, skin, fuzz ? 0.78 + 0.43 * random() : 1)
        if (i) {
          const m = start + j,
            n = start + ((j + 1) % segments)
          indices.push(m - segments, n - segments, m, n - segments, n, m)
        }
      }
    }
  }
  function oval(x, y, z, dx, dy, dz, color, b = 'Head') {
    loft(
      Array.from({ length: 5 }, (_, i) => {
        const a = (PI * i) / 4
        return [x - dx * cos(a), y, z, 0.0001 + dy * sin(a), 0.0001 + dz * sin(a), b]
      }),
      color,
      12,
      0
    )
  }
  // Piebald coat with darker shoulder mantle and a white belly.
  loft(
    [
      [-0.452, 0.59, 0, 0.003, 0.003, 'Hip'],
      [-0.421, 0.568, 0, 0.122, 0.107, 'Hip'],
      [-0.313, 0.554, 0, 0.176, 0.146, 'Hip'],
      [-0.189, 0.535, 0, 0.185, 0.163, 'Torso'],
      [-0.048, 0.521, 0, 0.192, 0.171, 'Torso'],
      [0.108, 0.526, 0, 0.2, 0.166, 'Torso'],
      [0.231, 0.538, 0, 0.207, 0.15, 'Chest'],
      [0.318, 0.544, 0, 0.187, 0.137, 'Chest'],
      [0.381, 0.577, 0, 0.13, 0.101, 'Chest'],
      [0.421, 0.6, 0, 0.004, 0.004, 'Chest'],
    ],
    ({ x, y, z }) => {
      const edge = x + 0.041 * sin(y * 21 + 4 * z) + 0.09 * z + 0.017 * random()
      if (y < 0.446 || (edge < 0.165 && edge > -0.365)) return cream
      if (edge < -0.31) return y > 0.6 ? caramel : cream
      return y > 0.69 || y < 0.48 ? rust : caramel
    },
    32,
    0.008
  )
  loft(
    [
      [0.234, 0.501, 0, 0.069, 0.076, 'Chest'],
      [0.291, 0.601, 0, 0.133, 0.132, 'Chest'],
      [0.338, 0.697, 0, 0.125, 0.112, 'Neck'],
      [0.404, 0.795, 0, 0.101, 0.084, 'Neck'],
      [0.455, 0.866, 0, 0.079, 0.078, 'Head'],
      [0.51, 0.896, 0, 0.044, 0.052, 'Head'],
    ],
    (p, t, u) => (u < -0.64 ? cream : u > 0.68 ? rust : caramel),
    24,
    0.006
  )
  loft(
    [
      [0.381, 0.89, 0, 0.003, 0.003, 'Head'],
      [0.436, 0.884, 0, 0.091, 0.072, 'Head'],
      [0.503, 0.878, 0, 0.104, 0.092, 'Head'],
      [0.564, 0.865, 0, 0.089, 0.077, 'Head'],
      [0.614, 0.833, 0, 0.065, 0.062, 'Head'],
      [0.674, 0.792, 0, 0.046, 0.049, 'Head'],
      [0.696, 0.778, 0, 0.024, 0.037, 'Head'],
      [0.705, 0.776, 0, 0.002, 0.003, 'Head'],
    ],
    (p, t, u, v) =>
      t > 0.855 ? dark : u < -0.62 || abs(v) < 0.18 || t > 0.694 ? cream : t < 0.32 ? rust : caramel,
    28,
    0.003
  )
  oval(0.614, 0.77, 0, 0.068, 0.033, 0.045, cream)
  // A short tassel beneath the chin, with separate tapered locks.
  for (let i = 0; i < 11; i++) {
    const z = (random() - 0.5) * 0.044
    loft(
      [
        [0.59, 0.767, z, 0.019, 0.011, 'Head'],
        [0.595, 0.702, z, 0.012, 0.007, 'Head'],
        [0.564 + random() * 0.027, 0.627 + 0.058 * random(), z * 1.3, 0.0001, 0.0001, 'Head'],
      ],
      i % 4 ? dark : rust,
      6,
      0.002
    )
  }
  loft(
    [
      [-0.405, 0.648, 0, 0.044, 0.039, 'Hip'],
      [-0.46, 0.694, 0, 0.048, 0.042, 'Tail'],
      [-0.501, 0.746, 0, 0.036, 0.033, 'Tail'],
      [-0.531, 0.793, 0, 0.002, 0.002, 'Tail'],
    ],
    cream,
    15,
    0.009
  )
  for (const s of [-1, 1]) {
    loft(
      [
        [0.481, 0.934, 0.039 * s, 0.033, 0.029, 'Head'],
        [0.46, 0.993, 0.047 * s, 0.03, 0.026, 'Head'],
        [0.417, 1.054, 0.065 * s, 0.022, 0.021, 'Head'],
        [0.346, 1.095, 0.084 * s, 0.014, 0.013, 'Head'],
        [0.277, 1.106, 0.107 * s, 0.001, 0.001, 'Head'],
      ],
      (p, t) => (t > 0.72 ? dark : t > 0.35 ? 0x725b44 : 0x968673),
      16,
      0.001
    )
    // Ears flare outward then fold down. The ochre inner ear faces forward.
    const ear = s < 0 ? 'EarL' : 'EarR'
    joint(ear, 'Head', 0.45, 0.894, 0.068 * s)
    loft(
      [
        [0.456, 0.904, 0.058 * s, 0.016, 0.024, 'Head'],
        [0.425, 0.9, 0.119 * s, 0.027, 0.041, ear],
        [0.404, 0.848, 0.174 * s, 0.031, 0.049, ear],
        [0.388, 0.793, 0.211 * s, 0.021, 0.029, ear],
        [0.384, 0.756, 0.221 * s, 0.001, 0.001, ear],
      ],
      (p, t, u, v) => (t > 0.82 ? dark : s * u > 0.51 ? 0xc78866 : rust),
      16,
      0.002,
      [0, 1, 0]
    )
    oval(0.542, 0.883, 0.079 * s, 0.021, 0.015, 0.011, dark)
    oval(0.546, 0.883, 0.086 * s, 0.012, 0.009, 0.006, 0xc39650)
    oval(0.546, 0.883, 0.091 * s, 0.012, 0.0035, 0.002, 0x140f0b)
    oval(0.552, 0.887, 0.093 * s, 0.0025, 0.0025, 0.001, 0xfff9d8)
    oval(0.685, 0.791, 0.039 * s, 0.009, 0.006, 0.005, black)
    oval(0.652, 0.759, 0.039 * s, 0.031, 0.002, 0.005, dark)
    for (const front of [true, false]) {
      const limb = (front ? 'Fore' : 'Hind') + (s < 0 ? 'L' : 'R')
      const [a, b, c, d] = [0, 1, 2, 3].map((n) => limb + n)
      // Elbows face back and stifles face forward.
      const joints = front
        ? [
            [0.284, 0.566],
            [0.2, 0.376],
            [0.267, 0.213],
            [0.251, 0.062],
          ]
        : [
            [-0.289, 0.583],
            [-0.186, 0.399],
            [-0.335, 0.222],
            [-0.318, 0.064],
          ]
      joints.forEach(([x, y], i) => joint(limb + i, 'Torso', x, y, (i < 2 ? 0.101 : 0.116) * s))
      const x = joints[3][0]
      loft(
        front
          ? [
              [0.27, 0.69, 0.092 * s, 0.041, 0.028, 'Chest'],
              [0.279, 0.585, 0.09 * s, 0.105, 0.073, a],
              [0.246, 0.449, 0.108 * s, 0.077, 0.061, a],
              [0.2, 0.376, 0.101 * s, 0.052, 0.043, b],
              [0.243, 0.279, 0.11 * s, 0.031, 0.03, b],
              [0.267, 0.213, 0.116 * s, 0.029, 0.032, c],
              [0.252, 0.101, 0.116 * s, 0.021, 0.02, c],
              [x, 0.062, 0.116 * s, 0.029, 0.026, d],
            ]
          : [
              [-0.323, 0.685, 0.079 * s, 0.042, 0.042, 'Hip'],
              [-0.295, 0.557, 0.09 * s, 0.128, 0.081, a],
              [-0.246, 0.46, 0.101 * s, 0.118, 0.071, a],
              [-0.186, 0.399, 0.101 * s, 0.078, 0.059, b],
              [-0.243, 0.334, 0.111 * s, 0.063, 0.046, b],
              [-0.335, 0.222, 0.116 * s, 0.038, 0.032, c],
              [-0.324, 0.13, 0.116 * s, 0.022, 0.021, c],
              [x, 0.064, 0.116 * s, 0.029, 0.027, d],
            ],
        (p) => (p.y < 0.115 ? dark : p.y < 0.285 ? caramel : front && p.y > 0.459 ? caramel : cream),
        18,
        0.003
      )
      for (const split of [-1, 1]) {
        const z = 0.116 * s + split * 0.014
        loft(
          [
            [x, 0.076, z, 0.019, 0.013, d],
            [x + 0.008, 0.045, z, 0.033, 0.015, d],
            [x + 0.022, 0.011, z, 0.047, 0.015, d],
            [x + 0.021, 0.004, z, 0.042, 0.013, d],
          ],
          black,
          10,
          0
        )
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(ids, 4))
  geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: T.DoubleSide })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 coat;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ncoat=position;')
    shader.fragmentShader =
      'varying vec3 coat;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 strand=vec2(coat.x-.32*coat.y+coat.z,coat.y+.14*coat.z);
      float freq=clamp(1.-length(fwidth(strand))*80.,0.,1.);
      float hair=fract(sin(dot(floor(strand*vec2(420.,82.)),vec2(43.8,7.3)))*739.5);
      diffuseColor.rgb*=1.+freq*.48*(hair-.5);`
      )
  }
  const mesh = new T.SkinnedMesh(geo, mat)
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  return root
}
