import * as T from 'three'
import { createSnakePrey } from './snakePrey.js'
import { spine } from './snakeSkin.js'
import { jaws } from './snakeHead.js'

const { abs, cos, sin, PI, min, max, hypot } = Math
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const mix = T.MathUtils.lerp
const V = () => new T.Vector3()
const shape = {
  anaconda: { length: 9.4, radius: 0.215, size: 1, width: 1.03, alert: 0.32, offset: 1.71 },
  reticulated: { length: 10.3, radius: 0.167, size: 0.995, width: 0.99, alert: 0.48, offset: 3.48 },
  rockpython: { length: 8.6, radius: 0.186, size: 0.9, width: 0.94, alert: 0.42, offset: 5.16 },
  cobra: { length: 6.4, radius: 0.091, size: 0.72, width: 0.67, alert: 1.61, offset: 0.22 },
}
export function initSnake(a) {
  a.feeding = { pulse: 0, coil: 0, sweep: 0, gulp: 0, swallowed: 0, hood: 0 }
  a.meals ??= 0
  a.time ??= 0
  stepSnake(a, 0)
  return a
}
export function feedSnake(a, food) {
  if (a.meal || ![...(a.h.live || []), ...a.h.food].includes(food)) return false
  const live = !!a.h.live?.includes(food)
  a.meal = { stage: 'hunt', age: 0, food, live, phase: 'Watching', x: 0, y: 0, z: 0, clock: 0 }
  stepSnake(a, 0)
  return true
}
export function snakeLabel(a) {
  return a.meal?.phase || (a.h.id === 'cobra' ? 'Surveying' : 'Resting')
}
export function stepSnake(a, dt) {
  const id = a.h.id,
    spec = shape[id],
    cobra = id === 'cobra'
  const f = a.feeding
  a.time += dt
  const u = a.time + spec.offset
  const sway = sin(0.71 * u + 0.38 * sin(0.55 * u)),
    breath = sin(1.83 * u)
  const display = 0.5 + 0.5 * cos(0.45 * u)
  a.x = -0.14 + 0.26 * sin(0.49 * u) + 0.11 * sway
  a.y = spec.alert * (0.83 + 0.27 * display) + 0.036 * breath
  a.z = -5.6 + 0.17 * cos(0.54 * u)
  a.yaw = (cobra ? 1.21 : 0.537) + 0.354 * sway
  a.pitch = 0.052 * cos(0.69 * u) - (cobra ? 0.162 : 0.048)
  a.roll = 0.062 * sin(0.62 * u)
  a.bite = a.eat = 0
  f.hood = cobra ? 0.34 + 0.64 * display : 0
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
  if (t >= done + 1.91) {
    a.meal = null
    a.meals++
    return
  }
  const respond = smooth(m.clock, 0, 1.08) * (1 - smooth(t, done + 0.1, done + 1.91))
  const lunge = smooth(t, -0.256, 0),
    retract = smooth(t, 0.06, 1.48)
  const releaseCoil = smooth(t, release - 0.94, release + 0.12)
  const watch = smooth(t, -1.18, -0.27)
  const rat = m.food.toLowerCase().includes('rat')
  const height = cobra ? 0.054 : rat ? 0.129 : 0.183
  const intake = smooth(t, release, done)
  const walking = smooth(t, release - 0.39, release + 0.21) * (1 - smooth(t, done - 0.38, done + 0.26))
  const align = sin(3.16 * m.clock) * (1 - watch) * 0.27
  f.coil = !cobra && m.live ? smooth(t, 0.32, 1.21) * (1 - releaseCoil) : 0
  f.sweep = !cobra && m.live ? smooth(t, 0.04, 0.66) * (1 - smooth(t, release - 0.25, release + 0.61)) : 0
  f.hood = cobra ? mix(f.hood, (0.7 + 0.3 * watch) * (1 - 0.91 * lunge), respond) : 0
  f.swallowed = intake
  f.pulse = sin((t - release) * 9.6) * walking
  f.gulp = smooth(t, release + 0.09, release + 1.34) * (1 - smooth(t, done + 0.09, done + 1.88))
  const brace = (1 - lunge) * watch
  const lift = smooth(t, 0.04, 1.25)
  const restLift = cobra ? 0.64 : 0.39
  const closed = cobra ? 0.167 : 0.203
  const jaw = smooth(t, -0.321, -0.036) * (1 - smooth(t, 0.026, 0.148))
  a.bite =
    (0.88 * jaw + closed * lunge + ((cobra ? 0.044 : 0.174) + 0.046 * abs(f.pulse)) * walking) *
    (1 - smooth(t, done, done + 0.33))
  a.eat = intake
  const poised = spec.alert * (cobra ? 0.88 : 1.28) + brace * (cobra ? 0.23 : 0.06)
  a.x = mix(
    a.x,
    -0.12 - 0.34 * brace + 1.19 * lunge - 1.22 * retract + 0.065 * f.pulse + 0.103 * walking,
    respond
  )
  a.y = mix(
    a.y,
    mix(poised + 0.03 * breath, height + 0.086, lunge) +
      lift * (restLift - height) +
      0.13 * walking +
      0.028 * abs(f.pulse),
    respond
  )
  a.z = mix(a.z, -5.44 - 0.16 * brace + 0.254 * lunge - 0.133 * retract + 0.062 * f.pulse, respond)
  a.yaw = mix(a.yaw, 0.31 + align + 0.11 * retract + 0.095 * f.pulse, respond)
  a.pitch = mix(a.pitch, -0.103 - 0.12 * brace + 0.193 * lift + 0.142 * walking - 0.083 * f.pulse, respond)
  a.roll = mix(a.roll, -0.19 * f.coil + 0.16 * f.pulse, respond)
  // The lower jaw rotates down nearly to ground level at full gape.
  // Keep the skull high until the jaw has started closing around prey.
  a.y = max(a.y, spec.size * (0.088 + 0.244 * a.bite))
  const anchor = 0.331 * spec.size
  const run = m.live ? 1 - smooth(m.clock, 0, strike - 0.046) : 0
  m.x = 1.07 + anchor * cos(0.31) + run * 2.62
  m.y = height - (m.live || cobra ? 0 : rat ? 0.046 : 0.061)
  m.z = -5.186 + anchor * sin(0.31) + run * (sin(m.clock * 2.6) * 0.31 - 0.35)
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

// The neck sweeps over the catch before a smaller inner turn braces it
// from below. Coordinates are in the local strike frame. Each row maps
// a point of the resting S-bend to its destination around the prey.
const loops = [
  [-0.44, 0, -0.36, -0.34, 0.28, -0.22],
  [-0.73, 0, -0.73, -0.29, 0.21, -0.51],
  [-0.68, 0, -1.09, -0.04, 0.2, -0.59],
  [-0.44, 0, -1.32, 0.23, 0.2, -0.57],
  [-0.12, 0, -1.46, 0.45, 0.16, -0.44],
  [0.15, 0, -1.49, 0.53, 0.14, -0.22],
  [0.36, 0, -1.46, 0.57, 0.14, 0.0],
  [0.54, 0, -1.43, 0.59, 0.2, 0.19],
  [0.76, 0, -1.38, 0.64, 0.41, 0.24],
  [0.93, 0, -1.33, 0.66, 0.57, 0.17],
  [1.11, 0, -1.32, 0.69, 0.62, -0.02],
  [1.32, 0, -1.33, 0.72, 0.52, -0.23],
  [1.57, 0, -1.42, 0.77, 0.31, -0.34],
  [1.81, 0, -1.71, 0.93, 0.17, -0.56],
  [1.8, 0, -2.02, 1.33, 0.17, -0.72],
  [1.61, 0, -2.29, 1.58, 0.17, -1.06],
  [1.23, 0, -2.39, 1.47, 0.17, -1.55],
  [0.55, 0, -2.42, 1.12, 0.16, -1.89],
  [-0.12, 0, -2.39, 0.56, 0.17, -2.2],
  [-0.78, 0, -2.25, -0.21, 0.18, -2.22],
  [-1.61, 0, -1.92, -1.09, 0.18, -2.05],
  [-2.09, 0, -1.21, -1.81, 0.18, -1.76],
  [-2.01, 0, -0.38, -2.44, 0.17, -1.09],
  [-1.37, 0, 0.35, -2.37, 0.17, 0.21],
  [0.09, 0, 0.87, -1.75, 0.17, 0.71],
  [1.29, 0, 0.84, -0.51, 0.08, 0.97],
  [2.16, 0, 0.44, 0.43, 0.02, 1.11],
]
const cobraPosture = [
  [-0.2, 0.89, 0.0],
  [-0.27, 0.68, -0.07],
  [-0.35, 0.42, -0.06],
  [-0.51, 0.18, 0.04],
  [-0.69, 0.04, 0.35],
  [-0.91, 0, 0.52],
  [-1.28, 0, 0.47],
  [-1.59, 0, 0.24],
  [-1.68, 0, -0.18],
  [-1.43, 0, -0.66],
  [-0.88, 0, -0.92],
  [-0.36, 0, -0.94],
  [0.19, 0, -0.89],
  [0.72, 0, -1.15],
  [1.11, 0, -1.53],
  [1.01, 0, -2.01],
  [0.55, 0, -2.49],
  [-0.18, 0, -2.67],
  [-1.43, 0, -2.42],
  [-2.51, 0, -2.03],
  [-3.35, 0, -2.22],
]

function body(root, h, spec) {
  const cobra = h.id === 'cobra'
  const { length, radius, size } = spec
  const { deform, path, mesh } = spine(root, h.id, length)
  const guides = Array.from({ length: 2 + (cobra ? cobraPosture.length : loops.length) }, V)
  const arc = new T.CatmullRomCurve3(guides)
  arc.arcLengthDivisions = 310
  const profile = { w: 0.1, h: 0.1 }
  let state
  function section(s) {
    const u = s / length,
      f = state.feeding
    const front = smooth(u, 0.013, cobra ? 0.27 : 0.39)
    const neck = 0.09 * size
    const taper = (1 - 0.29 * smooth(u, 0.51, 0.866)) * (1 - 0.996 * smooth(u, 0.77, 1.03))
    const breathing = 1 + 0.019 * sin(state.time * 1.92 - s * 0.67) * sin(u * PI)
    const pulse = Math.exp(-((s - (0.03 + 2.44 * f.swallowed)) ** 2) / 0.119)
    const width = taper * mix(neck, radius, front) * breathing + 0.052 * f.gulp * pulse
    const flare = cobra ? smooth(s, 0.055, 0.38) * (1 - smooth(s, 0.41, 1.03)) * f.hood : 0
    profile.w = width + 0.175 * flare
    profile.h = width * (0.925 - 0.31 * flare)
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
    if (cobra) {
      for (let i = 0; i < cobraPosture.length; i++) {
        const [x, y, z] = cobraPosture[i]
        const damp = 1 - smooth(i, 2, 8)
        const flex = 0.079 * sin(0.64 * t - 0.48 * i) * smooth(i, 0.91, 5)
        const rise = smooth(a.y, 0.27, 1.14)
        const px = x * (1 + 0.27 * (1 - rise))
        const baseX = a.x * damp - 0.11 * (1 - damp)
        const baseZ = mix(-5.56, a.z, damp)
        // Bend away from the head, then settle into a ground coil.
        const turn = a.yaw * (1 - smooth(i, 1.8, 6))
        guides[i + 2].set(
          baseX + px * cos(turn) - z * sin(turn) + flex,
          a.y * y + 0.032 * (1 - y),
          baseZ + px * sin(turn) + z * cos(turn) + flex * 0.37
        )
      }
    } else {
      const tension = 0.0076 + 0.0047 * f.coil
      for (let i = 0; i < loops.length; i++) {
        const [x, , z, bx, by, bz] = loops[i]
        const weight = 1 - smooth(i, -0.71, 6.1)
        const slide = 0.124 * sin(0.72 * t - 0.65 * i) + 0.063 * sin(1.06 * t - 0.42 * i)
        const sway = 0.119 * cos(0.63 * t - 0.39 * i)
        const X = x + slide + 0.94 * a.x * weight - 0.09 * (1 - weight)
        const Y = max(0, (a.y + 0.025) * (1 - smooth(i, -1.5, 1.9)))
        const Z = -5.61 + z + sway + (a.z + 5.61) * weight
        // A moving loop clears the prey before tightening across it.
        const draw = f.sweep * (1 - f.coil)
        const lift = smooth(i, 6, 8) * (1 - smooth(i, 12, 14))
        const ripple = 0.014 * sin(9 * t - 0.31 * i) * f.coil
        const wx = bx * size + (bx > 0 ? 0.09 * draw : 0)
        const wz = bz * (0.929 + 0.25 * draw) + ripple
        const Y2 = by * size + tension + lift * 0.35 * draw
        const curl = f.coil + 0.9 * draw
        guides[i + 2].set(
          mix(X, head.x + wx * c - wz * s, curl),
          mix(Y, Y2, curl),
          mix(Z, head.z + wx * s + wz * c, curl)
        )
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
    const t = (a.time + spec.offset) % 2.94
    const flick = smooth(t, 0.15, 0.24) * (1 - smooth(t, 0.53, 0.74)) * (0.73 + 0.27 * sin(t * 31))
    head.pose(a, a.bite > 0.01 ? 0 : flick)
    animate(a)
    prey(a)
  }
  return { root, update }
}
