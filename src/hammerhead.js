import * as T from 'three'

// Sphyrna mokarran, in metres. A continuous spine skin carries the body,
// paired and median fins, and five pairs of gill slits. The hammer, jaw,
// teeth and eyes follow separate head joints.
const { sin, cos, abs, PI, floor, min, max } = Math
const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)
const belly = new T.Color(0xe8e8db)
const flank = new T.Color(0x838883)
const back = new T.Color(0x4c5352)

// Smoothly loft successive contours. All measurements in each row use
// the same interpolation, keeping the thinner edges tangent to the foil.
function profile(rows, t) {
  const s = (rows.length - 1) * t
  const i = min(floor(s), rows.length - 2)
  const u = s - i
  return rows[i].map((b, k) => {
    const a = rows[max(0, i - 1)][k],
      c = rows[i + 1][k],
      d = rows[min(i + 2, rows.length - 1)][k]
    return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
  })
}

// Denticle grain, subdued patches and small scars in bind coordinates
// follow every bend. Keep the detail independent of the tank caustics.
function skinMaterial() {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, metalness: 0.008 })
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 skinPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nskinPos=position;')
    shader.fragmentShader =
      `
      varying vec3 skinPos;
      float speck(vec3 p) {
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float mottle(vec3 p) {
        vec3 u=fract(p), k=floor(p);
        u=u*u*(3.-2.*u);
        vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
        return mix(mix(mix(speck(k),speck(k+x),u.x),mix(speck(k+y),speck(k+x+y),u.x),u.y),
                   mix(mix(speck(k+z),speck(k+x+z),u.x),mix(speck(k+y+z),speck(k+x+y+z),u.x),u.y),u.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 p=skinPos*vec3(7.,14.,12.);
      float fine=mottle(p*10.);
      float grain=speck(floor(p*35.));
      float pores=smoothstep(.81,.94,fine);
      vec2 s=skinPos.xy;
      float scar=(1.-smoothstep(0.,1.,abs(s.x-.51)/.126))*exp(-abs(s.y-.19-s.x*.13)*258.);
      scar+=(1.-smoothstep(0.,1.,abs(s.x-.49)/.093))*exp(-abs(s.y-.158-s.x*.14)*271.);
      scar+=(1.-smoothstep(0.,1.,abs(s.y-.061)/.11))*exp(-abs(s.x-1.36-s.y*.32)*292.);
      scar*=smoothstep(.06,.14,skinPos.z);
      // Sparse dark sensory pores cluster along the ventral leading edge.
      vec2 organ=skinPos.xz*vec2(141.,116.);
      vec2 cell=floor(organ);
      float density=speck(vec3(cell,7.));
      float spot=length(fract(organ)-.5+.35*(density-.5));
      float field=smoothstep(1.86,2.04,skinPos.x+.09*abs(skinPos.z))*(1.-smoothstep(-.04,.012,skinPos.y));
      float pore=field*smoothstep(.5,.86,density)*(1.-smoothstep(.07,.24,spot));
      float band=exp(-abs(s.y-.067+.031*sin(6.*s.x))*92.)*smoothstep(.06,.23,abs(skinPos.z));
      float patina=.34*(mottle(p)-.5)+.22*(mottle(p*3.4)-.5)+.095*band-.56*pore;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.69,.64),.43*scar);
      diffuseColor.rgb*=.93+.14*grain+patina+.18*(fine-.5)-.27*pores;
    `
      )
  }
  return mat
}

export function hammerheadModel() {
  const scene = new T.Group()
  const bones = [],
    ids = {}
  function joint(name, parent, x, y = 0, z = 0) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.set(x, y, z)
    ids[name] = bones.length
    bones.push(bone)
    if (parent) parent.add(bone)
    return bone
  }
  const body = joint('Body', null, 0.34)
  const chest = joint('Chest', body, 0.31)
  const neck = joint('Neck', chest, 0.51)
  joint('Skull', neck, 0.39, -0.074)
  joint('Jaw', neck, 0.39, -0.074)
  for (const side of [-1, 1]) {
    joint(side < 0 ? 'FinL' : 'FinR', chest, 0.31, -0.14, side * 0.146)
    joint(side < 0 ? 'GillL' : 'GillR', neck, 0.033, -0.027, side * 0.2)
  }
  let last = body
  for (let i = 0; i < 10; i++) last = joint('Tail' + i, last, i ? -0.2 : -0.16)
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), skinMaterial())
  mesh.name = 'Great hammerhead'
  const pos = [],
    colors = [],
    joints = [],
    weights = [],
    index = []
  function axis(x) {
    if (x < 0.34) {
      const s = min(10, x > 0.18 ? (0.34 - x) / 0.16 : 1 + (0.18 - x) / 0.2)
      const i = min(9, floor(s))
      return [i ? ids.Tail0 + i - 1 : ids.Body, ids.Tail0 + i, s - i]
    }
    if (x < 0.65) return [ids.Body, ids.Chest, (x - 0.34) / 0.31]
    if (x < 1.16) return [ids.Chest, ids.Neck, (x - 0.65) / 0.51]
    return [ids.Neck, ids.Skull, smooth((x - 1.25) / 0.34)]
  }
  // Ring j closes back to zero. Shared vertices keep the lighting smooth
  // on both flanks, even around a thin fin's leading edge.
  function loft(rows, columns, vertex, flip = false) {
    const base = pos.length / 3
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < columns; j++) {
        const [x, y, z, color, binding] = vertex(i / rows, (j * PI * 2) / columns)
        pos.push(x, y, z)
        colors.push(color.r, color.g, color.b)
        const [a, b, f, gill = 0, flare = 0] = binding || axis(x)
        joints.push(a, b, gill, 0)
        weights.push((1 - f) * (1 - flare), f * (1 - flare), flare, 0)
        if (i === rows) continue
        const q = base + i * columns + j,
          r = base + i * columns + ((j + 1) % columns)
        if (flip) index.push(q, r, q + columns, r, r + columns, q + columns)
        else index.push(q, q + columns, r, r, q + columns, r + columns)
      }
    }
  }
  const rigid = (id) => [id, id, 0]
  const sides = [-1, 1]
  // x, centre height, depth radius and beam radius along the trunk
  const sections = [
    [-1.76, 0.129, 0.001, 0.001],
    [-1.638, 0.083, 0.054, 0.03],
    [-1.49, 0.016, 0.084, 0.052],
    [-1.283, 0.003, 0.065, 0.063],
    [-1.08, 0.009, 0.096, 0.093],
    [-0.84, 0.019, 0.128, 0.115],
    [-0.54, 0.021, 0.158, 0.137],
    [-0.16, 0.019, 0.209, 0.176],
    [0.23, 0.018, 0.276, 0.229],
    [0.55, 0.002, 0.312, 0.265],
    [0.82, -0.004, 0.317, 0.271],
    [1.04, -0.012, 0.277, 0.25],
    [1.25, -0.014, 0.231, 0.228],
    [1.43, -0.015, 0.186, 0.21],
    [1.56, -0.009, 0.131, 0.184],
    [1.67, -0.007, 0.087, 0.163],
    [1.795, -0.008, 0.064, 0.138],
    [1.925, 0.004, 0.037, 0.063],
    [1.98, 0, 0.001, 0.001],
  ]
  loft(290, 64, (t, r) => {
    const [x, cy, h, w] = profile(sections, t)
    const d = sin(r),
      lateral = cos(r)
    const slitX = x + 0.019 * d - 0.026 * d * d
    const gills =
      smooth((slitX - 1.028) / 0.045) *
      smooth((1.381 - slitX) / 0.048) *
      smooth((d + 0.74) / 0.36) *
      smooth((0.49 - d) / 0.37)
    const slit = cos(((slitX - 1.076) * PI * 2) / 0.064)
    const channel = gills * smooth((slit + 0.28) / 1.22)
    const y = cy + h * d
    const z = w * lateral * (1 - 0.049 * channel)
    const color = flank
      .clone()
      .lerp(back, smooth((d + 0.1) * 1.35))
      .lerp(
        belly,
        smooth((-0.17 - d + 0.046 * sin(x * 14) + 0.018 * sin(x * 49) + 0.011 * sin(x * 111)) / 0.26)
      )
    const line = smooth(1 - abs(d - 0.087 - 0.05 * sin(3 * x)) / 0.049) * smooth((1.26 - x) / 0.45)
    color.multiplyScalar(1 - 0.92 * channel + 0.13 * line)
    const skin = axis(x)
    if (gills) skin.push(lateral < 0 ? ids.GillL : ids.GillR, gills * (1 - 0.9 * channel))
    return [x, y, z, color, skin]
  })
  // Falcate fins, sampled along the span. The last value is thickness.
  // Tail forks share their root with the peduncle and flex progressively.
  function fin(rows, side = 0, down = false, pectoral = false, tail = false) {
    loft(
      32,
      18,
      (t, r) => {
        const [span, front, rear, thick] = profile(rows, t)
        const chord = (1 + cos(r)) * 0.5
        const x = rear + (front - rear) * chord
        const shell = sin(r) * thick * (0.56 + 0.67 * chord)
        const y = side ? (pectoral ? -0.135 - 0.089 * t - 0.115 * t * t : -0.095 - 0.125 * t) + shell : span
        const z = side ? span * side : shell
        const c = back.clone().lerp(flank, 0.49 - 0.3 * t)
        if (side) c.lerp(belly, smooth(0.21 - sin(r)) * 0.78)
        if (down) c.lerp(belly, 0.54 * (1 - smooth(t)))
        if (tail) c.lerp(flank, 0.49 * smooth(0.24 - span))
        c.multiplyScalar(
          (0.82 + 0.22 * chord) * (1 - 0.21 * smooth((t - 0.86) * 7)) + 0.022 * sin(chord * 84)
        )
        let skin
        if (pectoral) skin = [ids.Chest, side < 0 ? ids.FinL : ids.FinR, smooth(t * 4.2)]
        else if (tail) skin = axis(-1.39 - 0.31 * abs(span))
        else if (x > 0) skin = axis(0.54 + (x - 0.54) * (1 - smooth(t * 2.2)))
        else skin = axis(x + 0.093 * t)
        return [x, y, z, c, skin]
      },
      side ? side > 0 : down
    )
  }
  fin([
    [0.196, 0.94, 0.103, 0.026],
    [0.298, 0.801, 0.169, 0.043],
    [0.431, 0.718, 0.306, 0.044],
    [0.616, 0.603, 0.352, 0.034],
    [0.795, 0.466, 0.296, 0.022],
    [0.942, 0.326, 0.22, 0.013],
    [1.045, 0.143, 0.142, 0.0002],
  ])
  fin([
    [0.064, -0.79, -1.245, 0.019],
    [0.116, -0.867, -1.195, 0.02],
    [0.183, -0.918, -1.093, 0.016],
    [0.262, -0.97, -1.055, 0.012],
    [0.323, -1.034, -1.035, 0.0001],
  ])
  fin(
    [
      [-0.051, -0.81, -1.23, 0.019],
      [-0.09, -0.884, -1.184, 0.016],
      [-0.154, -0.936, -1.053, 0.012],
      [-0.22, -1.04, -1.041, 0.0001],
    ],
    0,
    true
  )
  fin(
    [
      [-0.44, -1.905, -1.906, 0.0001],
      [-0.33, -1.762, -1.9, 0.015],
      [-0.207, -1.662, -1.872, 0.022],
      [-0.072, -1.531, -1.876, 0.032],
      [0.003, -1.411, -1.926, 0.045],
      [0.108, -1.526, -1.982, 0.044],
      [0.237, -1.704, -2.057, 0.033],
      [0.364, -1.877, -2.139, 0.022],
      [0.462, -2.015, -2.207, 0.017],
      [0.521, -2.096, -2.202, 0.014],
      [0.542, -2.127, -2.305, 0.012],
      [0.623, -2.237, -2.396, 0.008],
      [0.72, -2.434, -2.435, 0.0002],
    ],
    0,
    false,
    false,
    true
  )
  for (const side of sides) {
    fin(
      [
        [0.104, 1.175, 0.466, 0.036],
        [0.244, 1.091, 0.516, 0.044],
        [0.397, 0.956, 0.578, 0.038],
        [0.596, 0.731, 0.452, 0.022],
        [0.776, 0.444, 0.292, 0.013],
        [0.871, 0.171, 0.17, 0.0003],
      ],
      side,
      false,
      true
    )
    fin(
      [
        [0.043, -0.332, -0.795, 0.027],
        [0.111, -0.375, -0.692, 0.022],
        [0.196, -0.453, -0.594, 0.016],
        [0.285, -0.693, -0.694, 0.0002],
      ],
      side
    )
  }

  // The wide, flattened cephalofoil has a near-straight front with
  // a shallow central indentation and scallops behind the terminal eyes.
  const head = [
    [0, 2.036, 1.596, 0.094, 0],
    [0.058, 2.067, 1.577, 0.093, 0],
    [0.147, 2.077, 1.607, 0.084, 0],
    [0.232, 2.074, 1.684, 0.066, 0.003],
    [0.346, 2.065, 1.752, 0.05, 0.009],
    [0.468, 2.053, 1.764, 0.047, 0.018],
    [0.528, 2.017, 1.728, 0.046, 0.023],
    [0.569, 2.026, 1.713, 0.049, 0.026],
    [0.596, 2.008, 1.765, 0.038, 0.028],
    [0.605, 1.96, 1.87, 0.017, 0.028],
    [0.606, 1.92, 1.919, 0.001, 0.028],
  ]
  const skull = rigid(ids.Skull),
    jaw = rigid(ids.Jaw)
  loft(
    128,
    40,
    (t, r) => {
      const side = t < 0.5 ? -1 : 1
      t = abs(t * 2 - 1)
      const [span, front, rear, h, cy] = profile(head, t)
      const chord = (cos(r) + 1) / 2
      const x = rear + chord * (front - rear)
      const z = side * span
      const y = cy + sin(r) * h * (0.6 + 0.72 * chord)
      const color = back
        .clone()
        .lerp(flank, 0.46 - 0.29 * sin(r))
        .lerp(belly, smooth(0.16 - 1.67 * sin(r)))
      color.multiplyScalar(1 - 0.28 * smooth((t - 0.68) * 6) * smooth((chord - 0.72) * 3))
      return [x, y, z, color, skull]
    },
    true
  )
  // A continuous throat tapers into the mandibular arch. Where it
  // meets the trunk the skin stays anchored to the neck. The chin
  // follows the hinge progressively towards the lower lip.
  const chin = [
    [1.213, -0.098, 0.054, 0.03],
    [1.325, -0.131, 0.084, 0.137],
    [1.428, -0.131, 0.074, 0.172],
    [1.537, -0.129, 0.057, 0.182],
    [1.625, -0.128, 0.049, 0.166],
    [1.712, -0.129, 0.037, 0.146],
    [1.801, -0.13, 0.029, 0.099],
    [1.842, -0.121, 0.018, 0.057],
    [1.854, -0.112, 0.004, 0.001],
  ]
  const mucosa = new T.Color(0x804749)
  loft(55, 52, (t, r) => {
    const [x, cy, h, w] = profile(chin, t)
    const lip = smooth((sin(r) - 0.31) * 2.3) * smooth((x - 1.48) * 8)
    const shade = smooth((1.6 - x) / 0.24) * smooth((sin(r) + 0.58) / 0.55)
    const c = belly
      .clone()
      .lerp(flank, shade * 0.49)
      .lerp(mucosa, lip)
      .multiplyScalar(1 - 0.17 * abs(cos(r)) ** 8)
    return [x, cy + h * sin(r), w * cos(r), c, [ids.Neck, ids.Jaw, smooth((x - 1.35) / 0.27)]]
  })

  function oval(x, y, z, w, h, d, color) {
    const c = new T.Color(color)
    loft(16, 24, (t, r) => [
      x - w * cos(t * PI),
      y + h * sin(t * PI) * sin(r),
      z + d * sin(t * PI) * cos(r),
      c,
      skull,
    ])
  }
  // A graded tendon at each corner closes the gap as the jaw swings.
  // The throat joins the two, with progressively darker internal folds.
  const throat = new T.Color(0x472128)
  loft(
    28,
    56,
    (t, r) => {
      const fold = sin(PI * t)
      const inner = (1 + cos(r)) * 0.5
      const x = 1.595 + 0.117 * cos(r) - 0.062 * fold * inner
      const y = -0.053 - 0.078 * t
      const z = sin(r) * (0.173 - 0.026 * inner - 0.009 * fold)
      const c = throat
        .clone()
        .lerp(mucosa, 0.63 * abs(sin(r)))
        .lerp(belly, smooth((1.685 - x) * 16) * smooth((abs(sin(r)) - 0.63) * 3))
        .multiplyScalar(0.79 - 0.25 * fold + 0.07 * sin(26 * t))
      return [x, y, z, c, [ids.Skull, ids.Jaw, t]]
    },
    true
  )
  // Roof, gum margins and teeth share the same elliptical arc. The teeth
  // are broad and triangular, recessed under the lips at rest.
  oval(1.69, -0.072, 0, 0.176, 0.033, 0.145, 0x733039)
  const enamel = new T.Color(0xe9dfc7)
  for (const upper of [true, false]) {
    const skin = upper ? skull : jaw
    const sign = upper ? 1 : -1
    function edge(u) {
      const r = (u - 0.5) * PI
      const x = 1.534 + (upper ? 0.331 : 0.306) * cos(r)
      const z = (upper ? 0.162 : 0.156) * sin(r) * (1 - 0.275 * smooth((abs(r) - 1.09) / 0.48))
      const y = (upper ? -0.088 : -0.122) + 0.019 * sin(r) ** 2
      return [x, y, z, r]
    }
    loft(
      84,
      20,
      (t, a) => {
        const [x, y, z, r] = edge(t)
        // Recess the lip corners in the cheek, with a pale outer
        // surface and a narrow dark crease toward the biting edge.
        const fade = smooth((1.33 - abs(r)) / 0.49)
        const radius = (upper ? 0.018 : 0.014) * cos(a) * fade
        const facing = sin(a) * sign
        const color = belly
          .clone()
          .lerp(mucosa, smooth((0.29 - cos(a)) * 1.7))
          .multiplyScalar((0.86 + 0.14 * facing) * (1 - 0.73 * smooth((-facing - 0.41) * 2.3)))
        return [x + radius * cos(r), y + 0.016 * sin(a) * fade, z + radius * sin(r), color, skin]
      },
      true
    )
    for (let i = 0; i < 28; i++) {
      const [x, y, z, r] = edge(0.127 + (i + (upper ? 0.45 : 0.93)) * 0.0265)
      const size = 0.017 + 0.016 * cos(r) + 0.002 * cos(2.5 * i)
      loft(
        4,
        10,
        (t, u) => {
          const width = 0.012 * (1 - t) * sin(u)
          const depth = 0.017 + 0.007 * t - 0.005 * (1 - t) * cos(u)
          const c = mucosa.clone().lerp(enamel, smooth(t * 3.2))
          return [
            x - width * sin(r) - depth * cos(r),
            y + sign * (0.004 - size * t),
            z + width * cos(r) - depth * sin(r),
            c,
            skin,
          ]
        },
        upper
      )
    }
  }
  for (const side of sides) {
    oval(1.946, 0.027, side * 0.584, 0.042, 0.031, 0.025, 0x323735)
    oval(1.952, 0.027, side * 0.602, 0.025, 0.021, 0.011, 0x756d57)
    oval(1.953, 0.028, side * 0.607, 0.02, 0.018, 0.01, 0x0c1516)
    oval(1.961, 0.035, side * 0.616, 0.003, 0.002, 0.0014, 0xc8dfdb)
    oval(2.014, 0.018, side * 0.538, 0.009, 0.008, 0.023, 0x272c2e)
  }
  mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh.geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  mesh.geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  mesh.geometry.setIndex(index)
  mesh.geometry.computeVertexNormals()
  scene.add(mesh, body)
  scene.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  return scene
}
