import { angle, bounds, clamp, damp, ground, pondRadius, smooth } from './simulation.js'
import { climate } from './climate.js'
import { steerClear, limitTravel } from './social.js'
import { leapSpeed, updateLeap } from './leap.js'
import { footingPace } from './footing.js'
import { finishMeal } from './feeding.js'

const { cos, sin, hypot, atan2, abs, max, min, PI } = Math

// Horizontal reach and lip height at the feeding rail, in adult metres.
// The final pose is tracked at the skinned jaw, not these estimates.
const reach = {
  zebra: [1.32, 0.85],
  giraffe: [2.88, 3.31],
  stag: [0.94, 1],
  panda: [0.94, 0.68],
  kangaroo: [0.61, 1.16],
  camel: [1.82, 1.36],
}
// Acceleration, braking, tight walking turn, lateral acceleration budget
// and time to scan before moving. Values are in metres, radians and seconds.
const movement = {
  zebra: [3.4, 4.6, 1.37, 4.1, 0.98],
  giraffe: [2.1, 3.2, 0.99, 2.8, 0.86],
  stag: [4.3, 5.1, 1.62, 4.9, 0.93],
  panda: [1.52, 2.15, 1.19, 2.5, 0.86],
  kangaroo: [3.74, 4.4, 1.59, 4.2, 0.54],
  camel: [2.17, 3.1, 1.11, 3.1, 1.08],
}

// Browsing steps, travelling gait and comfortable turn radius. A zebra
// travels between patches at a trot, a camel keeps a longer ambling line
// and a panda works across a much shorter patch, nose first.
const habits = {
  zebra: { nibble: 0.48, travel: 3.13, radius: 1.53, nose: 0.9 },
  camel: { nibble: 0.68, travel: 2.58, radius: 2.09, nose: 0.72 },
  panda: { nibble: 0.44, travel: 0.97, radius: 0.91, nose: 0.73 },
}

export function offer(a, food) {
  const b = a.player || a,
    s = b.scale || 1,
    [length, y] = reach[a.h.id]
  const yaw = 1.27
  const x = -cos(yaw) * length * s,
    z = min(bounds(a.h).front, -1.14 - sin(yaw) * length * s)
  const dx = x - b.x,
    dz = z - b.z
  const heading = atan2(dz, dx)
  const linedUp = abs(angle(heading - yaw)) < 0.27 && abs(angle(heading - b.yaw)) < 0.67
  a.meal = {
    food,
    recipient: a.player || null,
    hand: true,
    auto: true,
    stage: 'hunt',
    age: 0,
    elapsed: 0,
    x,
    z,
    yaw,
    // Start bending towards the keeper several strides before contact.
    // If already standing at the rail, take a second helping in place.
    runIn: hypot(dx, dz) < 0.35 || linedUp ? 0 : (2.5 + a.h.reach) * s,
    y: ground(a.h, x, z) + y * s,
  }
  b.plan = null
  b.wait = 0
  b.grazing = false
  b.pauseAge = 0
  return true
}

// Try a short path across the next patch without turning back on the
// previous track. Near an edge, open the search in stages. Leave room
// for the hindquarters on the inside of a turn around the pond.
function browsePath(a, random, hot) {
  const { id } = a.h
  const panda = id === 'panda'
  const nibble = random() < (panda ? 0.62 : id === 'zebra' ? 0.51 : 0.32) + 0.12 * hot
  const length = nibble ? 1.6 + random() * 2.3 : 4.1 + random() * (panda ? 5.2 : 9.6)
  const side = random() < 0.5 ? -1 : 1
  for (let i = 0; i < 10; i++) {
    const yaw = a.yaw + (i % 2 ? -side : side) * (Math.floor(i / 2) + random()) * 0.62
    const x = a.x + length * cos(yaw),
      z = a.z + length * sin(yaw)
    if (abs(x) > 21 || z < -34 || z > -4) continue
    if (pondRadius(x, z) < 1.52 || pondRadius((x + a.x) / 2, (z + a.z) / 2) < 1.37) continue
    return { x, z, nibble: nibble && i < 4 }
  }
}

function choose(a, owner, random) {
  const { h } = a
  const habit = habits[h.id]
  const herd = owner !== a && h.id !== 'stag'
  const hot = max(0, sin(((climate.hour - 6) * PI) / 12)) ** 2 * (1 - climate.cloud * 0.8)
  const dash =
    h.id !== 'panda' && (!a.excursions || (herd && owner.speed > 3) || random() < 0.48 - 0.28 * hot)
  a.excursions = (a.excursions || 0) + 1
  const side = a.x > 0 ? -1 : 1
  const follow = herd && owner.plan && random() < 0.56
  let x = follow
    ? owner.plan.x + (a.index === 0 ? 4 : -4)
    : dash
      ? side * (13 + random() * 9)
      : random() * 35 - 17.5
  let z = follow ? owner.plan.z - 3 - a.index * 2 : -5 - random() * (dash ? 30 : 18)
  const path =
    habit && !dash && !follow && random() < (h.id === 'panda' ? 0.9 : 0.76)
      ? browsePath(a, random, hot)
      : null
  if (path) {
    x = path.x
    z = path.z
  } else if (!dash && !follow && !habit && random() < 0.62) {
    // A short move to the next clump of grass, generally ahead of the nose.
    const angle = a.yaw + (random() - 0.5) * 2.32
    const range = 3 + random() * 10
    x = a.x + range * cos(angle)
    z = a.z + range * sin(angle)
  }
  if (!dash && !path && random() < 0.12 + 0.12 * hot) {
    x = -4.4
    z = -10.2
  }
  x = clamp(x, -22, 22)
  z = clamp(z, -36, -4)
  if (hypot(x - a.x, z - a.z) < 1.6) {
    x = a.x + side * (3 + random() * 6)
    z = a.z + (a.z > -20 ? -4 : 4)
  }
  if (pondRadius(x, z) < 1.31 || (habit && hypot(x + 10, z + 10) < 5.3)) z = -17.5
  const distance = hypot(x - a.x, z - a.z)
  let pace = dash ? h.sprint * (0.68 + 0.27 * random()) : h.pace * (0.56 + 0.48 * random())
  // Cover open ground in hops. Keep the five-point gait for short
  // movements between clumps and for the final steps into the rail.
  if (h.id === 'kangaroo' && !dash && distance > 5.6) pace = 2.75 + 1.45 * random()
  if (habit) {
    if (path?.nibble) pace = habit.nibble * (0.87 + 0.26 * random())
    else if (follow && owner.plan.pace > h.pace * 1.5) pace = owner.plan.pace
    else if (dash && a.excursions > 1 && random() < 0.59) pace = habit.travel * (0.91 + 0.18 * random())
    else if (!dash && distance > 11) pace = habit.travel
  }
  return {
    x,
    z,
    nibble: path?.nibble,
    pace,
    until: a.time + max(dash ? 18 : 31, habit ? 8 + (1.35 * distance) / pace : 0),
    pause: (2.1 + random() * 4.1 + (h.id === 'panda' ? 1.5 : 0)) * (1 + 0.74 * hot),
    watch: random() < (h.id === 'stag' || h.id === 'kangaroo' ? 0.43 : 0.23) * (1 - 0.55 * hot),
    weave: (random() - 0.5) * (dash ? 0.26 : 0.41),
  }
}

// Guide a turn around either bank. Keep one side for the entire crossing so
// small changes in the tangent to the pond can't make the body oscillate.
function bearing(a, g, xGoal = g.x, zGoal = g.z) {
  const x = a.x + 10,
    z = a.z + 10
  const dx = xGoal - a.x,
    dz = zGoal - a.z
  const yaw = atan2(dz, dx)
  const along = -(x * cos(yaw) + z * sin(yaw))
  const cross = x * sin(yaw) - z * cos(yaw)
  const r = hypot(x, z)
  if (along > 0 && along < hypot(dx, dz) + 1 && abs(cross) < 5.1) {
    g.side ??= -Math.sign(cross) || 1
    return atan2(-z, -x) + g.side * (Math.asin(min(1, 5.1 / r)) + smooth((5 - r) / 2) * 0.34)
  }
  return yaw
}

// Look along the final approach instead of stopping side-on, turning in
// place and sweeping an extended neck through the visitor's hand. The
// guide slides along the rail normal as the animal lines up behind it.
function approach(a, m) {
  const dx = m.x - a.x,
    dz = m.z - a.z
  const c = cos(m.yaw),
    s = sin(m.yaw)
  const along = c * dx + s * dz,
    sideways = abs(c * dz - s * dx)
  const lead = 0.59 + a.h.reach * 0.19
  const gap = hypot(dx - m.runIn * c, dz - m.runIn * s)
  if (gap < lead * 1.45 || (along > 0 && sideways < 0.38 && abs(angle(a.yaw - m.yaw)) < 0.51))
    m.aligned = true
  if (m.aligned) m.runIn = min(m.runIn, max(0, along - lead + 0.34 * sideways))
  const aim = bearing(a, m, m.x - m.runIn * c, m.z - m.runIn * s)
  const d = hypot(dx, dz)
  const face = smooth((0.52 - d) / 0.39) * smooth((0.86 - abs(angle(aim - m.yaw))) / 0.54)
  return aim + face * angle(m.yaw - aim)
}

// At rest the head settles into short feeding bouts, with longer, irregular
// scans for the deer and kangaroos. Lift the head and look along the next
// path before shifting the body onto the first step.
function pause(a, dt, ready, habit) {
  const t = (a.pauseAge = (a.pauseAge || 0) + dt)
  a.wait = max(0, a.wait - dt)
  const lift = a.plan?.nibble ? 1 : smooth(a.wait / ready)
  const scan = habit ? t + 0.78 * sin(a.time - t) : t
  const survey = a.watch ? smooth((scan - 0.6) / 0.87) * smooth((2.9 - scan) / 0.84) : 0
  const frequency = a.h.id === 'stag' ? 2.76 : a.h.id === 'panda' ? 1.47 : 1.94
  const mouth = (a.grazing ? 1 : smooth((t - 0.14) / ready)) * lift * (1 - survey)
  const inspect = sin(a.time * 0.87 + 0.72 * sin(a.time * 0.71))
  a.forage = damp(a.forage || 0, mouth * (0.978 + 0.022 * sin(a.time * frequency)), 5.7, dt)
  return (0.18 + 0.38 * survey) * inspect * lift
}

// The head searches a little ahead of the next step. Don't push the
// muzzle through a bank, or keep it down while accelerating out of a bend.
function search(a, habit) {
  const sway = sin(a.time * 1.37 + 0.67 * sin(a.time * 0.86))
  if (a.plan.nibble) return habit.nose * (0.94 + 0.06 * sway)
  if (a.h.id === 'panda') return 0.51 * smooth((sway + 0.22) / 1.2)
  return 0
}

function move(owner, a, dt, controlled, drive, steer, held, fast) {
  const { h, x, z, yaw } = a
  const habit = habits[h.id]
  const m = (owner.meal?.recipient || owner) === a ? owner.meal : null
  const [accel, brake, pivot, lateral, ready] = movement[h.id]
  const scale = Math.sqrt(a.scale || 1)
  a.time += dt
  updateLeap(a, dt)
  a.action = max(0, a.action - dt)
  const random = () =>
    (a.seed = (Math.imul(a.seed ?? Math.round(a.time * 1e5), 1664525) + 1013904223) >>> 0) / 4294967296
  let speed = 0,
    turn = 0,
    gaze = 0,
    forage = 0
  const b = bounds(h)
  if (!owner.meal) a.yieldSide = 0
  const waiting = !controlled && !m && a.wait > 0
  if (controlled && !m) {
    a.wait = 0
    a.grazing = false
    a.plan = null
    // A full forward input is an easy hop. A light touch on the stick still
    // uses the tail-supported gait used for grazing and short approaches.
    const forward = h.id === 'kangaroo' ? 2.82 : h.pace
    speed = drive * (drive < 0 ? h.pace * 0.67 : fast ? h.sprint : forward) * scale
    turn = steer * pivot
    gaze = steer * 0.34
  } else if (waiting) {
    if (habit && a.wait < ready * 1.12) a.plan ??= choose(a, owner, random)
    gaze = pause(a, dt, ready, habit)
    if (a.wait < ready * 0.78) {
      const g = (a.plan ??= choose(a, owner, random))
      gaze += clamp(angle(bearing(a, g) - yaw), -0.48, 0.48) * smooth(1 - a.wait / (ready * 0.78))
    }
  } else {
    const g = m || (a.plan ??= choose(a, owner, random))
    const d = hypot(x - g.x, z - g.z)
    const arrived = m ? d < 0.13 && !m.runIn : d < 0.38 || a.time > g.until
    if (arrived && !m) {
      a.plan = null
      a.grazing = g.nibble
      a.watch = g.watch
      a.pauseAge = 0
      a.wait = g.pause
    } else {
      const bend = (g.weave || 0) * sin(0.41 * a.time) * smooth((d - 2.3) / 6)
      const heading = m ? (arrived ? m.yaw : approach(a, m)) : bearing(a, g) + bend
      const error = angle(heading - yaw)
      gaze = clamp(error, -0.57, 0.57)
      turn = error * 2.33
      const pace = m
        ? min(h.sprint * 0.75, h.pace + max(0, d - 5) * 0.35)
        : g.pace * (0.97 + 0.041 * sin(a.time * 0.94 + sin(a.time * 0.71)))
      const alignment = smooth((1.48 - abs(error)) / 1.23)
      const remaining = m ? max(d, m.runIn) : d
      const envelope = min(remaining * 1.71, Math.sqrt(1.18 * brake * remaining))
      const curve = (0.31 + 0.49 * alignment) * h.pace * smooth(remaining / 1.7)
      speed = arrived ? 0 : min(envelope, scale * (pace * alignment + curve * (1 - alignment)))
      if (habit && !m) {
        // Set out on a walking arc, then pick up the travelling gait once
        // the shoulders are pointing along the route. Use the inside leg
        // instead of spinning about the centre at the start of a turn.
        const arc = h.pace * scale * (0.59 + 0.32 * alignment)
        speed = min(envelope, max(speed, min(arc, pace)))
        forage = search(a, habit)
        gaze += forage * 0.28 * sin(1.91 * a.time + 0.84 * sin(a.time))
      }
      if (m) {
        m.elapsed += dt
        if (arrived && m.elapsed > 1.08 && abs(error) < 0.078 && abs(a.speed) < 0.09 && abs(a.turn) < 0.12)
          m.stage = 'eat'
        if (m.stage === 'eat') {
          speed = turn = gaze = 0
          m.age += dt
          if (m.age > 3.5) {
            finishMeal(owner, m.food)
            a.wait = 2
            a.pauseAge = 0
            a.watch = true
          }
        }
      }
    }
  }
  const moving = habit && !controlled && !m && !waiting
  const maxTurn = min(
    pivot,
    lateral / max(0.01, abs(a.speed)),
    moving ? 0.44 + abs(a.speed) / (habit.radius * scale) : pivot
  )
  turn = clamp(turn, -maxTurn, maxTurn)
  if (owner.hunters?.length && m?.stage !== 'eat') {
    // After a switch the new player may be standing in the previous
    // recipient's way. Let it sidestep until the visitor takes the controls.
    const manual = controlled && !m && (!owner.meal?.hand || !!drive || !!steer)
    ;({ speed, turn, gaze } = steerClear(owner, a, speed, turn, gaze, manual))
    // Give the next animal room at the feeding rail. A resident that
    // just finished its meal should take a consistent side on departure
    // instead of turning back into the path of the newcomer.
    if (!manual && !m && owner.meal && z > -6.5 && abs(x) < 4) {
      if (!a.yieldSide) a.yieldSide = Math.sign(abs(x) > 1.6 ? x : cos(yaw)) || 1
      const away = angle(atan2(-0.55, a.yieldSide) - yaw)
      turn = clamp(away * 2.15, -pivot, pivot)
      gaze = clamp(away, -0.62, 0.62)
      speed = h.pace * scale * (0.23 + 0.66 * smooth((1.78 - abs(away)) / 1.21))
      a.wait = 0
      a.plan = null
    }
  }
  // A running turn costs speed, particularly for the long-legged species.
  // Leave a stopping distance before the fence instead of clamping only
  // the component perpendicular to it and letting the feet skate sideways.
  if (controlled && !m && fast) speed *= 1 - 0.42 * smooth(abs(steer))
  if (speed && !a.leap) {
    const direction = Math.sign(speed)
    const dx = cos(yaw) * direction,
      dz = sin(yaw) * direction
    let room = max(
      0,
      min(
        dx ? (Math.sign(dx) * b.width - x) / dx : Infinity,
        dz ? ((dz > 0 ? b.front : b.back) - z) / dz : Infinity
      )
    )
    if (moving) {
      // A passing animal can force a detour inside the intended tangent.
      // Shorten the stride until the heading clears the inside bank.
      const along = -(x + 10) * dx - (z + 10) * dz
      const cross = (x + 10) * dz - (z + 10) * dx
      const intersect = 4.49 ** 2 - cross * cross
      if (along > 0 && intersect > 0) room = min(room, max(0, along - Math.sqrt(intersect)))
    }
    speed = direction * min(abs(speed), Math.sqrt(1.22 * brake * room), room * 1.84)
  }
  speed = leapSpeed(a, footingPace(h, a, speed, dt))
  if (!waiting) {
    if (forage) {
      const lip = h.reach * (a.scale || 1)
      const slope = (ground(h, x + lip * cos(yaw), z + lip * sin(yaw)) - a.y) / lip
      forage *= smooth((1.14 - abs(a.turn)) / 0.86) * smooth((0.23 - slope) / 0.19)
      forage *= smooth((1.13 - abs(a.speed) / scale) / 0.41)
    }
    a.forage = damp(a.forage || 0, forage, 3.7, dt)
  }
  // An animal at speed must widen a bend or shed speed. Limit changes of
  // yaw rate as well as the yaw rate itself to avoid a snap into the turn.
  const slew = dt * pivot * 2.7
  a.turn += clamp(damp(a.turn, clamp(turn, -maxTurn, maxTurn), 7.8, dt) - a.turn, -slew, slew)
  a.gaze = damp(a.gaze, gaze, 4.4, dt)
  a.yaw = angle(yaw + dt * a.turn)
  const old = a.speed
  const braking = abs(speed) < abs(old) || speed * old < 0
  const change = dt * (a.leap?.drive ? 6.2 : braking ? brake : accel)
  const deltaSpeed = clamp(damp(old, speed, braking ? 7.5 : 4.9, dt) - old, -change, change)
  if (habit && !a.leap && dt > 0) {
    // Ramp the driving force in as the animal transfers its weight.
    // Anticipate brake release so the last steps never roll backwards.
    const force = deltaSpeed / dt
    const ramp = h.id === 'camel' ? 10 : h.id === 'panda' ? 12 : 14
    a.thrust = damp(a.thrust || 0, force, braking ? ramp + 5 : ramp, dt)
    a.speed += clamp(a.thrust * dt, -change, change)
    if ((old - speed) * (a.speed - speed) <= 0) {
      a.speed = speed
      a.thrust = 0
    }
  } else {
    a.speed += deltaSpeed
    a.thrust = 0
  }
  const forward = yaw + a.turn * 0.5 * dt
  a.x = clamp(x + a.speed * dt * cos(forward), -b.width, b.width)
  a.z = clamp(z + a.speed * dt * sin(forward), b.back, b.front)
  if (owner.hunters?.length) limitTravel(owner, a, x, z, yaw)
  const delta = hypot(a.x - x, a.z - z)
  if (dt > 0) {
    a.speed = (Math.sign(a.speed) * delta) / dt
    a.acceleration = damp(a.acceleration, clamp((a.speed - old) / dt, -brake, accel), 6.2, dt)
  }
  a.distance += delta
  a.y = ground(h, a.x, a.z)
  let extensionPose = 0
  // Passing close to the rail on the way to a turn is not yet a reach.
  if (m && (m.aligned || !m.runIn)) {
    const d = hypot(a.x - m.x, a.z - m.z)
    const facing = smooth((0.88 - abs(angle(m.yaw - a.yaw))) / 0.64)
    const extension = h.id === 'giraffe' ? 2.28 : h.id === 'camel' ? 1.86 : 1.56
    const tug = smooth((m.age - 0.56) / 0.32) * smooth((1.39 - m.age) / 0.46)
    extensionPose =
      smooth((extension - d) / (extension - 0.37)) *
      facing *
      (1 - 0.047 * tug) *
      smooth((3.41 - m.age) / 1.22)
  }
  a.offer = damp(a.offer || 0, extensionPose, 5.3, dt)
  if (h.model) a.eat = m?.stage === 'eat' ? clamp(m.age / 3.5) : 0
  a.chew = m?.stage === 'eat' ? smooth(m.age * 3) * smooth((3.5 - m.age) * 2) : 0
  if (h.id === 'giraffe') {
    a.browseGrip = m?.stage === 'eat' ? smooth(m.age / 0.19) * smooth((1.29 - m.age) / 0.25) : 0
  }
  a.bite = damp(a.bite, (controlled && held) || a.action > 0 ? 1 : 0, 7, dt)
}
export function stepGrazers(a, dt, playing, drive, steer, held, fast) {
  const focus = playing ? a.player || a : null
  move(a, a, dt, a === focus, drive, steer, held, fast)
  for (const b of a.hunters || []) move(a, b, dt, b === focus, drive, steer, held, fast)
}
