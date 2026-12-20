import { bounds, clamp, smooth } from './simulation.js'

const { abs, cos, sin, min, max, hypot, atan2 } = Math

// Rear, nose and half-width of the load-bearing body. Exclude the flexible
// tail and trunk. The long snout on a gharial needs its own clearance.
const shapes = {
  crocodile: [-1.56, 1.76, 0.55],
  gharial: [-1.46, 2.16, 0.46],
  mugger: [-1.28, 1.31, 0.49],
  alligator: [-1.19, 1.21, 0.45],
  tiger: [-0.54, 0.9, 0.41],
  lion: [-0.54, 0.95, 0.44],
  elephant: [-1.02, 1.73, 1.01],
  hippo: [-1.26, 1.25, 0.88],
}

function shape(a) {
  return shapes[a.h.variant] || shapes[a.h.id]
}

// Distance between two oriented capsules. Clamp the closest point along
// the first spine, then solve again if the second point falls past an end.
export function clearance(a, b, x = a.x, z = a.z, yaw = a.yaw) {
  const [rear, front, radius] = shape(a)
  const s = a.scale || 1,
    t = b.scale || 1
  const cx = cos(yaw),
    cz = sin(yaw)
  const bx = cos(b.yaw),
    bz = sin(b.yaw)
  const dx = b.x - x,
    dz = b.z - z
  const u = dx * cx + dz * cz,
    v = dx * bx + dz * bz
  const dot = cx * bx + cz * bz
  const d = 1 - dot * dot
  let p = d > 1e-7 ? clamp((u - v * dot) / d, rear * s, front * s) : 0
  const q = clamp(dot * p - v, rear * t, front * t)
  p = clamp(u + q * dot, rear * s, front * s)
  return hypot(dx + bx * q - cx * p, dz + bz * q - cz * p) - radius * (s + t)
}

// Look down the intended lane towards the nearest point on another body.
// Use relative motion so two animals travelling alongside each other can
// stay together. A crossing animal on an intersecting path gets noticed early.
export function steerClear(owner, a, speed, turn, gaze, manual) {
  const [rear, front, radius] = shape(a)
  const s = a.scale || 1
  const forward = speed < 0 ? -1 : 1
  const cx = forward * cos(a.yaw),
    cz = forward * sin(a.yaw)
  const nose = (forward === 1 ? front : -rear) * s
  const hunting = owner.meal?.stage === 'hunt'
  const heavy = a.h.id === 'hippo' || a.h.id === 'elephant'
  const reaction = hunting ? 0.44 : heavy ? 1.45 : 1.04
  let risk = 0,
    neighbour,
    lateral,
    watch = 0,
    brake = 1
  for (let i = -1; i < owner.hunters.length; i++) {
    const b = i < 0 ? owner : owner.hunters[i]
    if (a === b) continue
    const dx = b.x - a.x,
      dz = b.z - a.z
    if (dx * dx + dz * dz > 144) continue
    const t = b.scale || 1
    const bx = cos(b.yaw),
      bz = sin(b.yaw)
    const gap = clearance(a, b)
    const closing = max(0, max(abs(a.speed), abs(speed)) - b.speed * (bx * cx + bz * cz))
    const margin = hunting ? 0.24 : heavy ? 0.64 : 0.44
    const look = margin + reaction * closing
    if (gap > look + 0.6) continue
    const time = min(reaction, max(0, gap) / max(0.25, closing))
    const px = dx - nose * cx,
      pz = dz - nose * cz
    const spine = clamp(-px * bx - pz * bz, rear * t, front * t)
    const offset = spine + time * b.speed
    const x = px + bx * offset,
      z = pz + bz * offset
    const ahead = x * cx + z * cz
    const side = z * cx - x * cz
    const width = radius * (s + t)
    const lane = smooth((width + margin - abs(side)) / margin)
    let warning = lane * smooth(1 - (gap - margin * 0.5) / look) * smooth((ahead + 0.1) / width)
    // Do not turn back across another animal's flank as soon as the
    // noses clear. Opposing adults keep the passing arc until their
    // shoulders clear. Calves stay close to their mother.
    if (
      !hunting &&
      min(s, t) > 0.6 &&
      b.speed > 0.35 &&
      cx * bx + cz * bz < -0.33 &&
      a.passing === (b.index ?? -1) &&
      a.passUntil > a.time
    ) {
      const alongside = smooth((dx * cx + dz * cz + width * 0.5) / width)
      warning = max(warning, alongside * smooth(1 - gap / (margin + width * 0.48)) * 0.43)
    }
    if (warning > risk) {
      risk = warning
      lateral = side
      neighbour = b
    }
    // Slow before contact, including when backing up. Never steer for
    // the player. A moving calf gives a crossing adult a little more room.
    if (closing > 0.04) {
      const yieldTo = t > s || b === owner.player
      brake = min(brake, 1 - warning * (yieldTo ? 1 : 0.84))
    }
    const notice = smooth(1 - gap / (margin + 1.15))
    if (!hunting && notice > watch) {
      watch = notice
      gaze += (clamp(atan2(dz * cx - dx * cz, dx * cx + dz * cz), -0.98, 0.98) - gaze) * notice * 0.74
    }
  }
  if (manual) a.yieldUntil = 0
  else if (a.time < a.yieldUntil && owner.meal?.stage !== 'eat')
    return { speed: a.yieldSpeed, turn: a.yieldTurn, gaze, yielding: true }
  if (neighbour && !manual && speed > 0.02 && risk > 0.035) {
    // Commit to one passing side so the animals do not mirror each other
    // and zigzag. Near head-on, both turn to their own right.
    const id = neighbour.index ?? -1
    if (a.passing !== id || a.passUntil < a.time) {
      a.passing = id
      a.passSide = lateral > 0.12 ? -1 : 1
    }
    a.passUntil = a.time + 0.58
    const rate = hunting ? 2.1 : heavy ? 0.79 : 1.25
    const amount = smooth(risk * 1.8)
    turn += (a.passSide * rate - turn) * amount
  }
  return { speed: speed * brake, turn, gaze }
}

// Reject only the component of this animal's proposed move that would
// deepen a contact. Never translate an idle neighbour sideways. A blocked
// walker can still turn away, and a trapped tail can still move forward.
export function limitTravel(owner, a, x, z, yaw) {
  const edge = 0.055
  for (let i = -1; i < owner.hunters.length; i++) {
    const b = i < 0 ? owner : owner.hunters[i]
    if (b === a || abs(a.x - b.x) > 7 || abs(a.z - b.z) > 7) continue
    const gap = clearance(a, b)
    if (gap >= edge) continue
    const old = min(edge, clearance(a, b, x, z, yaw))
    if (gap >= old - 1e-7) continue
    if (clearance(a, b, x, z, a.yaw) >= old - 1e-7) {
      a.x = x
      a.z = z
    } else {
      // Nose or tail pinned. Give the animal room for its next turn
      // by taking a step along its spine, away from the other animal.
      if (a.turn && !(a.time < a.yieldUntil)) {
        const ahead = (b.x - x) * cos(yaw) + (b.z - z) * sin(yaw)
        // At a boundary two hunters can reverse, then repeatedly choose
        // the same blocked turn. Swing the nose out as they back clear.
        const { width, front, back } = bounds(a.h)
        const atEdge = abs(x) > width - 1 || z > front - 1 || z < back + 1
        a.yieldTurn = ahead > 0 && atEdge ? -Math.sign(a.turn) : 0
        a.yieldSpeed = (ahead > 0 ? -1 : 1) * (a.h.wet ? 0.95 : 1.14)
        a.yieldUntil = a.time + (a.h.wet ? 1.36 : 0.85) + (a.index ?? 0) * 0.21
      }
      a.yaw = yaw
      a.turn = 0
      if (clearance(a, b) < old - 1e-7) {
        a.x = x
        a.z = z
      }
    }
  }
}
