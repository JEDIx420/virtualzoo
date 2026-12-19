import * as T from 'three'
import { jaws } from './snakeHead.js'
import { spine } from './snakeSkin.js'

const { sin, cos, PI, max, min, abs } = Math
const smooth = (t, a, b) => T.MathUtils.smoothstep(t, a, b)
const tau = 2 * PI
const V = () => new T.Vector3()

// One dynamic skin for each small mammal. Every joint has a pivot, base
// pose and simple local articulation. During ingestion the lip aperture
// compresses only the portion of the prey passing through the jaws.
function mammal(parent, rat, size) {
  const body = new T.BufferGeometry()
  const mesh = new T.Mesh(body, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73 }))
  mesh.name = rat ? 'Rat' : 'Rabbit'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  parent.add(mesh)
  const parts = [],
    index = [],
    base = [],
    rgb = []
  const fur = rat ? 0x6f645a : 0x987956,
    back = rat ? 0x514a45 : 0x73573c
  const pale = rat ? 0xb1a292 : 0xd8c6a4,
    ear = 0xa47264
  const color = new T.Color()
  function patch(kind, tint, x, y, z, w, h, d, tilt = 0, pivotX = 0, pivotY = 0, side = 0) {
    const p = new T.SphereGeometry(1, 14, 10),
      pos = p.attributes.position
    const start = base.length / 3
    for (const j of p.index.array) index.push(start + j)
    const c = cos(tilt),
      s = sin(tilt)
    for (let i = 0; i < pos.count; i++) {
      const dx = w * pos.getX(i),
        dy = h * pos.getY(i)
      base.push(x + dx * c - dy * s, y + dx * s + dy * c, z + pos.getZ(i) * d)
      const fuzz = 0.92 + 0.194 * sin(i * 5.311 + start * 2.761)
      color.setHex(tint).multiplyScalar(fuzz)
      rgb.push(color.r, color.g, color.b)
    }
    parts.push({ kind, pivotX, pivotY, side, start, end: base.length / 3 })
    p.dispose()
  }
  patch('body', fur, 0.279, 0.002, 0, 0.179, 0.113, 0.097)
  patch('body', back, 0.358, 0.017, 0, 0.122, 0.126, 0.11)
  patch('body', pale, 0.251, -0.065, 0, 0.146, 0.056, 0.086)
  patch('body', fur, 0.163, 0.009, 0, 0.091, 0.078, 0.083, 0.17)
  patch('head', fur, 0.097, 0.033, 0, 0.086, 0.074, 0.066)
  patch('head', pale, 0.052, -0.009, 0, 0.051, 0.032, 0.049)
  patch('head', fur, 0.047, 0.012, 0, 0.049, 0.041, 0.052, -0.22)
  patch('head', 0x442c29, 0.002, 0.009, 0, 0.011, 0.011, 0.017)
  if (!rat) patch('body', pale, 0.481, 0.033, 0, 0.042, 0.048, 0.041)
  else
    for (let i = 0; i < 24; i++) {
      const t = i / 24,
        r = 0.012 * (1 - t) + 0.004
      patch('tail', ear, 0.461 + 0.376 * t, -0.038 - 0.102 * sin(1.36 * t), 0, 0.023, r, r, -0.36)
    }
  for (const s of [-1, 1]) {
    patch('head', 0x24180f, 0.068, 0.055, s * 0.058, 0.017, 0.018, 0.012)
    patch('head', 0x0a0805, 0.066, 0.056, s * 0.063, 0.013, 0.014, 0.009)
    patch('head', 0xf6ecdd, 0.061, 0.064, s * 0.071, 0.003, 0.003, 0.002)
    if (!rat) {
      patch('ear', back, 0.151, 0.156, s * 0.034, 0.031, 0.106, 0.017, -0.33, 0.128, 0.075, s)
      patch('ear', ear, 0.139, 0.159, s * 0.043, 0.018, 0.084, 0.012, -0.33, 0.128, 0.075, s)
    } else {
      patch('ear', fur, 0.138, 0.101, s * 0.037, 0.031, 0.041, 0.014, -0.33, 0.115, 0.069, s)
      patch('ear', ear, 0.136, 0.102, s * 0.044, 0.024, 0.032, 0.01, -0.33, 0.115, 0.069, s)
    }
    patch('front', fur, 0.162, -0.093, s * 0.047, 0.027, 0.078, 0.024, 0.076, 0.17, -0.031, s)
    patch('front', pale, 0.14, -0.163, s * 0.048, 0.044, 0.018, 0.022, 0.082, 0.17, -0.031, s)
    patch('hind', fur, 0.36, -0.047, s * 0.065, 0.086, 0.083, 0.051, -0.63, 0.371, -0.019, s)
    patch('hind', back, 0.407, -0.116, s * 0.072, 0.031, 0.061, 0.028, 0.65, 0.371, -0.019, s)
    patch('foot', pale, 0.354, -0.157, s * 0.072, 0.082, 0.022, 0.022, 0, 0.371, -0.019, s)
  }
  body.setIndex(index)
  body.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
  const buffer = new T.BufferAttribute(new Float32Array(base.length), 3).setUsage(T.DynamicDrawUsage)
  body.setAttribute('position', buffer)
  const scale = rat ? 0.692 : 1
  function pose(a, active) {
    mesh.visible = active
    if (!active) return
    const m = a.meal,
      caught = m.stage === 'eat'
    const intake = a.feeding.swallowed
    mesh.visible = intake < 0.991
    if (!mesh.visible) return
    const bound = smooth(m.age, 0, 0.44)
    const struggle = m.live && caught ? 1 - smooth(m.age, 0.24, 1.36) : 0
    const stride = m.clock * (rat ? 19 : 13)
    const moving = m.live && !caught ? 1 - smooth(m.clock, 2.76, 3.6) : 0
    const spring = (rat ? 0.027 : 0.103) * moving * max(0, sin(stride))
    const rest = m.live ? (caught ? bound : 0) : 1
    const wobble = 0.13 * sin(m.age * 36) * struggle
    const cant = rest * (rat ? 0.99 : 1.19) * (1 - smooth(intake, 0.01, 0.5))
    const yaw = caught ? a.yaw : m.yaw + 0.16 * moving * sin(3.2 * m.clock)

    mesh.position.set(m.x, m.y + spring, m.z)
    mesh.rotation.set(
      cant + wobble,
      -yaw,
      caught ? a.pitch - 0.075 * rest : 0.067 * sin(stride) * moving,
      'YZX'
    )
    const dist = scale * (rat ? 0.926 : 0.57) * intake
    for (const part of parts) {
      const { kind, pivotX, pivotY, side, start, end } = part
      let angle = 0
      const gait = sin(stride + side * (rat ? PI * 0.5 : 0.26))
      if (kind === 'front') angle = 0.56 * moving * gait + 0.217 * rest + wobble
      else if (kind === 'hind' || kind === 'foot')
        angle = -0.35 * moving * gait - 0.178 * rest + 0.87 * wobble
      else if (kind === 'ear')
        angle = -0.13 - 0.13 * sin(m.clock * 8.1 + side) * (1 - rest) - 0.25 * moving - 0.74 * rest
      else if (kind === 'head') angle = 0.063 * sin(5.8 * m.clock) * (1 - rest)
      const c = cos(angle),
        s = sin(angle)
      for (let i = start; i < end; i++) {
        const bx = base[i * 3] - pivotX,
          by = base[i * 3 + 1] - pivotY
        let x = (pivotX + c * bx - s * by) * scale - dist
        let y = (pivotY + c * by + s * bx) * scale
        let z = base[i * 3 + 2] * scale
        if (kind === 'tail') z += 0.122 * (bx - 0.46) * sin(bx * 13 - m.clock * 6.5) * (1 - rest)
        if (caught) {
          // x=0 is the initial snout grip. Mesh behind the throat folds
          // out of sight inside the skull while the exposed portion stays full.
          const pass = smooth(x, -0.157 * size, 0.12 * size)
          const squeeze = (0.36 + 0.24 * a.bite + 0.51 * pass) * smooth(x, -0.171 * size, -0.057 * size)
          y *= squeeze
          z *= squeeze
          x = max(-0.181 * size, x)
        } else y = max(y, -m.y - spring + 0.005)
        buffer.setXYZ(i, x, y, z)
      }
    }
    buffer.needsUpdate = true
    body.computeVertexNormals()
  }
  return pose
}

function snakePrey(group) {
  const root = new T.Group()
  root.name = 'Rat snake prey'
  group.add(root)
  const length = 1.61
  const { path, deform } = spine(root, 'prey', length, 85, 14)
  const head = new T.Group()
  const face = jaws(head, 'prey', 0.308, 0.285)
  face.group.name = 'Rat snake head'
  face.pose({ time: 0, x: 0, y: 0, z: 0, roll: 0, yaw: PI, pitch: 0, bite: 0, feeding: { pulse: 0 } }, 0)
  root.add(head)
  const section = { w: 0, h: 0 }
  let gulp = 0
  function radius(s) {
    const u = s / length
    section.w =
      0.044 *
      (1 - 0.98 * smooth(u, 0.6, 1)) *
      (0.73 + 0.27 * smooth(u, 0, 0.25)) *
      (0.001 + 0.999 * smooth(s - length * gulp, -0.137, -0.026))
    section.h = section.w * 0.927
    return section
  }
  return (a) => {
    const m = a.meal
    root.visible = !!m && a.feeding.swallowed < 0.98
    if (!root.visible) return
    const caught = m.stage === 'eat',
      feed = a.feeding.swallowed
    const struggling = caught ? 1 - smooth(m.age, 0.2, 1.85) : 1
    const speed = m.live ? struggling : 0
    gulp = feed
    const y = m.y
    const turn = caught ? a.yaw : m.yaw
    root.position.set(m.x, y, m.z)
    root.rotation.y = -turn
    head.position.x = 0.101 - feed * length
    head.scale.setScalar(1 - smooth(feed, 0.01, 0.085))
    let x = 0.079,
      z = 0,
      drop = 0
    for (let i = 0; i < path.length; i++) {
      const u = i / (path.length - 1)
      const d = length * u
      const rem = max(0, d - length * feed)
      const angle =
        (0.32 + 0.56 * speed) * sin(11 * d - m.clock * 8.6 * speed) +
        0.15 * sin(7 * d + m.clock * 13.7) * speed
      const stride = min(length / (path.length - 1), rem)
      const height = radius(d).h
      const ground = max(0, y - height)
      // Follow gravity out of the jaws, easing onto the soil. Spend each
      // segment's length once between its drop and horizontal travel.
      const fall = rem * 0.92
      const round = min(0.11, ground * 0.37)
      const delta = max(0, round - abs(ground - fall))
      const dip = min(ground, fall) - (delta * delta) / (4 * round + 0.00001)
      const horizontal = Math.sqrt(max(0, stride ** 2 - (dip - drop) ** 2))
      drop = dip
      x += cos(angle) * horizontal
      z += sin(angle) * horizontal
      path[i].set(
        x + max(-0.145, min(0, d - length * feed)),
        -dip + 0.007 * (1 + sin(m.clock * 18 + d * 5)) * speed,
        z
      )
    }
    deform(PI, radius)
  }
}

export function createSnakePrey(root, id, size) {
  if (id === 'cobra') return snakePrey(root)
  const rabbit = mammal(root, false, size),
    rat = mammal(root, true, size)
  return (a) => {
    const active = !!a.meal
    const rodent = active && a.meal.food.toLowerCase().includes('rat')
    rabbit(a, active && !rodent)
    rat(a, active && rodent)
  }
}
