import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { plant } from './botany.js'
import { flocks } from './flight.js'
import { roosts, aviaryViews } from './aviaryLayout.js'
import { highRoosts, roostLine } from './aviaryFlight.js'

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
  // Each limb grows out of a shared, leaning snag. Keep the perch section
  // level and shade the exact point at which the toes curl around it.
  const stems = new Set()
  for (const [id, x, y, z, , cx, cz] of roost) {
    const r = 0.052 * flocks[id][8]
    const level = y - r
    const d = hypot(x-cx,z-cz), dx = (x-cx)/d, dz=(z-cz)/d
    const bend = 0.31*sin(2.3*cx + cz)
    if (!stems.has(cx)) {
      stems.add(cx)
      const height = Math.max(...roost.filter(p=>p[5]===cx).map(p=>p[2]))
      const tip = [cx+0.43, height+0.27, cz-0.35]
      branch(timber, [[cx - 0.43, -0.17, cz + bend], [cx + bend, 1.25, cz + 0.23],
        [cx,2.23,cz], [cx - 0.12, height-0.32, cz], tip],big ? 0.48 : 0.37,0.068)
      for(let k=0;k<4;k++) {
        const a = k*1.54 + cx
        const root = [cx-0.45+1.65*cos(a),-0.04,cz+1.7*sin(a)]
        branch(timber, [[cx,1.12,cz+0.2], [cx+0.59*cos(a),0.39,cz+0.62*sin(a)], root], 0.23, 0.055)
        add(big?'cliff':'boulder',root[0],-0.12,root[2], 2.35,big?1.4+0.68*sin(a):0.86,1.83,a, big?0xc7ab92:0xa8a487)
      }
      if(!big) {
        for(let j=0;j<6;j++) {
          const a=j*2.39, cx2=cx+1.45*cos(a), cz2=cz+1.45*sin(a)
          plant(add, j%2?'ginger':'bush',cx2,0,cz2,1.73,1.48+0.51*cos(a),1.53,a,0x9fbc72)
        }
        plant(add,'bush',...tip,1.68,0.88,1.64,cz,0xb9da84)
      }
    }
    const elbow = [cx+dx*d*0.45+dz*bend,level-0.41,cz+dz*d*0.45-dx*bend]
    const end = 0.51+0.13*sin(x)
    branch(timber, [[cx-0.04,2.26,cz], elbow,
      [x-dx*0.26,level-0.025,z-dz*0.26],
      [x,level,z],[x+dx*0.21,level,z+dz*0.21],
      [x+dx*end,level+0.076,z+dz*end]],r*2.66,r*0.43,point(x,y,z))
    const tip = [elbow[0] + dz*0.88, level + 0.23 + bend, elbow[2]-dx*0.88]
    branch(timber,[elbow,[elbow[0]+dz*0.48,level-0.27,elbow[2]-dx*0.48],tip], r*1.12,0.018)
    if(!big && bend<0.19) plant(add,'bush',...tip,0.86,0.66,0.98,z,0xadd979)
  }
  // Keep the grip points level but let the snags bend and fork behind
  // the evening roosts, beyond the rear flight turns.
  for (const side of [-1, 1]) {
    const z = roostLine, x = side * 11.84
    branch(timber, [
      [x + side, -.5, z - 1], [x - side * .71, 4.91, z - .47], [x + .13, 7.82, z - .51],
      [x, 11.32, z - .21], [x + .17, 14.75, z - .25]
    ], .53, .078)
    for (const [i, y] of highRoosts(big).entries()) {
      const r = big ? .105 : .059
      const height = y - r
      const theta = 1.92 * i + 1.13 * side
      const limb = [[x, height - .47, z - .37]]
      const seats = big ? [8.75, 4.05] : [10.17, 6.61, 3.05]
      for (const [k, seat] of seats.entries()) {
        const a = theta + 2.23 * k
        limb.push([side * (seat + .31), height, z], [side * (seat - .27), height, z])
        const span = k === seats.length - 1 ? 1.04 + .41 * cos(a) : big ? 2.44 : 1.92
        const fork = [side * (seat - span), height + .31 * cos(a), z - .35 - .24 * sin(a)]
        limb.push(fork)
        if (sin(a) < .81) {
          const [fx, fy, fz] = fork
          const tip = [fx - side * (1.21 + .68 * sin(a)), fy + .59 + .35 * cos(a), fz - .8]
          branch(timber, [fork, [fx - side * .58, fy + .09, fz - .53], tip], r * .83, .019)
          if (!big && sin(a) < .12) plant(add, 'bush', ...tip, 1.33, .79, 1.26, a, 0xa5c17b)
        }
      }
      branch(timber, limb, r * 1.84, r * .58)
      branch(timber, [[x, height - .8, z - .25], [x + side * 1.01, height + .17, z - .64],
        [x + side * 2.1, height + .63, z - .42]], r * 1.78, .025)
      if (!big) plant(add, 'bush', x + side * 1.51, height + .03, z - .68, 2.13, 1.14, 2.02, i, 0x9ec776)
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
  // along the tropical loop, leave the view of the roosts clear.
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
