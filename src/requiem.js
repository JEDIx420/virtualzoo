import * as T from 'three'

// Original articulated Carcharhinus leucas and Galeocerdo cuvier.
// +X points forward. The section tables share a design length to keep
// the two sets of landmarks in register with the same joint chain.
// Morphology references: Florida Museum, Discover Fishes profiles
// /species-profiles/bull-shark/ and /species-profiles/galeocerdo-cuvier/.
const { sin, cos, abs, PI, floor, min, max } = Math
const smooth = (t) => T.MathUtils.smoothstep(t, 0, 1)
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
function skinMaterial(tiger, scale) {
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.41, metalness: 0.008 })
  mat.customProgramCacheKey = () => (tiger ? 'tiger-markings' : 'bull-skin')
  mat.userData.membrane = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.membrane = mat.userData.membrane
    shader.vertexShader =
      'varying vec3 skinPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nskinPos=position/${scale.toFixed(8)};`
      )
    shader.fragmentShader =
      `
      varying vec3 skinPos;
      uniform float membrane;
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

      float pores=smoothstep(.81,.96,fine);
      vec2 s=skinPos.xy;
      float flankDepth=abs(skinPos.z);
      float scar=(1.-smoothstep(.05,1.,abs(s.x-.78)/.128))*exp(-abs(s.y-.11-s.x*.14+.012*sin(s.x*9.))*288.);
      scar+=(1.-smoothstep(.03,1.,abs(s.x-.79)/.087))*exp(-abs(s.y-.09-s.x*.146+.011*sin(s.x*8.))*337.);
      scar*=smoothstep(.09,.17,skinPos.z);
      scar+=(1.-smoothstep(.0,1.,abs(s.y-.07)/.073))*exp(-abs(s.x-1.476-s.y*.59)*318.);
      scar+=(1.-smoothstep(.02,1.,abs(s.x+.14)/.128))*exp(-abs(s.y-.067+s.x*.224)*304.)*smoothstep(.04,.1,-skinPos.z);
      // Scattered ampullary pores on the underside and leading face of the rostrum.
      vec2 organ=vec2(s.x+s.y*.7,skinPos.z-sign(skinPos.z)*.48*s.y)*vec2(121.,112.);
      vec2 cell=floor(organ);
      float density=speck(vec3(cell,7.));
      float spot=length(fract(organ)-.5+.47*(density-.5));
      float field=smoothstep(1.72,1.94,s.x+.13*flankDepth)*(1.-smoothstep(-.13,-.084,s.y));
      float pore=field*smoothstep(-.185,-.146,s.y)*smoothstep(.38,.74,density)*(1.-smoothstep(.09,.24,spot));
      // The translucent protective membrane sweeps up over the cornea
      // during the final strike, leaving the orbit itself unaffected.
      vec2 eye=(s-vec2(1.718,.002))/vec2(.035,.027)/${tiger ? '1.1' : '.86'};
      float lid=(1.-smoothstep(.82,1.08,length(eye)))*smoothstep(-.07,.04,membrane*2.4-eye.y-1.2);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.485,.421),.79*lid);
      float band=exp(-abs(s.y-.064+.023*sin(5.*s.x))*171.)*smoothstep(.06,.19,flankDepth);
      float patches=mottle(p);
      float patina=.33*(patches-.5)+.24*(mottle(p*3.4)-.5)+.113*band-.64*pore;
      ${
        tiger
          ? `
      // Adult tiger markings break into staggered spots and faded bars.
      // Their spacing contracts toward the peduncle. Unrelated phases
      // on the two sides meet smoothly at the ridge of the back.
      float a=s.x*6.44-.82*s.x*s.x+.95*s.y+.28*sin(12.*s.y+2.*s.x)
              +.71*mottle(p*.55)+.394*patches+.086*mottle(p*3.3);
      float bars=smoothstep(.09,.91,cos(6.283*a));
      float forks=smoothstep(.3,.91,cos(6.283*(a*.964+.33+.49*sin(9.*s.y-3.*s.x))));
      float marking=max(bars,.66*forks*smoothstep(.38,.7,patches));
      float fade=smoothstep(-.18,.072,s.y+.12*(patches-.5))*(1.-smoothstep(1.04,1.39,s.x))
                *(1.-smoothstep(.33,.52,flankDepth))*(1.-smoothstep(.32,.52,s.y));
      diffuseColor.rgb*=1.-.529*fade*marking*smoothstep(.16,.67,mottle(p*.61)+.13);
      `
          : ''
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.69,.64),.31*scar);
      diffuseColor.rgb*=.93+.14*grain+patina+.18*(fine-.5)-.24*pores;
    `
      )
  }
  return mat
}

export const requiemScale = { bullShark: 1, tigerShark: 2.11 / 1.8 }

export function requiemModel(id) {
  const tiger = id === 'tigerShark'
  const scale = requiemScale[id]
  const belly = new T.Color(0xf3efe2)
  const flank = new T.Color(tiger ? 0x989883 : 0x969792)
  const back = new T.Color(tiger ? 0x57594d : 0x555d60)
  const scene = new T.Group()
  const bones = [],
    ids = {}
  function joint(name, parent, x, y = 0, z = 0) {
    const bone = new T.Bone()
    bone.name = name
    bone.position.set(x * scale, y * scale, z * scale)
    ids[name] = bones.length
    bones.push(bone)
    if (parent) parent.add(bone)
    return bone
  }

  const body = joint('Body', null, 0.27)
  const chest = joint('Chest', body, 0.31)
  const neck = joint('Neck', chest, 0.49)
  joint('Skull', neck, 0.47, -0.144)
  joint('Jaw', neck, 0.47, -0.144)
  for (const side of [-1, 1]) {
    joint(side < 0 ? 'FinL' : 'FinR', chest, 0.29, -0.174, side * 0.247)
    joint(side < 0 ? 'GillL' : 'GillR', neck, 0.08, -0.021, side * 0.26)
  }
  let last = body
  for (let i = 0; i < 10; i++) last = joint('Tail' + i, last, -0.166)
  const mesh = new T.SkinnedMesh(new T.BufferGeometry(), skinMaterial(tiger, scale))
  scene.userData.membrane = mesh.material.userData.membrane
  mesh.name = tiger ? 'Tiger shark' : 'Bull shark'
  const pos = [],
    colors = [],
    joints = [],
    weights = [],
    index = []
  function axis(x) {
    if (x < 0.27) {
      const s = min(10, (0.27 - x) / 0.166)
      const i = min(9, floor(s))
      return [i ? ids.Tail0 + i - 1 : ids.Body, ids.Tail0 + i, s - i]
    }
    if (x < 0.58) return [ids.Body, ids.Chest, (x - 0.27) / 0.31]
    if (x < 1.07) return [ids.Chest, ids.Neck, (x - 0.58) / 0.49]
    return [ids.Neck, ids.Skull, smooth((x - 1.18) / 0.36)]
  }
  // Ring j closes back to zero. Shared vertices keep the lighting smooth
  // on both flanks, even around a thin fin's leading edge.
  function loft(rows, columns, vertex, flip = false) {
    const base = pos.length / 3
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < columns; j++) {
        const [x, y, z, color, binding] = vertex(i / rows, (j * PI * 2) / columns)
        pos.push(x * scale, y * scale, z * scale)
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
  // Longitudinal sections [x, centre, crown, belly, half breadth]. Both
  // have blunt snouts. The tiger tapers sharply past its abdomen, the
  // bull has heavier shoulders and a deeper, rounder profile.
  const sections = [
    [-1.596, 0.13, 0.001, 0.001, 0.001],
    [-1.49, 0.072, 0.045, 0.048, 0.033],
    [-1.354, 0.008, 0.077, 0.072, 0.052],
    [-1.219, 0.004, 0.068, 0.067, 0.065],
    [-1.094, 0.008, 0.096, 0.089, 0.089],
    [-0.856, 0.015, 0.134, 0.119, 0.116],
    [-0.58, 0.025, 0.167, 0.163, 0.15],
    [-0.26, 0.029, 0.234, 0.22, 0.193],
    [0.01, 0.021, 0.29, 0.308, 0.254],
    [0.31, 0.003, 0.348, 0.367, 0.322],
    [0.57, -0.002, 0.392, 0.394, 0.362],
    [0.78, -0.009, 0.403, 0.381, 0.371],
    [0.95, -0.012, 0.387, 0.354, 0.364],
    [1.028, -0.013, 0.365, 0.339, 0.35],
    [1.099, -0.013, 0.343, 0.32, 0.341],
    [1.167, -0.014, 0.318, 0.305, 0.332],
    [1.234, -0.014, 0.29, 0.288, 0.323],
    [1.3, -0.015, 0.266, 0.265, 0.313],
    [1.367, -0.016, 0.243, 0.214, 0.301],
    [1.432, -0.017, 0.22, 0.156, 0.287],
    [1.525, -0.02, 0.191, 0.125, 0.272],
    [1.624, -0.022, 0.162, 0.119, 0.254],
    [1.715, -0.025, 0.133, 0.118, 0.231],
    [1.81, -0.036, 0.103, 0.107, 0.199],
    [1.884, -0.053, 0.082, 0.084, 0.152],
    [1.947, -0.072, 0.054, 0.052, 0.09],
    [1.976, -0.076, 0.029, 0.034, 0.051],
    [1.99, -0.078, 0.001, 0.001, 0.001],
  ]
  for (const section of sections) {
    const x = section[0]
    const stout = smooth((1.814 - x) / 0.47) * smooth((x + 0.93) / 0.84)
    const nose = smooth((x - 1.28) / 0.52)
    section[2] *= tiger ? 1 - 0.18 * stout : 0.995 + 0.115 * stout + 0.25 * nose
    section[3] *= 1 + (tiger ? -0.193 : 0.092) * smooth((1.48 - x) / 0.54) * smooth((x + 1.32) / 0.82)
    section[4] *= tiger ? 1 - 0.173 * stout + 0.245 * nose : 1 + 0.091 * stout + 0.136 * nose
    if (x > 1.76) section[4] += 0.019 * sin((PI * (x - 1.76)) / 0.23)
  }
  const headWidth = tiger ? 1.081 : 1.043
  const iris = tiger ? 1.1 : 0.86
  const socketX = 1.717
  const socketY = 0.002
  loft(364, 88, (t, r) => {
    const [x, cy, h, b, w] = profile(sections, t)
    const d = sin(r),
      lateral = cos(r)
    const slitX = x + 0.039 * d - 0.052 * d * d + 0.007 * sin(d * 6 + x * 26)
    const gills =
      smooth((slitX - 0.962) / 0.037) *
      smooth((1.297 - slitX) / 0.045) *
      smooth((d + 0.636) / 0.296) *
      smooth((0.507 - d) / 0.276)
    const slit = cos(((slitX - 1.001) * PI * 2) / 0.063)
    const channel = gills * smooth((slit - 0.095) / 0.886)
    const flat = smooth((x - 1.354) / 0.22) * smooth((2 - x) / 0.13)
    const keel = tiger
      ? 0.015 * smooth((-0.78 - x) / 0.41) * smooth((x + 1.486) / 0.14) * Math.exp(-abs(d) * 15)
      : 0
    const ridge = tiger
      ? 0.021 * smooth((0.126 - x) / 0.24) * smooth((x + 1.02) / 0.34) * Math.exp(-abs(lateral) * 19)
      : 0
    const recess = 0.042 * smooth((x - 1.412) / 0.19) * smooth((1.89 - x) / 0.09) * smooth((-d - 0.64) / 0.21)
    const y = cy + (d > 0 ? h * d + ridge : -b * (-d) ** (1 - 0.76 * flat) + recess)
    // Sculpt the bony orbit and the crease that trails each mouth corner.
    const orbital = Math.hypot((x - socketX) / 0.044, (y - socketY - 0.004) / 0.031) / iris
    const rim = Math.exp(-((orbital - 1.18) ** 2) * 7)
    const socket = Math.exp(-(orbital ** 2) * 1.4)
    const furrow =
      smooth((x - (tiger ? 1.352 : 1.437)) / 0.066) *
      smooth((1.601 - x) / 0.055) *
      Math.exp(-abs(y + 0.151 - 0.271 * (x - 1.428)) * 156)
    const z = (w + keel + 0.005 * rim - 0.011 * socket - 0.007 * furrow) * lateral * (1 - 0.029 * channel)
    const demarcation =
      -0.312 -
      0.063 * smooth((x - 1.13) * 4) +
      0.036 * sin(13 * x) +
      0.012 * sin(45 * x) +
      0.011 * sin(117 * x)
    const color = flank
      .clone()
      .lerp(back, smooth((d + 0.043) * 1.19))
      .lerp(belly, smooth((demarcation + 0.063 - d) / 0.29))
    const line = smooth(1 - abs(d - 0.146 - 0.043 * sin(4 * x)) / 0.039) * smooth((1.26 - x) / 0.45)
    color.multiplyScalar(1 - 0.59 * socket - 0.45 * furrow - 0.792 * channel + 0.12 * line)
    const skin = axis(x)
    if (gills) skin.push(lateral < 0 ? ids.GillL : ids.GillR, gills * (1 - 0.89 * channel))
    return [x, y, z, color, skin]
  })
  // Each foil section is [span, leading edge, trailing edge, thickness].
  // The tips lose thickness progressively. Pelvic fins sit low and the
  // long pectorals have a slight dihedral and a trailing-edge curl.
  function fin(rows, side = 0, down = false, pectoral = false, tail = false) {
    loft(
      39,
      26,
      (t, r) => {
        const [span, front, rear, thick] = profile(rows, t)
        const chord = (1 + cos(r)) * 0.5
        const x = rear + (front - rear) * chord
        const shell = sin(r) * thick * (0.55 + 0.69 * chord)
        const y = side
          ? (pectoral ? -0.185 - 0.085 * t - 0.117 * t * t + 0.036 * (1 - chord) * t : -0.09 - 0.124 * t) +
            shell
          : span
        const z = side ? span * side : shell
        const color = back.clone().lerp(flank, 0.48 - 0.27 * t)
        if (side) color.lerp(belly, smooth(0.25 - sin(r)) * 0.87)
        if (down) color.lerp(belly, 0.52 * (1 - smooth(t)))
        if (tail) color.lerp(flank, 0.56 * smooth(0.22 - span))
        color.multiplyScalar(
          (0.77 + 0.25 * chord) * (1 - 0.25 * smooth((t - 0.82) * 6)) + 0.03 * sin(chord * 73)
        )
        let skin
        if (pectoral) skin = [ids.Chest, side < 0 ? ids.FinL : ids.FinR, smooth(t * 3.3)]
        else if (tail) skin = axis(-1.297 - 0.39 * abs(span))
        else if (x > 0) skin = axis(0.35 + (x - 0.35) * (1 - smooth(t * 1.96)))
        else skin = axis(x + 0.071 * t)
        return [x, y, z, color, skin]
      },
      side ? side > 0 : down
    )
  }
  fin(
    tiger
      ? [
          [0.129, 0.71, -0.19, 0.026],
          [0.25, 0.637, -0.16, 0.051],
          [0.348, 0.516, -0.022, 0.046],
          [0.471, 0.397, 0.077, 0.038],
          [0.591, 0.269, 0.085, 0.023],
          [0.662, 0.173, 0.054, 0.012],
          [0.72, 0.051, 0.05, 0.0001],
        ]
      : [
          [0.222, 0.917, -0.045, 0.029],
          [0.351, 0.736, 0.015, 0.061],
          [0.461, 0.626, 0.154, 0.05],
          [0.598, 0.501, 0.224, 0.038],
          [0.716, 0.39, 0.217, 0.025],
          [0.799, 0.292, 0.191, 0.014],
          [0.852, 0.18, 0.179, 0.0002],
        ]
  )
  fin([
    [0.057, -0.61, -1.142, 0.019],
    [0.109, -0.713, -1.111, 0.025],
    [0.158, -0.779, -0.955, 0.022],
    [0.231, -0.845, -0.925, 0.013],
    [0.274, -0.924, -0.925, 0.0002],
  ])
  fin(
    [
      [-0.053, -0.712, -1.099, 0.021],
      [-0.1, -0.763, -1.07, 0.02],
      [-0.149, -0.817, -0.953, 0.015],
      [-0.21, -0.919, -0.965, 0.011],
      [-0.23, -0.982, -0.983, 0.0001],
    ],
    0,
    true
  )
  // Heterocercal tail, with a subterminal notch and distinct free tip.
  const fork = [
    [-0.378, -1.768, -1.769, 0.0002],
    [-0.342, -1.678, -1.75, 0.01],
    [-0.21, -1.532, -1.681, 0.025],
    [-0.1, -1.423, -1.617, 0.032],
    [-0.046, -1.349, -1.616, 0.04],
    [0.025, -1.29, -1.671, 0.046],
    [0.118, -1.392, -1.763, 0.043],
    [0.224, -1.526, -1.843, 0.036],
    [0.331, -1.648, -1.925, 0.027],
    [0.412, -1.744, -1.949, 0.02],
    [0.443, -1.781, -1.927, 0.018],
    [0.466, -1.817, -2.011, 0.016],
    [0.536, -1.915, -2.056, 0.011],
    [0.624, -2.08, -2.081, 0.0002],
  ]
  if (tiger)
    for (const section of fork) {
      const extension = smooth(section[0] / 0.68)
      section[1] -= 0.124 * extension
      section[2] -= 0.118 * extension
      section[0] += 0.055 * extension
    }
  fin(fork, 0, false, false, true)
  for (const side of sides) {
    fin(
      tiger
        ? [
            [0.137, 1.133, 0.414, 0.033],
            [0.289, 1.027, 0.418, 0.048],
            [0.47, 0.855, 0.493, 0.041],
            [0.691, 0.628, 0.358, 0.023],
            [0.893, 0.336, 0.19, 0.013],
            [0.981, 0.104, 0.103, 0.0002],
          ]
        : [
            [0.145, 1.104, 0.402, 0.042],
            [0.28, 1.027, 0.391, 0.055],
            [0.406, 0.939, 0.446, 0.047],
            [0.58, 0.791, 0.383, 0.037],
            [0.794, 0.54, 0.23, 0.025],
            [0.969, 0.288, 0.143, 0.013],
            [1.031, 0.111, 0.11, 0.0002],
          ],
      side,
      false,
      true
    )
    fin(
      [
        [0.021, -0.199, -0.739, 0.022],
        [0.124, -0.25, -0.687, 0.026],
        [0.212, -0.366, -0.537, 0.016],
        [0.259, -0.528, -0.549, 0.007],
        [0.264, -0.56, -0.561, 0.0001],
      ],
      side
    )
  }
  const skull = rigid(ids.Skull),
    jaw = rigid(ids.Jaw)
  const mucosa = new T.Color(0x744039)
  const throat = new T.Color(0x361718)
  // From the roof and floor of the mouth out across the gum ridges,
  // around both lips and back under the chin. Both surfaces share
  // their arch with the teeth. The lip corners turn slightly downward.
  const upperRows = [
    [0, -0.117, 0.02],
    [0.46, -0.126, 0.07],
    [0.69, -0.133, 0.16],
    [0.81, -0.133, 0.29],
    [0.89, -0.14, 0.51],
    [0.934, -0.15, 0.67],
    [0.972, -0.154, 0.75],
    [1, -0.152, 0.86],
    [1.048, -0.146, 0.976],
    [1.082, -0.121, 1],
    [1.092, -0.042, 1],
  ]
  const lowerRows = [
    [0, -0.194, 0.09],
    [0.432, -0.182, 0.29],
    [0.711, -0.182, 0.47],
    [0.87, -0.184, 0.53],
    [0.944, -0.177, 0.69],
    [0.978, -0.169, 0.76],
    [0.994, -0.171, 0.86],
    [1, -0.184, 0.989],
    [0.968, -0.211, 1],
    [0.882, -0.235, 1],
    [0.692, -0.258, 1],
    [0.431, -0.274, 1],
    [0.167, -0.28, 1],
    [0, -0.281, 1],
  ]
  function arch(upper, r, u = 1) {
    const forward = cos(r)
    const x = 1.527 + (forward > 0 ? (upper ? 0.328 : 0.317) : 0.411) * u * forward
    const z =
      (upper ? 0.228 : 0.221) * sin(r) * u * headWidth * (0.68 + 0.32 * smooth((forward + 0.194) / 0.817))
    const corner = -0.036 * (1 - smooth((forward + 0.07) / 1.04))
    return [x, z, corner]
  }
  for (const upper of [false, true]) {
    loft(
      57,
      96,
      (t, r) => {
        const [u, y, albedo] = profile(upper ? upperRows : lowerRows, t)
        const [x, z, c] = arch(upper, r, u)
        const shade = smooth((1.82 - x) / 0.37) * smooth((y + 0.264) / 0.159)
        const pigment = belly.clone().lerp(flank, shade * 0.54)
        const color = throat
          .clone()
          .lerp(mucosa, smooth(albedo * 1.79))
          .lerp(pigment, smooth((albedo - 0.72) / 0.195))
          .multiplyScalar(1 - 0.764 * Math.exp(-abs(albedo - 0.805) * 9))
        const skin = upper ? axis(x) : [ids.Neck, ids.Jaw, smooth((x - 1.311) / 0.245)]
        const throatBlend = upper ? 0 : smooth((t - 0.545) / 0.242)
        const rear = smooth((1.66 - x) / 0.39)
        const height =
          y + c * u * u + 0.003 * rear - (tiger ? 0.0 : 0.029) * rear * throatBlend + 0.004 * (upper ? -1 : 1)
        return [x, height, z * (1 + 0.29 * rear * throatBlend), color, skin]
      },
      !upper
    )
  }
  // Oval aligned to a curved surface. Positive sweep turns its normal
  // towards the tip of the snout.
  function oval(x, y, z, w, h, d, color, sweep = 0) {
    const c = new T.Color(color)
    const a = sweep * Math.sign(z)
    loft(16, 24, (t, r) => {
      const u = -w * cos(t * PI),
        v = d * sin(t * PI) * cos(r)
      return [
        x + u * cos(a) + v * sin(a),
        y + h * sin(t * PI) * sin(r),
        z - u * sin(a) + v * cos(a),
        c,
        skull,
      ]
    })
  }
  loft(
    24,
    52,
    (t, r) => {
      const fold = sin(PI * t),
        inner = (1 + cos(r)) * 0.5
      const x = 1.601 + 0.098 * cos(r) - 0.053 * fold * inner
      const y = -0.098 - 0.126 * t
      const z = sin(r) * (0.181 - 0.025 * inner - 0.008 * fold) * headWidth
      const c = throat
        .clone()
        .lerp(mucosa, 0.52 * abs(sin(r)))
        .lerp(belly, smooth((1.635 - x) * 15) * smooth((abs(sin(r)) - 0.63) * 3))
        .multiplyScalar(0.76 - 0.25 * fold + 0.053 * sin(26 * t))
      return [x, y, z, c, [ids.Skull, ids.Jaw, t]]
    },
    true
  )
  const enamel = new T.Color(0xf3ead2)
  for (const upper of [true, false]) {
    const skin = upper ? skull : jaw
    const sign = upper ? 1 : -1
    // Recessed staggered rows. The bull has upright triangular crowns
    // and narrower lower teeth. Tiger cusps hook toward the commissure.
    for (let i = 0; i < 28; i++) {
      const r = (i + (upper ? 0.27 : 0.72) - 14) * 0.092
      const [x, z, corner] = arch(upper, r)
      const y = (upper ? -0.145 : -0.179) + corner
      const size = 0.013 + 0.016 * cos(r) + 0.002 * cos(2.41 * i)
      loft(
        8,
        10,
        (t, u) => {
          const hook = tiger ? 0.014 * Math.sign(r) * t * t : 0.005 * sin(r) * t
          const width = (upper || tiger ? 0.016 : 0.012) * (1 - t) * sin(u) + hook
          const depth = 0.026 + 0.007 * t - 0.006 * (1 - t) * cos(u)
          const c = mucosa
            .clone()
            .lerp(enamel, smooth(t * 3.4))
            .multiplyScalar(0.34 + 0.19 * cos(r))
          return [
            x - width * sin(r) - depth * cos(r),
            y + sign * (0.005 - size * t),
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
    // Sockets, limbal ring, iris, pupil and a tiny corneal reflection.
    const centre = tiger ? 0.27 : 0.255
    const sweep = tiger ? 0.179 : 0.218
    function eye(u, v, d, w, h, t, color) {
      oval(
        socketX + u * iris,
        socketY + v * iris,
        (centre + d * iris) * side,
        w * iris,
        h * iris,
        t * iris,
        color,
        sweep
      )
    }
    eye(0.001, 0, -0.005, 0.035, 0.027, 0.012, 0x1e2727)
    eye(0.002, 0, 0.001, 0.024, 0.022, 0.009, 0x685e46)
    eye(0.004, 0.001, 0.004, 0.0195, 0.0186, 0.009, 0x070e11)
    eye(0.01, 0.009, 0.011, 0.003, 0.002, 0.002, 0xcfefeb)
    eye(-0.001, 0.009, 0.011, 0.0016, 0.0016, 0.001, 0xaedad9)
    if (tiger) oval(1.563, 0.03, side * 0.285, 0.013, 0.005, 0.005, 0x444942, 0.035)
    const nares = tiger ? 0.177 : 0.16
    oval(1.909, -0.095, side * nares, 0.031, 0.012, 0.008, 0x98917f, 0.73)
    oval(1.912, -0.096, side * (nares + 0.004), 0.025, 0.006, 0.006, 0x242524, 0.73)
    oval(1.904, -0.101, side * (nares + 0.013), 0.013, 0.006, 0.005, 0xd7d3c2, 0.73)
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
