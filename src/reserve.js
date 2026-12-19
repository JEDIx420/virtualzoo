import * as T from 'three'
import { smooth, habitats, extent, nearest } from './simulation.js'
import { plant } from './botany.js'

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
        noiseMap: { value: tex },
        immersion: { value: 0 },
        haze: { value: new T.Color() },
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
      uniform float clock;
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
        vec3 sun=normalize(vec3(17.,25.,4.));
        float height=max(ray.y,0.);
        float l=max(0.,dot(sun,ray));
        vec3 c=mix(vec3(1.24,1.52,1.69),vec3(.027,.186,.47),pow(height,.34));
        vec2 uv=ray.xz*.023/(height+.054)+clock*vec2(.00016,.000057);
        float m=weather(uv);
        float cloud=smoothstep(.455,.716,m)*smoothstep(.02,.18,height);
        vec3 white=mix(vec3(.63,.78,.98),vec3(3.76,3.8,3.35),smoothstep(.44,.71,m));
        c=mix(c,white,cloud*.92);
        c+=vec3(1.,.87,.59)*(.31*pow(l,6.)+2.1*pow(l,36.)+7.*pow(l,620.)+18.*smoothstep(.99993,.99999,l));
        gl_FragColor=vec4(mix(c,haze,immersion),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  )
  sky.frustumCulled = false
  sky.renderOrder = 90
  return sky
}
function terrain(x, z, west, east) {
  const side = max(0, west - x, x - east)
  const edge = max(z - 8, -z - 44, side)
  const g = sin(0.157 * x + 0.08 * z) + 0.61 * cos(0.28 * z - 0.16 * x) + 0.18 * sin(0.81 * x + 0.51 * z)
  const ridge =
    sin(x * 0.073 + z * 0.019) + 0.51 * sin(0.16 * z - 0.07 * x) + 0.29 * cos(0.226 * x + 0.067 * z)
  return (
    -0.61 +
    0.74 * smooth(edge * 0.35) +
    smooth(edge / 22) * (2.5 + g * 1.12) +
    smooth((edge - 11) / 38) * (8 + 5.36 * ridge) +
    smooth((edge - 37) / 43) * (5 + 3.7 * g)
  )
}
function slopes(textures, west, east) {
  const width = east - west + 240
  // The outdoor terrain remains visible while approaching an aquarium.
  // Cut it below the seabed, allowing one grid cell for interpolation.
  const tanks = habitats.filter((h) => h.ocean).map((h) => ({ x: h.x, half: extent(h).width / 2 + 3.25 }))
  const g = new T.PlaneGeometry(width, 240, Math.ceil(width / 3.25), 82)
    .rotateX(-PI / 2)
    .translate((west + east) / 2, 0, -12)
  const pos = g.attributes.position,
    colors = [],
    shade = new T.Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = z < 3 && tanks.some((t) => abs(x - t.x) < t.half) ? -14 : terrain(x, z, west, east)
    pos.setY(i, y)
    const u = sin(x * 0.31 + z * 0.22) + 0.38 * cos(z * 0.71 - x * 0.14)
    shade.set(y > 14 ? 0x596846 : y < 6 ? 0x597239 : 0x4c7041).multiplyScalar(0.91 + 0.22 * u)
    colors.push(shade.r, shade.g, shade.b)
    g.attributes.uv.setXY(i, x * 0.111, z * 0.111)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return new T.Mesh(g, new T.MeshLambertMaterial({ map: textures.grass_ground_Diffuse, vertexColors: true }))
}
// Plant both sides of the outdoor gallery in actual world coordinates.
// Independent batches along the trail keep distant patches out of the draw.
function thicket(x0, z0, data, batch, random, west, east) {
  const patch = new T.Group()
  const { add, finish } = batch(patch, data)
  const near = z0 > 0
  const pick = (colors) => colors[Math.floor(random(0, colors.length))]
  const bright = [0xe9deb2, 0x7ca78a, 0x8ac6b6, 0xb9d7c2, 0x9aaf83]
  const deep = [0x788a62, 0x679879, 0x738e6e, 0xb2c395, 0xbbcc99]
  const grow = (kind, x, y, z, r, h, c, spread = 1) =>
    plant(add, kind, x, y, z, r * spread, h * r, r, random(0, tau), c)
  // Tall canopy is set back from the pergola. The rows overlap in
  // projection but remain at distinct distances as the visitor walks.
  for (let j = 0; j < 19; j++) {
    const x = x0 + random(-16, 16)
    const z = z0 + (near ? 1 : -1) * random(1, 23)
    const r = random(1.74, 3.93)
    const h = habitats[nearest(x)]
    if (!near && h.ocean) continue
    const dry = h.id === 'lion' || h.id === 'elephant'
    const kind = !near && dry && j % 2 ? 'acacia' : j % 5 === 0 ? 'tree' : 'scrub'
    grow(
      kind,
      x,
      terrain(x, z, west, east) - 0.75,
      z,
      r,
      random(0.74, 1.42),
      kind === 'acacia' ? 0xc7a964 : pick(deep)
    )
  }
  if (near) {
    for (let j = 0; j < 11; j++) {
      const x = x0 + random(-15, 15),
        z = random(11.6, 16.4)
      const kind = j % 3 ? 'palm' : 'tree'
      grow(kind, x, terrain(x, z, west, east) - 0.17, z, random(1.19, 2.33), random(0.92, 1.61), pick(bright))
    }
    for (let j = 0; j < 18; j++) {
      const x = x0 + random(-16, 16),
        z = random(11.1, 14.5)
      grow(
        'scrub',
        x,
        terrain(x, z, west, east) - 0.39,
        z,
        random(0.91, 1.64),
        random(0.53, 1.03),
        pick(deep)
      )
    }
    for (let j = 0; j < 34; j++) {
      const x = x0 + random(-16, 16),
        z = random(8.71, 12.21)
      const r = random(0.63, 1.61)
      grow('ginger', x, 0.19, z, r, random(0.81, 1.31), pick(bright))
    }
    for (let j = 0; j < 53; j++) {
      const x = x0 + random(-16, 16),
        z = random(7.42, 9.61)
      const s = random(1.11, 2.29)
      if (j % 3 === 0) add('young', x, 0.21, z, s, s * random(1.19, 2.17), s, random(0, tau), 0xc0ed9b)
      else add('bush', x, 0.21, z, s * 0.73, s * random(0.75, 1.14), s * 0.73, random(0, tau), pick(deep))
    }
    for (let j = 0; j < 22; j++) {
      const x = x0 + random(-16, 16),
        z = random(7.5, 8.72)
      if (j % 2) grow('ginger', x, 0.21, z, random(0.42, 0.88), random(0.94, 1.33), pick(deep))
      else add('fern', x, 0.25, z, 1.83, random(2.22, 3.54), 1.72, random(0, tau), 0xeaf1ba)
    }
  }
  if (near) {
    for (let j = 0; j < 7; j++) {
      const x = x0 - 14 + j * 4.48 + random(-0.9, 0.9),
        z = random(7.08, 8.08)
      const tint = j % 2 ? 0xffe4b8 : 0xffcea3
      for (let k = 0; k < 3; k++) {
        const phase = (tau * k) / 3 + random(-0.46, 0.46)
        const r = random(0.76, 1.25)
        add(
          'bloom',
          x + 0.23 * cos(phase),
          0.23,
          z + 0.25 * sin(phase),
          r,
          r,
          r,
          phase,
          tint,
          random(-0.16, 0.16)
        )
      }
    }
  }
  for (const side of [-1, 1]) {
    if (side < 0 ? habitats[0].ocean : habitats.at(-1).ocean) continue
    const edge = side < 0 ? west : east
    if (!near || x0 !== Math.round((edge + side * 8) / 32) * 32) continue
    for (let j = 0; j < 60; j++) {
      const x = edge + side * random(3, 29),
        z = random(-60, 10)
      grow(
        j % 2 ? 'tree' : 'scrub',
        x,
        terrain(x, z, west, east) - 0.56,
        z,
        random(1.32, 3.76),
        random(0.95, 1.64),
        pick(deep)
      )
    }
  }
  finish()
  patch.traverse((m) => {
    if (!near || m.geometry === data.geo.scrub || m.geometry === data.geo.scrubBark) m.castShadow = false
  })
  return patch
}

export function reserve(scene, data, batch, random) {
  const outdoor = habitats.filter((h) => !h.ocean)
  if (!outdoor.length) return () => {}
  const west = outdoor[0].x - extent(outdoor[0]).width / 2
  const east = outdoor.at(-1).x + extent(outdoor.at(-1)).width / 2
  const landscape = new T.Group()
  const sky = atmosphere(random(218))
  landscape.add(sky, slopes(data.textures, west, east))
  const groves = []
  for (let x = Math.floor((west - 64) / 32) * 32; x < east + 75; x += 32) {
    // Shore galleries are enclosed. Only plant the outdoor portions.
    if (!outdoor.some((h) => abs(h.x - x) < 75 + extent(h).width / 2)) continue
    for (const z of [14, -46]) {
      const patch = thicket(x, z, data, batch, random(20130 + x - z), west, east)
      landscape.add(patch)
      groves.push({ x, patch })
    }
  }
  scene.add(landscape)
  return (x, time, immersion) => {
    landscape.visible = immersion < 1
    if (!landscape.visible) return
    sky.material.uniforms.clock.value = time
    sky.material.uniforms.immersion.value = immersion
    sky.material.uniforms.haze.value.copy(scene.fog.color)
    for (const { x: cx, patch } of groves) patch.visible = abs(x - cx) < 75
  }
}
