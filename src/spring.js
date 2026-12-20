import * as T from 'three'
import { ground, pondRadius, smooth } from './simulation.js'

// The bank and bottom share the actual walking surface. A single lit water
// material for the six basins lets shadows, fog and sunlight follow the sky.
const clock = { value: 0 }
const disc = new T.CircleGeometry(1, 64).rotateX(-Math.PI / 2)
const water = new T.MeshStandardMaterial({
  roughness: 0.21,
  transparent: true,
  opacity: 0.85,
  depthWrite: false,
})
water.onBeforeCompile = (shader) => {
  shader.uniforms.seconds = clock
  shader.vertexShader =
    'varying vec2 pool;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npool=position.xz;')
  shader.fragmentShader =
    'uniform float seconds; varying vec2 pool;\n' +
    shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `
    #include <normal_fragment_maps>
    vec2 p=pool*vec2(4.9,3.95);
    float t=seconds;
    float ripple=sin(16.*p.y-1.94*t+sin(p.x*7.+t))+.61*cos(9.*p.x+13.*p.y+1.66*t);
    float wind=sin(p.x*6.5+3.7*p.y-.9*t+cos(5.4*p.y+.83*t));
    float ring=distance(p,vec2(.6,-.36));
    float wave=mod(t*.54,2.6);
    float pulse=cos((ring-wave)*36.)*exp(-11.*abs(ring-wave))*(1.-smoothstep(1.,2.6,wave));
    normal=normalize(normal+mat3(viewMatrix)*vec3(.044*wind+.015*ripple,0.,.05*ripple+.15*pulse));
    float rim=smoothstep(.51,.91,length(pool)+.024*wind);
    float reflection=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
    diffuseColor.rgb=mix(vec3(.014,.128,.123),vec3(.106,.255,.187),rim);
    diffuseColor.rgb+=reflection*vec3(.27,.41,.54)+.02*wind+.025*ripple+.025*pulse;
    diffuseColor.a=.93-.18*rim;
  `
    )
}

export function spring(parent, h, data, batch, rng) {
  const pool = new T.Mesh(disc, water)
  pool.receiveShadow = true
  pool.scale.set(4.75, 1, 3.92)
  pool.position.set(-10, 0.03, -10)
  pool.onBeforeRender = () => {
    clock.value = parent.userData.poolTime || 0
  }
  parent.add(pool)
  const rand = rng(h.id.charCodeAt(0) * 777)
  const { add, finish } = batch(parent, data)
  for (let i = 0; i < 230; i++) {
    const a = rand(0, Math.PI * 2),
      r = rand(0.87, 1.26)
    const x = -10 + 3.95 * Math.cos(a) * r,
      z = -10 + 3.15 * Math.sin(a) * r
    const radius = pondRadius(x, z)
    const y = ground(h, x, z)
    const spin = rand(0, 6.28)
    if (i % 3 === 1 && x < -7.3 && radius > 1) {
      const size = rand(0.7, 1.66)
      add('blades', x, y - 0.06, z, size, size * 1.37, size, spin, 0x829144)
    } else if (radius < 0.93 && x < -10 && z < -9 && h.id !== 'camel' && i % 2 === 0) {
      const size = rand(0.11, 0.29)
      add('lily', x, 0.041 + 0.012 * rand(), z, size, size, size * 0.88, spin, 0x719636)
    } else if (radius > 0.96) {
      const size = rand(0.11, 0.52) * (1 - 0.7 * smooth((x + 9) / 2))
      add('pebble', x, y - 0.027, z, size, size * rand(0.44, 0.89), size * 0.84, spin, 0xa7977b)
    }
  }
  finish()
}
