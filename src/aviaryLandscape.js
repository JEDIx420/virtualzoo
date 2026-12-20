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
export function distanceToWalk(x, z) {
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
  const n = control.length * (grip ? 5 : 3),
    sides = 8
  const bark = new T.TubeGeometry(curve, n, 1, sides, false)
  const { position, uv } = bark.attributes
  const tint = []
  const p = point(0, 0, 0)
  for (let j = 0; j <= n; j++) {
    const t = j / n,
      axis = curve.getPointAt(t)
    const contact = grip ? 1 - T.MathUtils.smoothstep(hypot(axis.x - grip.x, axis.z - grip.z), 0.1, 0.32) : 0
    for (let k = 0; k <= sides; k++) {
      const i = j * (sides + 1) + k,
        a = (tau * k) / sides
      let radius = (base + (tip - base) * t) * (1 + 0.071 * sin(t * 15 + a * 3) + 0.043 * cos(5 * a))
      // Conform the upper surface to the foot at the exact grip. Keep the
      // rest of each branch tapered, independent of the length of its fork.
      if (contact) radius += (1.04 * (grip.y - control[3][1]) - radius) * contact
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

export function aviaryNet(parent, metal) {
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
    const top = rise(2.8)
    ribs.push(new T.CylinderGeometry(0.058, 0.074, top, 8).translate(sign * 2.8, top / 2, -0.5))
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

// Leave a window over the crowns and cliffs wherever a viewpoint looks
// across the cage. The paths and viewing directions come from the same
// layout as the camera, so moving a lookout moves the gap in the canopy.
function skyline(x, z) {
  let ceiling = 12
  for (const { eye, target } of aviaryViews) {
    if (eye[1] > ceiling) continue
    const dx = target[0] - eye[0],
      dz = target[2] - eye[2]
    const scale = hypot(dx, dz)
    const u = x - eye[0],
      v = z - eye[2]
    const depth = (u * dx + v * dz) / scale
    if (depth < 0) continue
    const side = abs(u * dz - v * dx) / scale
    const gap = Math.max(0, side - depth * 0.21 - 1.8)
    ceiling = Math.min(ceiling, 2.2 + depth * 0.138 + gap * 1.17)
  }
  return ceiling
}

// Weathered outcrops step back towards the wall. Map the exposed faces
// in metres so a large ledge has the same grain as a small one.
function outcrop(rocks, x, base, z, span, height, depth, seed) {
  const sides = 15,
    rings = 7
  const g = new T.CylinderGeometry(1, 1, 1, sides, rings)
  const { position, uv } = g.attributes
  const tint = []
  const c = new T.Color([0xe4c49e, 0xc9aa89, 0xd3bca0, 0xbba593][seed % 4])
  const offset = seed * 2.399
  for (let i = 0; i < position.count; i++) {
    const a = Math.atan2(position.getX(i), position.getZ(i))
    const t = position.getY(i) + 0.5
    const lip = 1 - 0.21 * Math.max(0, (t - 0.85) / 0.15)
    const profile = 1 + 0.083 * cos(3 * a + offset) + 0.084 * sin(5 * a + seed) + 0.054 * sin(7 * a - 4 * t)
    const edge = lip * (profile + 0.042 * sin(14 * t + 1.38 * cos(a * 2 + seed)))
    const u = position.getX(i) * span * edge,
      v = position.getZ(i) * depth * edge
    const y =
      t * height + ((0.13 * u * cos(offset) + 0.091 * v + 0.14 * sin(4 * a + seed)) * Math.hypot(u, v)) / span
    position.setXYZ(i, x + u, base + y, z + v)
    if (i < (sides + 1) * (rings + 1)) uv.setXY(i, uv.getX(i) * PI * (span + depth) * 0.24 + offset, 0.34 * y)
    else uv.setXY(i, 0.28 * u, 0.28 * v)
    const light = (0.38 + 0.66 * t) * (1 + 0.125 * cos(4 * a + seed) + 0.087 * sin(y * 10))
    tint.push(c.r * light, c.g * light, c.b * light)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
  g.computeVertexNormals()
  rocks.push(g)
}

export function aviaryLandscape(parent, h, data, batch) {
  const big = h.id === 'vultures'
  const { add, finish } = batch(parent, data)
  let seed = big ? 1632 : 4532
  const random = (low = 0, high = 1) =>
    low + (high - low) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const roost = roosts(big, true)
  const timber = []
  const bark = new T.MeshStandardMaterial({
    map: data.textures.island_tree_02_diff_1k,
    color: big ? 0xf6efe0 : 0xd3c6ae,
    roughness: 0.96,
    vertexColors: true,
  })
  // Each limb grows out of a shared, leaning snag. Keep the perch section
  // level and shade the exact point at which the toes curl around it.
  const stems = new Set()
  for (const [id, x, y, z, , cx, cz] of roost) {
    const r = 0.052 * flocks[id][8]
    const level = y - r
    const d = hypot(x - cx, z - cz),
      dx = (x - cx) / d,
      dz = (z - cz) / d
    const bend = 0.31 * sin(2.3 * cx + cz)
    if (!stems.has(cx)) {
      stems.add(cx)
      const height = Math.max(...roost.filter((p) => p[5] === cx).map((p) => p[2]))
      const tip = [cx + 0.43 + 1.13 * bend, height + 0.09, cz - 0.52]
      branch(
        timber,
        [
          [cx - 0.43, -0.17, cz + bend],
          [cx + bend, 1.25, cz + 0.23],
          [cx, 2.23, cz],
          [cx + bend, height - 0.32, cz - 0.17],
          tip,
        ],
        big ? 0.36 : 0.292,
        0.035
      )
      for (let k = 0; k < 4; k++) {
        const a = k * 1.54 + cx
        const root = [cx - 0.45 + 1.43 * cos(a), -0.04, cz + 1.64 * sin(a)]
        branch(
          timber,
          [[cx + bend, 1.25, cz + 0.23], [cx + 0.62 * cos(a), 0.39, cz + 0.61 * sin(a)], root],
          0.174,
          0.043
        )
        add(
          k % 2 ? 'stone' : 'boulder',
          root[0],
          -0.12,
          root[2],
          1.04,
          big ? 0.93 + 0.33 * sin(a) : 0.51,
          0.89,
          a,
          big ? 0xd5c0a6 : 0xa8a487
        )
        if (big) add('blades', root[0] - 0.64, 0, root[2] + 0.48, 1.26, 0.73, 1.06, a, 0xdbc57c)
        else add('fern', root[0], 0.06, root[2], 1.37, 1.48, 1.64, a, 0xe9f6c1)
      }
      if (!big) {
        for (let j = 0; j < 9; j++) {
          const a = j * 2.39,
            cx2 = cx + 1.45 * cos(a),
            cz2 = cz + 1.45 * sin(a)
          plant(add, j % 3 ? 'bush' : 'ginger', cx2, 0, cz2, 1.52, 1.07 + 0.32 * cos(a), 1.33, a, 0xaecf91)
          if (j % 3 === 0) add('bloom', cx2, 0, cz2, 0.91, 1.24, 0.89, a)
        }
        // Epiphytes grow in the shaded fork, below the birds. Each vine
        // follows the wood before dropping away on the underside.
        for (let k = 0; k < 3; k++) {
          const v = 2.36 - 0.529 * k
          const a = k * 2.4 + cx
          const sx = cx + 0.169 * cos(a) + bend * k * 0.48,
            sz = cz + 0.17 * sin(a) + k * 0.1
          add('fern', sx, v, sz, 0.69, 0.91, 0.68, a, 0xe7faa1)
          plant(add, 'ginger', sx, v, sz, 0.365, 0.253, 0.32, a, 0xbecc70)
          add('bloom', sx, v, sz, 0.36, 0.392, 0.37, a)
        }
        plant(add, 'bush', ...tip, 1.04, 0.55, 0.94, cz, 0xb9da84)
      } else {
        const fork = [tip[0] + bend, tip[1] + 0.13, tip[2] - 0.33]
        branch(timber, [tip, fork, [fork[0] - 0.27, fork[1] + 0.23, fork[2] - 0.15]], 0.039, 0.012)
      }
    }
    const elbow = [cx + dx * d * 0.45 + dz * bend, level - 0.41, cz + dz * d * 0.45 - dx * bend]
    const end = 0.51 + 0.13 * sin(x)
    branch(
      timber,
      [
        [cx - 0.04, 2.26, cz],
        elbow,
        [x - dx * 0.26, level - 0.025, z - dz * 0.26],
        [x, level, z],
        [x + dx * 0.21, level, z + dz * 0.21],
        [x + dx * end, level + 0.076, z + dz * end],
      ],
      r * 2.66,
      r * 0.43,
      point(x, y, z)
    )
    const tip = [elbow[0] + dz * 0.88, level + 0.23 + bend, elbow[2] - dx * 0.88]
    branch(timber, [elbow, [elbow[0] + dz * 0.48, level - 0.27, elbow[2] - dx * 0.48], tip], r * 1.12, 0.018)
    if (!big && bend < 0.19) {
      plant(add, 'bush', ...tip, 0.84, 0.52, 0.76, z, 0xadd979)
      const [u, v, w] = elbow
      for (let k = 0; k < 2; k++) {
        const length = 0.61 + 0.37 * cos(cx + k * 5.21)
        const drop = [u + 0.14 * k + 0.08, v - length - 0.16, w - 0.04]
        branch(
          timber,
          [elbow, [u + 0.14 * k, v - 0.18, w + 0.17], [u + 0.14 * k + 0.12, v - length, w + 0.06], drop],
          0.021,
          0.006
        )
        add('young', drop[0], drop[1] - 0.08, drop[2], 0.84, 0.98, 0.78, x + k, 0xd0fdb3)
      }
    }
  }
  // Rear trees grow behind the evening roosts. Let
  // the branches rise diagonally out of the crown and level only under
  // the talons. Keep all of the secondary growth behind the approach.
  for (const side of [-1, 1]) {
    const z = roostLine
    const levels = highRoosts(big)
    const seats = big ? [8.75, 4.05] : [10.17, 6.61, 3.05]
    // A leaning tree on the left and a succession of smaller crowns
    // opposite it. Separate the root positions from the landing grid.
    const stands =
      side < 0
        ? [
            [-15.4, -12.6, 1.16, 2.73],
            [-9.67, -7.2, 0.91, 0.37],
            [-5.4, -4.77, -0.74, 1.7],
          ]
        : [
            [7.16, 10.73, -1.24, 0.68],
            [10.2, 8.15, -1.93, 3.12],
            [5.15, 5.47, -1.31, 0.65],
          ]
    for (const [k, seat] of seats.entries()) {
      const [foot, axis, lean, crest] = stands[big && k === 1 ? 2 : k]
      const trunk = [
        (foot + axis) * 0.5 + 0.65 * sin(axis),
        3.53 + 0.66 * cos(foot),
        z - 3.93 + 0.51 * sin(foot),
      ]
      branch(timber, [[foot, -0.37, z - 4.22], [foot + 0.56 * cos(foot), 1.65, z - 3.97], trunk], 0.47, 0.31)
      const leaders = [
        trunk,
        [(axis + trunk[0]) * 0.5 + 0.51 * cos(k + side), 5.19, z - 3.84 + sin(k + side)],
      ]
      const r = big ? 0.105 : 0.059
      for (const [i, y] of levels.entries()) {
        const a = side * 2.31 + 1.93 * i + 3.42 * k
        const anchor = [
          axis + 0.32 * sin(a * 0.83) + (lean * i) / (levels.length - 1),
          y - 1.49 - 0.29 * sin(a),
          z - 2.94 + 0.41 * cos(a),
        ]
        leaders.push(anchor)
        const [cx, cy, cz] = anchor
        const elbow = [side * (seat + 0.89 + 0.29 * sin(a)), y - 0.53 + 0.22 * cos(a), z - 1.12]
        const tip = [side * (seat - 0.74 - 0.21 * cos(a)), y + 0.16 * sin(a), z - 0.11]
        branch(
          timber,
          [
            anchor,
            elbow,
            [side * (seat + 0.35), y - r, z - 0.09],
            [side * seat, y - r, z],
            [side * (seat - 0.28), y - r, z - 0.04],
            tip,
          ],
          r * 1.55,
          r * 0.28,
          point(side * seat, y, z)
        )
        const outer = [cx + side * (1.84 + 1.17 * sin(a)), cy + 0.65 + 0.61 * cos(a), cz - 0.42]
        const fork = [outer[0] + side * 0.68, outer[1] + 0.71, outer[2] - 0.49]
        branch(timber, [anchor, [cx + side * 0.56, cy + 0.22, cz - 0.37], outer, fork], r * 1.2, 0.02)
        const spur = [outer[0] + 0.42 * side, outer[1] + 0.37, outer[2] + 0.91]
        branch(
          timber,
          [outer, spur, [spur[0] + 0.67 * side, spur[1] + 0.28 * cos(a), spur[2] + 0.42]],
          r * 0.61,
          0.012
        )
        if (!big || cos(a) > -0.23) {
          plant(add, 'bush', ...fork, 1.5, 0.88, 1.35, a, 0xced899)
          plant(add, 'bush', ...outer, 1.93, 1.34, 1.95, a + 1.5, 0xa8c880)
          if (!big) {
            plant(add, 'bush', ...anchor, 2.42, 1.54, 2.33, a, 0x8fc588)
            add('fern', ...elbow, 0.83, 0.91, 0.93, a, 0xadda92)
          }
        }
      }
      const [tx, ty, tz] = leaders.at(-1)
      const crown = [tx + 1.29 * sin(foot), ty + crest, tz - 0.84]
      leaders.push(crown)
      branch(timber, leaders, 0.26, 0.041)
      if (!big || crest > 1) plant(add, 'bush', ...crown, 2.42, 1.62, 2.33, side * k, 0xbac993)
    }
  }
  for (const [x, z, w, top] of [
    [-14.75, -38, 2.24, 11.3],
    [-9.3, -39.5, 2.32, 13.4],
    [-5.6, -37.1, 1.68, 9.4],
    [-2.44, -39.8, 1.38, 6.6],
    [3.67, -39.5, 1.97, 8.57],
    [8.15, -38.2, 2.56, 10.92],
    [13.48, -38.7, 2.57, 13.24],
    [16.77, -39.7, 1.87, 9.84],
  ]) {
    if (big && top < 8) continue
    plant(
      add,
      big ? 'acacia' : 'tree',
      x,
      0,
      z,
      w,
      top / (big ? 3.47 : 3.91),
      w * 0.79,
      z,
      big ? 0xbeb47b : 0xa1c583
    )
  }
  const leaves = big ? [0xdec587, 0xe6d394, 0xa8b282, 0xc2b996] : [0xa8c693, 0x77b3a1, 0xd4e8b0, 0xb4ce8a]
  const colour = () => leaves[Math.floor(random(0, leaves.length))]
  // Keep the tall specimens outside the low flight lanes. Vary the canopy
  // height in groups, with an understory that wraps around the corners.
  const rocks = []
  for (let i = 0; i < 39; i++) {
    const rear = i >= 26,
      side = i % 2 ? 1 : -1
    const x = rear ? (i - 32) * 3.12 : side * random(20.1, 21.3)
    const z = rear ? random(-40.6, -38.8) : -2.39 - Math.floor(i / 2) * 3.06
    const cap = skyline(x, z)
    const slope = 0.69 + 0.24 * sin(z * 0.74 + x * 0.38)
    if (big) {
      const top = Math.min(cap, 3.1 + 4.89 * slope + random(-1.2, 1))
      const w = random(1.93, 2.75)
      const foot = top * random(0.35, 0.76)
      outcrop(rocks, x, -0.37, z, w, foot + 0.37, w, i)
      outcrop(
        rocks,
        x + (rear ? 0 : side * 0.51),
        foot - 0.44,
        z - (rear ? 0.51 : 0),
        w * 0.86,
        top - foot + 0.39,
        w * 0.86,
        i + 1
      )
      for (let j = 0; j < 4; j++) {
        const a = random(-1.33, 1.33)
        const px = x + w * (rear ? sin(a) : -side * cos(a)),
          pz = z + w * (rear ? cos(a) : sin(a))
        const s = random(0.76, 1.48)
        add('stone', px, 0, pz, s, s * 0.72, s, a, 0xd7c5a9)
        if (j % 2) plant(add, 'bush', px, 0.21, pz, s, s * 0.96, s, i, colour())
        else add('blades', px, 0, pz, s, s * 0.92, s, i, colour())
        if ((j + i) % 3 === 0) {
          const fx = x + 0.78 * (px - x),
            fz = z + 0.78 * (pz - z)
          add('stone', fx, foot - 0.26, fz, s * 0.66, s * 0.69, s * 0.53, a, 0xe2c0ad)
          add('blades', fx, foot - 0.14, fz, s * 0.74, s * 0.81, s * 0.84, a, 0xf8d583)
          if (j % 2) plant(add, 'bush', fx, foot - 0.11, fz, s * 0.87, s * 0.66, s * 0.81, a, colour())
        }
      }
      if (i % 3 === 2)
        plant(
          add,
          'acacia',
          x,
          top - 0.75,
          z,
          1.04,
          Math.min(0.94, 0.3 * (cap - top + 0.75)),
          0.94,
          i,
          colour()
        )
      continue
    }
    const palm = i % 3 === 1
    const height = Math.min(cap, random(7.2, 12.5) * slope)
    const spread = Math.min(1.74, height * 0.19 + random(0.03, 0.39))
    const theta = random(0, tau)
    plant(
      add,
      palm ? 'palm' : 'tree',
      x,
      -0.11,
      z,
      spread,
      height / (palm ? 4.72 : 3.76),
      spread,
      theta,
      colour()
    )
    for (let k = 0; k < 3; k++) {
      const px = x + random(-1.12, 1.12),
        pz = z + random(-1.25, 1.25)
      const w = random(0.55, 1.11)
      if (k === 0) plant(add, 'scrub', px, 0, pz, w, Math.min(cap * 0.23, random(0.73, 1.33)), w, i, colour())
      else
        plant(
          add,
          k === 1 ? 'ginger' : 'bush',
          px,
          -0.02,
          pz,
          w * 1.89,
          random(0.84, 1.43),
          w * 1.83,
          i,
          colour()
        )
    }
  }
  if (rocks.length) {
    const material = data.mats.cliff.clone()
    material.vertexColors = true
    join(parent, rocks, material)
  }
  // Group the low planting in drifts, leaving the walk and broad
  // landing approaches open. Scanned stones break up the dry scrub.
  for (let i = 0; i < 95; i++) {
    const x = random(-18.1, 18.1),
      z = random(-36, -3)
    if (distanceToWalk(x, z) < 3.62 || roost.some(([, a, , b]) => hypot(x - a, z - b) < 1.41)) continue
    const s = random(0.54, 1.27),
      a = random(0, tau)
    if (big) {
      add('crag', x, -0.14, z, s, s * random(0.5, 1.08), s, a, 0xe0cbb5)
      if (i % 3 === 1)
        plant(add, 'scrub', x - 0.21, -0.04, z + 0.46, s * 0.58, s * 0.54, s * 0.49, a, colour())
      for (let k = 0; k < 5; k++)
        add('blades', x + s * cos(k + a), 0, z + s * sin(k + a), 0.89, s * 0.74, 0.87, k, colour())
    } else {
      plant(add, 'ginger', x, 0, z, s, s * 0.81, s, a, colour())
      for (let k = 0; k < 4; k++) {
        const size = random(0.71, 1.46)
        const px = x + s * cos(k * 1.81 + a),
          pz = z + s * sin(k * 1.81 + a)
        if (k === 0) plant(add, 'bush', px, 0, pz, size, size * 1.36, size, a, colour())
        else add('fern', px, 0, pz, size, size * 1.57, size, k, colour())
      }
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
  if (!big) {
    for (let i = 0; i < 160; i++) {
      const x = random(-14, 14),
        z = random(-34, -2),
        s = random(0.44, 0.97)
      if (distanceToWalk(x, z) < 2.4) continue
      plant(add, 'ginger', x, 0, z, s, 0.74 * s, s, i, colour())
      add('bloom', x, 0, z, s, 1.13 * s, s, i)
    }
  }
  join(parent, timber, bark)
  aviaryNet(parent, data.mats.iron)
  finish()
}
