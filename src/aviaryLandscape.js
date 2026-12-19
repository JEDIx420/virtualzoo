import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { plant } from './botany.js'
import { flocks } from './flight.js'
import { roosts, aviaryViews } from './aviaryLayout.js'

const { sin, cos, PI, abs, hypot } = Math
const tau = 2 * PI
const point = (x, y, z) => new T.Vector3(x, y, z)
const { clamp } = T.MathUtils
function distanceToWalk(x, z) {
  let d = 1e3
  for (let i = 1; i < 4; i++) {
    const [x0, , z0] = aviaryViews[i - 1].eye,
      [x1, , z1] = aviaryViews[i].eye
    const dx = x1 - x0,
      dz = z1 - z0
    const u = clamp(((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz), 0, 1)
    d = Math.min(d, hypot(x - x0 - dx * u, z - z0 - dz * u))
  }
  return d
}

function join(parent, pieces, material, shadows = true) {
  const group = new T.Mesh(mergeGeometries(pieces), material)
  group.castShadow = shadows
  group.receiveShadow = true
  parent.add(group)
  return group
}

function branch(target, control, base, tip, grip = null) {
  const curve = new T.CatmullRomCurve3(control.map((p) => point(...p)))
  const n = control.length * 3,
    sides = 8
  const bark = new T.TubeGeometry(curve, n, 1, sides, false)
  const { position, uv } = bark.attributes
  const tint = []
  const p = point(0, 0, 0)
  for (let j = 0; j <= n; j++) {
    const t = j / n,
      axis = curve.getPointAt(t)
    for (let k = 0; k <= sides; k++) {
      const i = j * (sides + 1) + k,
        a = (tau * k) / sides
      const radius = (base + (tip - base) * t) * (1 + 0.071 * sin(t * 15 + a * 3) + 0.043 * cos(5 * a))
      p.fromBufferAttribute(position, i).sub(axis).multiplyScalar(radius).add(axis)
      const light = 1 + (0.13 * (p.y - axis.y)) / radius
      const shade = grip ? 1 - 0.74 * Math.exp(-p.distanceToSquared(grip) / (radius * radius * 2.8)) : 1
      const c = light * shade
      tint.push(c, c, c)
      position.setXYZ(i, p.x, p.y, p.z)
      uv.setXY(i, k / sides, t * curve.getLength() * 0.83)
    }
  }
  // Close the cut ends using the outer ring of each cross-section.
  const index = Array.from(bark.index.array)
  const end = n * (sides + 1)
  for (let k = 1; k < sides - 1; k++) index.push(0, k + 1, k, end, end + k, end + k + 1)
  bark.setIndex(index)
  bark.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  bark.computeVertexNormals()
  target.push(bark)
}

function aviaryNet(parent, metal) {
  // A thin, anti-aliased diamond wire mesh under steel barrel-vault ribs.
  const fabric = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 grid;
     void main(){grid=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 grid;
   void main(){
     vec2 coord=vec2(grid.x+grid.y,grid.y-grid.x)*5.;
     vec2 aa=max(fwidth(coord),vec2(.001));
     vec2 d=abs(fract(coord+.5)-.5);
     float x=min(d.x/aa.x,d.y/aa.y);
     float fade=1.-smoothstep(.19,.65,max(aa.x,aa.y));
     gl_FragColor=vec4(.053,.086,.078,.31*fade*(1.-smoothstep(.075,.82,x)));
     #include <colorspace_fragment>
   }`,
  })
  const ribs = [],
    net = []
  function panel(w, h, fn) {
    const g = new T.PlaneGeometry(1, 1, Math.ceil(w / 1.5), Math.ceil(h / 1.5))
    const { position: p, uv } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i) * w,
        v = uv.getY(i) * h
      p.setXYZ(i, ...fn(u, v))
      uv.setXY(i, u, v)
    }
    net.push(g)
  }
  const rise = (x) => 18.5 - 5.5 * (x / 23) ** 2
  for (let i = 0; i <= 6; i++) {
    const z = -0.5 - 7.1 * i
    for (const sign of [-1, 1]) {
      ribs.push(new T.CylinderGeometry(0.089, 0.155, 13, 9).translate(sign * 23, 6.5, z))
    }
    const arc = Array.from({ length: 23 }, (_, j) => {
      const x = (46 * j) / 22 - 23
      return point(x, rise(x), z)
    })
    ribs.push(new T.TubeGeometry(new T.CatmullRomCurve3(arc), 35, 0.091, 8))
  }
  for (const sign of [-1, 1]) {
    panel(42.6, 13, (u, v) => [sign * 23, v, -0.5 - u])
    panel(20.2, 13, (u, v) => [sign * (2.8 + u), v, -0.5])
    ribs.push(new T.CylinderGeometry(0.073, 0.074, 13, 8).translate(sign * 2.8, 6.5, -0.5))
  }
  panel(5.6, 8.8, (u, v) => [u - 2.8, v + 4.2, -0.5])
  ribs.push(new T.CylinderGeometry(0.069, 0.069, 5.6, 8).rotateZ(PI / 2).translate(0, 4.2, -0.5))
  panel(46, 13, (u, v) => [u - 23, v, -43.1])
  for (const z of [-43.1, -0.5]) {
    panel(46, 5.5, (u, v) => [u - 23, 13 + ((rise(u - 23) - 13) * v) / 5.5, z])
  }
  for (let k = 0; k < 9; k++) {
    const x = -23 + k * 5.75
    ribs.push(new T.CylinderGeometry(0.033, 0.033, 42.6, 6).rotateX(PI / 2).translate(x, rise(x), -21.8))
  }
  panel(46, 42.6, (u, v) => [u - 23, rise(u - 23), -0.5 - v])
  join(parent, ribs, metal, false)
  join(parent, net, fabric, false)
}

export function aviaryLandscape(parent, h, data, batch) {
  const big = h.id === 'vultures'
  const { add, finish } = batch(parent, data)
  let seed = big ? 1632 : 4532
  const random = (low = 0, high = 1) =>
    low + (high - low) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const roost = roosts(big)
  const timber = []
  const bark = new T.MeshStandardMaterial({
    map: data.textures.dead_tree_trunk_diff_1k,
    color: big ? 0xf6efe0 : 0xc1b39f,
    roughness: 0.96,
    vertexColors: true,
  })
  for (const [id, x, y, z, yaw] of roost) {
    const size = flocks[id][8]
    const r = 0.052 * size
    const level = y - r
    const bx = sin(yaw),
      bz = -cos(yaw)
    const run = 0.74 * size
    const end = run * 0.73
    const contact = [x - bx * end, level - 0.018, z - bz * end]
    const baseX = x - bx * end - 0.15,
      baseZ = z - bz * end - 0.15
    const bend = 0.22 * cos(x * 7.1 + z),
      fork = [contact[0] + bend, level * 0.74, contact[2]]
    branch(
      timber,
      [[baseX, -0.11, baseZ], [baseX - bend * 0.8, level * 0.43, baseZ + 0.12], fork, contact],
      r * 2.8,
      r * 0.97
    )
    branch(
      timber,
      [
        [x - bx * run, level - 0.089, z - bz * run],
        contact,
        [x - bx * 0.15, level, z - bz * 0.15],
        [x, level, z],
        [x + bx * 0.17, level, z + bz * 0.17],
        [x + bx * run, level + 0.087, z + bz * run],
      ],
      r * 1.45,
      r * 0.54,
      point(x, y, z)
    )
    const twig = [fork[0] + bend * 1.55, level * 0.85, fork[2] - 0.21]
    branch(
      timber,
      [fork, twig, [twig[0] + bend * 0.85, level + 0.16 * cos(z), twig[2] - 0.24]],
      r * 0.86,
      r * 0.09
    )
    if (bend > 0.04)
      branch(
        timber,
        [
          twig,
          [twig[0] - 0.16, twig[1] + 0.11, twig[2] - 0.09],
          [twig[0] - 0.29, twig[1] + 0.12, twig[2] - 0.14],
        ],
        r * 0.54,
        r * 0.03
      )
    add('boulder', baseX, -0.17, baseZ, 1.25 * size, 0.74 * size, 1.1 * size, yaw, 0xd5c3a1)
    if (!big)
      for (let j = 0; j < 3; j++) {
        const a = j * 2.1
        add('fern', baseX + 0.26 * cos(a), 0.02, baseZ + 0.26 * sin(a), 0.86, 1.1, 0.86, a, 0xc8da8e)
      }
  }
  const leaves = big ? [0xd1bc84, 0xd7c67d, 0xb1ab62] : [0xa7cc88, 0x8bc78d, 0xe6ec9a, 0xc5d49a]
  const colour = () => leaves[Math.floor(random(0, leaves.length))]
  // A layered tree line and perimeter cliffs keep the open flight space
  // unobstructed, including wingtip clearance on the turning circles.
  for (let i = 0; i < 98; i++) {
    const side = i % 2 ? 1 : -1
    const x = i < 57 ? side * random(17.4, 22) : random(-21, 21)
    const z = i < 57 ? random(-42, -2) : random(-41.5, -35)
    const s = random(1.81, 4.32)
    if (i % 3 === 2 || (big && i % 4 !== 1)) {
      const tall = big ? random(4.39, 8.32) : random(1.42, 3)
      add(
        'cliff',
        x,
        -0.43,
        z,
        s * 1.2,
        tall,
        s * 1.34,
        random(0, tau),
        big ? [0xc5b29d, 0xa49281, 0xcec1b6, 0xb99776][i % 4] : 0x8f8668,
        random(-0.11, 0.11)
      )
      if (big) add('stone', x, 0.06, z, s * 1.3, 2.15, s * 0.95, random(0, tau), 0xf1ce99)
    } else {
      const kind = big ? 'acacia' : i % 3 ? 'palm' : 'tree'
      plant(add, kind, x, -0.12, z, s * 0.82, big ? s * 0.83 : s * 0.94, s * 0.82, random(0, tau), colour())
    }
  }
  for (let i = 0; i < 32; i++) {
    const x = random(-18.1, 18.1),
      z = random(-35, -3)
    if (distanceToWalk(x, z) < 5.1 || roost.some(([, a, , b]) => hypot(x - a, z - b) < 2.3)) continue
    const s = random(1.15, 2.38)
    if (big) {
      add('cliff', x, -0.08, z, s * 1.59, s * 1.55, s * 1.41, i, 0xdebd95, random(-0.15, 0.15))
      branch(
        timber,
        [
          [x, 0.4, z],
          [x + 0.28, 1.2, z - 0.26],
          [x + 0.56, 2, z],
          [x + 0.36, 3.3, z + 0.36],
        ],
        0.22,
        0.04
      )
    } else {
      plant(add, 'ginger', x, -0.05, z, s * 0.72, s * 0.75, s * 0.64, i, colour())
    }
  }
  for (let i = 0; i < 740; i++) {
    const x = random(-22.2, 22.2),
      z = random(-42, -1)
    const d = distanceToWalk(x, z)
    if (d < 2.15) continue
    const s = random(0.59, 1.7),
      a = random(0, tau)
    const close = d < 4.5 || roost.some(([, px, , pz]) => hypot(x - px, z - pz) < 1.37)
    if ((big && i % 4 === 0) || i % 7 === 0) {
      add(
        close ? 'boulder' : 'stone',
        x,
        -0.08,
        z,
        s,
        close ? s * 0.38 : s * 0.81,
        s,
        a,
        big ? 0xe3c492 : 0x9e9a7e
      )
    } else if (!big && i % 4 === 0)
      add(close ? 'fern' : 'young', x, 0.015, z, s, close ? s * 0.83 : s * 1.26, s, a, colour())
    else if (i % 5 === 0 && !close) plant(add, 'bush', x, 0, z, s, s * 1.15, s, a, colour())
    else add('blades', x, 0.01, z, s, s * (close ? 0.43 : 1.02), s, a, colour())
  }
  // Tendrils suspended at the high eaves, with flowering ginger clumps
  // along the tropical loop, leave the view of the near birds clear.
  if (!big) {
    for (let i = 0; i < 28; i++) {
      const x = (i % 2 ? 1 : -1) * 17.25,
        z = random(-36, -4)
      branch(
        timber,
        [
          [x, 15.41, z],
          [x - 0.33, 8, z + 0.61],
          [x + 0.01, 6, z + 0.33],
          [x - 0.37, random(2.8, 5.4), z - 0.17],
        ],
        0.047,
        0.022
      )
    }
    const bloomPieces = []
    for (let i = 0; i < 70; i++) {
      const x = random(-12.1, 12.1),
        z = random(-33, -2)
      if (distanceToWalk(x, z) < 3.4) continue
      const s = random(0.42, 0.69)
      plant(add, 'ginger', x, 0, z, s, s, s, i, 0xc9d69f)
      branch(
        timber,
        [
          [x, 0.01, z],
          [x, s, z + 0.03],
          [x + 0.13, s * 1.67, z],
        ],
        0.012,
        0.006
      )
      for (let j = 0; j < 6; j++) {
        const petals = new T.SphereGeometry(0.034, 7, 5)
        petals
          .scale(1.93, 0.68, 0.77)
          .rotateZ(j % 2 ? 0.64 : -0.64)
          .translate(x + 0.11 + (j % 2 ? 0.04 : -0.04), s * 1.24 + 0.037 * j, z)
        bloomPieces.push(petals)
      }
    }
    join(parent, bloomPieces, new T.MeshStandardMaterial({ color: 0xe94c16, roughness: 0.68 }), false)
  }
  join(parent, timber, bark)
  aviaryNet(parent, data.mats.iron)
  finish()
}
