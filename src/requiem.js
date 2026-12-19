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
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.49, metalness: 0.008 })
  mat.customProgramCacheKey = () => (tiger ? 'tiger-markings' : 'bull-skin')
  mat.userData.membrane = { value: 0 }
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.membrane = mat.userData.membrane
    shader.vertexShader =
      'attribute vec2 pigmentUV;varying vec2 skinRegion;varying vec3 skinPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nskinRegion=pigmentUV;skinPos=position/${scale.toFixed(8)};`
      )
    shader.fragmentShader =
      `
      varying vec3 skinPos;
      varying vec2 skinRegion;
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
      vec2 eye=(s-vec2(${tiger ? '1.748,-.028' : '1.731,-.058'}))/vec2(.035,.027)/${tiger ? '1.05' : '.714'};
      float lid=(1.-smoothstep(.82,1.08,length(eye)))*smoothstep(-.07,.04,membrane*2.4-eye.y-1.2);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.48,.485,.421),.79*lid);
      float band=exp(-abs(s.y-.064+.023*sin(5.*s.x))*171.)*smoothstep(.06,.19,flankDepth);
      float patches=mottle(p);
      float patina=.26*(patches-.5)+.19*(mottle(p*3.4)-.5)+.081*band-.71*pore;
      // Pearl flecks at the transition into the pallid underside.
      float mottled=1.-smoothstep(.09,.29,abs(skinRegion.x+.317));
      float spotMask=mottled*smoothstep(.89,1.,skinRegion.y);
      float edgeNoise=mottle(p*8.917);
      float shadow=smoothstep(.63,.873,edgeNoise+.21*(patches-.5));
      float chalk=1.-smoothstep(.174,.362,edgeNoise+.21*(patches-.5));
      patina-=spotMask*${tiger ? '.36' : '.14'}*shadow;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.728,.722,.671),spotMask*chalk*${tiger ? '.139' : '.043'});
      // Subtle sunken muscle around the fin roots.
      vec2 joint=(s-vec2(.841,-.182))/vec2(.29,.062);
      patina-=.35*exp(-dot(joint,joint))*step(.9,skinRegion.y);
      float freckles=smoothstep(.697,.938,mottle(p*3.26)+.117*(fine-.5));
      patina-=.104*freckles*step(.9,skinRegion.y);
      ${
        tiger
          ? `
      // Two broken ranks of dorsal bars, fading down to isolated spots
      // on the flanks. Sample the body arc to avoid stretching the pattern
      // over the spine as the tiger tapers from the flank to the tail.
      float lat=skinRegion.x;
      float u=s.x*8.72-1.02*s.x*s.x+.213*sin(6.61*s.x)+.098*sin(12.*s.x)+.233*lat
            +.14*sin(4.*lat+3.2*s.x)+.46*(patches-.5)+.211*(mottle(p*3.)-.5);
      float phase=fract(u)-.5;
      float age=speck(vec3(floor(u),4.,2.));
      float v=lat+.184*(patches-.5)+.082*sin(8.*s.x)+.044*sin(21.*s.x);
      float upper=length(vec2(phase/(.29+.183*age),(v-.78)/(.39+.447*age)));
      float lower=length(vec2((fract(u+.11+.12*sin(17.*s.x))-.5)/(.428-.159*age),(v-.083)/(.286+.33*age)));
      float runs=mix(min(upper,lower),max(upper,lower),.094);
      float marks=1.-smoothstep(.39,1.19,runs);
      float flecks=smoothstep(.65,.79,mottle(p*1.19));
      float fade=smoothstep(-1.35,-1.06,s.x)*smoothstep(-.45,.027,v)*(1.-smoothstep(.921,1.23,s.x))*(1.-smoothstep(1.16,1.55,v));
      float pigment=max(marks,.52*flecks)*fade*(.449+.319*patches)*smoothstep(.68,1.,skinRegion.y);
      float bars=(1.-smoothstep(.14,.44,abs(phase)))*.28;
      pigment+=bars*step(.52,skinRegion.y)*(1.-step(.66,skinRegion.y))*(1.-smoothstep(.18,.48,s.y));
      diffuseColor.rgb*=1.-pigment;
      `
          : ''
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.7,.69,.64),.21*scar);
      diffuseColor.rgb*=.93+.14*grain+patina+.18*(fine-.5)-.24*pores;
    `
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>
      // Fine-grained highlights run along the foils. Keep the cornea
      // glossy until the translucent membrane rises over it.
      float foil=step(.12,skinRegion.y)*(1.-step(.7,skinRegion.y));
      roughnessFactor+=foil*.132+.112*(fine-.5)+.096*(patches-.5);
      float cornea=(1.-smoothstep(.61,.992,length(eye)))*(1.-lid);
      roughnessFactor=mix(roughnessFactor,.216,cornea);`
    )
  }
  return mat
}

export const requiemScale = { bullShark: 1, tigerShark: 2.11 / 1.8 }

export function requiemModel(id) {
  const tiger = id === 'tigerShark'
  const scale = requiemScale[id]
  const belly = new T.Color(0xf1eee3)
  const flank = new T.Color(tiger ? 0x7b817c : 0x707376)
  const back = new T.Color(tiger ? 0x444954 : 0x33383e)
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
  const pigmentUV = [],
    pos = [],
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
        const [x, y, z, color, binding, latitude = 0, region = 0] = vertex(i / rows, (j * PI * 2) / columns)
        pigmentUV.push(latitude, region)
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
  // Longitudinal sections [x, centre, crown, belly, half breadth]. The
  // bull carries its mass through the shoulders and a long, deep flank.
  // The more posterior first dorsal of the tiger rises from a straighter
  // back. Its rostrum stays wide almost to the leading edge.
  const sections = tiger
    ? [
        [-1.438, 0.074, 0.001, 0.001, 0.001],
        [-1.327, 0.036, 0.067, 0.072, 0.045],
        [-1.191, 0.007, 0.089, 0.081, 0.059],
        [-1.078, 0.003, 0.074, 0.071, 0.067],
        [-0.952, 0.011, 0.098, 0.092, 0.084],
        [-0.757, 0.022, 0.137, 0.123, 0.106],
        [-0.513, 0.026, 0.173, 0.151, 0.142],
        [-0.235, 0.032, 0.219, 0.186, 0.177],
        [0.067, 0.035, 0.245, 0.244, 0.21],
        [0.338, 0.028, 0.273, 0.298, 0.258],
        [0.61, 0.021, 0.292, 0.327, 0.289],
        [0.852, 0.012, 0.297, 0.321, 0.296],
        [0.997, 0.003, 0.291, 0.293, 0.288],
        [1.079, 0.003, 0.28, 0.281, 0.282],
        [1.143, 0.001, 0.269, 0.269, 0.277],
        [1.21, 0, 0.257, 0.259, 0.273],
        [1.275, -0.003, 0.242, 0.243, 0.269],
        [1.342, -0.009, 0.229, 0.227, 0.269],
        [1.41, -0.012, 0.208, 0.204, 0.267],
        [1.492, -0.018, 0.185, 0.148, 0.264],
        [1.571, -0.024, 0.161, 0.108, 0.26],
        [1.648, -0.029, 0.141, 0.105, 0.256],
        [1.725, -0.037, 0.119, 0.102, 0.246],
        [1.804, -0.046, 0.098, 0.097, 0.232],
        [1.869, -0.057, 0.08, 0.088, 0.213],
        [1.92, -0.061, 0.066, 0.073, 0.178],
        [1.962, -0.064, 0.048, 0.055, 0.121],
        [1.984, -0.066, 0.027, 0.028, 0.063],
        [1.99, -0.067, 0.0003, 0.0003, 0.0003],
      ]
    : [
        [-1.418, 0.098, 0.001, 0.001, 0.001],
        [-1.309, 0.043, 0.073, 0.06, 0.058],
        [-1.183, 0.003, 0.099, 0.082, 0.075],
        [-1.054, 0.002, 0.086, 0.079, 0.081],
        [-0.941, 0.008, 0.124, 0.11, 0.107],
        [-0.749, 0.017, 0.15, 0.14, 0.14],
        [-0.552, 0.028, 0.186, 0.17, 0.168],
        [-0.296, 0.035, 0.239, 0.215, 0.22],
        [-0.028, 0.035, 0.288, 0.278, 0.278],
        [0.242, 0.03, 0.333, 0.331, 0.321],
        [0.543, 0.018, 0.368, 0.369, 0.351],
        [0.754, 0.013, 0.358, 0.36, 0.349],
        [0.91, 0.008, 0.332, 0.337, 0.333],
        [0.999, 0.004, 0.316, 0.323, 0.321],
        [1.063, 0.003, 0.299, 0.309, 0.313],
        [1.131, 0, 0.283, 0.296, 0.307],
        [1.2, -0.004, 0.266, 0.284, 0.296],
        [1.265, -0.009, 0.251, 0.269, 0.287],
        [1.349, -0.015, 0.233, 0.249, 0.275],
        [1.427, -0.023, 0.209, 0.224, 0.262],
        [1.497, -0.031, 0.187, 0.157, 0.248],
        [1.565, -0.037, 0.166, 0.106, 0.238],
        [1.642, -0.042, 0.143, 0.098, 0.224],
        [1.722, -0.047, 0.122, 0.094, 0.209],
        [1.802, -0.052, 0.099, 0.094, 0.19],
        [1.872, -0.058, 0.079, 0.086, 0.156],
        [1.925, -0.063, 0.06, 0.07, 0.116],
        [1.968, -0.064, 0.034, 0.043, 0.064],
        [1.99, -0.066, 0.0003, 0.0003, 0.0003],
      ]
  // The oral aperture is cut into the ventral body surface. Both dental
  // arcs and the lower jaw use this same arch, so there is no separate
  // upper lip floating on the face. The opening narrows behind the hinge.
  const hinge = tiger ? 1.55 : 1.588
  const reach = tiger ? 0.293 : 0.24
  const halfWidth = tiger ? 0.214 : 0.188
  const muzzle = tiger ? 0.149 : 0.153
  function aperture(x) {
    const u = (x - hinge) / reach
    return halfWidth * Math.sqrt(max(0, 1 - u * u)) * smooth((x - 1.33) / 0.225)
  }
  function edgeY(x) {
    return -muzzle + 0.007 * smooth((x - hinge + 0.012) / reach) - 0.102 * smooth((1.565 - x) / 0.178)
  }
  const iris = tiger ? 1.024 : 0.694
  const socketX = tiger ? 1.748 : 1.731
  const socketY = tiger ? -0.028 : -0.058
  const mucosa = new T.Color(0x713638)
  const throat = new T.Color(0x281419)
  const rimColor = new T.Color(tiger ? 0x928573 : 0x777364)
  loft(373, 100, (t, r) => {
    const [x, cy, h, b, w] = profile(sections, t)
    const d = sin(r),
      lateral = cos(r)
    const slitX = x + 0.011 * d - 0.067 * d * d + 0.002 * sin(d * 7 + x * 33)
    const pitch = tiger ? 0.057 : 0.062
    const base = tiger ? 1.092 : 1.007
    const extent = (slitX - base) / pitch
    const gills =
      smooth((extent + 0.55) * 2.04) *
      smooth((4.53 - extent) * 2.04) *
      smooth((d + 0.409 + 0.043 * sin(1.17 * extent)) / 0.143) *
      smooth((0.257 + 0.063 * cos(0.76 * extent) - d) / 0.163)
    const slit = cos(extent * PI * 2)
    const channel = gills * smooth((slit - 0.43) / 0.55)
    const gillRim = gills * sin(extent * PI * 2) * smooth((slit + 0.94) / 1.45)
    const keel = tiger
      ? 0.017 * smooth((-0.755 - x) / 0.33) * smooth((x + 1.42) / 0.17) * Math.exp(-abs(d) * 17)
      : 0
    const ridge = tiger
      ? 0.014 * smooth((0.156 - x) / 0.25) * smooth((x + 0.97) / 0.29) * Math.exp(-abs(lateral) * 18)
      : 0
    const mouth = aperture(x)
    const inner = d < 0 && mouth > 0 ? mouth - abs(w * lateral) : -1
    const palate = inner * smooth((x - 1.534) / 0.061)
    let y = cy + (d > 0 ? h * d + ridge : b * d)
    if (d < 0 && x > 1.33) {
      const blend = smooth((x - 1.33) / 0.184) * smooth((1.89 - x) / 0.044)
      const edge = cy + (edgeY(x) - cy) * min(1, (-d / Math.sqrt(1 - (mouth / w) ** 2)) ** 0.86)
      y += (edge - y) * blend + 0.073 * smooth(palate / 0.124)
    }
    const orbital = Math.hypot((x - socketX) / 0.041, (y - socketY) / 0.033) / iris
    const rim = Math.exp(-((orbital - 1.16) ** 2) * 6.72)
    const socket = Math.exp(-(orbital ** 2) * 1.17)
    const crease =
      smooth((x - (tiger ? 1.391 : 1.5)) / 0.048) *
      smooth((1.666 - x) / 0.071) *
      Math.exp(-abs(y + 0.137 - 0.143 * (x - 1.536)) * 148)
    const girdle = Math.exp(-(((x - 0.846) / 0.275) ** 2 + ((y + 0.182) / 0.075) ** 2))
    const z =
      (w + keel + 0.004 * rim - 0.009 * socket - 0.008 * crease + 0.027 * girdle) *
      lateral *
      (1 - 0.022 * channel + 0.009 * gillRim)
    const face = smooth((x - 1.19) / 0.503)
    const demarcation =
      -0.332 -
      0.063 * sin(x * 6.8) -
      0.041 * face +
      0.129 * smooth((x - 1.428) / 0.417) +
      0.024 * sin(25 * x) +
      0.019 * sin(83 * x) +
      0.007 * cos(137 * x)
    // Fade from local angle to physical height on the rounded tip. The
    // colour boundary must not pinch where all the rings meet.
    const latitude = T.MathUtils.lerp(d, (y + 0.067) / 0.057, smooth((x - 1.92) / 0.064))
    const pigment =
      smooth((demarcation + 0.177 - latitude) / ((tiger ? 0.244 : 0.505) - 0.072 * face)) *
      smooth((x + 1.36) / 0.612)
    const color = flank
      .clone()
      .lerp(back, min(1, smooth((latitude + 0.158) * 1.34) + 0.437 * smooth((-x - 0.946) / 0.29)))
      .lerp(belly, pigment)
      .lerp(rimColor, rim * 0.34)
      .lerp(mucosa, smooth((palate - 0.002) / 0.013))
      .lerp(throat, smooth((palate - 0.004) / 0.053))
    const line = smooth(1 - abs(d - 0.097 - 0.091 * sin(3.47 * x)) / 0.044) * smooth((1.19 - x) / 0.43)
    color.multiplyScalar(
      1 - 0.76 * socket - 0.54 * crease - 0.38 * girdle - 0.814 * channel + 0.13 * line + 0.132 * gillRim
    )
    const skin = axis(x)
    if (gills) skin.push(lateral < 0 ? ids.GillL : ids.GillR, gills * (1 - 0.86 * channel))
    return [x, y, z, color, skin, Math.asin(T.MathUtils.clamp(latitude, -1, 1)), 1]
  })
  // Each foil section is [span, leading edge, trailing edge, thickness].
  // The tips lose thickness progressively. Pelvic fins sit low and the
  // long pectorals have a slight dihedral and a trailing-edge curl.
  function fin(rows, side = 0, down = false, pectoral = false, tail = false) {
    loft(
      39,
      26,
      (t, r) => {
        const [station, front, rear, thick] = profile(rows, t)
        const span = pectoral ? station * 0.927 : station
        const chord = (1 + cos(r)) * 0.5
        const x = rear + (front - rear) * chord
        const shell = sin(r) * thick * (0.55 + 0.69 * chord)
        const u = smooth((station - 0.137) / 0.827)
        const y = side
          ? (pectoral
              ? -0.139 - 0.136 * (span - 0.125) - 0.254 * u + 0.22 * (1 - chord) * u * (front - rear)
              : -0.124 - 0.742 * span) + shell
          : span
        const z = side ? span * side : shell
        const color = back.clone().lerp(flank, 0.17 - 0.134 * t)
        if (side) color.lerp(belly, smooth(-0.14 - sin(r)) * (0.37 - 0.32 * t))
        if (down) color.lerp(belly, 0.52 * (1 - smooth(t)))
        if (tail) color.lerp(flank, 0.39 * smooth(0.22 - span))
        if (pectoral) color.multiplyScalar(0.81 + 0.19 * smooth((span - 0.21) / 0.179))
        color.multiplyScalar(
          (0.712 + 0.24 * chord) * (1 - 0.25 * smooth((t - 0.82) * 6)) + 0.019 * sin(chord * 73)
        )
        let skin
        if (pectoral) skin = [ids.Chest, side < 0 ? ids.FinL : ids.FinR, smooth(t * 3.3)]
        else if (tail) skin = axis(-1.151 - 0.672 * abs(span))
        else if (x > 0) skin = axis(0.35 + (x - 0.35) * (1 - smooth(t * 1.96)))
        else skin = axis(x + 0.071 * t)
        return [x, y, z, color, skin, t, tail ? 0.62 : pectoral ? 0.32 : 0.22]
      },
      side ? side > 0 : down
    )
  }
  fin(
    tiger
      ? [
          [0.204, 0.812, -0.045, 0.035],
          [0.277, 0.714, 0.013, 0.034],
          [0.307, 0.631, 0.087, 0.039],
          [0.389, 0.511, 0.173, 0.037],
          [0.497, 0.395, 0.181, 0.029],
          [0.552, 0.324, 0.179, 0.019],
          [0.61, 0.24, 0.185, 0.012],
          [0.626, 0.192, 0.191, 0.0003],
        ]
      : [
          [0.24, 0.967, 0.026, 0.032],
          [0.337, 0.878, 0.089, 0.051],
          [0.385, 0.771, 0.158, 0.052],
          [0.442, 0.698, 0.216, 0.046],
          [0.511, 0.633, 0.246, 0.039],
          [0.637, 0.525, 0.293, 0.027],
          [0.727, 0.425, 0.308, 0.016],
          [0.751, 0.358, 0.319, 0.007],
          [0.746, 0.33, 0.328, 0.0003],
        ]
  )
  fin(
    tiger
      ? [
          [0.082, -0.587, -1.092, 0.014],
          [0.119, -0.654, -0.982, 0.027],
          [0.164, -0.736, -0.895, 0.019],
          [0.219, -0.812, -0.861, 0.013],
          [0.239, -0.844, -0.845, 0.0003],
        ]
      : [
          [0.077, -0.456, -1.034, 0.022],
          [0.147, -0.554, -0.969, 0.032],
          [0.201, -0.654, -0.862, 0.023],
          [0.258, -0.737, -0.826, 0.016],
          [0.281, -0.808, -0.809, 0.0004],
        ]
  )
  fin(
    [
      [-0.037, -0.602, -0.982, 0.021],
      [-0.099, -0.648, -0.917, 0.023],
      [-0.161, -0.707, -0.843, 0.016],
      [-0.197, -0.784, -0.85, 0.01],
      [-0.205, -0.869, -0.87, 0.0001],
    ],
    0,
    true
  )
  // Broad lower lobe sweeping forward at the fork, extended dorsal lobe
  // and small flexible free tip behind the subterminal notch.
  fin(
    tiger
      ? [
          [-0.376, -1.59, -1.591, 0.0003],
          [-0.327, -1.461, -1.558, 0.012],
          [-0.217, -1.32, -1.478, 0.023],
          [-0.124, -1.244, -1.445, 0.036],
          [-0.059, -1.178, -1.447, 0.048],
          [0.016, -1.116, -1.515, 0.054],
          [0.084, -1.154, -1.637, 0.049],
          [0.164, -1.286, -1.74, 0.041],
          [0.253, -1.438, -1.851, 0.034],
          [0.342, -1.613, -1.961, 0.025],
          [0.397, -1.716, -1.986, 0.018],
          [0.426, -1.772, -1.961, 0.013],
          [0.443, -1.813, -2.064, 0.011],
          [0.502, -1.922, -2.103, 0.008],
          [0.577, -2.064, -2.16, 0.004],
          [0.642, -2.196, -2.197, 0.0003],
        ]
      : [
          [-0.435, -1.535, -1.536, 0.0002],
          [-0.412, -1.444, -1.522, 0.011],
          [-0.323, -1.334, -1.501, 0.017],
          [-0.211, -1.23, -1.451, 0.025],
          [-0.101, -1.174, -1.414, 0.032],
          [-0.053, -1.105, -1.426, 0.043],
          [0.022, -1.056, -1.495, 0.057],
          [0.117, -1.15, -1.63, 0.044],
          [0.198, -1.266, -1.721, 0.035],
          [0.321, -1.452, -1.834, 0.029],
          [0.411, -1.591, -1.914, 0.02],
          [0.453, -1.655, -1.905, 0.015],
          [0.468, -1.686, -1.888, 0.014],
          [0.48, -1.715, -1.986, 0.012],
          [0.53, -1.803, -2.006, 0.011],
          [0.599, -1.951, -2.046, 0.006],
          [0.648, -2.061, -2.08, 0.002],
          [0.651, -2.08, -2.081, 0.0001],
        ],
    0,
    false,
    false,
    true
  )
  for (const side of sides) {
    fin(
      tiger
        ? [
            [0.094, 1.2, 0.473, 0.046],
            [0.198, 1.127, 0.472, 0.061],
            [0.303, 1.082, 0.58, 0.058],
            [0.417, 1.006, 0.633, 0.051],
            [0.58, 0.862, 0.546, 0.034],
            [0.704, 0.697, 0.425, 0.026],
            [0.815, 0.522, 0.309, 0.013],
            [0.871, 0.368, 0.234, 0.007],
            [0.894, 0.193, 0.192, 0.0002],
          ]
        : [
            [0.137, 1.158, 0.423, 0.048],
            [0.247, 1.092, 0.43, 0.06],
            [0.347, 1.041, 0.486, 0.056],
            [0.443, 0.989, 0.475, 0.049],
            [0.583, 0.89, 0.43, 0.043],
            [0.723, 0.768, 0.364, 0.032],
            [0.823, 0.646, 0.308, 0.024],
            [0.898, 0.509, 0.257, 0.014],
            [0.941, 0.367, 0.223, 0.007],
            [0.958, 0.223, 0.222, 0.0002],
          ],
      side,
      false,
      true
    )
    fin(
      [
        [0.024, 0.116, -0.421, 0.023],
        [0.125, 0.011, -0.377, 0.031],
        [0.185, -0.106, -0.311, 0.023],
        [0.241, -0.194, -0.306, 0.017],
        [0.284, -0.307, -0.326, 0.001],
      ],
      side
    )
  }
  const skull = rigid(ids.Skull)
  const jaw = rigid(ids.Jaw)
  const ventralStart = pos.length / 3
  // Floor of the mouth, gum, labial edge and chin. Behind the corners the
  // mandible grades back into the throat and stays attached when opened.
  const chin = [
    [0, -0.031, 0.03, 0],
    [0.385, -0.029, 0.073, 0],
    [0.718, -0.027, 0.213, 0],
    [0.856, -0.024, 0.355, 0],
    [0.918, -0.018, 0.481, 0],
    [0.969, -0.004, 0.681, 0],
    [0.993, -0.003, 0.815, 0],
    [1, -0.009, 0.968, 0.041],
    [0.968, -0.018, 1, 0.357],
    [0.856, -0.019, 1, 0.596],
    [0.644, -0.018, 1, 0.836],
    [0.337, -0.018, 1, 0.963],
    [0, -0.018, 1, 1],
  ]
  loft(
    47,
    112,
    (t, r) => {
      const [u, offset, albedo, turn] = profile(chin, t)
      const x = hinge + (reach - 0.006) * u * cos(r)
      const z = halfWidth * u * sin(r) * (0.971 - 0.157 * smooth((hinge + 0.038 - x) / 0.17))
      const lower =
        -0.273 + 0.072 * smooth((x - 1.19) / 0.705) + (tiger ? 0.019 : 0) + 0.038 * (z / halfWidth) ** 2
      const lip =
        -muzzle +
        0.007 * smooth((x - hinge + 0.012) / reach) +
        offset +
        0.026 * smooth((hinge + 0.024 - x) / 0.135)
      const y = lip + (lower - lip) * min(1, turn * (1 + 0.494 * smooth((hinge - x) / 0.166)))
      const shade = 0.213 * (1 - turn) * smooth((1.783 - x) / 0.34)
      const pigment = belly.clone().lerp(flank, shade)
      const color = throat
        .clone()
        .lerp(mucosa, smooth(albedo * 1.91))
        .lerp(pigment, smooth((albedo - 0.707) / 0.193))
        .multiplyScalar(
          (1 - 0.84 * Math.exp(-abs(albedo - 0.806) * 8)) * (0.56 + 0.44 * smooth(turn / 0.363))
        )
      if (turn > 0.02)
        color.lerp(belly, 0.82 * smooth((hinge + 0.019 - x) / 0.081) * smooth((turn - 0.02) / 0.14))
      return [x, y, z, color, [ids.Neck, ids.Jaw, smooth((x - 1.317) / 0.251)]]
    },
    true
  )
  const ventralEnd = pos.length / 3
  // Striated palatal tissue and the flexible corners of the jaws.
  loft(
    31,
    72,
    (t, r) => {
      const fold = sin(PI * t),
        inner = (1 + cos(r)) * 0.5
      const x = hinge + 0.009 + 0.092 * cos(r) - 0.069 * fold * inner
      const y = -0.082 - 0.089 * t
      const z = sin(r) * (halfWidth - 0.022 - 0.021 * inner - 0.013 * fold - 0.041 * t)
      const c = throat
        .clone()
        .lerp(mucosa, 0.38 * abs(sin(r)))
        .lerp(belly, smooth((hinge + 0.042 - x) * 15) * smooth((abs(sin(r)) - 0.63) * 3))
        .multiplyScalar(0.76 - 0.31 * fold + 0.067 * sin(24 * t))
      return [x, y, z, c, [ids.Skull, ids.Jaw, t]]
    },
    true
  )
  const enamel = new T.Color(0xe8debe)
  for (const upper of [true, false]) {
    const skin = upper ? skull : jaw
    const sign = upper ? 1 : -1
    for (let i = 0; i < 28; i++) {
      const angle = (i + (upper ? 0.27 : 0.72) - 14) * 0.091
      const x = hinge + (reach - (upper ? 0.011 : 0.024)) * cos(angle)
      const z = (halfWidth - (upper ? 0.011 : 0.024)) * sin(angle)
      const y = edgeY(x) + (upper ? 0.005 : -0.018)
      const size = 0.013 + 0.016 * cos(angle) + 0.002 * cos(2.41 * i)
      loft(
        9,
        10,
        (t, r) => {
          // Broad, rearward hooking tiger crowns. The bull's upper teeth
          // are triangular with a narrow lower row.
          const hook = tiger ? 0.015 * Math.sign(angle) * t * t : 0.007 * sin(angle) * t
          const width = (upper || tiger ? 0.0125 : 0.0095) * (1 - t) * sin(r) + hook
          const depth = 0.008 * t - 0.005 * (1 - t) * cos(r)
          const color = mucosa
            .clone()
            .lerp(enamel, smooth(t * 4.15))
            .multiplyScalar(0.41 + 0.21 * cos(angle))
          return [
            x - width * sin(angle) - depth * cos(angle),
            y + sign * (0.003 - size * t),
            z + width * cos(angle) - depth * sin(angle),
            color,
            skin,
          ]
        },
        upper
      )
    }
  }
  function oval(x, y, z, w, h, d, color, sweep = 0) {
    const c = new T.Color(color)
    const a = sweep * Math.sign(z)
    loft(14, 24, (t, r) => {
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
  for (const side of sides) {
    const centre = tiger ? 0.2413 : 0.2062
    const sweep = tiger ? 0.184 : 0.225
    // Dark limbal crescent, striated iris and cornea. The reflective
    // highlight is recessed beneath the heavier upper eyelid.
    loft(
      23,
      52,
      (t, a) => {
        const radius = sin(0.5 * PI * t)
        const u = 0.031 * radius * cos(a) * iris
        const v = 0.027 * radius * sin(a) * iris
        const depth = (0.009 - 0.014 * radius * radius) * iris - 0.002 * radius * max(0, sin(a))
        const c = new T.Color(0x03080b)
          .lerp(new T.Color(tiger ? 0x706f5a : 0x968361), smooth((radius - 0.664) * 13))
          .multiplyScalar((0.81 + 0.16 * sin(57 * a) + 0.075 * cos(47 * a)) * (1 - 0.62 * smooth(sin(a))))
          .lerp(new T.Color(0x1d2524), smooth((radius - 0.779) * 9))
        return [
          socketX + u * cos(sweep) + depth * sin(sweep),
          socketY + v,
          side * (centre - u * sin(sweep) + depth * cos(sweep)),
          c,
          skull,
        ]
      },
      side < 0
    )
    oval(
      socketX + 0.009 * iris,
      socketY + 0.009 * iris,
      side * (centre + 0.0053 * iris),
      0.003,
      0.0024,
      0.002,
      0xe7f5f9,
      sweep
    )
    if (tiger) oval(1.594, 0.006, side * 0.25, 0.013, 0.006, 0.006, 0x313335, 0.073)
    const nares = tiger ? 0.166 : 0.106
    oval(1.91, -0.099, side * nares, 0.025, 0.009, 0.006, 0x898a7c, 0.708)
    oval(1.912, -0.1, side * (nares + 0.003), 0.024, 0.006, 0.006, 0x1d2021, 0.708)
    oval(1.904, -0.104, side * (nares + 0.009), 0.014, 0.005, 0.005, 0xd1cfc1, 0.708)
  }
  mesh.geometry.setAttribute('pigmentUV', new T.Float32BufferAttribute(pigmentUV, 2))
  mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  mesh.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  mesh.geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  mesh.geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  mesh.geometry.setIndex(index)
  mesh.geometry.computeVertexNormals()
  // Blend the throat and lower snout normals at the jaw hinge. The actual
  // vertices have different owners as the mouth opens, but the skin
  // should still read as continuous over this tendon.
  const { position, normal, color } = mesh.geometry.attributes
  const n = new T.Vector3(),
    surface = new T.Vector3()
  for (let i = 0; i < ventralEnd; i++) {
    const x = position.getX(i) / scale
    const y = position.getY(i) / scale
    const z = position.getZ(i) / scale
    if (x > 1.949) {
      surface.set(1, (y + 0.067) * 20, (tiger ? 3.9 : 9.5) * z).normalize()
      n.fromBufferAttribute(normal, i).lerp(surface, smooth((x - 1.949) / 0.039)).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    // The lower lip sits in shadow beneath the lip of the snout. Most
    // of the tank light comes from the surface, so unoccluded upward
    // normals here would make a bright white line at the closed bite.
    if (i >= ventralStart && normal.getY(i) > -0.32) {
      const shade = 1 - 0.61 * smooth((normal.getY(i) + 0.32) / 0.59) * smooth((x - hinge + 0.078) / 0.11)
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade)
    }
    // Round the pectoral insertion into the shoulder musculature. The
    // outer span stays free to sweep aft and trim during a bank.
    if (x > 0.45 && x < 1.15 && abs(z) > 0.16 && abs(z) < 0.42 && pigmentUV[2 * i + 1] === 0.32) {
      const shoulder = smooth((0.406 - abs(z)) / 0.182) * smooth((x - 0.457) / 0.15)
      n.fromBufferAttribute(normal, i)
      surface.set(0.167, -0.53, Math.sign(z)).normalize()
      n.lerp(surface, 0.68 * shoulder).normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    if (x < 1.25 || x > 1.735 || y > -0.084) continue
    const amount = smooth((x - 1.25) / 0.133) * smooth((1.735 - x) / 0.194) * smooth((-0.082 - y) / 0.041)
    surface.set(0.205, (y + 0.025) / 0.209, z / 0.24).normalize()
    n.fromBufferAttribute(normal, i)
    if (i >= ventralStart && n.y > 0) continue
    n.lerp(surface, 0.967 * amount).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
  }
  scene.add(mesh, body)
  scene.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  return scene
}
