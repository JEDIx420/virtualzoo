import * as T from 'three'
import { grassland } from './grasslands.js'
import { makeBotany, plant, wetlandPlants } from './botany.js'
import { ground, smooth, grove } from './simulation.js'
const { PI, sin, cos, abs } = Math
const tau = 2 * PI
const breeze = { value: 0 }
export const wind = (t) => (breeze.value = t)

export function grow(data, random) {
  // Each instance scatters a tussock of tapered, bent grass blades. The
  // deflection is measured at the base, so the blade roots stay attached.
  const p = [],
    colors = [],
    ix = [],
    uv = []
  for (let i = 0; i < 21; i++) {
    const a = random(0, tau),
      d = random(0.08, 0.45)
    const x = cos(a) * d,
      z = sin(a) * d,
      lean = random(0.04, 0.19)
    const length = random(0.17, 0.62) * (1.15 - d)
    const b = random(0, tau),
      value = random(0.42, 1.06)
    for (let j = 0; j < 4; j++) {
      const f = j / 3,
        w = (1 - f ** 1.9) * 0.02
      for (let s of [-1, 1]) {
        const off = lean * f * f
        p.push(x + off * cos(a) + s * w * cos(b), length * f - 0.028, z + off * sin(a) + s * w * sin(b))
        const light = (0.16 + 0.96 * Math.sqrt(f)) * value
        colors.push(light, light, light * (0.71 + 0.43 * f))
        uv.push(s, f)
      }
      const n = p.length / 3 - 2
      if (j) ix.push(n - 2, n, n + 1, n - 2, n + 1, n - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(ix)
  g.computeVertexNormals()
  data.geo.blades = g
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true, emissive: 0x111006 })
  data.mats.blades = mat
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.clockWind = breeze
    shader.vertexShader =
      'uniform float clockWind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float w=sin(.81*root.x+.74*clockWind+sin(.42*root.z))+.42*sin(clockWind*2.3+root.z*2.);
      transformed.x+=uv.y*uv.y*w*.069;
      transformed.z+=uv.y*uv.y*.024*sin(clockWind*1.51+root.x+root.z);
    `
      )
  }
  makeBotany(data, random, breeze)
  for (let m of [data.mats.fern, data.mats.grass]) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.clockWind = breeze
      shader.vertexShader =
        'uniform float clockWind;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        vec3 p=mat3(instanceMatrix)*position+instanceMatrix[3].xyz;
        transformed.x+=.011*(sin(clockWind*1.3+p.z+p.y)+.31*cos(p.x*4.+clockWind*2.9))*smoothstep(.025,.31,position.y);
      `
        )
    }
  }
}

function waterfall(parent, x, y, z, height, width) {
  const geo = new T.PlaneGeometry(width, height, 44, 18)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const u = geo.attributes.uv.getX(i),
      v = geo.attributes.uv.getY(i)
    pos.setXYZ(
      i,
      pos.getX(i) * (1 + (1 - v) * 0.19),
      pos.getY(i),
      Math.sqrt(1 - v) * 1.44 + 0.055 * sin(u * 43)
    )
  }
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { clockWind: breeze },
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
    varying vec2 st;
    uniform float clockWind;
    float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.103);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    float n(vec2 p){vec2 a=floor(p),b=smoothstep(0.,1.,fract(p));
      return mix(mix(hash(a),hash(a+vec2(1.,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);}
    void main(){
      float t=clockWind, v=sqrt(1.-st.y);
      vec2 p=vec2(st.x+.006*sin(st.y*7.+t),v-t*.53);
      float jets=n(vec2(st.x*19.,1.73))*.6+n(vec2(st.x*65.,t*.57))*.4;
      float water=n(p*vec2(120.,18.))*.4+n(p*vec2(65.,9.))*.3+n(p*vec2(160.,36.))*.3;
      float opacity=smoothstep(.28,.61,jets)*smoothstep(.04,.2,1.-abs(st.x-.5)*2.)*.86;
      gl_FragColor=vec4(mix(vec3(.21,.36,.32),vec3(1.,1.03,.98),smoothstep(.06,.76,water+.2*v)),opacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const falls = new T.Mesh(geo, mat)
  falls.position.set(x, y + height * 0.5, z)
  parent.add(falls)
  const mist = new T.BufferGeometry(),
    samples = []
  for (let i = 0; i < 420; i++) samples.push((Math.random() - 0.5) * width, Math.random(), Math.random() * 2)
  mist.setAttribute('position', new T.Float32BufferAttribute(samples, 3))
  const spray = new T.Points(
    mist,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clockWind: breeze },
      vertexShader: `uniform float clockWind;varying float fade;void main(){
      float f=fract(position.y+clockWind*(.86+.36*position.z));fade=(1.-f)*.4;
      vec3 p=vec3(position.x*(1.+.3*f),(.21+.5*position.y)*4.*f*(1.-f),position.z*f);
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(190./-mv.z,1.,32.);}`,
      fragmentShader: `varying float fade;void main(){gl_FragColor=vec4(.83,.96,.98,fade*(1.-smoothstep(.06,.51,length(gl_PointCoord-.5))));}`,
    })
  )
  spray.position.set(x, y + 0.03, z + 1.41)
  parent.add(spray)
}

// The river, marsh and bayou share the simulation's shoreline. Solid scenery
// stays on the protected island or behind the edge of the patrol area.
// Clear the line of the crocodilian sprints and low side-on camera.
const baskingBank = (x, z) =>
  (x > -15.9 && x < 0 && z > -7.55 && z < -2.15) || (x > -8 && x < -1.4 && z > -27.6 && z < -24.2)

function wetland(parent, h, data, add, random) {
  const river = h.variant === 'gharial'
  const bayou = h.variant === 'alligator'
  const marsh = h.variant === 'mugger'
  wetlandPlants(data, h.variant, random(812))
  const rnd = random(river ? 291 : marsh ? 361 : 447)
  const height = (x, z) => ground(h, x, z)
  const stone = river ? 0xffbd83 : bayou ? 0x9d9576 : 0x93aaa0
  const grass = river ? 0xd5b25b : bayou ? 0x96a661 : 0x91bb44
  const tree = (x, z, r) => {
    const kind = river ? 'acacia' : bayou ? 'cypress' : rnd() < 0.82 ? 'palm' : 'tree'
    const w = r * (river ? 1.04 : bayou ? 0.69 : 0.81)
    const tint = river ? 0xffdc93 : bayou ? 0xb6dedb : 0xbafd86
    plant(add, kind, x, height(x, z) - 0.09, z, w, r * (river ? 0.76 : 1.28), w, rnd(0, tau), tint)
  }
  const bank = (x, z, r) => {
    const y = height(x, z)
    if (y < -0.21) return
    const spin = rnd(0, tau)
    if (marsh) {
      plant(add, 'ginger', x, y - 0.09, z, r, r * 1.07, r, spin, 0xb6ed9b)
      if (rnd() < 0.55) add('bloom', x, y, z, r, r * 1.12, r, spin)
    } else if (bayou) add('fern', x, y - 0.07, z, r, r * 1.9, r, spin, 0xd3dbaf)
    else add('bush', x, y - 0.06, z, r, r * 0.7, r, spin, 0xe0bd62)
  }
  // A long broken escarpment behind the river. The marsh uses dark wet
  // rock around twin falls, while the bayou is enclosed by tall timber.
  for (let k = 0; k < 17; k++) {
    const x = -22 + k * 2.75
    if (bayou || marsh || k % 5 === 0) tree(x, rnd(-42, -39), rnd(2.48, 4.07))
    if (x > -14 && x < -6) continue
    const z = rnd(-37, -34)
    const layers = river ? 4 : marsh ? 2 : 1
    for (let j = 0; j < layers; j++) {
      const y = height(x, z) + (river ? 1.54 + 0.66 * sin(k * 0.84) : 1.23) * j
      add(
        'cliff',
        x + rnd(-0.73, 0.73),
        y,
        z - j * 0.52,
        rnd(3.1, 4.27),
        rnd(1.63, 2.91),
        2.71,
        rnd(0, tau),
        stone,
        rnd(-0.17, 0.17)
      )
    }
    bank(x, z + 2.4, 1.59)
  }
  for (const s of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const z = -5.2 - j * 4.12
      const x = s * rnd(19.9, 21.6)
      if (!river || j % 3 === 0) tree(x, z, rnd(2.3, 3.4))
      add('cliff', x, height(x, z), z, 2.36, rnd(0.99, river ? 4.43 : 2.11), 2.84, rnd(0, tau), stone)
    }
    for (let j = 0; j < 39; j++) bank(s * rnd(17.6, 21.9), rnd(-33, -3), rnd(0.69, 1.77))
  }
  if (marsh) {
    for (let j = 0; j < 12; j++) {
      const x = -1.4 + j * 1.36,
        top = 3.44 + 0.67 * sin(x * 1.37)
      add('cliff', x, 0.35, -33.7, 2.12, top, 2.26, j, stone)
      add('cliff', x, top - 0.24, -32.42, 1.26, 0.66, 1.1, j, 0x798c59)
      if (j % 3 === 0) add('fern', x, top, -31.7, 2.75, 3.16, 2.4, j)
    }
    waterfall(parent, 4.18, 0, -31.77, 3.48, 2.56)
    waterfall(parent, 7.47, 0, -31.82, 3.06, 1.66)
    for (const x of [-3.8, -1.9, 0.72, 11.14, 13.25, 15.8]) {
      tree(x, -32, rnd(1.96, 3.34))
      bank(x, -30, 1.72)
    }
  }
  if (bayou) {
    for (const x of [-16, -13.8, -6.1, -3, -1, 1.8, 4.4, 7.7, 9.4, 13.5, 16.6]) {
      tree(x, rnd(-33.3, -30.6), rnd(1.93, 3.41))
    }
  }
  const { x: cx, z: cz } = grove
  if (river) {
    for (let j = 0; j < 10; j++) {
      const x = cx + rnd(-1.51, 1.37),
        z = cz + rnd(-1.07, 0.64)
      add('stone', x, height(x, z), z, 1.39, rnd(0.25, 0.7), 0.83, rnd(0, tau), stone)
    }
    tree(cx - 0.87, cz - 0.5, 1.83)
  } else {
    tree(cx, cz, 2.39)
    tree(cx - 1.48, cz - 0.8, 1.84)
    if (marsh) tree(cx + 1.21, cz - 0.72, 1.61)
    if (bayou) add('log', cx + 0.58, 0.48, cz + 1.15, 1.32, 1.68, 1.55, 0.21)
  }
  for (let j = 0; j < 24; j++) bank(cx + rnd(-2, 2), cz + rnd(-1.51, 1.21), rnd(0.55, 1.49))

  // Group reeds, gravel and low foliage along irregular bands of shoreline.
  // Keep the sand in front of the glass clear for basking and feeding.
  for (let j = 0; j < 1670; j++) {
    const x = rnd(-19.5, 19.5),
      z = rnd(-34, -1.25)
    const y = height(x, z)
    if (y < -0.27) continue
    const border = abs(x) > 15.8 || z < -28.6
    const cluster = sin(x * 0.71 + z) + 0.57 * sin(1.12 * x - z * 0.74) + 0.28 * cos(z * 3.18)
    if (!border && (river || cluster < 0.36 || (z > -9 && abs(x) < 5.4) || baskingBank(x, z))) {
      if (cluster < -0.42 || y < 0.15) {
        for (let k = 0; k < 4; k++) {
          const px = x + rnd(-0.4, 0.4),
            pz = z + rnd(-0.34, 0.34),
            r = rnd(0.014, 0.069)
          add('pebble', px, height(px, pz), pz, r, r * 0.52, r * 0.81, rnd(0, tau), stone)
        }
      }
      continue
    }
    const s = rnd(0.87, 1.99)
    const tall = border ? rnd(1.64, 2.89) : y > 0.17 ? 0.69 : 1.66
    add('blades', x, y - 0.025, z, s, tall * s, s, rnd(0, tau), grass)
    if (border && j % 7 === 0) bank(x, z, s)
  }
  if (river) return
  if (bayou) {
    for (const [x0, z0] of [
      [cx + 2.5, cz + 1.15],
      [cx + 2.7, cz - 0.6],
      [-15.3, -11],
      [14.8, -17],
      [4.64, -28.6],
    ]) {
      for (let j = 0; j < 32; j++) {
        const x = x0 + rnd(-0.59, 0.59),
          z = z0 + rnd(-0.54, 0.54)
        const s = rnd(0.86, 1.57)
        add('cattail', x, height(x, z), z, s, s, s, rnd(0, tau), 0xc49659, rnd(-0.21, 0.21))
      }
    }
  }
  // Small, separated rafts of pads leave the main swimming channel open.
  for (const [x0, z0] of [
    [-4.7, -2.38],
    [3.87, -2.48],
    [-5.82, -12.34],
    [-3.6, -15.56],
    [11.2, -22.9],
    [12.52, -10.51],
  ]) {
    for (let j = 0; j < 35; j++) {
      const a = j * 2.4,
        x = x0 + cos(a) * Math.sqrt(j) * 0.41,
        z = z0 + sin(a) * Math.sqrt(j) * 0.21
      if (height(x, z) > -0.09 || z > -0.82) continue
      const r = rnd(0.096, 0.245)
      add('lily', x, 0.016 + rnd(0, 0.009), z, r, r, r * 0.93, rnd(0, tau), rnd() > 0.6 ? 0x869939 : 0x508134)
      if (j % 6 === 2) add('lotus', x, 0.029, z, r * 0.62, r * 0.71, r * 0.62, a, marsh ? 0xff8dba : 0xffefbd)
    }
  }
}

export function plants(parent, h, i, data, batch, random) {
  const { add, finish } = batch(parent, data)
  if (h.grazer) {
    grassland(h, data, add, random)
    return finish()
  }
  if (h.id === 'crocodile' && ['gharial', 'mugger', 'alligator'].includes(h.variant)) {
    wetland(parent, h, data, add, random)
    return finish()
  }
  const rnd = random(749 + i * 337)
  const dry = i === 2 || i === 3
  const color = dry ? 0xffce75 : 0xd3ecbc
  const height = (x, z) => ground(h, x, z)
  const tree = (x, z, r, s = 1) => {
    const a = rnd(0, tau),
      y = z > 0 ? 0.11 : height(x, z) - 0.19
    const kind = dry
      ? 'acacia'
      : h.wet && z > -25 && abs(x) < 14
        ? 'mangrove'
        : h.wet && a < 2.9
          ? 'palm'
          : 'tree'
    const w = r * (dry ? 0.89 : 0.84)
    const tint = new T.Color(color).multiplyScalar(0.87 + 0.28 * sin(a))
    plant(add, kind, x, y, z, w, r * s, w, a, tint)
  }
  const boulder = (x, z, r, yScale = 0.72, light = dry ? 0xf8d4af : 0xe4e7cf) => {
    add(
      'cliff',
      x,
      height(x, z) - 0.1 * r,
      z,
      r,
      r * yScale,
      r * rnd(0.77, 1.31),
      rnd(0, tau),
      light,
      rnd(-0.23, 0.23)
    )
  }
  const shrub = (x, z, s) => {
    if (h.id === 'crocodile' && baskingBank(x, z)) return
    const y = height(x, z)
    if (y < -0.18) return
    const choice = dry ? 0 : rnd()
    const m = dry ? 'blades' : choice < 0.14 ? 'fern' : choice < 0.35 ? 'young' : 'bush'
    const r = m === 'bush' ? 0.65 * s : s
    add(m, x, y - 0.027, z, r, r * rnd(0.99, 1.37), r, rnd(0, tau), dry ? 0xb39944 : 0xa7cf8a)
  }
  for (let j = 0; j < 17; j++) {
    const x = -22 + j * 2.77,
      z = rnd(-42, -39)
    if (dry ? j % 3 === 1 : j % 4 !== 2) tree(x, z, rnd(2.4, 4.35), dry ? 0.85 : 1.29)
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const x = side * rnd(20.4, 22.4),
        z = -6 - j * 5.85
      if (!dry || j % 3 === 1) tree(x, z, rnd(2.1, 3.42), dry ? 0.91 : 1.27)
    }
  }
  for (let j = 0; j < 74; j++) {
    const x = j < 32 ? rnd(-23, 23) : (j % 2 ? -1 : 1) * rnd(19.3, 22.4)
    const z = j < 32 ? rnd(-41, -33) : rnd(-34, -3.4)
    if (i === 0 || i === 3 ? x < -5 && x > -14 && z < -32 : x > 6 && x < 14 && z < -32) continue
    const r = rnd(0.55, 3.1)
    if (j % 3 === 1) boulder(x, z, r, rnd(0.44, 1.21))
    else
      add(
        'stone',
        x,
        height(x, z) - 0.23,
        z,
        r,
        r * rnd(0.51, 1.04),
        r,
        rnd(0, tau),
        dry ? 0xffdbba : 0xd1dcb7
      )
  }
  for (let j = 0; j < 340; j++) {
    const x = rnd(-22.9, 22.9),
      z = rnd(-39, -1.51)
    if (abs(x) > 16.8 || z < -31.6) shrub(x, z, rnd(0.83, 3.36))
  }
  // Clumps follow the high-water line and patches of undisturbed ground.
  for (let j = 0; j < 1650; j++) {
    const x = rnd(-19.6, 19.6),
      z = rnd(-36.4, -1.42)
    const y = height(x, z)
    if (y < -0.19) continue
    const border = abs(x) > 15 || z < -27
    const cut = sin(x * 0.79 + sin(z * 0.36) * 1.65) + sin(z * 1.21 - 0.56 * x) + 0.43 * cos(x * 3.1)
    const atWater = h.wet && y < 0.13
    if (!border && !atWater && cut < 0.32) continue
    if (z > -9 && abs(x) < 4.5) continue
    if (h.id === 'crocodile' && baskingBank(x, z)) continue
    const r = rnd(0.61, 1.67),
      tall = atWater ? 2.09 : border ? 1.84 : dry ? 0.87 : 0.74
    const c = new T.Color(
      dry ? (rnd() < 0.55 ? 0x998535 : 0xc2a559) : rnd() < 0.48 ? 0x708332 : 0x92a949
    ).multiplyScalar(rnd(0.55, 1.42))
    add('blades', x, y - 0.021, z, r, tall * r, r, rnd(0, tau), c)
    if (!dry && j % 4 === 0 && abs(x) > 5.9) shrub(x, z, r * 1.26)
  }
  if (i === 0 || i === 4) {
    // Island roots, reeds, cut stone weirs and cascade pool.
    const cx = i === 0 ? 5.8 : -3.6,
      cz = -32
    for (let j = 0; j < 16; j++) {
      const x = cx + ((j % 8) - 3.5) * 2.06,
        z = cz - (j < 8 ? 2.1 : 5) + rnd(-0.5, 0.5)
      const H = (j < 8 ? 3.65 : 5.85) * rnd(0.72, 1.13)
      add('cliff', x, -0.13, z, 2.84, H, 2.55, rnd(0, 6.28), 0xbed0c5, 0.07 * sin(j))
    }
    for (let j = 0; j < 5; j++) {
      const x = cx + j * 1.05 - 2.1
      add(
        'cliff',
        x,
        3.16 + 0.08 * cos(j),
        cz - 0.62,
        1.29,
        0.81,
        1.13,
        0.48 * sin(j),
        0x7d8c6b,
        -0.1 * cos(j)
      )
      add('cliff', x, 2.01, cz - 0.48, 1.75, 1.92, 1.22, j * 0.7, 0x889887)
    }
    for (let s of [-1, 1])
      for (let j = 0; j < 5; j++) {
        const x = cx + s * (2.74 + j * 0.72)
        add(
          'cliff',
          x,
          2.77 + 1.6 * sin(j * 0.79 + 0.63),
          cz - 0.24 - 0.35 * j,
          1.29,
          1.56,
          1.2,
          j * 0.76,
          0x93a285,
          0.18 * s
        )
        add(
          'fern',
          x,
          3.44 + 1.6 * sin(j * 0.79 + 0.63),
          cz + 0.21 - 0.35 * j,
          1.85,
          2.45,
          1.5,
          j * 0.83,
          0xc6e693
        )
      }
    waterfall(parent, cx, 0.01, cz + 0.35, 3.9, i === 0 ? 4.56 : 3.52)
    for (let j = 0; j < 16; j++)
      add('stone', cx + rnd(-3.61, 3.61), -0.23, cz + rnd(0.4, 1.8), 0.86, 0.83, 0.79, rnd(0, tau))
    for (let j = 0; j < 3; j++) {
      const x = -9.1 + rnd(-1.41, 1.31),
        z = -15.2 + rnd(-1.29, 1.29)
      tree(x, z, rnd(1.43, 2.07), 1.12)
      for (let k = 0; k < 9; k++) shrub(x + rnd(-2, 2), z + rnd(-1.41, 1.41), rnd(0.81, 1.87))
    }
    add('log', -7.1, 0.16, -14.15, 1.61, 2.53, 1.9, 0.75)
    for (let j = 0; j < 24; j++) {
      const x = i === 0 ? rnd(9, 12.6) : rnd(-13, -10.2)
      shrub(x, rnd(-24, -18), rnd(1.75, 2.96))
    }
    for (let j = 0; j < 13; j++) {
      const x = rnd(-12, -6.5),
        z = rnd(-17.5, -13.9)
      const r = rnd(0.35, 0.83)
      plant(add, 'ginger', x, height(x, z) - 0.12, z, r, r * 1.19, r, rnd(0, tau), 0xdae49c)
    }
  }
  if (i === 1 && !h.bear) {
    data.geo.cane ??= new T.CylinderGeometry(0.059, 0.097, 8, 9)
    data.mats.cane ??= new T.MeshStandardMaterial({ map: data.textures.rough_wood_Diffuse, color: 0xcfea7a })
    for (const [cx, cz] of [
      [-19, -9],
      [19.5, -15],
      [-11, -31],
      [3, -32],
      [17, -32],
      [-19.5, -23],
    ]) {
      for (let k = 0; k < 34; k++) {
        const x = cx + rnd(-1.4, 1.4),
          z = cz + rnd(-1.52, 1.52),
          r = rnd(0.8, 1.67)
        add('cane', x, height(x, z) + 3.61 * r, z, 0.97, r, 1, rnd(0, tau), 0xffffff, rnd(-0.22, 0.22))
        shrub(x, z, r * 1.7)
        if (k % 2 === 0)
          for (let n = 0; n < 4; n++) {
            const f = 0.45 + n * 0.14,
              y = height(x, z) + 8 * r * f
            plant(add, 'bamboo', x, y, z, 1.64, 1.42, 1.64, rnd(0, tau), 0xbddb88)
          }
      }
    }
  }
  if (i === 2 || h.bear) {
    for (const [x, z, r] of [
      [-11, -31.6, 4.9],
      [-18.6, -29, 3.64],
      [10, -32, 4.2],
      [13.8, -30, 3.13],
    ]) {
      boulder(x, z, r, 0.82)
      for (let j = 0; j < 9; j++) boulder(x + rnd(-3, 3), z + rnd(-2, 1.4), rnd(0.88, 2.22), 0.51)
    }
    tree(-19.5, -19, 4.47, 0.68)
  }
  if (i > 0 && i < 4) {
    // Separate shaded enrichment area. A raised timber den for the cats,
    // open roof and hanging browse for the elephants.
    const cx = i === 1 ? -8 : i === 2 ? 4.5 : 8,
      cz = -33
    const large = i === 3,
      w = large ? 13 : 7.8,
      H = large ? 6.85 : 4.2
    for (let j of [-1, 1])
      for (let k of [-1, 1]) {
        const x = cx + j * (w * 0.46),
          z = cz + k * 2.21
        add('timber', x, H * 0.5, z, 0.36, H, 0.36)
        add('metal', x, H - 0.31, z, 0.4, 0.21, 0.4)
      }
    for (let j = -3; j <= 3; j++) add('oak', cx, H, cz + j * 0.87, w + 0.84, 0.21, 0.85)
    for (let j of [-1, 1]) add('timber', cx, H - 0.24, cz + j * 2.14, w + 0.6, 0.35, 0.3)
    if (!large) {
      for (let j = -2; j <= 2; j++) add('oak', cx, 2.08, cz + j * 0.85, w, 0.29, 0.84)
      add('log', cx - w * 0.62, 1.36, cz + 2.1, 2.16, 2.21, 2.75, 0.3, 0xf7dcab, 0.19)
    } else {
      for (let x of [cx - 3.45, cx + 2.7]) {
        add('line', x, H - 1.52, cz + 1.6, 2.98, 0.065, 0.065, 0, 0xe4bd79, PI / 2)
        for (let j = 0; j < 5; j++) add('fern', x, H - 3.55, cz + 1.6, 1.24, 1.27, 1.26, j)
      }
    }
  }
  for (let j of [-1, 1]) {
    tree(j * 17.6, -6.9, 2.62, dry ? 0.95 : 1.22)
    for (let k = 0; k < 9; k++) shrub(j * rnd(4.37, 7.96), rnd(-6.4, -1.42), rnd(0.97, 2.18))
    add('log', j * 18.4, height(j * 18.4, -8.5), -8.5, 2, 2.1, 2.2, j * 1.42)
  }
  if (!dry)
    for (const side of [-1, 1])
      for (let k = 0; k < 29; k++) {
        const x = side * rnd(16.9, 21.4),
          z = rnd(-32, -3),
          r = rnd(0.75, 1.61)
        plant(add, 'ginger', x, height(x, z) - 0.12, z, r, r * 1.22, r, rnd(0, tau), 0xcddb8f)
      }
  // Exposed patches on the bank collect small stones. Use the same patch
  // field as the grass so that the scrub fades into shorter blades.
  for (let j = 0; j < 480; j++) {
    const x = rnd(-16, 16),
      z = rnd(-29, -1),
      y = height(x, z)
    const cut = sin(x * 0.79 + sin(z * 0.36) * 1.65) + sin(z * 1.21 - 0.56 * x) + 0.43 * cos(x * 3.1)
    if (y < -0.18) continue
    if (cut > 0.21 && !(z > -8 && abs(x) < 4) && !(h.id === 'crocodile' && baskingBank(x, z))) {
      const r = rnd(0.42, 1.25)
      add('tuft', x, y - 0.02, z, r, r * rnd(0.52, 1.15), r, rnd(0, tau), dry ? 0xe8b35e : 0xa2bc74)
    } else if (cut < -0.83 || (h.wet && y < 0.19)) {
      const shade = dry ? 0xe5bd88 : 0xcdb596
      const size = rnd(0.023, 0.078)
      for (let k = 0; k < 6; k++) {
        const px = x + rnd(-0.53, 0.53),
          pz = z + rnd(-0.74, 0.74)
        const r = size * rnd(0.24, 1)
        add(
          'pebble',
          px,
          height(px, pz) - 0.12 * r,
          pz,
          r,
          0.59 * r,
          0.81 * r,
          rnd(0, tau),
          shade,
          rnd(-0.3, 0.3)
        )
      }
    }
  }
  finish()
}
