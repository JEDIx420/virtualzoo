import * as T from 'three'
import { bedHeight, shapeBed, mangrove, eelgrass, eagleRay } from './coast.js'

const { sin, cos, PI, exp, sqrt } = Math
const tau = 2 * PI
function seeded(seed) {
  return (lo = 0, hi = 1) =>
    lo + (hi - lo) * ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296)
}

// Tile a refracted cellular pattern. The green channel holds filtered noise
// for the water surface. The two sample fields travel at different speeds.
function waveMap() {
  const size = 256,
    n = 12,
    random = seeded(46781)
  const cells = Array.from({ length: n * n }, () => [random(0.1, 0.9), random(0.1, 0.9)])
  const pixels = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x * n) / size,
        v = (y * n) / size,
        i = (x + size * y) * 4
      let near = 8,
        next = 8
      for (let k = Math.floor(v) - 1; k <= Math.floor(v) + 1; k++) {
        for (let j = Math.floor(u) - 1; j <= Math.floor(u) + 1; j++) {
          const o = cells[((k + n) % n) * n + ((j + n) % n)]
          const distance = (j + o[0] - u) ** 2 + (k + o[1] - v) ** 2
          if (distance < near) {
            next = near
            near = distance
          } else if (distance < next) next = distance
        }
      }
      pixels[i] = 255 * exp(-11 * (sqrt(next) - sqrt(near)))
      pixels[i + 1] = 255 * exp(-2.6 * near)
      pixels[i + 2] = random(0, 255)
      pixels[i + 3] = 255
    }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}
const uniforms = {
  ...waterProfile(),
  reefLight: { value: 0 },
  seaTime: { value: 0 },
  seaTex: { value: null },
}
// Program variants can be shared across tanks, the optical properties cannot.
// Keep uniforms on the material so neighbouring tanks render independently.
function waterProfile(id) {
  return { coastalWater: { value: new T.Vector2(Number(id === 'bullShark'), Number(id === 'tigerShark')) } }
}
const waterLight = `
  uniform float seaTime;
  uniform float reefLight;
  uniform vec2 coastalWater;
  uniform sampler2D seaTex;
  vec3 waterRadiance(vec3 ray) {
    vec3 sun=normalize(vec3(.49,1.,-.56));
    float h=clamp(.474+ray.y*.72+.014*cameraPosition.y,0.,1.);
    float glint=pow(max(0.,dot(ray,sun)),6.);
    vec3 a=mix(vec3(.0008,.014,.036),vec3(.0009,.144,.293),h*h);
    a+=vec3(.027,.289,.258)*(h*h*h+glint);
    // Index narrow beams by the planes through the sun and the camera ray.
    vec3 plane=normalize(cross(ray,sun));
    vec2 p=vec2(atan(plane.z,plane.x),plane.y)*vec2(1.11408, .043);
    p.y+=seaTime*.004;
    float rays=texture2D(seaTex,p).g*.62+texture2D(seaTex,p*3.0).g*.28
                  +texture2D(seaTex,p*8.0).g*.1;
    rays=mix(rays,.54*rays+.28,coastalWater.x+coastalWater.y);
    vec3 light=a*(.78+.62*rays*rays)+vec3(.043,.18,.22)*glint*glint;
    if(coastalWater.x>0.){
      // Fine suspended silt scatters green light back towards the viewer.
      vec3 jade=mix(vec3(.004,.038,.043),vec3(.074,.37,.28),h*h);
      jade+=vec3(.24,.40,.21)*(h*h*h+glint);
      return jade*(.76+.74*rays*rays)+vec3(.42,.36,.18)*glint*glint;
    }
    if(coastalWater.y>0.)
      return light*vec3(1.36,1.21,1.48)+vec3(.02,.15,.145)*pow(h,4.)*(1.+glint);
    return light*mix(vec3(1.),vec3(1.45,1.66,1.06),reefLight);
  }
  float movingLight(vec3 p) {
    vec2 q=(p.xz+p.y*vec2(-.49,.56))*.064;
    float t=seaTime*.014;
    vec2 distort=texture2D(seaTex,q*.49+vec2(t*.55,t)).rg;
    q+=vec2(distort.y*.034,texture2D(seaTex,q*.32-t).g*.023);
    float a=texture2D(seaTex,q+vec2(t,-t*.4)).r;
    float b=texture2D(seaTex,q.yx*.84+vec2(t*.33,-t)).r;
    return .78+.25*distort.y+.46*(a+b)+a*b*1.7;
  }
  vec3 inWater(vec3 light,vec3 p, float facing){
    vec3 ray=p-cameraPosition;
    float d=length(ray);
    float haze=1.-exp(-(.0031+.00085*coastalWater.x-.00062*coastalWater.y)*pow(d,1.72));
    vec3 tint=vec3(.038,.008,.005)+coastalWater.x*vec3(-.008,0.,.015);
    vec3 transmission=exp(-tint*d);
    float depth=smoothstep(-11.,6.5,p.y);
    float flicker=mix(.86,movingLight(p),.16+.84*max(0.,facing));
    light*=transmission*flicker*(.66+.59*depth);
    return mix(light,waterRadiance(ray/d),haze);
  }
`

// Run after skinning/instancing and before tone mapping. World projection
// keeps caustics moving across the fish independently of their motion.
function immerse(mat, declarations = '', deformation = '', surface = '', localUniforms = {}) {
  const before = mat.onBeforeCompile
  const key = mat.customProgramCacheKey() + '-ocean-' + deformation + surface
  mat.customProgramCacheKey = () => key
  mat.fog = false
  mat.onBeforeCompile = (shader, renderer) => {
    before.call(mat, shader, renderer)
    Object.assign(shader.uniforms, uniforms, localUniforms)
    shader.vertexShader =
      'uniform float seaTime;\n' +
      declarations +
      '\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + deformation)
    shader.fragmentShader =
      waterLight +
      (surface ? 'varying vec3 surfacePoint;\n' : '') +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 seaPosition=cameraPosition-vViewPosition*mat3(viewMatrix);
      ${surface}
      outgoingLight=inWater(outgoingLight,seaPosition,(normal*mat3(viewMatrix)).y);
      #include <opaque_fragment>`
      )
  }
  mat.needsUpdate = true
  return mat
}
export function immerseShark(root, id) {
  const profile = waterProfile(id)
  const seen = new Set()
  root.traverse((mesh) => {
    if (mesh.isMesh && mesh.material.isMeshStandardMaterial && !seen.has(mesh.material)) {
      seen.add(mesh.material)
      immerse(mesh.material, '', '', '', profile)
    }
  })
}

function backdrop(tank, profile) {
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { ...uniforms, ...profile },
    vertexShader: `varying vec3 waterPoint;void main(){
      waterPoint=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(waterPoint,1.);
    }`,
    fragmentShader:
      waterLight +
      `
      varying vec3 waterPoint;
      void main(){
        vec3 d=normalize(waterPoint-cameraPosition);
        vec3 c=waterRadiance(d);
        if(d.y>.09){
          // Project the ray onto the water surface. A rough normal breaks
          // up the transition from total reflection to transmitted sky.
          float dist=max(.05,12.-cameraPosition.y)/max(.08,d.y);
          vec2 p=(cameraPosition.xz+d.xz*dist)*vec2(.082,.133);
          float t=seaTime*.024;
          vec2 n=texture2D(seaTex,p+vec2(t,t*.35)).gg;
          n.y=texture2D(seaTex,p.yx*1.1+vec2(-t*.4,t)).g;
          n+=texture2D(seaTex,2.3*p+n*.067-vec2(t,-t)).gg*.52;
          n+=texture2D(seaTex,p*6.1+n*.04+t).gg*.25;
          float index=dot(d,normalize(vec3((n.x-.84)*.47,1.,(n.y-.84)*.47)));
          float a=smoothstep(.54,.76,index);
          vec3 reflected=vec3(.003,.086,.147)+c*.33;
          vec3 sky=mix(vec3(.18,.8,.9),vec3(1.7,2.6,2.9),a);
          reflected+=coastalWater.x*vec3(.027,.048,-.084);
          sky*=mix(vec3(1.),vec3(1.22,1.,.62),coastalWater.x);
          c=mix(c,mix(reflected,sky,a),exp(-dist*.037)*smoothstep(.09,.42,d.y));
        }
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const box = new T.Mesh(new T.BoxGeometry(72, 27, 69.54), mat)
  box.position.set(0, -1.5, -35.03)
  // The glass faces the visitors. Other faces enclose all camera angles.
  box.geometry.clearGroups()
  box.geometry.setIndex([...box.geometry.index.array].filter((_, i) => i < 24 || i >= 30))
  box.renderOrder = 5
  tank.add(box)
}
export function ocean(parent, add, finish, reef = false, id) {
  const profile = waterProfile(id),
    estuary = id === 'bullShark',
    lagoon = id === 'tigerShark'
  if (!uniforms.seaTex.value) uniforms.seaTex.value = waveMap()
  backdrop(parent, profile)
  innerFrame(parent, profile)
  const floor = parent.parent?.children.find((c) => c.isMesh && c.material.isMeshStandardMaterial)
  if (floor) {
    floor.material.color.multiplyScalar(2.65)
    if (estuary || lagoon) sandbars(floor, estuary, profile)
    else immerse(floor.material)
  }
  // A repeated tank needs its own kelp displacement, even when both tanks
  // are simultaneously visible from the boardwalk.
  const seaHunter = { value: new T.Vector3() }
  if (estuary || lagoon) coast(parent, add, finish, estuary, profile)
  else landscape(parent, add, finish, reef, seaHunter)
  particles(parent)
  const rand = seeded(estuary ? 2658 : lagoon ? 694 : reef ? 722 : 963)
  const schools = [
    {
      type: 'yellowtail',
      count: 17,
      scale: 0.71,
      radius: 13,
      center: -13,
      height: -0.55,
      start: 0.22,
      travel: 1.4,
      dir: -1,
      spread: 3.65,
    },
    {
      type: 'sardine',
      count: 107,
      scale: 0.345,
      radius: 15,
      center: -17.5,
      height: 5.32,
      start: -0.24,
      travel: 1.12,
      dir: 1,
      spread: 6.9,
    },
    {
      type: 'bonito',
      count: 26,
      scale: 0.73,
      radius: 16,
      center: -19.5,
      height: 0.71,
      start: -0.98,
      travel: 1.79,
      dir: 1,
      spread: 5.2,
    },
    {
      type: 'sardine',
      count: 79,
      scale: 0.42,
      radius: 21,
      center: -28,
      height: 2.3,
      start: 0.32,
      travel: 1.43,
      dir: -1,
      spread: 7.2,
    },
    {
      type: 'yellowtail',
      count: 29,
      scale: 0.91,
      radius: 23,
      center: -24,
      height: 1.41,
      start: 0.92,
      travel: 1.59,
      dir: -1,
      spread: 8.3,
    },
  ].map((spec, i) => {
    if (reef) {
      spec.height = [0.18, 3.3, -0.55, 4.5, -1.48][i]
      spec.start = [-0.27, 0.34, 1.21, 0.43, -1.43][i]
      spec.dir *= -1
      spec.radius *= 0.91
      spec.center += i === 0 ? 1.4 : -1
    }
    if (estuary || lagoon) {
      spec.height = (estuary ? [-1.1, 3.8, 1.1, 0.48, 2.2] : [2.8, 1.2, -1.1, 4.4, 1.8])[i]
      spec.start = (estuary ? [-0.3, 0.91, 1.33, 0.26, -1.36] : [-0.96, -0.21, 0.75, 1.6, 0.37])[i]
      spec.count = (estuary ? [16, 72, 12, 94, 13] : [21, 86, 28, 43, 19])[i]
      spec.radius *= estuary ? 0.85 : 0.91
      spec.dir *= estuary ? -1 : 1
      if (estuary && i === 2) spec.type = 'yellowtail'
    }
    return shoal(parent, rand, spec, profile)
  })
  if (lagoon) schools.push(eagleRays(parent, profile))
  let last
  return (t, a, light = Number(reef)) => {
    uniforms.reefLight.value = light
    if (t === last) return
    const dt = last == null || t < last || t - last > 0.25 ? 0 : t - last
    last = t
    for (const move of schools) move(t, dt, a?.h?.ocean ? a : null)
    uniforms.seaTime.value = t
    if (!reef && a?.h?.ocean) seaHunter.value.set(a.x, a.y, a.z)
  }
}

// Geometry uses local +X towards the snout. Axial sections carry separate
// width and depth, so the side and top views have different silhouettes.
function meshData() {
  const positions = [],
    colors = [],
    indices = [],
    c = new T.Color()
  return {
    point(x, y, z, col, light = 1) {
      positions.push(x, y, z)
      c.set(col).multiplyScalar(light)
      colors.push(c.r, c.g, c.b)
      return positions.length / 3 - 1
    },
    tri(...i) {
      indices.push(...i)
    },
    build() {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      return geo
    },
  }
}

export function pelagic(type) {
  const jack = type === 'yellowtail',
    bait = type === 'sardine'
  const profile = [
    [-0.371, 0.019, 0.017, 0],
    [-0.31, 0.023, 0.021, -0.001],
    [-0.245, 0.039, 0.027, 0.002],
    [-0.14, 0.075, 0.047, 0.007],
    [-0.022, 0.103, 0.059, 0.013],
    [0.08, 0.116, 0.069, 0.018],
    [0.175, 0.119, 0.073, 0.018],
    [0.229, 0.109, 0.068, 0.015],
    [0.275, 0.097, 0.061, 0.013],
    [0.32, 0.085, 0.058, 0.01],
    [0.39, 0.062, 0.046, 0.001],
    [0.442, 0.037, 0.026, -0.011],
    [0.483, 0.007, 0.008, -0.011],
  ]
  const depth = jack ? 1.05 : bait ? 0.76 : 0.92
  const fin = jack ? 0xe2bc61 : bait ? 0x788e9b : 0x374f5c
  const line = jack ? 0xe1d78e : bait ? 0x396d7b : 0xa9cbd5
  const g = meshData(),
    rings = 14
  for (let j = 0; j < profile.length; j++) {
    const [x, h, w, cy] = profile[j]
    for (let k = 0; k < rings; k++) {
      const y = cos((k / rings) * tau),
        z = sin((k / rings) * tau)
      let color =
        y > 0.78
          ? jack
            ? 0x244864
            : 0x0a4052
          : y > 0.57
            ? 0x578789
            : y > 0.33
              ? 0x91afb7
              : y > 0.11
                ? line
                : y > -0.47
                  ? 0xe7eee8
                  : 0xdce5e1
      if (j === 7 && y < 0.64) color = 0x87a5b2
      if (j === 11 || j === 12) color = y < 0 ? 0xc2d6d9 : 0x728987
      const i = g.point(x, (h * y + cy) * depth, w * z, color, 0.88 + 0.12 * sin(1.12 * j + 2 * k))
      if (j) {
        const r = k === rings - 1 ? i + 1 - rings : i + 1
        g.tri(i - rings, r - rings, i, i, r - rings, r)
      }
    }
  }
  const finFace = (points, tint = fin) => {
    const ids = points.map(([x, y, z = 0], j) =>
      g.point(x, y * depth, z, tint, j === 0 ? 0.48 : j === 1 ? 0.88 : 1)
    )
    for (let i = 2; i < ids.length; i++) g.tri(ids[0], ids[i - 1], ids[i])
  }
  // Two sharp caudal lobes, spiny and soft dorsal fins, anal fin.
  for (const s of [-1, 1]) {
    finFace([
      [-0.303, 0],
      [-0.367, 0.053 * s],
      [-0.515, 0.152 * s],
      [-0.456, 0.064 * s],
      [-0.398, 0],
    ])
    finFace([
      [0.001, 0.084 * s],
      [-0.147, 0.118 * s],
      [-0.241, 0.037 * s],
    ])
  }
  finFace([
    [0.155, 0.12],
    [0.048, 0.21],
    [0.061, 0.156],
    [-0.037, 0.101],
  ])
  if (type === 'bonito')
    for (let j = 0; j < 5; j++) {
      const x = -0.155 - j * 0.032,
        y = 0.069 - j * 0.009
      finFace([
        [x, y],
        [x - 0.022, y + 0.019],
        [x - 0.028, y - 0.014],
      ])
    }
  for (const s of [-1, 1]) {
    finFace(
      [
        [0.184, 0.023, 0.069 * s],
        [0.122, -0.014, 0.089 * s],
        [-0.015, -0.059, 0.159 * s],
        [0.128, 0.017, 0.087 * s],
      ],
      jack ? 0xb3ac78 : 0x507183
    )
    finFace([
      [0.086, -0.076, 0.03 * s],
      [-0.046, -0.155, 0.044 * s],
      [0.033, -0.082, 0.057 * s],
    ])
    // Gill seam and mouth slit.
    finFace(
      [
        [0.267, 0.064, 0.06 * s],
        [0.229, 0.015, 0.07 * s],
        [0.25, -0.068, 0.053 * s],
        [0.244, 0.015, 0.071 * s],
      ],
      0x506973
    )
    finFace(
      [
        [0.47, -0.012, 0.017 * s],
        [0.392, -0.034, 0.046 * s],
        [0.452, -0.023, 0.028 * s],
      ],
      0x253743
    )
    const disk = (radius, z, color, offset = 0) => {
      const c = g.point(0.362 + offset, 0.028 * depth + offset, z * s, color)
      for (let j = 0; j < 9; j++) {
        const i = g.point(
          0.362 + offset + radius * cos((j * tau) / 9),
          0.028 * depth + offset + radius * sin((j * tau) / 9),
          z * s,
          color
        )
        g.tri(c, i, j === 8 ? c + 1 : i + 1)
      }
    }
    disk(0.031, 0.057, 0x253a3e)
    disk(0.025, 0.058, 0xe5dcac)
    disk(0.018, 0.059, 0x061323)
    disk(0.006, 0.06, 0xffffff, 0.007)
    if (type === 'bonito')
      for (let j = 0; j < 8; j++) {
        const x = 0.157 - j * 0.046,
          y = 0.118 - j * j * 0.0012,
          z = 0.053 - j * j * 0.0004
        finFace(
          [
            [x, y, (z - 0.023) * s],
            [x + 0.022, y * 0.92, (z + 0.006) * s],
            [x - 0.011, y * 0.55, (z + 0.019) * s],
          ],
          0x264157
        )
      }
  }
  return g.build()
}

// A long, crossing route with distinct dives on the outbound and return
// passes. Sample equal distances once, so tight bends never stall a school.
function passage(radius, center, height, start) {
  const gates = [
    [0, 0.42],
    [0.61, 0.46],
    [0.97, 0.11],
    [0.71, -0.31],
    [0.19, -0.48],
    [-0.45, -0.26],
    [-0.91, 0.08],
    [-0.78, 0.45],
    [-0.28, 0.31],
    [0.37, -0.13],
    [0.84, -0.16],
    [0.94, 0.22],
    [0.55, 0.43],
    [-0.11, 0.04],
    [-0.66, -0.41],
    [-1, -0.19],
    [-0.74, 0.22],
  ]
  const curve = new T.CatmullRomCurve3(
    gates.map(
      ([x, z], i) => new T.Vector3(x * radius, height + 1.26 * sin(i * 1.43 + start * 3), center + z * radius)
    ),
    true
  )
  curve.arcLengthDivisions = 720
  const n = 384
  const samples = curve.getSpacedPoints(n)
  const rate = n / curve.getLength()
  // The chord shortens as the school turns. This naturally compresses the
  // inside lanes so fish need not stop or reverse to round a tight bend.
  const span = Math.ceil(4.5 * rate)
  const tangents = samples.map((_, i) =>
    new T.Vector3()
      .subVectors(samples[(i + span) % n], samples[(i + n - span) % n])
      .multiplyScalar(rate / (2 * span))
  )
  return (distance, point, heading) => {
    const u = T.MathUtils.euclideanModulo(distance * rate, n)
    const i = Math.floor(u)
    point.lerpVectors(samples[i], samples[i + 1], u - i)
    heading.lerpVectors(tangents[i], tangents[i + 1], u - i)
  }
}

function shoal(
  tank,
  rng,
  { type, count, scale, radius, center, height, start, travel, dir, spread },
  profile
) {
  const geo = pelagic(type)
  const skin = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.13,
    roughness: 0.32,
    side: T.DoubleSide,
  })
  // A travelling joint wave reaches the tail fork after the backbone.
  // Rotate each section and its normal together so the caudal fin keeps
  // its length and catches the light as it pushes against the water.
  skin.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      `
      #include <beginnormal_vertex>
      vec3 fish = position;
      float wave = swimPhase.x, drive = swimPhase.y, turn = swimPhase.z;
      flex(fish.xz,objectNormal.xz,-.342,.058,.43*drive*sin(wave-2.1)+.22*turn);
      flex(fish.xz,objectNormal.xz,-.146,.112,.26*drive*sin(wave-1.)+.24*turn);
      flex(fish.xz,objectNormal.xz,.097,.146,.102*drive*sin(wave)+.16*turn);
    `
    )
  }
  const mat = immerse(
    skin,
    `attribute vec3 swimPhase;
     varying vec3 surfacePoint;
     void flex(inout vec2 p,inout vec2 n,float pivot,float width,float angle){
       if(position.x > pivot+width) return;
       float a=angle*(1.-smoothstep(pivot-width,pivot+width,position.x));
       mat2 joint=mat2(cos(a),sin(a),-sin(a),cos(a));
       vec2 anchor=vec2(pivot,0.);
       p=anchor+joint*(p-anchor);
       n=joint*n;
     }`,
    'surfacePoint=position; transformed=fish;',
    `
    // Offset rows of iridescent scales fade to a continuous flank in the distance.
    vec2 flank=surfacePoint.xy*vec2(99.,96.);
    float resolution=1.-smoothstep(.28,1.,length(fwidth(flank)));
    float line=surfacePoint.y-.011-.014*sin(surfacePoint.x*9.);
    flank.x+=mod(floor(flank.y),2.)*.5;
    vec2 cell=fract(flank)-.5;
    float pearl=smoothstep(.2,.55,length(cell+vec2(.12,0.)));
    float scaleShade=texture2D(seaTex,floor(flank)/256.).b;
    float flankMask=smoothstep(-.36,-.22,surfacePoint.x)*(1.-smoothstep(.21,.29,surfacePoint.x));
    outgoingLight*=1.+flankMask*((scaleShade-.5)*.47+(.48-pearl)*.32)*resolution;
    outgoingLight*=1.-flankMask*(1.-smoothstep(.0005,.0036,abs(line)))*.29;
    float glimmer=pow(1.-abs(dot(normal,normalize(vViewPosition))),4.);
    outgoingLight+=vec3(.07,.16,.20)*glimmer;
  `,
    profile
  )
  const school = new T.InstancedMesh(geo, mat, count)
  school.name = type
  const phases = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3)
  phases.setUsage(T.DynamicDrawUsage)
  geo.setAttribute('swimPhase', phases)
  school.frustumCulled = false
  school.instanceMatrix.setUsage(T.DynamicDrawUsage)
  tank.add(school)
  const o = new T.Object3D()
  const slots = []
  // Assign each fish its own berth in an ellipsoid of body-length slots.
  for (let i = 0; i < count; i++) {
    const size = scale * rng(0.78, 1.21),
      osc = rng(0, tau)
    let x, y, z
    for (let tryNumber = 0; tryNumber < 48; tryNumber++) {
      x = rng(-1, 1)
      const taper = sqrt(1 - x * x)
      y = rng(-1, 1) * taper
      z = rng(-1, 1) * taper
      x *= spread
      y *= spread * 0.29
      z *= spread * 0.44
      if (!slots.some((b) => (x - b.x) ** 2 + 4 * (y - b.y) ** 2 + 4 * (z - b.z) ** 2 < size * size * 1.14))
        break
    }
    slots.push({
      size,
      x,
      y,
      z,
      osc,
      beat: osc,
      yaw: 0,
      pitch: 0,
      bank: 0,
      power: 0.8,
      speed: travel,
      previous: new T.Vector3(),
      dodge: new T.Vector2(),
      drift: new T.Vector2(),
      rate: rng(0.9, 1.1) * Math.sqrt(scale / size),
    })
  }
  const route = passage(radius, center, height, start)
  const forward = new T.Vector3()
  const escape = new T.Vector2()
  const clamp = T.MathUtils.clamp
  const phase = start * 3.7 + height
  const cruise = type === 'sardine' ? 17 : type === 'bonito' ? 11 : 9
  return (t, dt, shark) => {
    const sharkYaw = shark?.yaw ?? 0
    const tilt = shark?.pitch ?? 0
    const hx = cos(sharkYaw) * cos(tilt),
      hy = sin(tilt),
      hz = sin(sharkYaw) * cos(tilt)
    const nose = 2.54 + Math.min(2.3, (shark?.speed ?? 0) * 0.46)
    // A surge travels from the leaders towards the back of the shoal.
    // Individuals slip a little ahead on a stroke and coast between bursts.
    const run = t + 0.74 * sin(t * 0.31 + phase) + 0.47 * sin(t * 0.22 - phase)
    const response = 1 - exp(-dt * 17)
    const settle = 1 - exp(-dt * 7)
    for (let i = 0; i < count; i++) {
      const f = slots[i]
      const ripple = t * 0.94 + 0.36 * f.x + phase
      const stroke = 2.26 * t * f.rate + f.osc
      // Fast starts followed by a longer glide. A smaller fish adds
      // beats to keep pace with the larger fish in the same lane.
      const slip = 0.142 * sin(ripple) + 0.077 * sin(stroke) + 0.016 * sin(2 * stroke)
      const distance = start * radius + dir * (travel * (run + slip) + f.x)
      route(distance, o.position, forward)
      forward.multiplyScalar(dir)
      const nx = -forward.z,
        nz = forward.x
      const lane = f.z * (0.61 + 0.093 * sin(ripple * 0.44)) + 0.09 * sin(stroke * 0.6)
      o.position.x += lane * nx
      o.position.z += lane * nz
      o.position.y += f.y + 0.44 * cos(ripple * 0.4) + 0.092 * cos(stroke * 0.72)

      // Predict the path swept by the shark, including a climbing or diving
      // snout. Split across and above/below the approach instead of reversing.
      // A displaced fish favours its escape side until the tail clears it.
      escape.set(0, 0)
      let alarm = 0
      if (!dt) {
        f.dodge.set(0, 0)
        f.drift.set(0, 0)
      }
      if (shark) {
        let x = o.position.x - shark.x,
          y = o.position.y - shark.y,
          z = o.position.z - shark.z
        const along = clamp(x * hx + y * hy + z * hz, -2.58, nose)
        x -= along * hx
        y -= along * hy
        z -= along * hz
        const d = sqrt(x * x + y * y + z * z)
        const clearance = 4.6 + (shark.h.reef ? 0.55 : 0.21) * T.MathUtils.smoothstep(along, 0.6, 1.88)
        if (d < clearance) {
          alarm = 1 - T.MathUtils.smoothstep(d, 0.73, clearance)
          const side = x * nx + z * nz
          escape.set(side + 0.19 * f.z, y + 0.19 * f.y)
          escape.addScaledVector(f.dodge, 1.13)
          escape.normalize().multiplyScalar(2.93 * alarm)
          // On entry, the shark may already be inside the school.
          if (!dt) f.dodge.copy(escape)
        }
      }
      // Damped transverse velocity gives the burst a finite acceleration
      // and a longer, softer return. No allocation or pairwise scan per tick.
      escape
        .sub(f.dodge)
        .multiplyScalar(alarm > 0 ? 5.4 : 1.87)
        .clampLength(0, 5.28)
      f.drift.lerp(escape, response)
      f.dodge.addScaledVector(f.drift, dt)
      o.position.x += nx * f.dodge.x
      o.position.z = clamp(o.position.z + nz * f.dodge.x, -57, -1.12)
      o.position.y = clamp(o.position.y + f.dodge.y, -5.5, 10.3)

      // Face the actual path, including the dive and the avoidance burst.
      if (dt) forward.subVectors(o.position, f.previous).multiplyScalar(1 / dt)
      f.previous.copy(o.position)
      const speed = dt ? forward.length() : travel
      const yaw = Math.atan2(-forward.z, forward.x)
      const pitch = clamp(Math.atan2(forward.y, Math.hypot(forward.x, forward.z)), -1.11, 1.11)
      if (!dt) {
        f.yaw = yaw
        f.pitch = pitch
        f.speed = speed
        f.bank = 0
      }
      const error = yaw - f.yaw
      const turn = clamp(Math.atan2(sin(error), cos(error)) * 11, -4.7, 4.7)
      f.yaw += turn * Math.min(dt, 1 / 11)
      f.pitch += (pitch - f.pitch) * response
      f.bank += (clamp(turn * 0.45, -1, 1) - f.bank) * settle
      o.rotation.set(f.bank * 0.55, f.yaw, f.pitch, 'YZX')
      o.scale.setScalar(f.size)
      o.updateMatrix()
      school.setMatrixAt(i, o.matrix)

      // The peduncle drives harder while gaining speed. During a glide the
      // amplitude fades first, without restarting the phase of the next kick.
      const push = clamp((speed - f.speed) * 1.63, -0.47, 0.57)
      f.speed += (speed - f.speed) * settle
      const kick = (0.5 + 0.5 * cos(stroke + 0.48)) ** 1.55
      const power = clamp(0.13 + 0.91 * kick + push + alarm + Math.abs(f.bank) * 0.26, 0.09, 1.43)
      f.power += (power - f.power) * settle
      const cadence = 0.35 + 0.61 * f.power + 0.24 * clamp(f.speed / travel, 0, 2.2)
      f.beat = (f.beat + dt * cruise * cadence * f.rate) % tau
      phases.setXYZ(i, f.beat, f.power, f.bank)
    }
    school.instanceMatrix.needsUpdate = true
    phases.needsUpdate = true
  }
}

// Giant kelp grows from clustered holdfasts. Each independently curving
// stipe carries alternating, corrugated blades that float towards the light.
function kelp(rng) {
  const g = meshData()
  for (let j = 0; j < 3; j++) {
    const length = rng(7, 13),
      angle = j * 2.39,
      spread = rng(0.72, 1.35)
    function stem(u) {
      const curl = 0.34 * sin(u * 8.3 + j)
      return new T.Vector3(
        u * (spread * cos(angle) + curl),
        length * u,
        u * (spread * sin(angle) + 0.28 * sin(u * 7 + j))
      )
    }
    const width = 0.026
    for (let k = 0; k <= 32; k++) {
      const p = stem(k / 32)
      const idx = g.point(p.x - width, p.y, p.z, 0x59411e)
      g.point(p.x + width, p.y, p.z, 0x987530)
      if (k) g.tri(idx - 2, idx - 1, idx, idx, idx - 1, idx + 1)
    }
    for (let k = 0; k < 29; k++) {
      const u = (k + rng(0.0, 0.7)) / 29
      const root = stem(u),
        a = angle + 2.4 * k + rng(-0.65, 0.65)
      const r = rng(0.39, 1.22),
        height = rng(0.5, 1.54),
        w = rng(0.068, 0.152)
      const color = [0xb69a44, 0x758039, 0xa6953e, 0x999340][k % 4]
      for (let i = 0; i <= 5; i++) {
        const t = i / 5,
          taper = 0.06 + sin(PI * t) ** 0.61
        const d = r * (t - 0.3 * t * t)
        const x = root.x + d * cos(a) + t * 0.27 * t,
          y = root.y + height * (t * 0.12 + t * t * 0.83),
          z = root.z + d * sin(a)
        const twist = a + sin(t * 5 + j) * 0.85
        const dx = sin(twist) * w * taper,
          dy = sin(t * 14 + a) * w * taper * 0.81,
          dz = cos(twist) * w * taper
        const v = 0.38 + 0.78 * t
        const idx = g.point(x - dx, y + dy, z + dz, color, v)
        g.point(x, y - 0.027 * taper, z, color, v * 1.35)
        g.point(x + dx, y - dy, z - dz, color, v * 0.84)
        if (i)
          g.tri(
            idx - 3,
            idx - 2,
            idx,
            idx,
            idx - 2,
            idx + 1,
            idx - 2,
            idx - 1,
            idx + 1,
            idx + 1,
            idx - 1,
            idx + 2
          )
      }
    }
  }
  return g.build()
}

function fan(rng) {
  const g = meshData()
  function branch(x, y, z, a, r, n) {
    const dx = cos(a) * r * 0.096,
      dy = -sin(a) * r * 0.096
    const endX = x + r * sin(a),
      endY = y + r * cos(a),
      endZ = z + r * rng(-0.36, 0.36)
    const shade = 1.4 - n * 0.142
    const idx = g.point(x - dx, y - dy, z, 0xf38a46, shade * 0.66)
    g.point(x + dx, y + dy, z, 0xce4b42, shade)
    g.point(endX - dx * 0.62, endY - dy * 0.62, endZ, 0xe07c62, shade)
    g.point(endX + dx * 0.62, endY + dy * 0.62, endZ, 0xffb870, shade)
    g.tri(idx, idx + 1, idx + 2, idx + 2, idx + 1, idx + 3)
    if (n > 0)
      for (const side of [-1, 1])
        branch(endX, endY, endZ, a * 0.8 + side * rng(0.21, 0.81), r * rng(0.63, 0.94), n - 1)
  }
  for (let i = 0; i < 3; i++) branch(0, 0, 0, i * 0.8 - 0.8, 0.49, 4)
  return g.build()
}

// Layered corals grow over the edges of the rockwork. A curled, pale
// growing margin wraps onto a darker underside on each plate.
function plates(rng) {
  const g = meshData()
  for (let k = 0; k < 6; k++) {
    const phi = k * 2.4
    const w = rng(0.48, 0.89) * (1 - k * 0.048)
    const x = 0.48 * cos(phi),
      z = 0.48 * sin(phi)
    const n = 19,
      rings = [
        [0.03, -0.58, 0.32],
        [0.18, -0.17, 0.51],
        [0.78, 0.048, 0.58],
        [1, 0.13, 1.14],
        [0.92, 0.125, 1],
        [0.62, 0.028, 0.74],
        [0.01, 0, 0.57],
      ]
    let start
    for (let row = 0; row < rings.length; row++) {
      const [radius, height, light] = rings[row]
      for (let j = 0; j < n; j++) {
        const a = (tau * j) / n
        const r = w * radius * (1 + 0.094 * sin(5 * a + phi) + 0.058 * sin(8 * a - phi))
        const y = 0.26 + k * 0.174 + height + r * (0.088 * sin(a * 6 + phi) + 0.12 * sin(a + phi))
        const v = g.point(
          x + r * cos(a),
          y,
          z + 0.83 * r * sin(a),
          row === 3 ? 0xffe9be : 0xffbc8e,
          light * rng(0.84, 1.15)
        )
        if (!row && !j) start = v
        if (row > 0) {
          const q = start + row * n + ((j + 1) % n)
          g.tri(v - n, v, q, q, q - n, v - n)
        }
      }
    }
  }
  return g.build()
}
function coralGarden(tank, stone, rng, profile) {
  const lagoon = !!profile
  const ledges = [],
    branches = []
  // Keep the central feeding lane and the depth of the hammerhead's
  // pectoral fins clear. Larger outcrops frame the far edge and sides.
  const ridges = lagoon
    ? [
        [-13, -10],
        [-18, -12],
        [-21, -16],
        [-24, -21],
        [-27, -27],
        [-28, -36],
        [11, -12],
        [17, -17],
        [22, -24],
        [25, -31],
        [28, -38],
      ]
    : [
        [-6, -15],
        [10, -16],
        [-18, -10],
        [18, -9],
        [-1, -26],
        [12, -32],
        [-14, -29],
        [-23, -44],
        [15, -48],
      ]
  for (const [x, z] of ridges) {
    for (let k = 0; k < 10; k++) {
      const a = k * 2.4,
        r = sqrt(k) * 1.53
      const cx = x + cos(a) * r,
        cz = z + sin(a) * r
      const high = cz < -30 || Math.abs(cx) > 25
      const ridge = lagoon ? 3.65 + 10.5 * T.MathUtils.smoothstep(Math.abs(cx), 15, 30) : high ? 9.2 : 3.28
      const height = ridge * rng(0.69, 1.08) * (1 - 0.049 * k)
      const base = lagoon ? -9.9 : -9.13
      const w = rng(1.15, 2.34)
      stone('crag', cx, base, cz, w, height, w, rng(0, tau), 0xf9ddba)
      const crown = base + height * 0.78
      for (let i = 0; i < 3; i++) {
        const b = i * 2.1 + a
        const scale = rng(0.58, 1.1)
        const u = cx + 0.55 * w * cos(b),
          v = cz + 0.55 * w * sin(b)
        ledges.push([u, crown - 0.63, v, scale, b])
        branches.push([u + 0.28, crown - 0.12, v - 0.32, scale * rng(0.86, 1.73), b - 1.22])
      }
    }
  }
  return () => {
    const o = new T.Object3D()
    function colonies(geo, poses, colors) {
      const mat = immerse(
        new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.82 }),
        '',
        '',
        '',
        profile
      )
      // Batch one outcrop at a time so the renderer can skip colonies
      // behind the lens instead of submitting the entire reef every frame.
      for (let offset = 0; offset < poses.length; offset += 30) {
        const patch = poses.slice(offset, offset + 30)
        const mesh = new T.InstancedMesh(geo, mat, patch.length)
        patch.forEach(([x, y, z, s, b], i) => {
          o.position.set(x, y, z)
          o.rotation.set(rng(-0.25, 0.25), b, rng(-0.28, 0.28))
          o.scale.setScalar(s)
          o.updateMatrix()
          mesh.setMatrixAt(i, o.matrix)
          mesh.setColorAt(i, new T.Color(colors[i % colors.length]).multiplyScalar(rng(1.35, 2.67)))
        })
        tank.add(mesh)
      }
    }
    colonies(plates(rng), ledges, [0xf8a468, 0xff8972, 0xe7db95, 0x87b4af, 0xde8177])
    colonies(fan(rng), branches, [0xffedcb, 0xffaa54, 0xee4b62, 0xd8bbff])
  }
}
function landscape(tank, stone, finish, reef, seaHunter) {
  const rng = seeded(reef ? 6262 : 237)
  const fronds = [],
    fans = []
  function patch(x, y, z, h, wide, count) {
    if (reef) return
    for (let j = 0; j < count; j++) {
      const a = j * 2.399,
        d = wide * sqrt(j / count),
        s = rng(0.41, 1)
      fronds.push([x + d * cos(a), y, z + d * sin(a), s * 0.96, s * h, rng(0, tau)])
    }
  }
  // Keep stone peaks below the shark's dive envelope in open water.
  for (let j = 0; j < 43; j++) {
    const x = rng(-27, 27),
      z = rng(-54, -5)
    const r = rng(1.4, 3.35)
    stone(
      j % 2 ? 'stone' : 'crag',
      x,
      -9.7,
      z,
      r,
      rng(0.89, 2.85),
      r,
      rng(0, tau),
      0xaecacc,
      rng(-0.16, 0.16)
    )
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      const z = -4.2 - j * 5.77,
        x = rng(32.4, 34.4) * side
      stone('crag', x, -4.8, z, rng(2.2, 3.4), rng(7, 13), rng(3.7, 6.3), 0, 0x779b96)
      patch(x - side * 2.4, -8.65, z, 1.26, 2.1, 2)
    }
  }
  for (let j = -4; j <= 4; j++) {
    stone('boulder', j * 8, -6, -65, 6, rng(11, 17), 6, rng(0, tau), 0x8aa09e)
    patch(j * 8, -6, -60, 1.1, 3, 2)
  }
  const ridges = [
    // Tall stands flank the swimming lane. Shorter juvenile stands stay
    // beneath the regular dive path, at their planted height in all views.
    [-9, -12.5, 0.48],
    [8.8, -12.6, 0.36],
    [-24, -9, 1.18],
    [24.8, -12, 1.26],
    [-7.8, -26, 1.24],
    [6.2, -27, 1.12],
    [16, -35, 0.77],
    [-19, -37, 1.22],
    [4, -44, 0.95],
    [-11, -51, 1.26],
  ]
  const garden = reef && coralGarden(tank, stone, rng)
  for (const [x, z, h] of reef ? [] : ridges) {
    stone('crag', x, -8.75, z, 3.6, 3.84, 3.9, rng(0, tau), 0x90b5bb)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4,
        r = rng(1.1, 2.56),
        cx = x + cos(a) * 3,
        cz = z + sin(a) * 3
      stone('boulder', cx, -8.65, cz, r, 3.82, r, rng(0, tau), 0xd6c4bf, rng(-0.32, 0.32))
      if (j % 2 === 0) patch(cx, -7.6, cz, rng(0.24, 0.44), 1.24, 2)
      for (let k = 0; k < 3; k++) {
        const scale = rng(0.48, 1.35)
        fans.push([cx + rng(-1, 1), -6.59, cz + rng(-1, 1), scale, scale, rng(-1, 1)])
      }
    }
    patch(x, -6.5, z, h, 2.7, 6)
  }
  finish()
  submergeRocks(tank)
  if (garden) return garden()
  const flow = `
    vec3 delta=(instanceMatrix*vec4(position,1.)).xyz;
    float u=seaTime*.75+.17*delta.y+.73*delta.x+.29*delta.z;
    float height=max(0.,position.y);
    vec3 bend=vec3(.063*sin(u)+.026*sin(.56*u+2.),0.,.028*cos(.71*u))*height;
    // Keep the stipe anchored. Water displaced by a passing body bends
    // only the flexible tips sideways, independent of the camera.
    vec3 apart=delta-seaHunter;
    float push=(1.-smoothstep(.5,3.,length(apart)))*smoothstep(.25,4.6,height);
    bend.xz+=apart.xz*inversesqrt(dot(apart.xz,apart.xz)+.64)*push*.35;
    transformed+=vec3(dot(bend,instanceMatrix[0].xyz)/dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz),0.,
                      dot(bend,instanceMatrix[2].xyz)/dot(instanceMatrix[2].xyz,instanceMatrix[2].xyz));
  `
  const o = new T.Object3D()
  function plant(geo, records) {
    geo.computeBoundingBox()
    const material = immerse(
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.74 }),
      'uniform vec3 seaHunter;',
      flow,
      '',
      { seaHunter }
    )
    // Subdivide the forest into patches, allowing ordinary frustum culling.
    const patches = new Map()
    for (const record of records) {
      const key = 10 * Math.floor(record[0] / 17) + Math.floor(record[2] / 17)
      if (!patches.has(key)) patches.set(key, [])
      patches.get(key).push(record)
    }
    for (const patch of patches.values()) {
      const plants = new T.InstancedMesh(geo, material, patch.length)
      patch.forEach(([x, y, z, w, h, a], i) => {
        o.position.set(x, y, z)
        o.rotation.y = a
        o.scale.set(w, h, w)
        o.updateMatrix()
        plants.setMatrixAt(i, o.matrix)
        plants.setColorAt(i, new T.Color().setScalar(rng(0.61, 1.56)))
      })
      tank.add(plants)
    }
  }
  plant(kelp(rng), fronds)
  plant(fan(rng), fans)
}

// A fine suspension of drifting plankton and rising air from the reef.
function particles(parent) {
  const random = seeded(719)
  const points = [],
    phase = []
  for (let i = 0; i < 4200; i++) {
    const bubbles = i < 360
    const x = bubbles ? (i % 2 === 0 ? -7 : 9) + random(-0.24, 0.24) : random(-30, 30)
    const z = bubbles ? (i % 2 === 0 ? -13 : -15) + random(-0.48, 0.48) : random(-57, -1)
    points.push(x, random(-7, 11), z)
    phase.push(random(0, tau), bubbles ? random(0.46, 0.88) : random(-0.044, 0.036))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('drift', new T.Float32BufferAttribute(phase, 2))
  const mat = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      attribute vec2 drift;varying vec2 fade;uniform float seaTime;
      void main(){
        vec3 p=position;
        float air=step(.3,drift.y);
        p.y=mod(p.y+7.+seaTime*drift.y,18.)-7.;
        p.x+=.48*sin(seaTime*.27+.49*p.y)+.16*sin(drift.x+seaTime*.61);
        p.z+=.35*cos(seaTime*.47+drift.x);
        vec4 v=modelViewMatrix*vec4(p,1.);
        fade=vec2(air,smoothstep(0.,2.,-v.z)*exp(.065*v.z)*(.65+.35*sin(seaTime+drift.x)));
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp((18.+air*24.)/max(.1,-v.z),1.,12.);
      }`,
    fragmentShader: `
      varying vec2 fade;
      void main(){
        float r=length(gl_PointCoord-.5);
        float ring=smoothstep(.24,.42,r)*(1.-smoothstep(.41,.49,r));
        float a=mix(exp(-r*r*19.)*.62,ring,fade.x);
        gl_FragColor=vec4(.63,.97,1.,a*fade.y);
      }`,
  })
  parent.add(new T.Points(g, mat))
}

// Viewed from inside the tank, the seawall carries the reflected blue
// ambient light. The middle section remains transparent to the gallery.
function innerFrame(tank, profile) {
  const wall = new T.Mesh(
    new T.PlaneGeometry(72, 27),
    new T.ShaderMaterial({
      side: T.BackSide,
      transparent: true,
      uniforms: { ...uniforms, ...profile },
      vertexShader: `varying vec3 pt;void main(){
      pt=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pt,1.);
    }`,
      fragmentShader:
        waterLight +
        `
      varying vec3 pt;
      void main(){
        float d=length(pt-cameraPosition);
        float top=pt.y-7.45,bottom=.33-pt.y;
        float gap=max(top,bottom);
        vec3 ray=normalize(pt-cameraPosition);
        float haze=1.-exp(-.0031*pow(d,1.72));
        if(gap<0.){
          float rim=pow(1.-abs(ray.z),1.54);
          gl_FragColor=vec4(waterRadiance(ray)*(.6+.48*rim),mix(.26+.26*rim,1.,haze));
        }else{
          vec3 tile=vec3(.012,.048,.06)*(.56+.82*texture2D(seaTex,pt.xy*.083).g);
          vec2 seam=abs(fract(pt.xy/vec2(3.,1.9))-.5);
          tile*=.62+.38*smoothstep(.0,.032,min(seam.x,seam.y));
          tile+=vec3(.022,.107,.12)*exp(-gap*9.);
          gl_FragColor=vec4(inWater(tile,pt,.51),1.);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  )
  wall.position.set(0, -1.5, -0.26)
  wall.renderOrder = 1
  tank.add(wall)
}

function submergeRocks(tank, profile) {
  const matrix = new T.Matrix4()
  const box = new T.Box3()
  for (const node of tank.children) {
    if (!node.isInstancedMesh) continue
    // A tall crag near a corner can poke through the glazing or the end
    // of the building. Fit the rotated rock, not just its centre.
    if (!node.geometry.boundingBox) node.geometry.computeBoundingBox()
    for (let i = 0; i < node.count; i++) {
      node.getMatrixAt(i, matrix)
      box.copy(node.geometry.boundingBox).applyMatrix4(matrix)
      matrix.elements[12] += Math.max(0, -35.9 - box.min.x) - Math.max(0, box.max.x - 35.9)
      matrix.elements[14] += Math.max(0, -69.7 - box.min.z) - Math.max(0, box.max.z + 0.34)
      node.setMatrixAt(i, matrix)
    }
    node.computeBoundingBox()
    // Rock materials are shared with terrestrial exhibits, so isolate the
    // underwater lighting and retain the original normal maps.
    node.material = immerse(node.material.clone(), '', '', '', profile)
    node.castShadow = false
  }
}

function sandbars(floor, estuary, profile) {
  // Landscape shares a template among the four tanks. Reshape just this bed.
  floor.geometry = floor.geometry.clone()
  shapeBed(floor.geometry, estuary)
  immerse(
    floor.material,
    'varying vec3 surfacePoint;',
    'surfacePoint=position;',
    `
    vec2 bed=surfacePoint.xz;
    float crest=bed.x*14.+bed.y*2.+2.3*sin(.97*bed.y+.6*bed.x)+.66*sin(.74*bed.x);
    float rib=pow(.5+.5*cos(crest),3.);
    float mask=1.-smoothstep(.43,2.7,fwidth(crest));
    outgoingLight*=1.+mask*(.17*rib-.064*sin(crest));
  `,
    profile
  )
}

function coast(tank, stone, finish, estuary, profile) {
  const rng = seeded(estuary ? 1455 : 8749)
  const garden = !estuary && coralGarden(tank, stone, rng, profile)
  // Keep the channel open to the back of the tank. Windrowed rubble
  // catches the light below the mangrove roots and around the reef base.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const z = -6 - i * 5.8
      const x = side * rng(32.4, 34.3)
      const y = bedHeight(x, z, estuary) - 0.52
      stone(
        'crag',
        x,
        y,
        z,
        3.5,
        estuary ? rng(2, 5) : rng(9, 17),
        5,
        rng(-0.24, 0.24),
        estuary ? 0xb9a26e : 0x85aabe
      )
    }
    for (let i = 0; i < 80; i++) {
      const x = side * rng(6, 29),
        z = rng(-52, -5),
        r = rng(0.34, 2)
      stone(
        i % 2 ? 'stone' : 'boulder',
        x,
        bedHeight(x, z, estuary) - 0.26,
        z,
        r,
        0.61 * r,
        1.14 * r,
        rng(0, tau),
        estuary ? 0xd4c57e : 0xa6b7bd
      )
    }
  }
  finish()
  submergeRocks(tank, profile)
  if (garden) return garden()
  const organic = () =>
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.88 })
  const roots = new T.Mesh(
    mangrove(meshData(), rng),
    immerse(
      organic(),
      'varying vec3 surfacePoint;',
      'surfacePoint=position;',
      `
    vec2 bark=vec2(surfacePoint.x+.48*surfacePoint.z,.36*surfacePoint.y);
    float crust=texture2D(seaTex,bark*.24).g+texture2D(seaTex,bark*.81).g;
    outgoingLight*=mix(vec3(.52,.42,.34),vec3(1.18,1.46,.83),smoothstep(.48,1.49,crust));
    outgoingLight*=.72+.31*texture2D(seaTex,bark*3.7).g;
  `,
      profile
    )
  )
  roots.name = 'Mangrove roots'
  tank.add(roots)
  const leaf = immerse(
    organic(),
    '',
    `
    vec3 base=instanceMatrix[3].xyz;
    float wave=seaTime*.84+.5*base.z-.8*base.x+.77*position.y;
    transformed.xz+=position.y*position.y*vec2(.13*sin(wave),.09*cos(.93*wave));
  `,
    '',
    profile
  )
  const geo = eelgrass(meshData(), rng),
    pose = new T.Object3D()
  for (let patch = 0; patch < 18; patch++) {
    const meadow = new T.InstancedMesh(geo, leaf, 28)
    const cx = (patch % 2 ? -1 : 1) * rng(7, 26),
      cz = rng(-39, -9)
    for (let i = 0; i < meadow.count; i++) {
      const r = sqrt(i) * 0.63,
        a = i * 2.4,
        x = cx + r * sin(a),
        z = cz + r * cos(a) * 1.38
      pose.position.set(x, bedHeight(x, z, true) - 0.12, z)
      pose.rotation.y = rng(0, tau)
      pose.scale.setScalar(rng(0.69, 2.15) * (1 - 0.016 * i))
      pose.updateMatrix()
      meadow.setMatrixAt(i, pose.matrix)
      meadow.setColorAt(i, new T.Color().setScalar(rng(0.71, 1.33)))
    }
    tank.add(meadow)
  }
}

function eagleRays(tank, profile) {
  const geometry = eagleRay(meshData())
  const pod = [0, 1].map((i) => {
    const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.47, side: T.DoubleSide })
    // The wing bends at the shoulder first. The tip and trailing edge lag
    // behind the stroke, with matching normals for the moving caustics.
    const pulse = { value: 0 }
    skin.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `
        #include <beginnormal_vertex>
        float span=max(0.,abs(position.z)-.14);
        float phase=pulse-1.45*span+1.71*position.x;
        float bend=.49*pow(span,1.48);
        float slope=.7252*pow(span,.48)*sin(phase)-1.45*bend*cos(phase);
        objectNormal.xz-=objectNormal.y*vec2(1.71*bend*cos(phase),sign(position.z)*slope);
        objectNormal=normalize(objectNormal);
      `
      )
    }
    const material = immerse(
      skin,
      'uniform float pulse; varying vec3 surfacePoint;',
      `
      surfacePoint=position;
      transformed.y+=bend*sin(phase);
      float trail=max(0.,-position.x-.5);
      transformed.z+=.056*trail*trail*sin(.47*pulse-2.*trail);
    `,
      `
      vec2 row=surfacePoint.xz*14.;
      row+=.44*sin(row.yx*.77);
      row.x+=.5*mod(floor(row.y),2.);
      vec2 jitter=texture2D(seaTex,(floor(row)+.5)/256.).gb-.5;
      float spots=1.-smoothstep(.096,.19,length(fract(row)-.5+.57*jitter)+.076*jitter.y);
      spots*=1.-smoothstep(.21,1.,length(fwidth(row)));
      outgoingLight*=1.+spots*5.7*(1.+jitter.x)*smoothstep(-.5,-.43,surfacePoint.x)*(1.-smoothstep(.4,.54,surfacePoint.x));
    `,
      { ...profile, pulse }
    )
    const ray = new T.Mesh(geometry, material)
    ray.scale.setScalar(i ? 0.81 : 1.07)
    ray.name = 'Spotted eagle ray'
    tank.add(ray)
    const path = passage(i ? 16 : 13, i ? -22 : -16, i ? 3.96 : -2.28, i ? 0.23 : 0.71)
    return { ray, path, pulse, forward: new T.Vector3(), previous: new T.Vector3(), lift: 0 }
  })
  return (t, dt, shark) => {
    pod.forEach((r, i) => {
      const { ray, path, forward, previous, pulse } = r
      const cruise = i ? 1.19 : 1.07
      path((t + 0.42 * sin(0.64 * t)) * cruise + (i ? 13 : -4), ray.position, forward)
      const p = ray.position
      const distance = shark ? Math.hypot(p.x - shark.x, p.z - shark.z) : Infinity
      const alarm = shark
        ? (1 - T.MathUtils.smoothstep(distance, 1, 7)) *
          (1 - T.MathUtils.smoothstep(Math.abs(p.y - shark.y), 1, 4))
        : 0
      const direction = i ? 1 : -1
      const lift = direction * alarm * 2.04
      r.lift += (lift - r.lift) * (dt ? 1 - exp(-dt * (alarm ? 2.1 : 0.9)) : 1)
      p.y += r.lift
      if (dt) forward.subVectors(p, previous)
      previous.copy(p)
      const yaw = Math.atan2(-forward.z, forward.x),
        pitch = Math.atan2(forward.y, Math.hypot(forward.x, forward.z))
      const turn = yaw - ray.rotation.y
      const bank = T.MathUtils.clamp(-sin(turn) * 1.43, -0.41, 0.41)
      const blend = dt ? 1 - exp(-dt * 3.8) : 1
      ray.rotation.set(
        dt ? ray.rotation.x + (bank - ray.rotation.x) * blend : 0,
        dt ? ray.rotation.y + Math.atan2(sin(turn), cos(turn)) * blend : yaw,
        dt ? ray.rotation.z + (pitch - ray.rotation.z) * blend : pitch,
        'YZX'
      )
      pulse.value = t * (i ? 2.51 : 2.1) + 0.66 * sin(0.64 * t) + i * 4
    })
  }
}
