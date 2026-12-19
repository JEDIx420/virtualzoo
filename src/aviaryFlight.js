import * as T from 'three'
import { climate } from './climate.js'

const { sin, cos, PI, min, atan2 } = Math
const { clamp, smoothstep } = T.MathUtils
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

export const roostLine = -32.93
const elevation = (big, level) => (big ? 6.71 + level * 2.29 : 6.62 + level * 1.38)
export function highRoosts(big) {
  return Array.from({ length: big ? 3 : 5 }, (_, i) => elevation(big, i + 1))
}

// Lead a loose group through a succession of turns connected by straight
// passes or crossovers. Adjacent turns can have either handedness. Their
// axes, eccentricities, lengths and widths change independently. Measure
// every segment in metres, including the tighter S bends, so a bird never
// accelerates just because its control points get farther apart.
function passage(level, big) {
  let seed = 9233 + 812 * level + (big ? 621 : 0)
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pieces = []
  let rear = false,
    end = v(0, 0, -22.98),
    total = 0,
    lastSide = 1
  let rearSide = 0,
    repeats = 0
  function append(a, b, c, gate = 0) {
    const arc = new T.CubicBezierCurve3(end, a, b, c)
    arc.arcLengthDivisions = 54
    const start = total
    total += arc.getLength()
    pieces.push({ arc, start, end: total, gate })
    end = c
  }
  function extend() {
    let side = random() < 0.42 ? -lastSide : lastSide
    // Serve both roosts regularly so neither group waits for long at dawn.
    if (rear) {
      if (side === rearSide && repeats === 2) side = -rearSide
      repeats = side === rearSide ? repeats + 1 : 1
      rearSide = side
    }
    const heading = rear ? -1 : 1
    const x = (random() - 0.5) * 5.42
    const z = -18.14 + heading * (5.02 + random() * 1.02)
    const width = 4.47 + random() * 3.86
    const depth = 4.12 + random() * 1.42
    const offset = (random() - 0.5) * 1.96
    const reach = (z - end.z) * 0.392
    const start = x + side * width
    append(v(end.x, 0, end.z + reach), v(start, 0, z - reach), v(start, 0, z), rear ? 1 : 0)
    // Two tangent quarter ellipses per turn, with a displaced apex.
    const k = 0.55228475
    const peak = z + heading * depth
    append(
      v(start, 0, z + k * depth * heading),
      v(x + offset + side * k * width, 0, peak),
      v(x + offset, 0, peak)
    )
    append(
      v(x + offset - side * k * width, 0, peak),
      v(x - side * width, 0, z + k * depth * heading),
      v(x - side * width, 0, z),
      rear ? -1 : 0
    )
    lastSide = -side
    rear = !rear
  }
  let distance = 25 + 7.824 * level
  const speed = big ? 5.14 + 0.125 * level : 5.21 + 0.137 * level
  function progress(dt, t) {
    const breeze = 0.156 * sin(0.47 * t + level) + 0.14 * cos(0.25 * t + level * 2.91)
    const activity = 0.87 + 0.13 * climate.day - 0.031 * climate.rain + (big ? -0.038 : 0.043) * climate.warm
    distance += dt * (speed * activity + breeze)
    while (total < distance + 35) extend()
    // Only retain the section of the route that the group can still use.
    while (pieces[0].end < distance - 25) pieces.shift()
    return distance
  }
  function sample(s, target) {
    const seg = pieces.find((p) => p.end >= s)
    return seg.arc.getPointAt(clamp((s - seg.start) / (seg.end - seg.start), 0, 1), target)
  }
  return { progress, sample, pieces }
}

function traveller(i, big, level, rank, plan, flight, roost) {
  const { root, pose } = flight
  const seed = i * 7.29
  const offset = rank * (big ? 10.7 : 7.85)
  const p = v(),
    before = v(),
    after = v(),
    dir = v(),
    incoming = v(),
    outgoing = v()
  const ledge = v(0, elevation(big, level), roostLine)
  const seat = big ? 4.05 + 4.7 * rank : 3.05 + 3.56 * rank
  let parked = false,
    approach,
    pending,
    lastDistance = -Infinity,
    yaw = 0,
    bank = 0

  function exchange(landed) {
    if (parked === landed) return
    const from = parked ? roost.root : root,
      to = landed ? roost.root : root
    const parent = from.parent
    parent.remove(from)
    parent.add(to)
    parked = landed
  }
  // The rear beams are outside the turning envelope. Approach or leave
  // them on the tangent of a northbound or southbound pass. Takeoff joins
  // the travelling group in its original slot without crossing its path.
  function transfer(piece, landing) {
    const gate = piece.arc.v3
    if (landing) {
      ledge.x = Math.sign(gate.x) * seat
      yaw = ledge.x < 0 ? 0 : PI
    }
    const curve = new T.CubicBezierCurve3(
      gate,
      v(gate.x, 0, gate.z - 3.56),
      v(ledge.x, 0, roostLine + 3.51),
      v(ledge.x, 0, roostLine)
    )
    const span = 1.25 * curve.getLength()
    return { piece, landing, curve, span, start: landing ? piece.end : piece.end - span }
  }

  function advance(t, s, reset, dt, lift) {
    const time = t + seed
    s -= offset + 0.48 * sin(0.31 * time)
    const dusk = level > 0 && climate.day < 0.29 + 0.068 * level + 0.092 * climate.rain
    if (reset) {
      lastDistance = s
      approach = pending = null
      if (dusk) {
        ledge.x = (level % 2 ? 1 : -1) * seat
        yaw = ledge.x < 0 ? 0 : PI
      }
      exchange(dusk)
    }
    if (!approach && dusk !== parked) {
      for (const piece of plan.pieces) {
        if (piece.gate !== (dusk ? 1 : -1) || piece.end < lastDistance) continue
        if (!dusk && Math.sign(piece.arc.v3.x) !== Math.sign(ledge.x)) continue
        if (pending?.piece !== piece) pending = transfer(piece, dusk)
        if (pending.start >= lastDistance && pending.start <= s) {
          approach = pending
          pending = null
          exchange(false)
        }
        break
      }
    }
    lastDistance = s
    if (approach && s >= approach.start + approach.span) {
      exchange(approach.landing)
      approach = null
    }
    if (parked) {
      bank = 0
      roost.root.position.copy(ledge)
      roost.root.rotation.set(0, yaw, 0)
      roost.pose(time, 0, 0, 0, 1 - climate.day)
      return
    }

    let flare = 0,
      folded = 0
    if (approach) {
      const { landing, curve, start, span } = approach
      const u = landing ? (s - start) / span : 1 - (s - start) / span
      const d = u + u * (1 - u) * (0.25 + 0.75 * u)
      curve.getPointAt(d, p)
      curve.getTangentAt(d, dir).multiplyScalar(landing ? 1 : -1)
      flare = smoothstep(u, 0.54, 0.97)
      folded = smoothstep(u, 0.786, 0.999)
      incoming.copy(dir)
      outgoing.copy(dir)
    } else {
      plan.sample(s, p)
      plan.sample(s - 0.43, before)
      plan.sample(s + 0.43, after)
      dir.subVectors(after, before).normalize()
      plan.sample(s - 1.17, before)
      plan.sample(s + 1.86, after)
      incoming.subVectors(p, before).normalize()
      outgoing.subVectors(after, p).normalize()
    }
    // Share a broad rising current but vary the wingbeat, glide and small
    // corrections independently. Lift slackens as the sun drops or rain
    // arrives. The birds settle exactly onto their rail at the end.
    const air = smoothstep(p.z, roostLine, -27.91)
    const rise = 0.47 * sin(0.24 * p.x) + 0.315 * cos(0.312 * p.z + 0.16 * t)
    const slope = lift * (0.113 * cos(0.24 * p.x) * dir.x - 0.098 * sin(0.312 * p.z + 0.16 * t) * dir.z)
    const lean = clamp(
      atan2(incoming.x * outgoing.z - incoming.z * outgoing.x, incoming.dot(outgoing)) * 1.68,
      -0.69,
      0.69
    )
    bank = reset ? lean : T.MathUtils.damp(bank, lean, 8.24, dt)
    const flutter = 0.032 * sin(time * 4.91) + 0.117 * sin(0.79 * time)
    p.y = ledge.y + air * (rise * lift + flutter - 0.31 * (1 - lift)) + 0.22 * flare * (1 - folded)
    p.x += air * 0.47 * sin(0.41 * time)
    p.z += air * 0.28 * cos(0.33 * time)
    const heading = -atan2(dir.z, dir.x)
    const twist = atan2(sin(yaw - heading), cos(yaw - heading))
    root.position.copy(p)
    root.rotation.set(bank, heading + twist * folded, air * slope + 0.271 * flare * (1 - folded), 'YZX')
    pose(time, bank, 0, air * slope, 0, flare, folded)
  }
  return {
    advance,
    get root() {
      return parked ? roost.root : root
    },
    get perched() {
      return parked
    },
  }
}

export function flightGroups(ids, big, birdRig) {
  const plans = Array.from({ length: big ? 4 : 6 }, (_, i) => passage(i, big))
  const groups = plans.map(() => [])
  const flyers = ids.map((id, i) => {
    const level = big ? (i === 0 ? 0 : 1 + ((i - 1) % 3)) : i % 6
    const group = groups[level]
    const flyer = traveller(
      i,
      big,
      level,
      group.length,
      plans[level],
      birdRig(id, true),
      level ? birdRig(id) : null
    )
    group.push(flyer)
    return flyer
  })
  let last = 0,
    lift = climate.day
  function update(t) {
    const elapsed = t - last
    const reset = elapsed < 0 || elapsed > 1
    last = t
    const thermal = climate.day * (1 - 0.59 * climate.rain)
    lift = reset ? thermal : T.MathUtils.damp(lift, thermal, 1.34, elapsed)
    groups.forEach((group, j) => {
      const distance = plans[j].progress(elapsed < 0 ? 0 : min(40, elapsed), t)
      group.forEach((f) => f.advance(t, distance, reset, elapsed, lift))
    })
  }
  return { flyers, update }
}
