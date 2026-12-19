import * as T from 'three'
import { createGroup } from './groups.js'
import { createPreyDisplay } from './prey.js'
import { immerseShark } from './ocean.js'
import { buildWorld } from './environment.js'
import { createAquatic } from './aquatics.js'
import { createCat } from './cats.js'
import { createMegafauna } from './megafauna.js'
import {
  habitats,
  trail,
  newAnimal,
  clamp,
  damp,
  angle,
  nearest,
  ground,
  toss,
  act,
  step,
  label,
} from './simulation.js'
import { mealDisplay } from './food.js'
import { interfaceFor } from './ui.js'

const { max, min, hypot, cos, sin, atan2, PI } = Math
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(47, 1, 0.045, 106)
const animals = habitats.map(newAnimal),
  rigs = []
let displayPrey
const $ = (s) => document.getElementById(s)
let renderer,
  world,
  ui,
  mode = 0,
  index = 0,
  playing = false,
  time = 0,
  slow = 0
let tracking = false,
  visitor,
  azimuth,
  elevation,
  distance,
  zoom = 1
const focus = new T.Vector3(),
  cameraTarget = new T.Vector3()
const displayMeal = mealDisplay(scene)
const motion = { keys: {}, dx: 0, dy: 0, held: false }
async function load(i) {
  const h = habitats[i]
  const create = [createAquatic, createCat, createCat, createMegafauna, createMegafauna, createAquatic][i]
  const rig = await create(h.id)
  if (h.ocean) immerseShark(rig.root)
  if (!rig.contacts) {
    rig.contacts = []
    rig.root.traverse((node) => {
      if (node.userData.stance) rig.contacts.push(node.userData.stance)
    })
  }
  rig.group = await createGroup(h, rig)
  const a = animals[i]
  rig.update(0, a)
  rig.group.update(0, a)
  rig.root.position.set(h.x + a.x, a.y, a.z)
  rig.root.rotation.y = -a.yaw
  rigs[i] = rig
  scene.add(rig.root, rig.group.root)
}
function report(e) {
  console.error(e)
  $('error').hidden = false
  $('errorText').textContent = renderer
    ? 'A zoo asset could not load. Check your connection and try again.'
    : 'This 3D tour needs WebGL 2. Enable hardware acceleration or try another browser.'
  $('loading').hidden = true
}
function resize() {
  camera.aspect = innerWidth / innerHeight
  renderer.setSize(innerWidth, innerHeight, false)
  renderer.setPixelRatio(
    min(devicePixelRatio, 1.68, Math.sqrt((slow ? 1050000 : 2150000) / (innerWidth * innerHeight)))
  )
  camera.updateProjectionMatrix()
}
function select(i) {
  index = i
  ui.location(habitats[i], i, playing)
  resetFocus()
}
function jump(i) {
  Object.assign(motion, { keys: {}, dx: 0, dy: 0, held: false })
  const a = animals[i],
    h = a.h
  playing = false
  mode = 0
  Object.assign(a, newAnimal(h), { meals: a.meals })
  tracking = true
  const z = camera.aspect < 0.94 ? ([0, 3, 5].includes(i) ? 3.06 : 2.28) : 2.08
  visitor = {
    x: h.x,
    z,
    yaw: 0,
    pitch: atan2(a.y + h.height - 1.91, z - a.z),
    walk: 0,
  }
  zoom = 1
  select(i)
}
function switchMode() {
  if (!rigs[index]) return
  playing = !playing
  zoom = 1
  tracking = true
  const a = animals[index]
  if (!playing) {
    visitor.yaw = atan2(a.h.x + a.x - visitor.x, visitor.z - a.z)
    visitor.pitch = atan2(a.y + a.h.height - 1.91, hypot(a.h.x + a.x - visitor.x, visitor.z - a.z))
    a.wait = 2
  }
  ui.location(a.h, index, playing)
  mode = 0
  resetFocus()
}
function resetFocus() {
  const a = animals[index]
  focus.set(a.h.x + a.x, a.y + a.h.height, a.z)
  azimuth = playing ? 1.46 : 1.14
  elevation = a.h.ocean ? 0.06 : 0.29
  distance = [6.4, 4.45, 4.55, 8.7, 6.3, 7.65][index]
  ui.view(mode)
}
function changeCamera(choice) {
  mode = Number.isInteger(choice) ? choice : (mode + 1) % 5
  zoom = 1
  tracking = true
  resetFocus()
  if (mode === 1) azimuth = animals[index].yaw + PI - 0.32
  if (mode === 2) azimuth = animals[index].yaw + 0.98
  if (mode === 3) azimuth = 0.285
  if (mode) elevation = [0, 0.25, 0.11, 0.285, 1.41][mode]
}
function look(dx, dy) {
  tracking = false
  if (playing || mode) {
    azimuth += dx * 0.006
    elevation = clamp(elevation + dy * 0.006, animals[index].h.ocean ? -0.78 : 0.07, 1.5)
  } else {
    visitor.yaw = angle(visitor.yaw - dx * 0.005)
    visitor.pitch = clamp(visitor.pitch + dy * 0.004, -1.33, 1.2)
  }
}
function feed(food) {
  const a = animals[index]
  if (toss(a, food)) {
    tracking = true
    ui.toast(a.meal.live ? food + ' released' : 'Keeper throwing ' + food.toLowerCase())
    const narrowHunt = a.meal.live && camera.aspect < 0.82
    if (!playing && !mode && (narrowHunt || Math.abs(visitor.x - a.h.x) > 10)) {
      changeCamera(1)
      if (narrowHunt) azimuth = atan2(a.meal.z - a.z, a.meal.x - a.x) + PI - 0.14
    }
    if (!playing && !mode) {
      visitor.yaw = atan2(a.h.x + a.x - visitor.x, visitor.z - a.z)
      zoom = 1
    }
  }
}
function walk(dt, drive, side, run) {
  const v = visitor,
    k = motion.keys
  if (mode && (drive || side || k.ArrowRight || k.ArrowLeft)) changeCamera(0)
  v.yaw = angle(v.yaw + ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * 1.69 * dt)
  const len = hypot(drive, side),
    d = (dt * (run ? 7.3 : 4.3)) / max(1, len)
  v.x = clamp(v.x + (drive * sin(v.yaw) + side * cos(v.yaw)) * d, trail.left, trail.right)
  v.z = clamp(v.z + (-drive * cos(v.yaw) + side * sin(v.yaw)) * d, trail.near, trail.far)
  if (len > 0.1 || k.ArrowLeft || k.ArrowRight) {
    v.walk += dt * len * (run ? 13 : 9)
    tracking = false
  }
  if (nearest(v.x) !== index) select(nearest(v.x))
}
function view(dt) {
  const a = animals[index],
    h = a.h,
    v = visitor
  const hunting = a.meal?.live && a.meal.stage === 'hunt' && tracking
  const fov = clamp(48 + max(0, 1.4 - camera.aspect) * 29, 46, 80)
  camera.fov = damp(
    camera.fov,
    playing || mode
      ? mode === 3
        ? fov + 12
        : mode === 4
          ? fov + 9
          : fov + (hunting && !mode ? 6 : 0)
      : (fov + (hunting ? 12 : 0) + Math.abs(sin(v.yaw)) * 10) * zoom,
    15,
    dt
  )
  camera.updateProjectionMatrix()
  if (!playing && !mode) {
    if (tracking) {
      const x = h.x + a.x - v.x + (index === 0 ? -0.57 : 0) * cos(a.yaw),
        z = v.z - a.z
      const dx = hunting
        ? x * 0.62 + (h.x + a.meal.x - v.x) * 0.38
        : a.meal?.stage === 'flight'
          ? (h.x + a.meal.x - v.x) * 0.44 + x * 0.56
          : x
      const dz = hunting
        ? z * 0.62 + (v.z - a.meal.z) * 0.38
        : a.meal?.stage === 'flight'
          ? (v.z - a.meal.z) * 0.44 + z * 0.56
          : z
      const y = a.y + h.height - 1.91 + (a.meal?.stage === 'flight' ? 0.89 : 0)
      v.yaw += angle(atan2(dx, dz) - v.yaw) * (1 - Math.exp(-5 * dt))
      v.pitch = damp(v.pitch, atan2(y, hypot(dx, dz)) - (camera.aspect < 0.82 ? 0.096 : 0.056), 5, dt)
    }
    camera.position.set(v.x, 1.96 + 0.029 * sin(v.walk), v.z)
    camera.rotation.set(v.pitch, -v.yaw, 0, 'YXZ')
    return
  }
  if (mode === 1 && tracking) {
    const heading = hunting ? atan2(a.meal.z - a.z, a.meal.x - a.x) - 0.14 : a.yaw - 0.32
    azimuth += clamp(angle(heading + PI - azimuth) * (1 - Math.exp(-3.6 * dt)), -dt * 2.2, dt * 2.2)
  }
  if (mode === 2 && tracking) azimuth += angle(a.yaw + 0.98 - azimuth) * (1 - Math.exp(-3.6 * dt))
  const feeding = a.meal?.auto && tracking && mode === 0
  if (feeding) {
    const m = a.meal
    const heading = m.stage === 'eat' ? a.yaw : atan2(m.z - a.z, m.x - a.x)
    // Resist rapid camera reversals as prey jink. Keep the strike in profile.
    const side = (m.cameraSide ??= sin(azimuth - heading) > 0 ? 1 : -1)
    const wanted = heading + side * (m.live ? 1.6 : 1.79)
    azimuth += clamp(angle(wanted - azimuth) * (1 - Math.exp(-2 * dt)), -dt * 1.57, dt * 1.57)
    elevation = damp(elevation, h.ocean ? 0.137 : a.meal.stage === 'eat' ? 0.31 : 0.48, 3, dt)
  }
  const offset = h.id === 'crocodile' ? -0.39 : 0
  const target = cameraTarget.set(h.x + a.x + offset * cos(a.yaw), a.y + h.height, a.z + offset * sin(a.yaw))
  if (mode === 2) {
    const ahead = [1.03, 0.67, 0.71, 1.27, 0.87, 1.13][index]
    target.x = h.x + a.x + ahead * cos(a.yaw)
    target.z = a.z + ahead * sin(a.yaw)
    target.y += [-0.09, 0.028, 0.01, 0.24, 0.06, -0.12][index]
  }
  if (playing && !mode && !feeding) target.y -= 0.14
  if (mode === 3) {
    target.x = h.x + a.x * 0.76
    target.z = a.z * 0.8 - (h.ocean ? 3.7 : 2.6)
    target.y = h.ocean ? a.y : a.y + 1.06
  }
  if ((feeding && a.meal.stage !== 'eat') || (mode === 1 && hunting)) {
    const weight = mode === 1 ? 0.21 : hunting ? 0.48 : 0.38
    target.x += (h.x + a.meal.x - target.x) * weight
    target.z += (a.meal.z - target.z) * weight
  }
  focus.lerp(target, 1 - Math.exp(-7 * dt))
  const pursuit = feeding && a.meal.stage !== 'eat' ? hypot(a.meal.x - a.x, a.meal.z - a.z) : 0
  const wide = mode === 3,
    high = mode === 4
  const aspect = max(1, 0.84 / camera.aspect)
  const range = wide
    ? h.ocean
      ? 16.5
      : 13.6
    : high
      ? h.ocean
        ? 11
        : 27
      : mode === 2
        ? distance * [0.62, 0.68, 0.68, 0.73, 0.67, 0.62][index]
        : mode === 1
          ? distance * 1.18
          : distance + (hunting ? 0.61 : 0.42) * pursuit
  const d = range * zoom * (wide || high ? 1 : aspect)
  const w = h.ocean ? 31 : 17.35
  const ex = clamp(focus.x + d * cos(azimuth) * cos(elevation), h.x - w, h.x + w)
  const ez = clamp(focus.z + d * sin(azimuth) * cos(elevation), h.ocean ? -61 : -31, -1.24)
  const extra = max(0, d * cos(elevation) - hypot(ex - focus.x, ez - focus.z))
  const ey = clamp(
    focus.y + d * sin(elevation) + extra * (mode === 2 ? 0.41 : 0.82),
    max(h.ocean ? -6 : 0.39, ground(h, ex - h.x, ez) + 0.39),
    h.ocean ? 10.5 : 42
  )
  camera.position.set(ex, ey, ez)
  camera.lookAt(focus)
}
let previous = 0
function frame(ms) {
  const elapsed = previous ? clamp((ms - previous) / 1e3, 0.001, 0.15) : 0.016
  previous = ms
  const dt = ui.paused ? 0 : elapsed,
    k = motion.keys
  time += dt
  const drive = clamp(motion.dy + (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), -1, 1)
  const side = clamp(
    motion.dx + (k.KeyD || (playing && k.ArrowRight) ? 1 : 0) - (k.KeyA || (playing && k.ArrowLeft) ? 1 : 0),
    -1,
    1
  )
  const run = k.ShiftLeft || k.ShiftRight
  if (!playing) walk(dt, drive, side, run)
  for (const [i, a] of animals.entries()) {
    const active = i === index,
      rig = rigs[i]
    if (!rig) continue
    rig.group.root.visible = rig.root.visible =
      active || (Math.abs(a.h.x - visitor.x) < 37 && !playing && !mode)
    if (!rig.root.visible) continue
    if (active || a.meal || !a.h.ocean) {
      rig.root.position.set(a.h.x + a.x, a.y, a.z)
      const n = Math.ceil(dt / 0.025),
        count = a.meals
      for (let j = 0; j < n; j++) {
        step(
          a,
          dt / n,
          active && playing,
          playing && active ? drive : 0,
          playing && active ? side : 0,
          playing && active && motion.held,
          run
        )
        rig.update(dt / n, a)
      }
      rig.group.update(dt, a)
      if (active && count !== a.meals) ui.toast('Meal finished')
    }
    rig.root.position.set(a.h.x + a.x, a.y, a.z)
    rig.root.rotation.y = -a.yaw
  }
  const a = animals[index]
  displayMeal(a, rigs[index])
  displayPrey(a, rigs[index], $('blood').checked)
  world.update(index, playing || mode ? a.h.x : visitor.x, a, time, playing || mode !== 0, animals, rigs)
  view(elapsed)
  ui.tick(a, label(a), playing, !!rigs[index], visitor.yaw, !playing && hypot(side, drive) > 0.1, camera)
  renderer.render(scene, camera)
  if (!slow && time > 2 && time < 12 && elapsed > 0.07 && ++poorFrames > 14) {
    slow = 1
    resize()
  }
  requestAnimationFrame(frame)
}
let poorFrames = 0
async function init() {
  renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  resize()
  addEventListener('resize', resize)
  ui = interfaceFor({
    motion,
    jump,
    switchMode,
    changeCamera,
    look,
    feed,
    bite: () => act(animals[index]),
    zoom: (d) =>
      (zoom = clamp(zoom * Math.exp(d), playing || mode ? 0.43 : 0.41, playing || mode ? 2.15 : 1.17)),
  })
  // Resolve the whole park before enabling any navigation. The loading
  // overlay covers the real framebuffer, so shaders use the final colour space.
  let done = 0
  const loaded = () => progress(4 + ++done * 7, 'Loading habitats and wildlife')
  await Promise.all([
    buildWorld(scene).then((w) => {
      world = w
      loaded()
    }),
    createPreyDisplay(scene).then((show) => {
      displayPrey = show
      loaded()
    }),
    ...habitats.map((h, i) => load(i).then(loaded)),
  ])
  progress(63, 'Preparing textures')
  await repaint()
  world.prewarm(renderer)
  renderer.setPixelRatio(1)
  renderer.setSize(288, 180, false)
  // Submit a real draw of each view to allocate skin textures, buffers,
  // shadow maps and reflection targets before the first visit.
  for (const [i, h] of habitats.entries()) {
    displayPrey.warm(i === 0)
    progress(66 + 5 * i, 'Preparing ' + h.place.toLowerCase())
    await repaint()
    for (const [j, rig] of rigs.entries()) rig.root.visible = rig.group.root.visible = i === j
    const a = animals[i]
    world.update(i, h.x, a, 0, false, animals, rigs)
    camera.position.set(h.x, 1.96, 2.08)
    camera.lookAt(h.x + a.x, a.y + h.height, a.z)
    renderer.render(scene, camera)
  }
  progress(95, 'Opening the viewing galleries')
  for (const [i, x] of [
    [0, 22],
    [4, 211],
  ]) {
    await repaint()
    world.update(i, x, animals[i], 0, false, animals, rigs)
    camera.position.set(x, 1.96, 2.2)
    camera.lookAt(x + 15, 1.96, 2.2)
    renderer.render(scene, camera)
  }
  await waitForGPU()
  resize()
  jump(0)
  progress(100, 'Ready to explore')
  await repaint()
  frame(0)
  $('hud').inert = false
  $('loading').hidden = true
}
function progress(n, stage) {
  $('progress').value = n
  $('percent').textContent = n + '%'
  $('loadingStage').textContent = stage
}
function repaint() {
  return new Promise((resolve) => requestAnimationFrame(resolve))
}
async function waitForGPU() {
  const gl = renderer.getContext()
  const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!fence) return
  gl.flush()
  while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await repaint()
  gl.deleteSync(fence)
}
init().catch(report)
