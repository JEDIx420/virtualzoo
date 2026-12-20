import * as T from 'three'
import { boardwalk, placard } from './boardwalk.js'
import { climate } from './climate.js'
import { smooth, extent, ground } from './simulation.js'
import { plant, wetlandPlants } from './botany.js'

const { cos, sin, abs, PI, max } = Math
const tau = 2 * PI

// Keep the light probe small. Its colour is sampled only for indirect light
// on materials. The sky, clouds, ridges and treeline all have independent depth.
export function daylight() {
  const W = 128,
    H = 64,
    data = new Uint8Array(W * H * 4)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const a = sin(PI * (y / H - 0.5))
      const crown = 0.19 * sin(x * 0.54) + 0.11 * cos(x * 1.41)
      const f = smooth((a - crown) * 3.8)
      data[i] = 82 + f * (170 - 92 * a)
      data[i + 1] = 87 + f * (166 - 57 * a)
      data[i + 2] = 64 + f * 184
      data[i + 3] = 255
    }
  const env = new T.DataTexture(data, W, H)
  env.mapping = T.EquirectangularReflectionMapping
  env.magFilter = env.minFilter = T.LinearFilter
  env.colorSpace = T.SRGBColorSpace
  env.needsUpdate = true
  return env
}
function atmosphere(random) {
  const n = 128
  const tex = new T.DataTexture(
    Uint8Array.from({ length: n * n }, () => random(0, 256)),
    n,
    n,
    T.RedFormat
  )
  tex.magFilter = tex.minFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.needsUpdate = true
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        clock: { value: 0 },
        weatherState: { value: new T.Vector4() },
        noiseMap: { value: tex },
        immersion: { value: 0 },
        haze: { value: new T.Color() },
        mist: { value: 0 },
      },
      vertexShader: `
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
      fragmentShader: `
      varying vec3 direction;
      uniform sampler2D noiseMap;
      uniform float clock, mist; uniform vec4 weatherState;
      uniform float immersion;
      uniform vec3 haze;
      float weather(vec2 uv){
        float cloud=0.;
        float amp=.51;
        for(int i=0;i<6;i++){
          cloud+=amp*texture2D(noiseMap,uv).r;
          uv=mat2(1.63,-1.23,1.23,1.63)*uv+vec2(.144,.281);
          amp*=.51;
        }
        return cloud;
      }
      void main(){
        vec3 ray=normalize(direction);
        vec3 sun=normalize(vec3(26.*weatherState.w,6.+19.*weatherState.x,4.));
        float height=max(ray.y,0.);
        float l=max(0.,dot(sun,ray));
        vec3 c=mix(vec3(1.24,1.52,1.69),vec3(.027,.186,.47),pow(height,.34));
        vec2 uv=ray.xz*.023/(height+.054)+clock*vec2(.00016,.000057);
        float m=weather(uv);
        float cloud=smoothstep(.455,.716,m)*smoothstep(.02,.18,height);
        vec3 white=mix(vec3(.63,.78,.98),vec3(3.76,3.8,3.35),smoothstep(.44,.71,m));
        c=mix(c,white,cloud*.92);
        c+=vec3(1.,.87,.59)*(.31*pow(l,6.)+2.1*pow(l,36.)+7.*pow(l,620.)+18.*smoothstep(.99993,.99999,l));
        c=mix(c,vec3(.38,.48,.55)*(.54+m),weatherState.y*.89);
        c*=mix(vec3(.017,.035,.1),vec3(1.),weatherState.x);
        c+=weatherState.z*vec3(1.5,.43,.12)*pow(1.-height,3.)*(.3+l);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        // Fog is applied after tone mapping on the trees. Apply the same
        // horizon colour here, carrying the mist higher above the canopy.
        float clearAir=smoothstep(0.,.25+.69*mist,height)*(1.-.33*mist);
        gl_FragColor.rgb=mix(haze,gl_FragColor.rgb,clearAir*(1.-immersion));
        #include <colorspace_fragment>
      }`,
    })
  )
  sky.frustumCulled = false
  sky.renderOrder = 90
  return sky
}
// Root the plants in the same sculpted basin used by the reflection shader.
function backwater(h, add, rnd) {
  for (const [x0, z0] of [
    [-4, -11.7],
    [4.6, -12.5],
    [1.6, -15.45],
  ]) {
    for (let i = 0; i < 24; i++) {
      const a = i * 2.4
      const x = x0 + cos(a) * Math.sqrt(i) * 0.32,
        z = z0 + sin(a) * Math.sqrt(i) * 0.23
      if (ground(h, x, z) > -0.14) continue
      const r = rnd(0.115, 0.21)
      add('lily', x, -0.021 + rnd(0, 0.007), z, r, r, r * 0.9, a, rnd() > 0.57 ? 0x81944b : 0x538143)
      if (i % 10 === 3) add('lotus', x, -0.01, z, r * 0.52, r * 0.55, r * 0.52, a, 0xffd9bc)
    }
  }
  for (let i = 0; i < 210; i++) {
    const a = i * 2.4
    const x = 7.57 * cos(a) - 0.66 + rnd(-0.76, 0.76),
      z = -13.93 + sin(a) * 4.72 + rnd(-0.38, 0.38)
    const y = ground(h, x, z)
    if (y < -0.41 || z > -9.38) continue
    const r = rnd(0.26, 0.86)
    if (i % 3 === 0) add('stone', x, y - 0.054, z, r, r * rnd(0.18, 0.54), r * 0.72, a, 0x889086)
    else add('blades', x, y - 0.05, z, r, r * (z > -12 ? 0.43 : 1.68), r, a, 0x9caa59)
  }
}
export function specialGarden(parent, h, i, data, batch, random) {
  const { add, finish } = batch(parent, data)
  if (h.aviary) {
    placard(parent, add, h, i)
    for (const x of [-2.42, 2.42]) add('timber', x, 2.32, 0.2, 0.31, 4.64, 0.34)
    add('oak', 0, 4.55, 0.2, 5.54, 0.48, 0.5)
    finish()
    return
  }
  const rnd = random(382 + i * 27)
  const dry = h.id === 'rockpython'
  const river = h.id === 'anaconda',
    bamboo = h.id === 'cobra'
  if (river) {
    wetlandPlants(data, h.id, random(812))
    backwater(h, add, random(982))
  }
  // Low cover along the glass, full-height understory at the sides. Keep
  // the central movement and strike area clear, including at either turn.
  const stone = dry ? 0xf1c493 : river ? 0x7d9382 : 0x938977
  const leaf = dry ? 0xd4ac56 : bamboo ? 0x9dbe53 : 0x84b763
  for (let side of [-1, 1]) {
    const z = side > 0 ? -8.1 : -5.45
    for (let i = 0; i < 5; i++) {
      const x = side * rnd(5.94, 7.65)
      const scale = rnd(0.86, 1.55)
      if (dry) add('cliff', x, -0.17, z - i * 1.54, scale, rnd(0.62, 2.7), scale, i, stone)
      else
        plant(
          add,
          river ? 'mangrove' : bamboo ? 'bamboo' : i % 2 ? 'palm' : 'tree',
          x,
          -0.09,
          z - i * 1.4,
          1.25,
          scale * (bamboo ? 1.57 : 2),
          1.29,
          i,
          leaf
        )
    }
    add('log', side * 5.25, 0.045, z, 1.28, 1.35, 1.26, 1.41 * side, 0xb29d83, 0.13)
    for (let n = 0; n < 22; n++) {
      const x = side * rnd(4.94, 6.47),
        bz = rnd(-10, -2.12)
      const r = rnd(0.64, 1.33)
      if (n % 4 === 0) add('stone', x, -0.06, bz, 0.62 * r, 0.8 * r, r, n, stone)
      else if (dry) add('tuft', x, 0, bz, r, r, r, n, leaf)
      else plant(add, n % 3 ? 'ginger' : 'bush', x, 0, bz, r, 0.96 * r, r, n, leaf)
    }
    for (let n = 0; n < 39; n++) {
      const x = side * rnd(1.04, 6.14),
        bz = rnd(-1.91, -0.62)
      const r = (0.23 + abs(x) * 0.075) * rnd(0.42, 1.1)
      if (n % 4 === 0) add('stone', x, -0.026, bz, r * 0.5, r * 0.34, r * 0.36, n, stone)
      else add(n % 3 ? 'blades' : 'fern', x, 0, bz, r * 1.9, r * 0.67, r * 1.65, n, leaf)
    }
  }
  if (!river) {
    add('log', dry ? 1.64 : -1.83, 0.016, -10.62, 1.79, 2.8, 1.53, dry ? -0.17 : 0.21, 0xe4d5bb, 0.015)
    for (let j = 0; j < 18; j++) {
      const x = rnd(-6.62, 6.62),
        z = rnd(-12.76, -10.85)
      const scale = rnd(0.6, 1.42)
      if (dry || j % 4 === 0)
        add('boulder', x, -0.25, z, scale, scale * (dry ? 1.72 : 0.92), 0.74 * scale, j, stone)
      else plant(add, bamboo ? 'bamboo' : 'ginger', x, 0, z, scale, scale * rnd(0.83, 1.5), scale, j, leaf)
    }
  }
  // Small pebbles and leaf litter break up the smooth floor between plants.
  for (let n = 0; n < 127; n++) {
    const x = rnd(-5.8, 5.8),
      z = rnd(-10.12, -1.38),
      r = rnd(0.022, 0.139)
    if (abs(x) < 4.29 && z < -2.03 && z > -9.3 && r > 0.068) continue
    add('stone', x, 0.004, z, r, r * (dry ? 0.28 : 0.114), r * rnd(0.33, 0.81), n, n % 3 ? stone : leaf)
  }
  for (let n = 0; n < 350; n++) {
    const x = rnd(-21, 21),
      z = rnd(-40, -2)
    if (abs(x) < 9 && z > (river ? -17 : -13)) continue
    const size = rnd(0.67, 1.75)
    if (n % 9 === 0)
      plant(add, dry ? 'acacia' : 'tree', x, 0, z, size, size * 1.4, size, rnd(0, tau), 0xafd69c)
    else if (n % 5 === 0)
      add('cliff', x, -0.3, z, size * 1.83, size * rnd(0.67, 2), size, n, dry ? 0xffbc85 : 0xa1b6a3)
    else plant(add, 'ginger', x, -0.084, z, size, size * 1.5, size, n, dry ? 0xd2b772 : 0xb4d58f)
  }
  for (let n = 0; n < 530; n++) {
    const x = rnd(-11, 11),
      z = rnd(-16, -1.3),
      r = rnd(0.45, 1.8)
    if ((abs(x) < 4.6 && z > -9.47) || (river && z < -9.1 && abs(x) < 7.4)) continue
    add(n % 7 ? 'blades' : 'fern', x, -0.022, z, r, r * 0.93, r, n, dry ? 0xcda347 : 0x92ba68)
  }
  for (const side of [-1, 1]) {
    add('log', side * 6.7, 0, -9, 1.58, 1.6, 1.8, side * 0.5)
    for (let j = 0; j < 7; j++)
      add('stone', side * rnd(5, 8), -0.16, rnd(-8, -2), 1.42, rnd(0.39, 1.25), 1.13, j)
  }
  finish()
}
function showers(parent, random) {
  const p = []
  for (let k = 0; k < 2450; k++) {
    const x = random(-13, 13),
      y = random(0, 16),
      z = random(-13, 13)
    p.push(x, y, z, x - 0.023, y + 0.27, z)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const drops = new T.LineSegments(
    g,
    new T.LineBasicMaterial({ transparent: true, depthWrite: false, color: 0xddeefe })
  )
  drops.material.onBeforeCompile = (shader) => {
    shader.uniforms.time = clock
    shader.vertexShader =
      'uniform float time;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   vec3 transformed=position;
   transformed.y=mod(position.y-10.*time,16.)-5.;
   transformed.x-=transformed.y*.075;
   `
      )
  }
  const clock = { value: 0 }
  drops.frustumCulled = false
  parent.add(drops)
  return (time, camera, outdoor) => {
    drops.visible = !!camera && outdoor && climate.rain > 0.03
    if (!drops.visible) return
    drops.material.opacity = climate.rain * 0.29
    clock.value = time
    drops.position.copy(camera.position)
  }
}
export function reserve(scene, campus, data, batch, random, layout) {
  const landscape = new T.Group(),
    sky = atmosphere(random(218))
  campus.add(landscape)
  landscape.add(sky)
  const rain = showers(scene, random(39))
  boardwalk(landscape, data, batch, layout, random(241))
  const { left, top, width, height } = layout.frame
  const inside = (x, z, margin = 0) =>
    layout.stops.some((s) => {
      const e = extent(s.h)
      return abs(x - s.x) < e.width / 2 + margin && z > s.z - e.depth - margin && z < s.z + margin
    })
  const terrain = new T.PlaneGeometry(
    width + 192,
    height + 192,
    Math.ceil(width * 0.52) + 96,
    Math.ceil(height * 0.52) + 96
  ).rotateX(-PI / 2)
  terrain.translate(left + width / 2, 0, top + height / 2)
  const p = terrain.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      hill = max(0, left - x, x - left - width, top - z, z - top - height)
    p.setY(
      i,
      inside(x, z, 1)
        ? -14
        : 0.21 + 0.026 * sin(x) * cos(z) + hill * (0.37 + 0.135 * sin(x * 0.13 + z * 0.09))
    )
    terrain.attributes.uv.setXY(i, x / 4.3, z / 4.3)
  }
  terrain.computeVertexNormals()
  const ground = new T.Mesh(
    terrain,
    new T.MeshStandardMaterial({ map: data.textures.grass_ground_Diffuse, color: 0x99b676 })
  )
  ground.receiveShadow = true
  landscape.add(ground)
  const tiles = []
  const rand = random(337)
  for (let x0 = left - 24; x0 < left + width + 48; x0 += 42)
    for (let z0 = top - 24; z0 < top + height + 48; z0 += 42) {
      const group = new T.Group()
      const { add, finish } = batch(group, data)
      for (let n = 0; n < 180; n++) {
        const x = x0 + rand(-21, 21),
          z = z0 + rand(-21, 21)
        if (
          inside(x, z, 1) ||
          layout.stops.some((s) => abs(s.x - x) < (s.h.ocean ? 37 : 13) && abs(z - s.z - 3.2) < 3.7)
        )
          continue
        const d = layout.project(x, z).distance
        if (d < 3.18 || layout.junctions.some(([a, b]) => Math.hypot(a - x, b - z) < 6.2)) continue
        const tall = n % 6 === 0 && d > 5.2
        const r = tall ? rand(1.48, 2.73) : rand(0.55, 1.46)
        const spin = rand(0, tau)
        // Leave room for the whole canopy along the aquarium's back wall.
        // Keep the same random sequence for the rest of the park.
        if (
          tall &&
          layout.stops.some(
            (s) => s.h.ocean && abs(x - s.x) < 36 + 2.5 * r && abs(z - s.z - 3.2) < 4 + 2.5 * r
          )
        )
          continue
        if (tall)
          plant(add, n % 18 ? 'tree' : 'palm', x, 0.03, z, r, r * 1.37, r, spin, n % 4 ? 0xb3cd87 : 0xa9c6a0)
        else if (n % 7 === 0 && d > 5.1)
          plant(add, 'scrub', x, 0.02, z, r * 1.79, r * 1.54, r * 1.77, spin, 0x9abb85)
        else if (d < 10 && n % 3 === 1) {
          plant(add, 'ginger', x, 0.16, z, r, r * 1.38, r, spin, 0xbadf93)
          add('bloom', x, 0.21, z, r, r * 1.52, r, spin, 0xffca88)
        } else if (d < 22) add('bush', x, 0.17, z, r, r * 0.87, r, spin, n % 2 ? 0x8bad5c : 0xacbd6a)
      }
      finish()
      tiles.push({ group, x0, z0 })
      landscape.add(group)
    }
  return (x, z, time, immersion, camera) => {
    landscape.visible = immersion < 1
    rain(time, camera, immersion < 0.1)
    if (!landscape.visible) return
    const u = sky.material.uniforms
    u.clock.value = time
    u.weatherState.value.set(
      climate.day,
      climate.cloud,
      climate.warm * climate.day * (1 - 0.9 * climate.cloud),
      climate.east
    )
    u.immersion.value = immersion
    u.haze.value.copy(scene.fog.color)
    u.mist.value = climate.fog
    for (const { group, x0, z0 } of tiles) group.visible = Math.hypot(x - x0, z - z0) < 82
  }
}
