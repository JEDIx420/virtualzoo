import * as T from 'three'

const { sin, cos, PI, min, max, exp, abs } = Math
const tau = 2 * PI
const { smoothstep } = T.MathUtils

// The coat is sampled in the rest frame, including during the leap and
// swallow. Short dark guard hairs sit on a warmer, mottled undercoat.
const coat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, side: T.DoubleSide })
coat.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'attribute vec4 pelt; varying vec4 hidePoint;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    hidePoint=pelt;
  `
    )
  shader.fragmentShader =
    `
    varying vec4 hidePoint;
    float agoutiHash(vec2 a) {
      vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z);
    }
    float agouti(vec2 a) {
      vec2 f=smoothstep(0.,1.,fract(a)),p=floor(a);
      return mix(mix(agoutiHash(p),agoutiHash(p+vec2(1.,0.)),f.x),
                 mix(agoutiHash(p+vec2(0.,1.)),agoutiHash(p+1.),f.x),f.y);
    }
  ` +
    shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec3 q=hidePoint.xyz;
    float nap=hidePoint.w;
    vec2 p=vec2(q.x,q.y-.23*abs(q.z)+.16*q.x);
    float clump=agouti(p*vec2(85.,147.));
    float wave=sin(33.*p.x+12.*p.y);
    p.y+=.00136*clump+.004*wave;
    vec2 field=p*vec2(345.,1290.);
    float grain=agouti(field);
    float dust=agouti(field*vec2(.64,.51)+1.2);
    float mask=1.-smoothstep(.51,3.7,length(fwidth(field)));
    vec3 tips=vec3(.118,.084,.049)*smoothstep(.66,.91,grain);
    vec3 base=diffuseColor.rgb;
    vec3 mottled=base*(.53+.48*clump);
    diffuseColor.rgb=mix(base,mottled*mix(1.,.09+.87*grain+.68*dust,mask)+tips*mask,nap);
  `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
    #include <roughnessmap_fragment>
    roughnessFactor=mix(.13,roughnessFactor,step(.01,hidePoint.w));
  `
      )
}

// Sections in metres: snout-to-tail position, height, half-depth,
// half-width. The neck, shoulders, ribs and haunches form a single skin.
const trunk = [
  [0, 0, 0.006, 0.009],
  [0.008, -0.003, 0.017, 0.021],
  [0.023, -0.012, 0.028, 0.033],
  [0.045, -0.001, 0.041, 0.044],
  [0.067, 0.007, 0.052, 0.051],
  [0.092, 0.014, 0.063, 0.056],
  [0.118, 0.016, 0.064, 0.054],
  [0.141, 0.005, 0.063, 0.049],
  [0.155, -0.021, 0.077, 0.053],
  [0.174, -0.038, 0.089, 0.059],
  [0.21, -0.046, 0.095, 0.073],
  [0.249, -0.048, 0.097, 0.084],
  [0.294, -0.043, 0.098, 0.086],
  [0.345, -0.036, 0.103, 0.088],
  [0.389, -0.031, 0.114, 0.095],
  [0.425, -0.029, 0.11, 0.09],
  [0.458, -0.034, 0.092, 0.079],
  [0.478, -0.045, 0.063, 0.052],
  [0.489, -0.061, 0.005, 0.008],
]
const fur = new T.Color(0x796756),
  shade = new T.Color(0x47392d),
  buff = new T.Color(0xa08568)
const cream = new T.Color(0xbca58b),
  white = new T.Color(0xccbea7),
  dark = new T.Color(0x28201e)

// Build once. Each patch has a joint in the same frame as its neighbours.
// Skin and guard hairs share that frame, including the ears and cheeks.
function rabbitMesh() {
  let seed = 5741
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const base = [],
    rgb = [],
    index = [],
    pelt = [],
    groups = []
  const c = new T.Color()
  const vector = new T.Vector3()
  function point(x, y, z, tint, nap = 1, light = 1) {
    base.push(x, y, z)
    c.copy(tint).multiplyScalar(light)
    rgb.push(c.r, c.g, c.b)
    pelt.push(x, y, z, nap)
    return base.length / 3 - 1
  }
  // A ring's local seam is on its underside. Set reverse for sections
  // moving down in Y where the cross-section plane changes handedness.
  function surface(joint, side, n, m, sample, hairs = 0, reverse = false) {
    const start = base.length / 3
    for (let j = 0; j <= n; j++)
      for (let k = 0; k < m; k++) {
        const i = sample(j / n, (tau * k) / m)
        const b = k === m - 1 ? i - k : i + 1
        if (j < n) {
          if (reverse) index.push(i, i + m, b, b, i + m, b + m)
          else index.push(i, b, i + m, b, b + m, i + m)
        }
      }
    // Short silhouette fibres, drawn in the same batch as the skin.
    for (let i = 0; i < hairs; i++) {
      const a = start + Math.floor(random() * (n - 1) + 0.4) * m + Math.floor(random() * (m - 1))
      const x = base[3 * a],
        y = base[3 * a + 1],
        z = base[3 * a + 2]
      const k = (a + 1) * 3,
        j = (a + m) * 3
      const u = random(),
        v = random()
      const ex = base[k] - x,
        ey = base[k + 1] - y,
        ez = base[k + 2] - z
      const fx = base[j] - x,
        fy = base[j + 1] - y,
        fz = base[j + 2] - z
      vector.set(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx).normalize()
      const cx = x + u * ex + v * fx,
        cy = y + u * ey + v * fy,
        cz = z + u * ez + v * fz
      const len = (0.003 + random() * 0.005) * (joint === 'body' && cx < 0.14 ? 0.5 : 1)
      vector.multiplyScalar(reverse ? -len : len)
      const shade = new T.Color().fromArray(rgb, 3 * a).multiplyScalar(0.48 + random() * 0.96)
      const b = point(cx, cy, cz, shade, 0.66)
      point(cx + 0.054 * ex, cy + 0.054 * ey, cz + 0.054 * ez, shade, 0.66)
      point(cx + vector.x + len * 0.86, cy + vector.y - len * 0.34, cz + vector.z, shade, 0.44, 1.26)
      index.push(b, b + 1, b + 2)
    }
    groups.push({ joint, side, start, end: base.length / 3 })
  }
  function oval(joint, side, x, y, z, l, h, w, tint, nap = 1, angle = 0, hairs = 0) {
    surface(
      joint,
      side,
      15,
      20,
      (u, a) => {
        const r = sin(u * PI),
          dx = -cos(u * PI) * l,
          dy = cos(a) * h * r
        return point(
          x + dx * cos(angle) - dy * sin(angle),
          y + dy * cos(angle) + dx * sin(angle),
          z + r * w * sin(a),
          tint,
          nap
        )
      },
      hairs
    )
  }
  const line = new T.CatmullRomCurve3(trunk.map(([x, y, h]) => new T.Vector3(x, y, h)))
  const widths = new T.CatmullRomCurve3(trunk.map(([x, y, , w]) => new T.Vector3(x, y, w)))
  const color = new T.Color()
  surface(
    'body',
    0,
    82,
    48,
    (u, t) => {
      const section = line.getPoint(u)
      const x = section.x,
        y = section.y + section.z * cos(t),
        z = widths.getPoint(u).z * sin(t)
      const chin = 1 - smoothstep(cos(t), -0.81, -0.43)
      const back = smoothstep(cos(t), 0.19, 0.94)
      const cheek = exp(-((x - 0.075) ** 2) / 0.001)
      const eye = exp(-((x - 0.078) ** 2) / 0.00075 - (y - 0.031) ** 2 / 0.00048)
      color
        .copy(fur)
        .lerp(buff, 0.61 * cheek)
        .lerp(shade, 0.59 * back)
      color
        .lerp(cream, 0.91 * chin)
        .lerp(cream, 0.69 * eye)
        .lerp(dark, 0.61 * smoothstep(eye, 0.67, 0.96))
      color.lerp(cream, 0.86 * (1 - smoothstep(x, 0.011, 0.043)))
      return point(x, y, z, color, 1, 0.91 + 0.16 * random())
    },
    4100
  )
  // White tail and lighter throat are prominent when seen from behind.
  oval('tail', 0, 0.48, -0.032, 0, 0.048, 0.026, 0.029, cream, 1, 0.49, 280)
  oval('tail', 0, 0.5, -0.036, 0, 0.028, 0.022, 0.025, white, 1, 0.55, 120)
  oval('nose', 0, 0.001, 0.003, 0, 0.006, 0.006, 0.012, new T.Color(0x62423c), 0.18)
  for (const s of [-1, 1]) {
    oval('nose', s, 0.024, -0.011, s * 0.015, 0.023, 0.016, 0.022, buff, 0.72, 0, 110)
    oval('nose', s, -0.002, 0.004, s * 0.006, 0.003, 0.002, 0.003, dark, 0)
    oval('nose', s, 0.016, -0.022, s * 0.011, 0.013, 0.006, 0.013, cream, 0.83, 0.31)
    oval('face', s, 0.054, -0.018, s * 0.034, 0.028, 0.014, 0.011, buff, 0.91, 0.17, 75)
    // Eye rim, dark cornea and a small catchlight.
    oval('face', s, 0.079, 0.031, s * 0.047, 0.017, 0.015, 0.006, shade, 0.45, -0.14)
    oval('face', s, 0.078, 0.031, s * 0.049, 0.012, 0.011, 0.0055, new T.Color(0x1a100d), 0, -0.14)
    oval('face', s, 0.076, 0.031, s * 0.051, 0.008, 0.009, 0.004, new T.Color(0x080604), 0)
    oval('face', s, 0.072, 0.035, s * 0.0545, 0.0018, 0.0015, 0.0013, new T.Color(0xeee3cc), 0)
    // Cupped ear shells with a russet channel and dark leading edge.
    surface(
      'ear',
      s,
      33,
      28,
      (u, a) => {
        const l = sin(PI * u) ** 0.58
        const sweep = u * 0.057 + u * u * 0.046
        const w = (0.011 + 0.019 * l) * (0.066 + 0.934 * min(1, l * 2.1))
        const dx = cos(a) * (0.003 + 0.005 * l)
        const x = 0.121 + sweep + dx + 0.018 * sin(a) ** 2 * l
        const y = 0.049 + 0.129 * u - 0.009 * cos(a) * l
        const z = s * (0.024 + 0.042 * u) + w * sin(a)
        color.copy(fur).lerp(cream, smoothstep(abs(sin(a)), 0.67, 0.95) * 0.79)
        if (cos(a) < 0) color.lerp(new T.Color(0xa26156), 0.92 * l * (1 - smoothstep(abs(sin(a)), 0.4, 0.78)))
        color.lerp(dark, smoothstep(u, 0.74, 0.97) * 0.87)
        return point(x, y, z, color, 0.43, 0.89 + 0.08 * sin(u * 81 + a))
      },
      170,
      true
    )
    // Haunch, hock and folded foot. Hind toes project past the ankle.
    oval('thigh', s, 0.368, -0.063, s * 0.062, 0.079, 0.086, 0.043, fur, 1, -0.31, 370)
    oval('hock', s, 0.389, -0.122, s * 0.064, 0.075, 0.024, 0.023, buff, 1, -0.59, 110)
    oval('hind', s, 0.396, -0.164, s * 0.063, 0.068, 0.018, 0.019, buff, 0.85, -0.015, 90)
    oval('shoulder', s, 0.192, -0.072, s * 0.046, 0.039, 0.063, 0.026, fur, 1, 0.28, 155)
    oval('arm', s, 0.204, -0.127, s * 0.052, 0.018, 0.052, 0.016, buff, 1, -0.21, 85)
    oval('fore', s, 0.182, -0.166, s * 0.053, 0.036, 0.017, 0.015, buff, 1, 0.04, 60)
    for (let k = -1; k <= 1; k++) {
      oval('fore', s, 0.153, -0.171, s * 0.053 + k * 0.006, 0.009, 0.007, 0.005, buff)
      oval('hind', s, 0.34, -0.17, s * 0.063 + k * 0.006, 0.014, 0.009, 0.006, buff)
    }
    for (let k = 0; k < 10; k++) {
      surface('nose', s, 5, 4, (u, t) => {
        const r = (1 - u) * 0.00064
        return point(
          0.02 + u * (0.047 - 0.013 * k) + r * cos(t),
          -0.003 + 0.009 * sin(k * 13) + u * 0.006 * (k - 4) - 0.012 * u * u + r * sin(t),
          s * (0.026 + u * (0.057 + 0.025 * sin(k * 7.13))),
          k % 2 ? cream : shade,
          0.18
        )
      })
    }
  }
  const body = new T.BufferGeometry()
  body.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  body.setAttribute('pelt', new T.Float32BufferAttribute(pelt, 4))
  body.setIndex(index)
  const positions = new T.Float32BufferAttribute(base, 3).setUsage(T.DynamicDrawUsage)
  body.setAttribute('position', positions)
  return { body, groups, positions, base: new Float32Array(base) }
}

let template
export function createRabbit(parent, size) {
  template ??= rabbitMesh()
  const { groups, base } = template
  const body = template.body.clone()
  const pos = body.attributes.position
  const mesh = new T.Mesh(body, coat)
  mesh.name = 'Rabbit'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  parent.add(mesh)
  const matrix = new T.Matrix4()
  const after = new T.Matrix4()
  const euler = new T.Euler()
  function hinge(x, y, z, pitch, tilt = 0, turn = 0, dx = 0, dy = 0) {
    matrix.makeRotationFromEuler(euler.set(tilt, turn, pitch, 'YZX'))
    matrix.multiply(after.makeTranslation(-x, -y, -z))
    matrix.premultiply(after.makeTranslation(x + dx, y + dy, z))
  }
  return (a, active) => {
    const m = a.meal,
      feed = a.feeding.swallowed
    mesh.visible = active && feed < 0.994
    if (!mesh.visible) return
    const caught = m.stage === 'eat'
    const phase = a.meal.hops
    const theta = (phase % 1) * tau
    const run =
      m.live && !caught ? smoothstep(m.clock, 0.04, 0.19) * (1 - smoothstep(m.clock, 3.26, 3.56)) : 0
    const air = max(0, -cos(theta)) * run
    const stride = sin(theta) * run
    const kick = m.live && caught ? (1 - smoothstep(m.age, 0.11, 1.78)) * sin(m.age * 24) : 0
    const hold = m.live ? (caught ? smoothstep(m.age, 0, 0.31) : 0) : 1
    const roll = hold * 1.17 * (1 - smoothstep(feed, 0.01, 0.48)) + 0.112 * kick
    const lift = 0.086 * air
    const breathe = 0.0025 * sin(9 * m.clock) * (1 - hold)
    const listen = (1 - hold) * (0.73 + 0.21 * sin(m.clock * 3.13) + 0.062 * sin(m.clock * 16))
    const aim = caught ? a.yaw : m.yaw + 0.104 * sin(m.clock * 2.13) * run
    mesh.position.set(m.x, m.y + lift, m.z)
    const pitch = caught ? a.pitch - 0.118 * hold : -0.069 * stride
    mesh.rotation.set(roll, -aim, pitch, 'YZX')
    // Preserve the paw contacts as the back arches. Stance feet reach
    // backwards, then fold under the body while the rabbit is airborne.
    const ny = cos(roll) * cos(pitch),
      nx = sin(pitch),
      nz = -sin(roll) * cos(pitch)
    for (const { joint, side, start, end } of groups) {
      const s = side
      const offset = s * 0.088 * run
      matrix.identity()
      if (joint === 'ear') {
        hinge(
          0.12,
          0.05,
          s * 0.024,
          +0.15 * listen - 0.59 * run - 0.82 * hold + 0.08 * sin(6 * m.clock + s) + 0.15 * kick,
          s * (0.086 + 0.13 * sin(3.7 * m.clock + s)),
          s * 0.23 * sin(2.25 * m.clock + s)
        )
      } else if (joint === 'nose') hinge(0.044, 0, 0, 0.045 * sin(m.clock * 29) * (1 - hold))
      else if (joint === 'tail') hinge(0.445, -0.041, 0, 0.24 + 0.25 * stride)
      else if (joint === 'shoulder' || joint === 'arm' || joint === 'fore') {
        const swing = +0.44 * stride + 0.11 * air + offset + 0.32 * hold + 0.37 * kick
        hinge(0.185, -0.03, s * 0.054, swing, 0.12 * s * air + 0.09 * s * kick)
        if (joint === 'fore') matrix.multiply(after.makeTranslation(0.007 * stride, 0.006 * air, 0))
      } else if (joint === 'thigh' || joint === 'hock' || joint === 'hind') {
        const swing = 0.64 * stride + 0.39 * air + offset - 0.43 * hold + 0.43 * kick
        hinge(0.39, -0.028, s * 0.063, swing, 0.09 * s * air)
        if (joint !== 'thigh') matrix.multiply(after.makeTranslation(0.023 * air, 0.027 * air, 0))
      }
      const e = matrix.elements
      for (let i = start; i < end; i++) {
        const j = i * 3,
          px = base[j],
          py = base[j + 1],
          pz = base[j + 2]
        let x = e[0] * px + e[4] * py + e[8] * pz + e[12]
        let y = e[1] * px + e[5] * py + e[9] * pz + e[13]
        let z = e[2] * px + e[6] * py + e[10] * pz + e[14]
        const fore = 1 - smoothstep(px, 0.111, 0.201)
        const arch = smoothstep(px, 0.12, 0.28) * (1 - smoothstep(px, 0.32, 0.467))
        x += 0.039 * (px - 0.127) * air
        y += fore * (0.012 * listen + 0.014 * stride) + arch * (breathe - 0.015 * air)
        if (caught) {
          // The incisors pass into the jaws first. The shoulder and pelvis
          // fold only as each crosses the lips, leaving the exposed coat full.
          x -= feed * 0.605
          const compression = smoothstep(x, -0.128 * size, 0.116 * size)
          const swallowed = smoothstep(x, -0.154 * size, -0.073 * size)
          const free = (0.21 + 0.49 * a.bite + 0.612 * compression) * swallowed
          y *= free
          z *= free
          x = max(x, -0.17 * size)
        } else {
          // Feet plant before the body compresses at the end of a bound.
          // Constrain the lowest points after the roll and pitch. A
          // prepared rabbit lies on its flank and stays above the soil.
          const worldY = y * ny + nx * x + nz * z
          if (worldY < -m.y - lift + 0.002) {
            const push = -m.y - lift + 0.002 - worldY
            y += ny * push
            z += nz * push
            x += nx * push
          }
        }
        pos.setXYZ(i, x, y, z)
      }
    }
    pos.needsUpdate = true
    body.computeVertexNormals()
  }
}
