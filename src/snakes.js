import * as T from 'three'
import { createSnakePrey } from './snakePrey.js'
import { spine } from './snakeSkin.js'
import { moveHead, trace, strikeSite, startTrail } from './snakeTrails.js'
import { jaws } from './snakeHead.js'

const { abs, cos, sin, PI, min, max, hypot } = Math
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const mix = T.MathUtils.lerp
const V = () => new T.Vector3()
const shape = {
  anaconda: {
    length: 9.4,
    radius: 0.222,
    size: 0.86,
    width: 0.77,
    speed: 0.46,
    rate: 0.187,
    phase: 0.91,
    alert: 0.32,
    offset: 1.71,
  },
  reticulated: {
    length: 10.3,
    radius: 0.168,
    size: 0.85,
    width: 0.731,
    speed: 0.66,
    rate: 0.243,
    phase: -0.3,
    alert: 0.48,
    offset: 3.48,
  },
  rockpython: {
    length: 8.6,
    radius: 0.186,
    size: 0.825,
    width: 0.755,
    speed: 0.43,
    rate: 0.155,
    phase: 1.67,
    alert: 0.42,
    offset: 5.16,
  },
  cobra: {
    length: 6.4,
    radius: 0.087,
    size: 0.665,
    width: 0.51,
    speed: 0.72,
    rate: 0.203,
    phase: 2.74,
    alert: 1.61,
    offset: 0.22,
  },
}
export function initSnake(a, random) {
  a.feeding = { pulse: 0, coil: 0, sweep: 0, gulp: 0, swallowed: 0, hood: 0 }
  if (random) startTrail(a, random)
  a.meals ??= 0
  a.time ??= 0
  stepSnake(a, 0)
  return a
}
export function feedSnake(a, food) {
  if (a.meal || ![...(a.h.live || []), ...a.h.food].includes(food)) return false
  const live = !!a.h.live?.includes(food)
  a.meal = {
    site: strikeSite(a),
    stage: 'hunt',
    age: 0,
    food,
    live,
    phase: 'Watching',
    x: 0,
    y: 0,
    z: 0,
    clock: 0,
  }
  stepSnake(a, 0)
  return true
}
export function snakeLabel(a) {
  return a.meal?.phase || a.feeding.activity
}
export function stepSnake(a, dt) {
  const id = a.h.id,
    spec = shape[id],
    cobra = id === 'cobra'
  const f = a.feeding
  a.time += dt
  const u = a.time + spec.offset
  const breath = sin(1.83 * u)
  moveHead(a, spec, dt)
  a.bite = a.eat = 0
  f.coil = f.sweep = f.pulse = f.gulp = f.swallowed = 0
  const m = a.meal
  if (!m) return
  m.clock += dt
  m.age += dt
  const strike = m.live ? 3.66 : 1.33
  const t = m.clock - strike
  const release = cobra ? 2.36 : m.live ? 4.24 : 1.29
  const digest = cobra ? 4.8 : 3.72
  const done = release + digest
  if (t >= done && !m.digesting) {
    m.digesting = true
    f.fullUntil = a.time + 13 + spec.offset
  }
  if (t >= done + 1.91) {
    a.meal = null
    a.meals++
    return
  }
  const respond = smooth(m.clock, 0, 1.08) * (1 - smooth(t, done + 0.1, done + 1.91))
  const lunge = smooth(t, -0.256, 0),
    retract = smooth(t, 0.06, 1.48)
  const releaseCoil = smooth(t, release - 1.29, release + 0.22)
  const watch = smooth(t, -1.18, -0.27)
  const rat = m.food.toLowerCase().includes('rat')
  const height = cobra ? 0.054 : rat ? 0.129 : 0.183
  const intake = smooth(t, release, done)
  const walking = smooth(t, release - 0.39, release + 0.21) * (1 - smooth(t, done - 0.38, done + 0.26))
  const align = sin(3.16 * m.clock) * (1 - watch) * 0.27
  f.coil = !cobra && m.live ? smooth(t, 0.51, 1.52) * (1 - releaseCoil) : 0
  f.sweep = !cobra && m.live ? smooth(t, 0.04, 1.23) * (1 - smooth(t, release - 1.05, release + 0.61)) : 0
  f.hood = cobra ? mix(f.hood, (0.7 + 0.3 * watch) * (1 - 0.91 * lunge), respond) : 0
  f.swallowed = intake
  f.pulse = sin((t - release) * 9.6) * walking
  f.gulp = smooth(t, release + 0.09, release + 1.34) * (1 - smooth(t, done + 0.09, done + 1.88))
  const brace = (1 - lunge) * watch
  const lift = smooth(t, 0.04, 1.25)
  const restLift = cobra ? 0.52 : rat ? 0.139 : 0.191
  const closed = cobra ? 0.167 : 0.203
  const jaw = smooth(t, -0.321, -0.036) * (1 - smooth(t, 0.026, 0.148))
  a.bite =
    (0.88 * jaw + closed * lunge + ((cobra ? 0.044 : 0.174) + 0.046 * abs(f.pulse)) * walking) *
    (1 - smooth(t, done, done + 0.33))
  a.eat = intake
  const poised = spec.alert * (cobra ? 0.88 : 1.28) + brace * (cobra ? 0.23 : 0.06)
  const site = m.site
  f.brace = brace
  const advance = -0.28 * brace + 1.02 * lunge - 1.1 * retract + 0.057 * f.pulse + 0.075 * walking
  const turn = site.yaw + align + 0.12 * retract + 0.087 * f.pulse
  const dx = site.originX + advance * cos(site.yaw)
  const dz = site.originZ + advance * sin(site.yaw)
  a.x = mix(a.x, dx, respond)
  a.y = mix(
    a.y,
    mix(poised + 0.03 * breath, height + 0.086, lunge) +
      lift * (restLift - height) +
      0.13 * walking +
      0.028 * abs(f.pulse),
    respond
  )
  a.z = mix(a.z, dz, respond)
  a.yaw += Math.atan2(sin(turn - a.yaw), cos(turn - a.yaw)) * respond
  a.pitch = mix(a.pitch, -0.103 - 0.12 * brace + 0.193 * lift + 0.142 * walking - 0.083 * f.pulse, respond)
  a.roll = mix(a.roll, -0.19 * f.coil + 0.16 * f.pulse, respond)
  // The lower jaw rotates down nearly to ground level at full gape.
  // Keep the skull high until the jaw has started closing around prey.
  a.y = max(a.y, spec.size * (0.088 + 0.244 * a.bite))
  const anchor = (cobra ? 0.35 : 0.331) * spec.size
  const run = m.live ? 1 - smooth(m.clock, 0, strike - 0.046) : 0
  const bend = 0.42 * sin(m.clock * 2.14) - 0.26
  m.x = site.x + anchor * cos(site.yaw) + run * site.entrance
  m.y = height - (m.live || cobra ? 0 : rat ? 0.046 : 0.061)
  m.z = site.z + anchor * sin(site.yaw) + run * bend
  const approach = site.entrance < 0 ? PI : 0
  m.yaw = site.yaw + Math.atan2(sin(approach - site.yaw), cos(approach - site.yaw)) * smooth(run, 0, 0.38)
  if (t >= 0) {
    m.stage = 'eat'
    m.age = t
    m.x = a.x + cos(a.yaw) * anchor
    m.z = a.z + sin(a.yaw) * anchor
    m.y = mix(m.y, a.y + sin(a.pitch) * anchor - 0.021, smooth(t, 0, 0.17))
    m.phase =
      t > done
        ? 'Swallowing'
        : t >= release
          ? 'Feeding'
          : !m.live
            ? 'Gripping'
            : cobra
              ? 'Envenomating'
              : 'Constricting'
  } else m.phase = t > -0.286 ? 'Striking' : watch > 0.36 ? 'Stalking' : 'Tracking'
}

// The two inner turns brace the catch. Only the forebody winds around
// the meal, leaving the heavy posterior section to follow its own trail.
const coil = [
  [-0.325, 0.28, -0.19],
  [-0.27, 0.198, -0.464],
  [-0.01, 0.166, -0.553],
  [0.283, 0.156, -0.528],
  [0.562, 0.154, -0.416],
  [0.696, 0.142, -0.232],
  [0.754, 0.134, -0.02],
  [0.776, 0.135, 0.176],
  [0.817, 0.281, 0.25],
  [0.843, 0.451, 0.203],
  [0.854, 0.498, 0.018],
  [0.836, 0.442, -0.19],
  [0.786, 0.35, -0.377],
  [0.77, 0.338, -0.62],
  [0.683, 0.282, -0.914],
  [0.504, 0.196, -1.118],
  [0.23, 0.175, -1.27],
  [-0.117, 0.168, -1.312],
  [-0.462, 0.16, -1.307],
  [-0.872, 0.163, -1.248],
  [-1.245, 0.181, -1.233],
  [-1.62, 0.184, -1.198],
  [-1.96, 0.197, -1.115],
]
function body(root, h, spec) {
  const cobra = h.id === 'cobra'
  const { length, radius, size } = spec
  const { deform, path, mesh } = spine(root, h.id, length)
  const guides = Array.from({ length: 62 }, V)
  const arc = new T.CatmullRomCurve3(guides)
  arc.arcLengthDivisions = 310
  const profile = { w: 0.1, h: 0.1 }
  let state
  function section(s) {
    const u = s / length,
      f = state.feeding
    const front = smooth(u, 0.013, cobra ? 0.27 : 0.39)
    const neck = (cobra ? 0.083 : 0.089) * size
    const taper = (1 - 0.29 * smooth(u, 0.51, 0.866)) * (1 - 0.996 * smooth(u, 0.77, 1.03))
    const breathing = 1 + 0.019 * sin(state.time * 1.92 - s * 0.67) * sin(u * PI)
    const pulse = Math.exp(-((s - (0.03 + 2.44 * f.swallowed)) ** 2) / 0.119)
    const width = taper * mix(neck, radius, front) * breathing + 0.052 * f.gulp * pulse
    const flare = cobra ? smooth(s, 0.055, 0.38) * (1 - smooth(s, 0.41, 1.03)) * f.hood : 0
    profile.w = width + 0.121 * flare
    profile.h = width * (0.886 - 0.23 * flare)
    return profile
  }
  // Project a soft contact strip under the whole body instead of pinning
  // an elliptical contact shadow under the moving head.
  const shade = contact(root, path.length)
  function update(a) {
    state = a
    const t = a.time + spec.offset
    const c = cos(a.yaw),
      s = sin(a.yaw)
    const f = a.feeding
    const head = guides[0].set(a.x + 0.045 * c, a.y + 0.007, a.z + 0.045 * s)
    guides[1].set(a.x - 0.108 * c, a.y - 0.108 * sin(a.pitch), a.z - 0.108 * s)
    const draw = f.sweep * (1 - f.coil)
    const curl = f.coil + 0.9 * draw
    const erect = cobra ? smooth(a.y, 0.23, 1.25) : 0
    for (let i = 0; i < guides.length - 2; i++) {
      const g = guides[i + 2]
      const d = 0.32 + 0.31 * i
      const neck = 1 - smooth(d, 0.08, 1.47)
      trace(g, a, a.distance - d)
      const bend =
        0.043 * sin(t * 0.84 - 0.77 * d) * smooth(d, 0.1, 1.1) * (1 - smooth(d, 1.1, 3.5)) +
        f.brace * 0.31 * sin(d * 4) * smooth(d, 0.04, 0.65) * (1 - smooth(d, 1.1, 2.1))
      const reach = (1 - 0.47 * erect) * d
      g.x = mix(g.x, a.x - reach * c, neck) - bend * s
      g.z = mix(g.z, a.z - reach * s, neck) + bend * c
      g.y = a.y * (1 - smooth(d, 0.12, 1.38 + 0.46 * erect))
      if (curl > 0 && i < coil.length) {
        const [x, y, z] = coil[i]
        const cross = smooth(i, 6, 8) * (1 - smooth(i, 12, 14))
        const wx = x * size + max(0, 0.09 * draw * Math.sign(x))
        const wz = z * (0.929 + 0.25 * draw) + 0.014 * sin(9 * t - 0.31 * i) * f.coil
        const lift = y * size + 0.012 + cross * 0.35 * draw
        const weight = curl * (1 - smooth(i, 12, 23))
        g.x = mix(g.x, head.x + wx * c - wz * s, weight)
        g.y = mix(g.y, lift, weight)
        g.z = mix(g.z, head.z + wx * s + wz * c, weight)
      }
    }
    // Reparameterise by distance on every pose. The horizontal waves can
    // change shape and the tail pays out the length needed for a strike.
    arc.updateArcLengths()
    const span = arc.getLength()
    for (let i = 0; i < path.length; i++) {
      const dist = (length * i) / (path.length - 1)
      const v = path[i]
      arc.getPointAt(Math.min(1, dist / span), v)
      const { h } = section(dist)
      v.y = max(h * 0.978, v.y)
    }
    deform(a.yaw, section, cobra)
    shade(path, section, length)
    return mesh
  }
  return update
}

function contact(root, n) {
  const plane = new T.BufferGeometry()
  const xz = new T.BufferAttribute(new Float32Array(n * 3 * 3), 3).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(n * 3 * 4), 4).setUsage(T.DynamicDrawUsage)
  const index = []
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < 2; j++) {
      const a = 3 * i + j
      index.push(a, a + 3, a + 1, a + 1, a + 3, a + 4)
    }
  plane.setAttribute('position', xz)
  plane.setAttribute('color', color)
  plane.setIndex(index)
  const shade = new T.Mesh(
    plane,
    new T.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    })
  )
  shade.frustumCulled = false
  root.add(shade)
  return (path, section, length) => {
    for (let i = 0; i < n; i++) {
      const p = path[i],
        prev = path[max(0, i - 1)],
        next = path[min(n - 1, i + 1)]
      const vx = next.x - prev.x,
        vz = next.z - prev.z
      const r = section((length * i) / (n - 1))
      const w = (1.52 * r.w) / max(0.001, hypot(vx, vz))
      for (let j = 0; j < 3; j++) {
        xz.setXYZ(i * 3 + j, p.x + (j - 1) * w * vz, 0.007, p.z - (j - 1) * w * vx)
        color.setXYZW(i * 3 + j, 0.017, 0.012, 0.009, j === 1 ? 0.65 * (1 - smooth(p.y, r.h, r.h + 0.31)) : 0)
      }
    }
    color.needsUpdate = xz.needsUpdate = true
  }
}

// The scene and its prey have one root so that visiting another habitat
// never detaches a partially swallowed meal from the jaws.
export function createSnake(h) {
  const root = new T.Group()
  const spec = shape[h.id]
  const head = jaws(root, h.id, spec.size, spec.width)
  const animate = body(root, h, spec)
  const prey = createSnakePrey(root, h.id, spec.size)
  function update(dt, a) {
    const t = (a.time + spec.offset + 0.39 * sin(0.86 * a.time)) % (h.id === 'cobra' ? 2.51 : 3.84)
    const flick = smooth(t, 0.15, 0.24) * (1 - smooth(t, 0.53, 0.74)) * (0.73 + 0.27 * sin(t * 31))
    head.pose(a, a.bite > 0.01 || (!a.meal && !a.speed && a.y < 0.16) ? 0 : flick)
    animate(a)
    prey(a)
  }
  return { root, update }
}
