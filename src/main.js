import * as T from 'three'
import { compact, lite, inBatches, readyToExplore } from './resources.js'
import { clearAngle, roster, cycleMember, control, playerSubject } from './player.js'
import { triggerLeap, leapLabel } from './leap.js'
import { toggleDive } from './dive.js'
import { createGrazer } from './grazerRig.js'
import { createBear } from './bears.js'
import { createSnake } from './snakes.js'
import { createButterflies } from './butterflies.js'
import { createAviary, viewsFor } from './aviary.js'
import { planTrails } from './trails.js'
import { climate } from './climate.js'
import { createCustomAnimal } from './customAnimal.js'
import { createGroup } from './groups.js'
import { createPreyDisplay } from './prey.js'
import { immerseShark } from './ocean.js'
import { buildWorld } from './environment.js'
import { createAquatic } from './aquatics.js'
import { createCat } from './cats.js'
import { createMegafauna } from './megafauna.js'
import {
  habitats,
  extent,
  newAnimal,
  startLife,
  clamp,
  smooth,
  damp,
  angle,
  ground,
  toss,
  act,
  step,
  label,
} from './simulation.js'
import { digestion, remaining } from './feeding.js'
import { handFeeding } from './handFeed.js'
import { mealDisplay } from './food.js'
import { pickEntrance } from './entrance.js'
import { interfaceFor } from './ui.js'

const { max, min, hypot, cos, sin, atan2, PI } = Math
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(47, 1, 0.045, 106)
const animals = habitats.map(newAnimal),
  rigs = []
const park = planTrails(habitats)
function position() {
  const site = park.stops[index]
  return { x: site.x + visitor.x - site.h.x, z: site.z + visitor.z, yaw: visitor.yaw }
}
function poseRoot(rig, a) {
  if (a.h.aviary || a.h.snake) rig.root.position.set(a.h.x, 0, 0)
  else {
    rig.root.position.set(a.h.x + a.x, a.y + (a.leap?.height || 0), a.z)
    rig.root.rotation.y = -a.yaw
  }
}
let displayPrey
let closeSide = 1
// Standing envelope, framing distance and visual centre of each body.
// A raised giraffe neck and a bounding buck need room above the withers.
const profile = {
  zebra: [1.73, 3.71, 0.23],
  giraffe: [5.2, 10.52, 0.49],
  stag: [1.91, 4.08, 0.21],
  panda: [0.99, 2.38, 0.17],
  kangaroo: [1.62, 3.41, -0.12],
  camel: [2.16, 4.63, 0.32],
}
let strideView = 0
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
  clearance = 0,
  distance,
  zoom = 1
const focus = new T.Vector3(),
  cameraTarget = new T.Vector3()
const displayMeal = mealDisplay(scene)
const showHand = handFeeding(scene)
const motion = { keys: {}, dx: 0, dy: 0, held: false, sprint: false }
async function load(i) {
  const h = habitats[i]
  const create =
    h.ocean || h.id === 'crocodile'
      ? createAquatic
      : h.id === 'lion' || h.id === 'tiger'
        ? createCat
        : createMegafauna
  const rig = h.model
    ? await createCustomAnimal(h)
    : h.grazer
      ? await createGrazer(h)
      : h.butterfly
        ? createButterflies(h)
        : h.aviary
          ? createAviary(h)
          : h.snake
            ? createSnake(h)
            : h.bear
              ? await createBear(h)
              : await create(h.id, h.variant)
  await rig.ready
  if (h.ocean) immerseShark(rig.root, h.id)
  if (!rig.contacts) {
    rig.contacts = []
    rig.root.traverse((node) => {
      if (node.userData.stance) rig.contacts.push(node.userData.stance)
    })
  }
  if (!rig.group) rig.group = await createGroup(h, rig)
  const a = animals[i]
  a.hunters = rig.group.members
  rig.update(0, a)
  rig.group.update(0, a)
  poseRoot(rig, a)
  rigs[i] = rig
  rig.anchor = new T.Group()
  rig.anchor.add(rig.root, rig.group.root)
  scene.add(rig.anchor)
}
let stopped = false
function lighterGraphics() {
  const url = new URL(location.href)
  url.searchParams.set('quality', 'lite')
  location.replace(url.href)
}
function graphicsFailure(event) {
  event?.preventDefault()
  if (stopped) return
  if (!lite) {
    stopped = true
    lighterGraphics()
  } else report(new Error('Graphics interrupted'), true)
}
function report(e, graphics = false) {
  if (stopped) return
  stopped = true
  console.error(e)
  $('panel').close()
  $('error').hidden = false
  $('errorText').textContent = graphics
    ? 'The browser stopped the 3D view. Close other tabs and try again.'
    : renderer
      ? 'A zoo asset could not load. Check your connection and try again.'
      : 'This 3D tour needs WebGL 2. Enable hardware acceleration or try another browser.'
  $('lighter').hidden = lite
  $('lighter').onclick = lighterGraphics
  $('hud').hidden = $('loading').hidden = true
}
function resize() {
  camera.aspect = innerWidth / innerHeight
  const pixels = lite ? 440000 : compact ? (slow ? 520000 : 880000) : slow ? 1050000 : 2150000
  const ratio = min(devicePixelRatio, lite ? 1.15 : 1.68, Math.sqrt(pixels / (innerWidth * innerHeight)))
  renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio)
  camera.updateProjectionMatrix()
}
function select(i) {
  index = i
  ui.location(animals[i], i, playing)
  resetFocus()
}
function jump(i) {
  if (playing) control(animals[index])
  Object.assign(motion, { keys: {}, dx: 0, dy: 0, held: false, sprint: false })
  const a = animals[i],
    h = a.h
  playing = false
  // The sixth viewpoint is unique to the aviaries. Keep all shared camera slots
  // across trail buttons, map visits and keyboard navigation.
  if (!h.aviary && mode > 4) mode = 4
  tracking = true
  followed = null
  chaseRange = 0
  const z = h.ocean
    ? 1.26
    : camera.aspect < 0.94
      ? h.id === 'crocodile' || h.id === 'elephant'
        ? 3.06
        : 2.28
      : 2.08
  // Arrive in the nearest clear pane, never behind a window support.
  const shift = h.ocean ? clamp(a.x, -4.3, 4.3) : h.snake ? clamp(a.x, -1.6, 1.6) : clamp(a.x, -3.5, 3.5)
  visitor = {
    x: h.x + shift,
    z,
    yaw: atan2(a.x - shift - (h.id === 'crocodile' ? 0.57 : 0) * cos(a.yaw), z - a.z),
    pitch: atan2(a.y + h.height - 1.91, hypot(a.x - shift, z - a.z)) - (camera.aspect < 0.82 ? 0.096 : 0.056),
    walk: 0,
  }
  zoom = 1
  select(i)
  if (mode || h.aviary) changeCamera(mode)
}
function switchMode() {
  if (!rigs[index]) return
  const h = habitats[index]
  if (h.aviary) return changeCamera()
  if (h.snake) return changeCamera(mode ? 0 : 2)
  playing = !playing
  zoom = 1
  tracking = true
  const a = animals[index]
  if (!playing) {
    const body = a.player || a
    visitor.yaw = atan2(h.x + body.x - visitor.x, visitor.z - body.z)
    visitor.pitch = atan2(
      body.y + h.height * (body.scale || 1) - 1.91,
      hypot(h.x + body.x - visitor.x, visitor.z - body.z)
    )
    tracking = !a.player
    control(a)
  }
  ui.location(a, index, playing)
  mode = 0
  resetFocus()
}
function cycle(delta) {
  const lead = animals[index]
  if (!playing || !lead.hunters.length) return
  cycleMember(lead, delta)
  followed = null
  chaseRange = 0
  changeCamera(mode)
  ui.player()
}
function leap() {
  const a = animals[index]
  if (!playing || a.meal || ui.paused) return
  triggerLeap(a.player || a, a.h)
}
function dive() {
  const a = animals[index]
  if (!playing || a.meal || ui.paused || !a.h.wet) return
  const body = a.player || a
  if (body.leap) return
  if (!toggleDive(body)) ui.toast('Move into deeper water to dive')
}
function resetFocus() {
  clearance = 0
  strideView = 0
  const a = playerSubject(animals[index])
  focus.set(a.h.x + a.x, a.y + a.h.height * (a.scale || 1), a.z)
  azimuth = playing ? 1.46 : 1.14
  elevation = a.h.ocean ? 0.06 : 0.29
  distance = a.h.grazer
    ? 2.8 + 2.45 * a.h.height
    : [6.4, 4.45, 4.55, 8.7, 6.3, 7.65, 6.6][a.h.slot] * (a.h.rigSize || 1)
  ui.view(mode)
}
function releaseHandCamera() {
  const meal = animals[index]?.meal
  if (meal?.hand) meal.watch = true
}
function changeCamera(choice) {
  releaseHandCamera()
  const h = habitats[index]
  const count = h.aviary ? viewsFor(h).length : 5
  mode = Number.isInteger(choice) ? choice : (mode + 1) % count
  zoom = 1
  tracking = true
  if (h.aviary) visitor.station = true
  resetFocus()
  if (h.aviary) {
    const {
      eye: [x, y, z],
      target: [tx, ty, tz],
    } = viewsFor(h)[mode]
    Object.assign(visitor, {
      station: true,
      x: h.x + x,
      z,
      yaw: atan2(tx - x, z - tz),
      pitch: atan2(ty - y, hypot(tx - x, tz - z)),
    })
    tracking = false
    zoom = viewsFor(h)[mode].zoom ?? (mode === 5 ? 1.07 : 0.92)
    return
  }
  if (h.snake) {
    azimuth = [0, 0.46, 1.16, 1.4, 1.58][mode]
    elevation = [0, 0.35, 0.22, 0.53, 1.46][mode]
    return
  }
  const body = animals[index].player || animals[index]
  if (mode === 1) azimuth = body.yaw + PI - 0.32
  if (mode === 2) {
    const yaw = body.yaw
    // Pick a side once per shot, favouring open water behind the shark.
    // Re-evaluating it during a turn would flip the camera across its face.
    const inside = h.grazer && body.z > -9
    const pickLeft = sin(yaw + 0.98) < sin(yaw - 0.98)
    closeSide = (inside && !pickLeft) || (h.ocean && pickLeft) ? -1 : 1
    azimuth = yaw + closeSide * 0.98
  }
  if (mode === 3) azimuth = 0.285
  if (mode) elevation = [0, 0.25, 0.11, 0.285, 1.41][mode]
}
function look(dx, dy) {
  releaseHandCamera()
  tracking = false
  if ((playing || mode) && !habitats[index].aviary) {
    azimuth += dx * 0.006
    elevation += clearance
    clearance = 0
    elevation = clamp(elevation + dy * 0.006, animals[index].h.ocean ? -0.78 : 0.07, 1.5)
  } else {
    visitor.yaw = angle(visitor.yaw - dx * 0.005)
    visitor.pitch = clamp(visitor.pitch + dy * 0.004, -1.33, 1.2)
  }
}
function feed(food) {
  const a = animals[index]
  if (a.h.aviary || !remaining(a)) return
  if (!playing && !mode && (Math.abs(visitor.x - a.h.x) > 11 || Math.abs(visitor.z - 3) > 4)) jump(index)
  if (toss(a, food)) {
    if (a.h.grazer) return ui.toast('Hold out the ' + food.toLowerCase())
    if (a.h.snake) {
      changeCamera(2)
      // Stay broadside to the strike and on the open side of the body.
      // Prefer the camera with room to pull back inside the planted margin.
      const bearing = a.meal.site.yaw
      const room = (angle) => {
        const x = a.x + 3.8 * cos(angle),
          z = a.z + 3.8 * sin(angle)
        return min(4.55 - Math.abs(x), z + 9.57, -1 - z)
      }
      const side = bearing + 1.47
      azimuth = room(side) >= room(side - PI) ? side : side - PI
      elevation = 0.36
      ui.toast(food + (a.meal.live ? ' released' : ' offered'))
      return
    }
    tracking = true
    ui.toast(a.meal.live ? food + ' released' : 'Keeper throwing ' + food.toLowerCase())
    const distant = !a.h.ocean && a.meal.z < -15
    const followHunt = a.meal.live && (camera.aspect < 0.82 || distant)
    if (!playing && !mode && (followHunt || Math.abs(visitor.x - a.h.x) > 10)) {
      changeCamera(1)
      if (followHunt) {
        const hunter = huntSubject(a)
        azimuth = atan2(a.meal.z - hunter.z, a.meal.x - hunter.x) + PI - 0.14
        if (!a.h.ocean) elevation = 0.43
      }
    }
    if (!playing && !mode) {
      visitor.yaw = atan2(a.h.x + a.x - visitor.x, visitor.z - a.z)
      zoom = 1
    }
  }
}
function walk(dt, drive, side, run) {
  const v = visitor
  if (!drive && !side) return
  releaseHandCamera()
  if (mode || (habitats[index].aviary && v.station)) {
    if (v.station && mode === 4) v.pitch = 0
    mode = 0
    zoom = 1
    v.station = false
    ui.view(mode)
  }
  const len = hypot(drive, side),
    d = (dt * (run ? 7.3 : 4.3)) / max(1, len)
  const p = position()
  const [x, z] = park.constrain(
    p.x + (drive * sin(v.yaw) + side * cos(v.yaw)) * d,
    p.z + (-drive * cos(v.yaw) + side * sin(v.yaw)) * d
  )
  const next = park.nearest(x, z),
    site = park.stops[next]
  v.x = site.h.x + x - site.x
  v.z = z - site.z
  if (next !== index) {
    v.station = false
    select(next)
  }
  if (len > 0.1) {
    v.walk += dt * len * (run ? 13 : 9)
    tracking = false
  }
}
// One prey and one feeding rig, regardless of which animal won. Preserve
// the enclosure clock so prey motion does not jump to a companion's idle phase.
function subject(lead, member) {
  if (!member || lead === member) return lead
  return { ...member, h: lead.h, time: lead.time, meal: lead.meal, eat: lead.eat, roll: lead.roll }
}
let followed,
  chaseRange = 0
function huntSubject(lead) {
  const m = lead.meal
  if (m?.hand) return { ...playerSubject(lead), meal: null }
  if (playing) {
    // Don't transfer the controls or the camera when another hunter wins.
    const body = playerSubject(lead)
    const eating = m && (!m.live || m.stage === 'eat')
    const other = eating && (m.recipient || m.winner || lead) !== (lead.player || lead)
    if (other || (m?.live && lead.player?.manual > 0)) return { ...body, meal: null, roll: 0, eat: 0 }
    return body
  }
  if (tracking && m?.recipient) return playerSubject({ ...lead, player: m.recipient })
  if (!tracking || !m?.live || !lead.hunters.length || (!m.auto && !m.winner)) {
    followed = null
    return lead
  }
  if (m.winner || m.stage === 'eat') return subject(lead, m.winner)
  // Follow a close interception. Hysteresis prevents alternating between
  // two nearly equidistant hunters at consecutive frames.
  const gap = (b) => hypot(m.x - b.x, m.z - b.z) - lead.h.reach * (b.scale || 1)
  if (!followed || !lead.hunters.includes(followed)) followed = lead
  let best = gap(followed)
  for (const hunter of [lead, ...lead.hunters]) {
    const d = gap(hunter)
    if (d < 4.3 && d + 1.2 < best) {
      followed = hunter
      best = d
    }
  }
  return subject(lead, followed)
}
// Score possible sightlines to the bite, sampling each intervening
// cat from haunch to muzzle. Prefer the present side to avoid whipping
// across the kill when two hunters arrive together.
function catchView(a, heading, side) {
  const lead = animals[index],
    m = a.meal
  const blockers = [lead, ...lead.hunters].filter((b) => b.rig !== a.rig)
  function obstruction(yaw) {
    let block = 0
    for (const b of blockers) {
      for (const along of [-0.48, 0, 0.45, 0.88]) {
        const dx = b.x - m.x + cos(b.yaw) * along,
          dz = b.z - m.z + sin(b.yaw) * along
        const depth = dx * cos(yaw) + dz * sin(yaw)
        if (depth < 0.12 || depth > 3.5) continue
        const offset = Math.abs(dx * sin(yaw) - dz * cos(yaw))
        block = max(block, clamp((0.99 - offset) / 0.67) * clamp((3.5 - depth) / 1.65))
      }
    }
    return block
  }
  let best = Infinity,
    yaw
  for (const offset of [1.55, 1.15, 0.86, 1.91, 0.57, 2.23]) {
    const candidate = heading + side * offset
    const score =
      2.9 * obstruction(candidate) +
      Math.abs(angle(candidate - azimuth)) * 0.35 +
      Math.abs(offset - 1.46) * 0.62
    if (score < best) {
      best = score
      yaw = candidate
    }
  }
  return { yaw, elevation: 0.4 + 0.54 * obstruction(azimuth) }
}
let lens = camera.fov
function view(dt) {
  const a = huntSubject(animals[index]),
    h = a.h,
    v = visitor
  const hunting = !h.snake && a.meal?.live && a.meal.stage === 'hunt' && tracking
  const fov = clamp(48 + max(0, 1.4 - camera.aspect) * 29, 46, 80)
  // Ease the focal length with range in the automatic viewing bay. Walking,
  // looking around and selecting a camera restore the ordinary lens.
  let autoLens = 1
  if (tracking && !playing && !mode && !a.meal && (h.ocean || h.bear || h.grazer)) {
    const range = hypot(a.x + h.x - v.x, v.z - a.z, 1.96 - a.y - h.height)
    autoLens = clamp((h.ocean ? 8.7 : 8.2) / range, h.ocean ? 0.42 : 0.64, 1)
    if (h.grazer) autoLens = clamp((3.1 + 2.69 * h.height) / range, 0.31, 1)
    if (h.ocean && camera.aspect < 1) {
      const span = (h.rigSize || 1) * 3.44
      const fit = (360 / PI) * atan2(span, range * camera.aspect)
      autoLens = max(autoLens, min(fit, 98) / fov)
    }
  }
  // Frame large prey and the approaching hunter together from the path.
  // A user drag releases tracking. The wheel still scales this focal length.
  const largePrey = a.meal?.food === 'Goat' || a.meal?.food === 'Deer'
  const observe = tracking && !playing && !mode && largePrey
  if (observe) {
    const m = a.meal
    const range = hypot(a.x + h.x - v.x, v.z - a.z)
    const gap = hunting ? hypot(a.x - m.x, a.z - m.z) : 0
    const room = h.wet ? 5.32 : 4.34
    const lensWidth = (360 / PI) * atan2(0.5 * (room + gap * 1.29), range * camera.aspect)
    autoLens = clamp(lensWidth / fov, 0.32, 1)
  }
  lens = damp(
    lens,
    (playing || mode) && !h.aviary
      ? mode === 3
        ? fov + 12
        : mode === 4
          ? fov + 9
          : fov + (hunting && !mode ? 6 : 0)
      : (fov + (hunting ? 12 : 0) + Math.abs(sin(v.yaw)) * 10) * zoom * autoLens,
    observe ? 3.7 : 15,
    dt
  )
  if (!playing && (!mode || h.aviary)) {
    camera.fov = lens
    camera.updateProjectionMatrix()
    if (tracking) {
      const reach = observe && !hunting ? h.reach * 0.74 : h.id === 'crocodile' ? -0.57 : 0
      const x = h.x + a.x - v.x + reach * cos(a.yaw),
        z = v.z - a.z - reach * sin(a.yaw)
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
      const y =
        a.y +
        h.height * (a.scale || 1) -
        (a.rest || 0) * 0.34 -
        1.91 +
        (a.meal?.stage === 'flight' ? 0.89 : 0)
      v.yaw += angle(atan2(dx, dz) - v.yaw) * (1 - Math.exp(-5 * dt))
      v.pitch = damp(v.pitch, atan2(y, hypot(dx, dz)) - (camera.aspect < 0.82 ? 0.096 : 0.056), 5, dt)
    }
    const height = v.station && h.aviary ? viewsFor(h)[mode].eye[1] : 1.96 + 0.029 * sin(v.walk)
    camera.position.set(v.x, height, v.z)
    camera.rotation.set(v.pitch, -v.yaw, 0, 'YXZ')
    return
  }
  if (h.snake) {
    const cobra = h.id === 'cobra'
    const close = mode === 2
    const target = cameraTarget.set(
      h.x + a.x * (close ? 0.96 : 0.43),
      close ? a.y * 0.83 + 0.1 : cobra ? 0.78 : 0.36,
      a.z * (close ? 0.95 : 0.3) - 5.7 * (close ? 0.05 : 0.7)
    )
    const gap = close && a.meal?.stage === 'hunt' ? hypot(a.meal.x - a.x, a.meal.z - a.z) : 0
    if (gap) {
      target.x += 0.45 * (a.meal.x - a.x)
      target.z += 0.45 * (a.meal.z - a.z)
      target.y += 0.12 * (a.meal.y - target.y)
    }
    focus.lerp(target, 1 - Math.exp(-dt * 4.8))
    const d =
      [0, 4.6, cobra ? 3.55 : 3.05, 7.5, 6.6][mode] *
      zoom *
      (1 + 0.22 * max(0, gap - 1)) *
      max(1, 0.86 / camera.aspect)
    // Stay inside the planted rim. As the snake approaches a wall, lift
    // the lens over it instead of pushing the camera through the ferns.
    const x = focus.x - h.x
    const dx = clamp(x + d * cos(azimuth) * cos(elevation), -4.1, 4.1) - x
    const dz = clamp(focus.z + d * sin(azimuth) * cos(elevation), -9.08, -2.15) - focus.z
    const rise = Math.sqrt(max(0, d * d * cos(elevation) ** 2 - dx * dx - dz * dz))
    camera.position.set(focus.x + dx, focus.y + hypot(d * sin(elevation), 0.79 * rise), focus.z + dz)
    camera.lookAt(focus)
    camera.fov = lens
    camera.updateProjectionMatrix()
    return
  }
  if (mode === 1 && tracking) {
    // Let passing tuna cross the frame. Their bearing can reverse in a
    // fraction of a second while the shark is still gliding past.
    const heading = hunting && !h.ocean ? atan2(a.meal.z - a.z, a.meal.x - a.x) - 0.14 : a.yaw - 0.32
    azimuth += clamp(angle(heading + PI - azimuth) * (1 - Math.exp(-3.6 * dt)), -dt * 2.2, dt * 2.2)
  }
  const envelope = mode === 2 && h.grazer ? profile[h.id] : null
  if (envelope) {
    const moving = smooth(Math.abs(a.speed) / (0.82 * h.pace * (a.scale || 1)))
    strideView = damp(strideView, max(moving, a.leap ? 1 : 0), 4.1, dt)
  }
  if (mode === 2 && tracking) {
    const offset = 0.98 + (envelope ? 0.48 * strideView : 0)
    azimuth += angle(a.yaw + closeSide * offset - azimuth) * (1 - Math.exp(-3.6 * dt))
  }
  const feeding = a.meal?.auto && tracking && mode === 0
  if (feeding) {
    const m = a.meal
    const heading = m.stage === 'eat' || h.ocean ? a.yaw : atan2(m.z - a.z, m.x - a.x)
    // Resist rapid camera reversals as prey jink. Keep the strike in profile.
    const side = (m.cameraSide ??= sin(azimuth - heading) > 0 ? 1 : -1)
    const close = m.live && !h.ocean && !h.wet && (m.stage === 'eat' || hypot(m.x - a.x, m.z - a.z) < 2.8)
    const clear = close ? catchView(a, heading, side) : null
    const wanted = clear?.yaw ?? heading + side * (m.live ? 1.6 : 1.79)
    azimuth += clamp(angle(wanted - azimuth) * (1 - Math.exp(-2 * dt)), -dt * 1.57, dt * 1.57)
    elevation = damp(
      elevation,
      clear?.elevation ?? (h.ocean ? 0.137 : a.meal.stage === 'eat' ? 0.31 : 0.48),
      clear ? 5 : 3,
      dt
    )
  }
  const holding = a.meal?.live && a.meal.stage === 'eat' && tracking
  const offset = holding
    ? h.ocean
      ? 0.71
      : (a.scale || 1) * h.reach * 0.59
    : h.id === 'crocodile'
      ? -0.39
      : 0
  const target = cameraTarget.set(
    h.x + a.x + offset * cos(a.yaw),
    a.y +
      (a.leap?.height || 0) * 0.64 +
      h.height * (a.scale || 1) -
      (a.rest || 0) * 0.34 -
      (holding && !h.ocean ? 0.15 : 0),
    a.z + offset * sin(a.yaw)
  )
  if (envelope) {
    // Ease out to a side profile while moving so the complete footfall and
    // push-off stay visible. Lead the same focus filter used by Orbit.
    const [height, , centre] = envelope
    const scale = a.scale || 1
    const ahead = (centre + 0.24 * (1 - strideView) * h.height) * scale + a.speed / 7
    target.x += ahead * cos(a.yaw)
    target.z += ahead * sin(a.yaw)
    target.y =
      a.y +
      scale * height * (0.457 - 0.045 * strideView - (h.id === 'giraffe' ? 0 : 0.094 * (a.forage || 0))) +
      (a.leap?.height || 0) * 0.65
    if (h.id === 'kangaroo' && a.leap) {
      // Anticipate takeoff so the ears clear the HUD while the lens
      // catches up. Ease back before the feet reach the landing.
      target.y += 0.31 * scale * a.leap.lift * smooth((0.92 - a.leap.phase) / 0.56)
    }
  } else if (mode === 2) {
    const ahead =
      (a.scale || 1) *
      (h.id === 'crocodile' ? h.reach * 0.54 : [1.03, 0.67, 0.71, 1.27, 0.87, 1.13, 1.01][h.slot])
    target.x = h.x + a.x + ahead * cos(a.yaw)
    target.z = a.z + ahead * sin(a.yaw)
    target.y += [-0.09, 0.028, 0.01, 0.24, 0.06, -0.12, -0.084][h.slot]
  }
  if (playing && !mode && !feeding) {
    // The damped focus trails a running animal by roughly 1/7 second.
    // Lead the orbit by its current velocity so the muzzle stays in frame.
    target.x += (a.speed * cos(a.yaw)) / 7
    target.z += (a.speed * sin(a.yaw)) / 7
    target.y -= 0.14
  }
  if (mode === 3) {
    target.x = h.x + a.x * 0.76
    target.z = a.z * 0.8 - (h.ocean ? 3.7 : 2.6)
    target.y = h.ocean ? a.y : a.y + 1.06
  }
  // A fixed fraction of a long pursuit can send the animal below the
  // bottom of the screen, especially when the camera hits the front glass.
  const followGap = mode === 1 && hunting && !h.ocean ? hypot(a.meal.x - a.x, a.meal.z - a.z) : 0
  if ((feeding && a.meal.stage !== 'eat') || (mode === 1 && hunting)) {
    // Keep the hunter in shot during a long approach. Open up to both
    // animals when they are within striking distance.
    const weight = h.ocean
      ? min(mode === 1 ? 0.13 : 0.39, 2.94 / max(1, hypot(a.meal.x - a.x, a.meal.z - a.z)))
      : mode === 1
        ? min(0.21, 1.7 / max(1, followGap))
        : hunting
          ? 0.48
          : 0.38
    target.x += (h.x + a.meal.x - target.x) * weight
    target.z += (a.meal.z - target.z) * weight
  }
  let spread = feeding && a.meal.stage !== 'eat' ? hypot(a.meal.x - a.x, a.meal.z - a.z) : 0
  // Frame the pack while it spreads out, easing back to the muzzle as
  // the strike lands. Ignore distant bystanders outside the chase.
  if (feeding && hunting && !h.ocean) {
    const lead = animals[index],
      m = a.meal
    let left = m.x,
      right = m.x,
      back = m.z,
      front = m.z
    for (const hunter of [lead, ...lead.hunters]) {
      if (hypot(m.x - hunter.x, m.z - hunter.z) > 13 && hunter.rig !== a.rig) continue
      left = Math.min(left, hunter.x)
      right = max(right, hunter.x)
      back = Math.min(back, hunter.z)
      front = max(front, hunter.z)
    }
    const weight = 0.78 * (1 - m.strike)
    target.x += weight * (h.x + (left + right) * 0.5 - target.x)
    target.z += weight * ((back + front) * 0.5 - target.z)
    spread = max(spread, hypot(right - left, front - back) * (1 - m.strike * 0.58))
  }
  if (h.ocean && hunting && (mode === 1 || feeding)) target.y += (a.meal.y - a.y) * 0.41
  focus.lerp(target, 1 - Math.exp(-7 * dt))
  chaseRange = a.meal?.live ? damp(chaseRange, max(spread, followGap), 4.5, dt) : spread
  const pursuit = h.ocean ? min(10, chaseRange) : chaseRange
  const wide = mode === 3,
    high = mode === 4
  const aspect = max(1, (envelope && h.id === 'giraffe' ? 0.46 : 0.84) / camera.aspect)
  const range = wide
    ? h.ocean
      ? 16.5
      : 13.6
    : high
      ? h.ocean
        ? 11
        : 27
      : mode === 2
        ? envelope
          ? envelope[1] * (0.97 + 0.105 * strideView)
          : distance * [0.62, 0.68, 0.68, 0.73, 0.67, 0.62, 0.62][h.slot]
        : mode === 1
          ? distance * (1.18 + 0.25 * smooth((pursuit - 2) / 5))
          : distance + (hunting ? 0.61 : 0.42) * pursuit
  const framing = !playing || wide || high || hunting ? 1 : Math.pow(a.scale || 1, 0.78)
  const d = range * zoom * (wide || high ? 1 : aspect) * framing
  const w = h.ocean ? 31 : h.grazer ? 30 : 17.35
  const lead = animals[index]
  const check = playing && tracking && mode <= 2 && !feeding && lead.hunters.length
  // Raise the automatic camera above the glare as the animal sinks.
  // A manual orbit retains the player's angle throughout the dive.
  const diveRise = tracking && a.submersion ? max(0, 0.87 * a.submersion - elevation) : 0
  const rise = check ? max(diveRise, clearAngle(lead, focus, azimuth, d) - elevation) : diveRise
  clearance = damp(clearance, rise, rise > clearance ? 9 : 3, dt)
  const pitch = elevation + clearance
  const ex = clamp(focus.x + d * cos(azimuth) * cos(pitch), h.x - w, h.x + w)
  const ez = clamp(focus.z + d * sin(azimuth) * cos(pitch), h.ocean ? -61 : h.grazer ? -52 : -31, -1.24)
  const extra = max(0, d * cos(pitch) - hypot(ex - focus.x, ez - focus.z))
  const ey = clamp(
    focus.y + d * sin(pitch) + extra * (mode === 2 ? 0.41 : 0.82),
    max(h.ocean ? -6 : 0.39, ground(h, ex - h.x, ez) + 0.39),
    h.ocean ? 10.5 : 42
  )
  camera.position.set(ex, ey, ez)
  // Near the viewing wall a clipped camera arm shortens the shot. Recover
  // the requested scale without moving the camera through the glass.
  const correction =
    playing && !mode && (!feeding || h.ocean)
      ? clamp(d / max(0.1, camera.position.distanceTo(focus)), 1, 1.38)
      : 1
  camera.fov = min(86, (360 / PI) * Math.atan(Math.tan((lens * PI) / 360) * correction))
  camera.updateProjectionMatrix()
  camera.lookAt(focus)
}
let previous = 0
function frame(ms) {
  if (stopped) return
  const elapsed = previous ? clamp((ms - previous) / 1e3, 0.001, 0.15) : 0.016
  previous = ms
  // The map freezes the world. Keep the mixer current, but leave the GPU
  // free for the illustrated map and field guide.
  if (ui.paused) {
    const a = playerSubject(animals[index])
    ui.tick(a, label(a), playing, !!rigs[index], visitor.yaw, false, camera)
    requestAnimationFrame(frame)
    return
  }
  const dt = elapsed,
    k = motion.keys
  time += dt
  climate.advance(dt)
  const drive = clamp(motion.dy + (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), -1, 1)
  const side = clamp(
    motion.dx + (k.KeyD || (playing && k.ArrowRight) ? 1 : 0) - (k.KeyA || (playing && k.ArrowLeft) ? 1 : 0),
    -1,
    1
  )
  const run = motion.sprint || k.ShiftLeft || k.ShiftRight
  if (!playing) walk(dt, drive, side, run)
  const input = { drive, side, run, held: motion.held }
  const site = park.stops[index],
    p = position()
  for (const [i, a] of animals.entries()) {
    const active = i === index,
      rig = rigs[i]
    if (!rig) continue
    rig.group.root.visible = rig.root.visible =
      active || (!playing && !mode && hypot(park.stops[i].x - p.x, park.stops[i].z - 6 - p.z) < 32)
    rig.anchor.position.set(site.h.x - site.x + park.stops[i].x - a.h.x, 0, park.stops[i].z - site.z)
    // Keep AI and meals running throughout the park. Only solve poses for visible rigs.
    poseRoot(rig, a)
    const n = Math.ceil(dt / 0.025),
      count = a.meals
    for (let j = 0; j < n; j++) {
      if (active && playing && (!a.player || a.h.grazer)) step(a, dt / n, true, drive, side, motion.held, run)
      else step(a, dt / n)
      const actor = a.meal?.winner || a.meal?.recipient ? { ...a, meal: null, roll: 0, eat: 0, bite: 0 } : a
      if (rig.root.visible) {
        if (a.h.aviary || a.h.snake) {
          if (j === n - 1) rig.update(dt, a)
        } else rig.update(dt / n, active && !a.player ? ui.pose(actor) : actor)
      }
      const voice = a.player ? ui.pose({ h: a.h, meal: a.meal, bite: 0 }).bite : 0
      rig.group.update(dt / n, a, rig.root.visible, a.player ? input : undefined, voice)
    }
    if (active && count !== a.meals)
      ui.toast(remaining(a) ? 'Meal finished' : 'Full · feeding resumes in ' + digestion / 60 + ' minutes')
    poseRoot(rig, a)
  }
  const a = animals[index]
  const recipient = a.meal?.recipient
  displayMeal(recipient ? { ...recipient, h: a.h, meal: a.meal } : a, recipient?.rig || rigs[index])
  const winner = a.meal?.winner
  displayPrey(
    a.h.snake ? { ...a, meal: null } : subject(a, winner),
    winner?.rig || rigs[index],
    $('blood').checked
  )
  if (a.meal?.live && a.meal.stage === 'eat' && !a.meal.announced) {
    a.meal.announced = true
    if (a.hunters.length) {
      const name = winner
        ? winner.name === 'Female'
          ? 'Female ' + a.h.play
          : winner.name
        : a.h.id === 'crocodile'
          ? 'Bull ' + a.h.play
          : a.h.id === 'tiger'
            ? 'Male tiger'
            : 'Male lion'
      ui.toast(name + ' caught the ' + a.meal.food.replace('Live ', '').toLowerCase())
    }
  }
  view(elapsed)
  showHand(a, rigs[index], camera)
  const inside = playing || (!a.h.aviary && mode !== 0)
  world.update(index, inside ? a.h.x : visitor.x, a, time, inside, animals, rigs, visitor.z, camera)
  const body = playerSubject(a)
  ui.tick(
    body,
    label(body),
    playing,
    !!rigs[index],
    visitor.yaw,
    !playing && hypot(side, drive) > 0.1,
    camera
  )
  renderer.render(scene, camera)
  if (!slow && time > 2 && time < 12 && elapsed > 0.07 && ++poorFrames > 14) {
    slow = 1
    resize()
  }
  requestAnimationFrame(frame)
}
let poorFrames = 0
async function init() {
  const canvas = $('view')
  canvas.addEventListener('webglcontextlost', graphicsFailure, { once: true })
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: !compact,
    powerPreference: compact ? 'default' : 'high-performance',
  })
  const floatTargets =
    renderer.extensions.has('EXT_color_buffer_float') ||
    renderer.extensions.has('EXT_color_buffer_half_float')
  renderer.debug.onShaderError = (gl, program) => {
    console.error(gl.getProgramInfoLog(program))
    graphicsFailure()
  }
  renderer.shadowMap.enabled = !lite
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.setSize(560, 350, false)
  ui = interfaceFor({
    motion,
    rig: () => rigs[index],
    station: () => visitor?.station,
    trailDistance: () =>
      playing || mode || (habitats[index].aviary && visitor.z < 1)
        ? 0
        : hypot(visitor.x - habitats[index].x, visitor.z - 3.15),
    jump,
    switchMode,
    changeCamera,
    look,
    feed,
    roster: () => roster(animals[index]),
    cycle,
    leap,
    dive,
    leapLabel: () => leapLabel(animals[index].player || animals[index], habitats[index]),
    bite: () => act(animals[index].player || animals[index]),
    zoom: (d) =>
      (zoom = clamp(
        zoom * Math.exp(d),
        habitats[index].butterfly ? 0.21 : habitats[index].aviary ? 0.77 : playing || mode ? 0.43 : 0.41,
        playing || mode ? 2.15 : 1.17
      )),
  })
  // Resolve the whole park before enabling any navigation. The loading
  // overlay covers the real framebuffer, so shaders use the final colour space.
  let done = 0
  const loaded = () =>
    progress(4 + Math.floor((++done * 56) / (habitats.length + 2)), 'Loading habitats and wildlife')
  await Promise.all([
    ui.ready,
    buildWorld(scene, park, floatTargets).then((w) => {
      world = w
      loaded()
    }),
    createPreyDisplay(
      scene,
      habitats.flatMap((h) => (h.snake ? [] : h.live || []))
    ).then((show) => {
      displayPrey = show
      loaded()
    }),
    inBatches(habitats, compact ? 2 : 8, async (_, i) => {
      if (stopped) return
      await load(i)
      loaded()
      if (compact) await repaint()
    }),
  ])
  progress(63, 'Preparing textures')
  await repaint()
  if (!lite) await world.prewarm(renderer)
  if (stopped) return
  camera.aspect = 560 / 350
  camera.updateProjectionMatrix()
  // Submit a real draw of each view to allocate skin textures, buffers,
  // shadow maps and reflection targets before the first visit.
  for (const [i, h] of habitats.entries()) {
    if (stopped) return
    if (lite && i > 0) {
      // All assets are local. Delay GPU allocations until each first visit.
      Object.assign(animals[i], startLife(h), { hunters: rigs[i].group.members })
      continue
    }
    progress(66 + Math.floor((28 * i) / habitats.length), 'Preparing ' + h.place.toLowerCase())
    await repaint()
    for (const [j, rig] of rigs.entries()) rig.root.visible = rig.group.root.visible = i === j
    const a = animals[i]
    world.update(i, h.x, a, 0, false, animals, rigs)
    if (i === 0) {
      displayPrey.warm(true, h.x)
      camera.position.set(h.x, 1.96, 2.08)
      camera.lookAt(h.x, 0, -5)
      renderer.render(scene, camera)
      displayPrey.warm(false)
    }
    // Warm the rig in a close view so all its materials get compiled.
    const size = h.rigSize || 1
    const range = [4.5, 2.87, 3.18, 5.68, 4.03, 4.86, 4.76][h.slot] * size
    const lead = h.variant === 'gharial' ? 0.78 : [0.27, 0.12, 0.15, 0.68, 0.24, 0.48, 0.38][h.slot] * size
    const side = h.variant === 'gharial' ? 1.15 : h.ocean ? 2.18 : h.wet ? 1.73 : 1.28
    camera.position.set(
      h.x + a.x + side * size,
      a.y + h.height + (h.ocean ? 0.21 : h.wet ? 0.86 : 0.52),
      a.z + range
    )
    camera.lookAt(h.x + a.x + lead, a.y + h.height - (h.ocean ? 0.32 : h.wet ? 0.34 : 0.12), a.z)
    if (h.aviary) {
      const { eye, target } = viewsFor(h)[0]
      camera.position.set(h.x + eye[0] + 0.43, eye[1] + 0.3, -1.58)
      camera.lookAt(h.x + target[0], target[1], target[2])
    }
    if (h.snake) {
      const y = a.y * 0.82 + 0.06
      camera.position.set(h.x + a.x + 1.55, y + 0.82, a.z + 2.94)
      camera.lookAt(h.x + a.x, y, a.z)
    }
    renderer.render(scene, camera)
    // Keep the initial state across subsequent visits.
    Object.assign(a, startLife(h), { hunters: rigs[i].group.members })
  }
  progress(95, 'Opening the viewing galleries')
  // Prime each distinct transition, including custom water/land orders.
  const transitions = new Set()
  for (let i = 0; !lite && !stopped && i < habitats.length - 1; i++) {
    const h = habitats[i]
    const transition = Number(!!h.ocean) * 2 + Number(!!habitats[i + 1].ocean)
    if (transitions.has(transition)) continue
    transitions.add(transition)
    const x = h.x + extent(h).width / 2 - 2
    await repaint()
    world.update(i, x, animals[i], 0, false, animals, rigs)
    camera.position.set(x, 1.96, 2.2)
    camera.lookAt(x + 15, 1.96, 2.2)
    renderer.render(scene, camera)
  }
  await waitForGPU()
  if (stopped) return
  resize()
  addEventListener('resize', resize)
  const gl = renderer.getContext()
  if (gl.isContextLost() || gl.getError() === gl.OUT_OF_MEMORY) return graphicsFailure()
  readyToExplore()
  progress(100, 'Ready to explore')
  await repaint()
  const loading = $('loading')
  const enter = $('continue')
  enter.hidden = false
  loading.classList.add('ready')
  enter.focus({ preventScroll: true })
  await new Promise(
    (resolve) =>
      (enter.onclick = () => {
        enter.disabled = true
        ui.startSound()
        resolve()
      })
  )
  jump(await pickEntrance(habitats))
  frame(0)
  loading.classList.add('complete')
  await Promise.allSettled(loading.getAnimations().map((animation) => animation.finished))
  loading.hidden = true
  $('hud').inert = false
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
  const deadline = performance.now() + 12000
  while (
    !stopped &&
    !gl.isContextLost() &&
    performance.now() < deadline &&
    gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED
  )
    await repaint()
  gl.deleteSync(fence)
}
init().catch(report)
