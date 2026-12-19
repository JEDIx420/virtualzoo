import { destination, arrive } from './activity.js'
import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { rigAquatic } from './aquatics.js'
import { rigCat } from './cats.js'
import { rigMegafauna } from './megafauna.js'
import { contactDistance } from './hunt.js'
import { ground, bounds, grove, clamp, damp, smooth, angle, hippoWaterline, hippoPace } from './simulation.js'

const { cos, sin, hypot, min, max, atan2, abs, PI } = Math

// Each row gives role, relative size, x/z in metres, yaw, wait and coat tint.
// The playable adult has priority when two paths meet.
const families = {
  crocodile: [['Female', 0.714, 3.15, -10.6, 2.88, 4.2, 0xf1e3c5]],
  tiger: [['Tigress', 0.856, -4.16, -8.75, 0.48, 0.85, 0xffe8cc]],
  lion: [
    ['Lioness', 0.858, -4.34, -8.32, 0.47, 0.6, 0xf4e0c8],
    ['Lioness', 0.901, 3.04, -10.22, 2.31, 2.43, 0xfff4de],
  ],
  elephant: [
    ['Cow', 0.803, -7.16, -12.69, 0.14, 1.73, 0xf4e6dd],
    ['Calf', 0.418, -3.94, -9.92, -0.33, 0.5, 0xfbeeea],
    ['Juvenile', 0.603, 6.18, -12.55, 2.68, 2.91, 0xf7e6dc],
  ],
  hippo: [
    ['Mother', 0.864, -5.35, -9.23, -0.53, 1.5, 0xfbe5de],
    ['Calf', 0.339, -4.11, -5.16, 0.46, 0.2, 0xffd4c7],
    ['Calf', 0.461, 6.04, -13.65, 2.63, 2.17, 0xffe6d9],
    ['Calf', 0.55, 3.65, -8.74, 2.71, 0.85, 0xf2dbd6],
  ],
  shark: [],
  hammerhead: [],
}

// Sculpt the bind mesh only. Maintain its original skin weights, UVs and
// joint pivots, then put the vertex back in the quantized glTF space.
function reshape(mesh, change) {
  const { skeleton } = mesh
  const bind = skeleton.bones[0].matrixWorld
    .clone()
    .multiply(skeleton.boneInverses[0])
    .multiply(mesh.bindMatrix)
  const inv = bind.clone().invert()
  const v = new T.Vector3()
  const geometry = mesh.geometry.clone()
  const { position, skinIndex } = geometry.attributes
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(bind)
    if (!change(v, skeleton.bones[skinIndex.getX(i)].name)) continue
    v.applyMatrix4(inv)
    position.setXYZ(i, v.x, v.y, v.z)
  }
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  mesh.geometry = geometry
  if (change === lionessNeck) {
    // Remove the long-hair normal map on the nape. Blend to a short smooth
    // surface while retaining the fine scanned detail around the muzzle.
    const normal = geometry.attributes.normal
    const n = new T.Vector3(),
      curve = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      const { x, y, z } = v.fromBufferAttribute(position, i).applyMatrix4(bind)
      const blend =
        smooth((x - 0.2) / 0.13) * smooth((y - 0.41) / 0.22) * (1 - smooth((x - 0.81 - abs(z) * 0.46) / 0.17))
      if (!blend) continue
      const up = y - (0.709 + 0.343 * (x - 0.19))
      curve.set(-up * 0.37 + 0.24 * (x - 0.65), up, z * 1.28).normalize()
      n.fromBufferAttribute(normal, i)
        .lerp(curve, 0.954 * blend)
        .normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
    mesh.material.normalMap = null
  }
}

// In the male scan the mane and skin are a single surface. Taper the neck
// towards the jaw while preserving the face and the weight-bearing limbs.
function lionessNeck(v) {
  const { x, y, z } = v
  if (x < 0.16 || x > 1.04 || y < 0.28) return false
  const rear = smooth((x - 0.16) / 0.25)
  const chin = 1 - smooth((x - 0.8 - abs(z) * 0.36) / 0.19)
  const weight = rear * max(chin, smooth((y - 1.12) / 0.14)) * smooth((y - 0.28) / 0.26)
  const collar = smooth((x - 0.48) / 0.26)
  const crown = smooth((y - 0.8) / 0.31)
  const centre = 0.703 + 0.388 * (x - 0.21)
  v.z *= 1 - weight * (0.195 + 0.27 * collar + 0.125 * crown)
  v.y += (centre - y) * weight * (0.174 + 0.217 * collar + 0.281 * crown)
  return true
}

// The outer rims, recessed cups and dark backs of the lionesses' ears
// replace ears buried in the original mane. Each pivots at its own base.
function pinnae(head) {
  const points = [],
    colors = [],
    indices = [],
    segments = 48
  const profile = [
    [0, -0.032, 0x5a3422],
    [0.81, -0.019, 0x372421],
    [1, 0.001, 0x915532],
    [0.92, 0.015, 0xa36f3d],
    [0.75, 0.011, 0x8f5b34],
    [0.44, -0.011, 0x5c4534],
    [0, -0.019, 0x443327],
  ]
  for (let i = 0; i < profile.length; i++) {
    const [r, x, color] = profile[i]
    for (let j = 0; j < segments; j++) {
      const a = (2 * PI * j) / segments,
        w = r * cos(a) + 0.032 * sin(16 * a) * r
      points.push(x - 0.024 * w, 0.046 + 0.067 * w, 0.052 * r * sin(a) * (1 + 0.34 * w))
      colors.push(
        ...new T.Color(color).multiplyScalar(0.89 + 0.19 * sin(j * 12) + 0.15 * cos(j * 4)).toArray()
      )
      const t = i * segments + j,
        u = i * segments + ((j + 1) % segments)
      if (i) indices.push(t - segments, t, u, u, u - segments, t - segments)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.9 })
  const fringe = []
  for (let i = 0; i < 110; i++) {
    const a = i * 2.413,
      u = sin(a),
      w = cos(a)
    const y = 0.046 + 0.061 * w,
      z = 0.048 * u * (1 + 0.34 * w)
    const len = 0.44 + 0.41 * sin(4.7 * i)
    fringe.push(
      0.012 - 0.024 * w,
      y,
      z,
      0.015 - 0.02 * w,
      y - 0.012 * w * len + 0.006 * sin(i),
      z - 0.027 * u * len
    )
  }
  const hairs = new T.BufferGeometry()
  hairs.setAttribute('position', new T.Float32BufferAttribute(fringe, 3))
  const down = new T.LineBasicMaterial({ color: 0xefe2bb, transparent: true, opacity: 0.25 })
  return [-1, 1].map((side) => {
    const ear = new T.Mesh(geo, mat)
    ear.position.set(0.091, 0.079, 0.094 * side - 0.013)
    ear.add(new T.LineSegments(hairs, down))
    ear.castShadow = ear.receiveShadow = true
    head.add(ear)
    return ear
  })
}

function shortenTusks(scale) {
  const length = scale > 0.7 ? 0.56 : scale > 0.48 ? 0.239 : 0.055
  return (v, bone) => {
    if (bone !== 'DEF-head' || v.y > 2.24 || v.z < 2.42) return false
    const sign = v.x > 0.08 ? 1 : -1
    const amount =
      (1 - length) *
      smooth((2.24 - v.y) / 0.22) *
      smooth((v.z - 2.42) / 0.19) *
      smooth((abs(v.x - 0.08) - 0.14) / 0.1)
    v.x += (0.08 + sign * 0.276 - v.x) * amount
    v.y += (2.042 - v.y) * amount
    v.z += (2.501 - v.z) * amount
    return true
  }
}

function makeRig(h, leader, member) {
  const scene = clone(leader.template)
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (!node.isMesh) return
    node.material = node.material.clone()
    if (node.isSkinnedMesh && node.material.map) node.material.color.multiply(new T.Color(member.tint))
  })
  const mesh = scene.getObjectByProperty('isSkinnedMesh', true)
  if (h.id === 'lion') reshape(mesh, lionessNeck)
  if (h.id === 'elephant') reshape(mesh, shortenTusks(member.scale))
  if (h.id === 'tiger' || h.id === 'lion') {
    const rig = rigCat(h.id, scene, false, h.id === 'lion')
    if (h.id === 'lion') member.ears = pinnae(scene.getObjectByName('Head'))
    return rig
  }
  if (h.id === 'crocodile') return rigAquatic(h.id, scene, false, h.variant)
  const rig = rigMegafauna(h.id, { scene, animations: leader.animations }, false)
  if (member.scale < 0.7) {
    const hippo = h.id === 'hippo'
    const head = scene.getObjectByName(hippo ? 'Skull' : 'DEF-head')
    // Young animals have larger heads and rounder ears relative to the body.
    head.scale.multiplyScalar(1 + (0.7 - member.scale) * 0.27)
    if (hippo) mesh.material.color.multiplyScalar(1.32)
  }
  return rig
}

// Each adult has its own territories and resting places. They come back to
// the observation windows by different paths, leaving room for the player.
const sites = {
  crocodile: [
    [-1, -11, 1],
    [-3.7, -8, 4],
    [-7, -5.3, 7],
    [0.4, -7.1, 1],
    [7, -11, 4],
    [10, -16, 2],
    [5, -19, 6],
    [2, -14, 0],
    [5, -10.8, 5],
  ],
  tiger: [
    [0.7, -7, 3],
    [6.8, -9.4, 1],
    [10.4, -16, 4],
    [4, -18, 1],
    [-6.7, -15, 0],
    [-9.3, -7.8, 3],
    [-5.2, -5.1, 4],
  ],
  lion: [
    [-0.6, -8, 2],
    [5, -6, 2],
    [8, -14.1, 4],
    [2.3, -18, 2],
    [-4, -16, 1],
    [-8, -9, 4],
    [-5.5, -6, 3],
  ],
  elephant: [
    [-0.6, -11, 3],
    [6.2, -11.8, 5],
    [9, -19.4, 5],
    [2.1, -22.1, 4],
    [-7, -19, 3],
    [-9, -10.1, 4],
    [-6.2, -8.3, 3],
  ],
  hippo: [
    [-1.9, -7.2, 3],
    [4.6, -9.1, 6],
    [8.8, -14, 5],
    [4, -18.6, 6],
    [-1.4, -13.5, 3],
    [-5, -8.7, 3],
    [-8.6, -5, 5],
  ],
}
// Capsule endpoints and radius of each body in native rig units.
const shapes = {
  crocodile: [-1.15, 1.74, 0.63],
  tiger: [-0.54, 0.9, 0.41],
  lion: [-0.54, 0.95, 0.44],
  elephant: [-1.04, 1.91, 1.11],
  hippo: [-1.26, 1.25, 0.88],
}

function memberState(h, spec, i) {
  const [name, scale, x, z, yaw, wait, tint] = spec
  const b = bounds(h)
  const rigBounds = { width: b.width / scale, back: b.back / scale, front: b.front / scale }
  return {
    name,
    scale,
    x,
    z,
    yaw,
    wait,
    tint,
    index: i,
    time: 0,
    gaze: 0,
    turn: 0,
    distance: 0,
    speed: 0,
    drive: 0,
    launch: 0,
    acceleration: 0,
    swim: 0,
    drift: 0,
    plan: null,
    pause: null,
    seed: null,
    recent: [],
    waypoint: 0,
    eat: 0,
    bite: 0,
    roll: 0,
    cue: { live: true },
    strike: 0,
    pose: { h: { ...h, terrain: h, rigScale: scale, rigBounds }, bite: 0, roll: 0, eat: 0 },
  }
}

function guardTerrain(h, m) {
  const { width, front, back } = bounds(h)
  m.x = clamp(m.x, -width, width)
  m.z = clamp(m.z, back, front)
  if (!h.wet) return
  const dx = m.x - grove.x,
    dz = m.z - grove.z,
    d = hypot(dx, dz)
  if (d < grove.r) {
    m.x = grove.x + grove.r * (d ? dx / d : 1)
    m.z = grove.z + grove.r * (d ? dz / d : 0)
  }
}

// Calves yield to their mother. During a live chase the lionesses
// share the correction until one has planted her feet over the catch.
function separate(h, m, other, share = false) {
  const [rear, front, radius] = shapes[h.id]
  const s = other.scale || 1
  const r = radius * (m.scale + s) + 0.08
  if (hypot(m.x - other.x, m.z - other.z) > r + max(front, -rear) * (s + m.scale)) return
  const c = cos(m.yaw) * m.scale,
    d = sin(m.yaw) * m.scale
  const cx = cos(other.yaw) * s,
    cz = sin(other.yaw) * s
  let nearest = r,
    dx = 0,
    dz = 0
  // The nearest pair on two disjoint line segments includes an endpoint.
  // Project each end onto the other spine to avoid jumping between fixed
  // sample points when one animal passes alongside another.
  const inv = 1 / (s * s),
    own = 1 / (m.scale * m.scale)
  for (let i = 0; i < 4; i++) {
    let p = i % 2 ? front : rear
    let q = p
    if (i < 2) {
      const x = m.x + c * p - other.x,
        z = m.z + d * p - other.z
      q = clamp((x * cx + z * cz) * inv, rear, front)
    } else {
      const x = other.x + cx * q - m.x,
        z = other.z + cz * q - m.z
      p = clamp((x * c + z * d) * own, rear, front)
    }
    const tx = m.x + c * p - other.x - cx * q,
      tz = m.z + d * p - other.z - cz * q
    const gap = hypot(tx, tz)
    if (gap < nearest) {
      nearest = gap
      dx = tx
      dz = tz
    }
  }
  if (nearest < r) {
    // Split the displacement between two pursuing cats so one isn't
    // pushed sideways by both of the other hunters in a tight turn.
    const move = (r - nearest) * (share ? 0.5 : 1)
    const sx = move * (nearest ? dx / nearest : 1)
    const sz = move * (nearest ? dz / nearest : 0)
    m.x += sx
    m.z += sz
    if (share) {
      other.x -= sx
      other.z -= sz
    }
  }
}

// Assign the lionesses opposite corridors once, so a deer doubling back
// doesn't make them swap sides. The nearer cat pressures the prey
// while the other takes a wider line to cut off the next bend.
function assignHunt(h, members, a, prey) {
  const dx = prey.x - a.x,
    dz = prey.z - a.z
  const axis = atan2(dz, dx)
  const side = (m) => (m.z - a.z) * dx - (m.x - a.x) * dz
  const distance = (m) => hypot(m.x - prey.x, m.z - prey.z)
  const near = members.reduce((x, y) => (distance(x) < distance(y) ? x : y))
  const pride = h.id === 'lion'
  const wing = pride ? (side(members[0]) >= side(members[1]) ? 1 : -1) : 0
  for (const m of members) {
    m.axis = axis
    m.flank = m.index === 0 ? wing : -wing
    m.cutoff = pride && m !== near
    m.wait = 0
  }
}

// Intercept the moving quarry. Aim along its course during the run, then
// shorten the lead, square up to it and limit speed relative to its body.
function intercept(h, m, a, prey, dt) {
  const croc = h.id === 'crocodile'
  const dir = atan2(prey.z - m.z, prey.x - m.x)
  const gap = hypot(prey.x - m.x, prey.z - m.z) - contactDistance(h, m, prey)
  const facing = angle(dir - m.yaw)
  const chase = !!prey.escape || gap < (croc ? 1.8 : 2.15)
  const run = h.sprint * (croc ? 1.08 : m.cutoff ? 1.32 : 1.2)
  const lead = clamp(gap / (run + prey.speed * 0.52), 0, m.cutoff ? 1.24 : croc ? 0.48 : 0.72)
  const lane =
    m.flank *
    (m.cutoff ? 3.45 : 2.35) *
    smooth((gap - 0.45) / (m.cutoff ? 4.45 : 3.55)) *
    (1 - smooth((prey.escape - 2) / 3.5))
  const tx = prey.x + cos(prey.yaw) * prey.speed * lead - sin(m.axis) * lane
  const tz = prey.z + sin(prey.yaw) * prey.speed * lead + cos(m.axis) * lane
  const burst = smooth((prey.age - (croc ? 0.17 : m.cutoff ? 0.24 : 0.13)) / 0.51)
  const radial = cos(prey.yaw - dir) * prey.speed
  const behind = gap - (hypot(a.x - prey.x, a.z - prey.z) - h.reach)
  const catchUp = smooth(behind / 3.8)
  const stalk = h.pace * (m.cutoff ? 1.21 : croc ? 1.06 : 0.9) * (1 + 0.45 * catchUp)
  const approach = chase ? run : stalk
  const speed = min(approach * burst, max(0.22, radial + 0.55 + 2.28 * gap))
  const strike = smooth(1 - gap / (croc ? 1.46 : 1.25)) * smooth(1.12 - abs(facing))
  m.strike = damp(m.strike, strike, 10, dt)
  m.bite = damp(m.bite, smooth((m.strike - 0.13) * 2.54), 15, dt)
  m.cue.stalk = !chase
  return { tx, tz, speed, gap }
}

function trackMeal(m, a, dt) {
  const prey = a.meal
  const taking = prey?.winner === m
  m.roll = taking ? a.roll : 0
  m.eat = taking ? a.eat : 0
  const hunting = prey?.live && prey.stage === 'hunt'
  if (taking) {
    m.strike = prey.strike
    const mouth =
      1 - smooth((a.eat - 0.04) * 10) + 0.29 * max(0, sin(a.eat * PI * 7)) * smooth((1 - a.eat) * 4)
    m.bite = damp(m.bite, mouth, mouth > m.bite ? 13 : 21, dt)
  } else if (!hunting) {
    m.bite = damp(m.bite, 0, 18, dt)
    m.strike = 0
  }
  if (!taking && !hunting) {
    m.pose.meal = null
    return
  }
  // Rig coordinates are in full-sized model metres, even for a subadult.
  const cue = m.cue
  cue.stage = prey.stage
  cue.food = prey.food
  cue.strike = m.strike
  cue.age = prey.age
  cue.x = prey.x / m.scale
  cue.y = prey.y / m.scale
  cue.z = prey.z / m.scale
  cue.yaw = prey.yaw
  m.pose.meal = cue
}

function steer(h, m, members, a, dt) {
  const { time: t, index: i, scale: s } = m
  const lion = h.id === 'lion',
    elephant = h.id === 'elephant',
    hippo = h.id === 'hippo'
  const calf = i > 0 && (hippo || elephant)
  const predator = lion || h.id === 'tiger' || h.id === 'crocodile'
  const live = a.meal?.live && predator
  if (live) {
    m.plan = null
    m.pause = null
  }
  const patrol = !live && h.id !== 'crocodile'
  const heavy = elephant || hippo
  const chasing = live && a.meal.stage !== 'eat'
  const alert = live ? a.meal : a
  if (live && alert.winner === m) {
    // Stop the root at contact. The feeding rig handles the jaw, head,
    // shoulders and any roll in the water.
    m.drive = m.turn = 0
    m.gaze = damp(m.gaze, 0, 7, dt)
    m.wait = 1.45
    return
  }
  let speed = h.pace * (0.86 + 0.12 * sin(0.87 * t + i) + 0.09 * sin(0.21 * t)) * (0.79 + 0.21 * s)
  let tx,
    tz,
    gap,
    stop = 0.26
  m.wait = max(0, m.wait - dt)
  if (calf) {
    const mom = members[0]
    const left = i % 2 ? 1 : -1
    const lateral = left * ((hippo ? 1.94 : 2.87) + 0.33 * sin(0.61 * t + i))
    const along = (i === 3 ? -3.1 : hippo ? -0.86 : -1.15) + 0.86 * cos(0.48 * t + 2 * i)
    tx = mom.x + along * cos(mom.yaw) - lateral * sin(mom.yaw)
    tz = mom.z + along * sin(mom.yaw) + lateral * cos(mom.yaw)
    const dist = hypot(tx - m.x, tz - m.z)
    // Calves dally when close and trot to catch up. A stationary parent
    // gives a calf room to investigate without constant tiny course changes.
    speed *= 0.63 + 1.69 * smooth((dist - 0.8) / 4.3)
    if (dist < (mom.speed > 0.31 ? 0.52 : 1.19) || m.wait > 0) speed = 0
    stop = 0.36
  } else if (chasing) {
    const target = intercept(h, m, a, alert, dt)
    tx = target.tx
    tz = target.tz
    speed = target.speed
    gap = target.gap
  } else if (live) {
    // The pride can gather around the kill. A rival tiger or crocodile
    // hangs back while the first hunter has possession.
    tx = alert.x
    tz = alert.z
    stop = lion ? 1.96 + 0.31 * i : h.wet ? 3.18 : 3.48
    speed = (lion ? 1.26 : 0.68) * (1 - smooth((alert.age - 2.25) / 1.7))
    m.wait = 1.09 + 0.52 * i
  } else {
    const goal = destination(m, h, sites[h.id], ground, a)
    tx = goal.via ? goal.viaX : goal.x
    tz = goal.via ? goal.viaZ : goal.z
    speed *= goal.speed
    if (!goal.via && m.wait <= 0 && hypot(tx - m.x, tz - m.z) < 0.68) arrive(m, goal)
    if (m.wait > 0) speed = 0
  }
  if (lion || h.id === 'tiger') {
    const rest = m.pause?.rest && !live && m.wait > 1.16 && abs(m.speed) < 0.12
    m.pose.rest = clamp((m.pose.rest || 0) + dt * (rest ? 0.7 : live ? -2.6 : -0.98))
    speed *= 1 - smooth(m.pose.rest * 4)
  }
  const dx = tx - m.x,
    dz = tz - m.z,
    dist = hypot(dx, dz)
  let heading = atan2(dz, dx)
  if (h.wet) {
    const gx = grove.x - m.x,
      gz = grove.z - m.z,
      d = hypot(gx, gz)
    const toward = atan2(gz, gx),
      delta = angle(heading - toward)
    const tangent = Math.asin(min(1, (grove.r + 0.39) / d))
    if (abs(delta) < tangent && dist > d * cos(delta)) heading = toward + (delta < 0 ? -tangent : tangent)
  }
  let turnBias = 0
  const radius = shapes[h.id][2]
  for (let j = -1; j < members.length; j++) {
    const other = j < 0 ? a : members[j]
    if (m === other) continue
    // Anticipate crossing hunters before the capsule contacts are needed.
    const look = chasing ? 0.38 : 0
    const ox = other.x - m.x + look * (other.speed * cos(other.yaw) - m.drive * cos(m.yaw)),
      oz = other.z - m.z + look * (other.speed * sin(other.yaw) - m.drive * sin(m.yaw))
    const toward = angle(atan2(oz, ox) - m.yaw)
    const space = (radius + 0.89) * (s + (other.scale || 1))
    const proximity = smooth(1 - hypot(ox, oz) / space)
    if (!proximity) continue
    if (abs(toward) < 1.96) turnBias -= (toward < 0 ? -1 : 1) * proximity * 2.1
    if (abs(toward) < 0.72) speed *= 1 - proximity * 0.87
  }
  if (chasing) turnBias *= smooth(gap / 1.27)
  const err = angle(heading + turnBias - m.yaw)
  const turnRate = chasing ? (h.wet ? 2.19 : 2.93) : elephant ? 0.72 : hippo ? 0.84 : 1.37
  const aim =
    live || (speed > 0 && dist > stop) ? clamp(err * (chasing ? 4.62 : 2.35), -turnRate, turnRate) : 0
  const desired = damp(m.turn, aim, chasing ? 9.17 : 5.2, dt)
  const limit = (heavy && !calf ? 1.65 : 2.83) * dt
  m.turn = patrol ? m.turn + clamp(desired - m.turn, -limit, limit) : desired
  m.yaw = angle(m.yaw + m.turn * dt)
  speed *= (chasing ? 1 : smooth((dist - stop) / 1.24)) * (0.1 + 0.9 * smooth((2.1 - abs(err)) / 1.71))
  if (live && !chasing && dist < stop) {
    // Check the approach and take a couple of short steps back. This
    // leaves room for the deer to fall or the crocodile to roll.
    speed = -min(h.wet ? 0.47 : 0.93, (stop - dist) * 2.9) * smooth(1.5 - abs(err))
  }
  // Shorter-legged calves spring away more quickly. The adults shift
  // weight and look down the path in the last part of a pause.
  const windup = calf ? 0.37 : heavy ? 0.87 : 0.62
  const ready = patrol && m.wait > 0 ? smooth(1 - m.wait / windup) : 0
  m.pose.prepare = sin(PI * ready)
  if (patrol) {
    m.launch = m.wait > 0 ? 0 : min(1, m.launch + dt / windup)
    speed *= smooth(m.launch)
  }
  if (hippo) speed = hippoPace(h, m, speed)
  m.drive = damp(m.drive, speed, live ? (!chasing || gap < 1 ? 10 : 6.9) : elephant ? 2.1 : 4, dt)
  m.x += m.drive * dt * cos(m.yaw)
  m.z += m.drive * dt * sin(m.yaw)
  const focus = live || speed < 0.14 ? alert : calf ? members[0] : null
  let glance = focus ? angle(atan2(focus.z - m.z, focus.x - m.x) - m.yaw) : err
  if (ready) glance += (err - glance) * ready
  m.gaze = damp(m.gaze, clamp(glance, -1.12, 1.12) * (live ? 0.95 : 0.62) + 0.13 * sin(1.56 * t), 3.5, dt)
}

function pose(h, m, dt, visible = true) {
  const s = m.scale,
    hippo = h.id === 'hippo'
  const floor = ground(h, m.x, m.z)
  if (hippo) hippoWaterline(m, floor, dt, s)
  else if (h.wet) {
    const sink = 0.421 * s * (h.rigSize || 1)
    m.swim = smooth((0.03 * s - floor) / (sink + 0.06 * s))
    // Settle just below the surface while stalking and rise for the snap.
    const stalking = m.pose.meal?.stage === 'hunt' && m.pose.meal.stalk
    const dive = stalking ? 0.076 : 0
    m.drift = damp(m.drift, dive * s * (h.rigSize || 1), 3.5, dt)
    m.y = max(floor, -sink - m.drift + 0.016 * s * sin(m.time * 1.82))
  } else m.y = floor
  const p = m.pose
  p.x = m.x / s
  p.y = m.y / s
  p.z = m.z / s
  p.time = m.time
  p.speed = m.speed / s
  p.distance = m.distance / s
  p.yaw = m.yaw
  p.turn = m.turn
  p.acceleration = m.acceleration / s
  p.swim = m.swim
  p.gaze = m.gaze
  p.drift = m.drift / s
  const forage = (h.id === 'elephant' || hippo) && m.swim < 0.2 && m.speed < 0.06
  if (forage && !m.foraging && m.wait > (hippo ? 2.88 : 4.14)) m.foraging = 0.001
  if (m.foraging) {
    m.foraging += dt / (hippo ? 2.87 : 4.1)
    if (m.foraging >= 1) m.foraging = 0
  }
  if (hippo) p.forage = forage && m.foraging ? sin(PI * m.foraging) : 0
  p.eat = hippo ? m.eat : m.foraging || m.eat
  p.bite = m.bite
  p.roll = m.roll
  // Hidden hunters keep their own clocks and can still catch a meal.
  // Only visible groups need skinning and IK.
  if (!visible) return
  m.rig.update(dt, p)
  if (m.ears)
    m.ears.forEach((ear, i) => {
      const side = i === 0 ? -1 : 1
      const twitch = max(0, cos(1.77 * m.time + i * 2.11)) ** 25
      ear.rotation.set(
        side * (0.58 + 0.13 * twitch),
        -side * (0.49 + 0.46 * twitch) - 0.15 * m.gaze,
        0.06 + 0.11 * twitch
      )
    })
  m.rig.root.position.set(m.x, m.y, m.z)
  m.rig.root.rotation.y = -m.yaw
}

export async function createGroup(h, leaderRig) {
  const root = new T.Group()
  root.position.x = h.x
  const specs = families[h.id] ?? []
  const members = specs.map((spec, i) => {
    const member = memberState(h, spec, i)
    member.rig = makeRig(h, leaderRig, member)
    member.rig.root.scale.setScalar(member.scale)
    member.rig.root.name = member.name
    root.add(member.rig.root)
    return member
  })
  let last = -1,
    lastPrey = null
  function update(dt, a, visible = true) {
    const reset = last < 0 || a.time < last
    // When the map portrait gives way to the live encounter, inherit the
    // enclosure clock. The smaller animals keep their own stride phases.
    if (last === 0 && a.time - dt > 0.5) {
      for (const m of members) {
        m.time += a.time - dt
        m.wait *= 1 + 0.42 * sin(m.time * 2.7)
      }
    }
    last = a.time
    if (!dt && !reset) return
    if (reset)
      for (const m of members) {
        Object.assign(m, memberState(h, specs[m.index], m.index), {
          time: m.index * 2.152 + 0.96 + a.time,
          foraging: 0,
        })
        pose(h, m, h.id === 'elephant' ? 1.73 * (m.index + 1) : 0)
      }
    const prey = a.meal?.live && members.length ? a.meal : null
    if (prey && prey !== lastPrey) assignHunt(h, members, a, prey)
    lastPrey = prey
    const steps = Math.ceil(dt / 0.033)
    for (let n = 0; n < steps; n++) {
      const delta = dt / steps
      for (const m of members) {
        m.oldX = m.x
        m.oldZ = m.z
        m.time += delta
        steer(h, m, members, a, delta)
      }
      for (let pass = 0; pass < (prey ? 5 : 3); pass++) {
        for (const m of members) {
          if (m === prey?.winner) continue
          for (let j = 0; j < m.index; j++) separate(h, m, members[j], !!prey && members[j] !== prey.winner)
          if (prey?.winner && prey.winner.index > m.index) separate(h, m, prey.winner)
          separate(h, m, a)
          if (prey) {
            const dx = m.x - prey.x,
              dz = m.z - prey.z
            const d = hypot(dx, dz),
              margin =
                contactDistance(h, m, prey) + (prey.stage === 'eat' ? 0.42 * smooth(prey.age / 0.65) : 0)
            if (d < margin) {
              m.x += (margin - d) * (d ? dx / d : 1)
              m.z += (margin - d) * (d ? dz / d : 0)
            }
          }
          guardTerrain(h, m)
        }
      }
      for (const m of members) {
        const dx = m.x - m.oldX,
          dz = m.z - m.oldZ
        const travel = hypot(dx, dz)
        m.distance += travel
        const speed = clamp(
          (dx * cos(m.yaw) + dz * sin(m.yaw)) / delta,
          -1.2,
          prey ? h.sprint * 1.33 : h.sprint
        )
        m.acceleration = damp(m.acceleration, (speed - m.speed) / delta, 4, delta)
        m.speed = speed
        trackMeal(m, a, delta)
        pose(h, m, delta, visible)
      }
    }
  }
  return { root, members, update }
}
