import { Vector3 } from 'three'
import { angle, bounds, clamp, damp, ground, smooth } from './simulation.js'

const { abs, sin, cos, max, min, PI, hypot } = Math
const circle = 2 * PI

// Contacts are planned before the trunk moves. The skin's shoulder, elbow,
// wrist and paw are siblings, so the final IK can absorb a change in weight
// without disturbing a support point in the enclosure.
function makeLeg(bones, fore, side) {
  const name = (fore ? 'Fore' : 'Hind') + (side < 0 ? 'L' : 'R')
  const joints = [0, 1, 2, 3].map((n) => bones[name + n])
  const [upper, knee, hock, paw] = joints
  const [base, mid, ankle, pad] = joints.map((j) => j.position.clone())
  const axes = [mid.clone().sub(base), ankle.clone().sub(mid), pad.clone().sub(ankle)]
  const [l0, l1, l2] = axes.map((p) => p.length())
  axes.forEach((v) => v.normalize())
  const goal = new Vector3(),
    line = new Vector3(),
    pole = new Vector3()
  const contact = { planted: false, name }
  const centerX = fore ? 0.51 : -0.48
  const centerZ = side * (fore ? 0.127 : 0.149)
  let px,
    pz,
    pyaw,
    liftX,
    liftZ,
    liftYaw,
    offset,
    air = 0,
    lifting = false,
    stanceT = 0,
    lastPhase,
    goalX,
    goalZ,
    goalYaw
  let weight = 0,
    rising = 0,
    fold = 0,
    adjust = 0

  function plan(a, dt, g) {
    const { x = 0, z = 0, yaw = 0, h, speed, turn } = a
    const { phase, run, trot, pace, motion, rate, stance, jump } = g
    const c = cos(yaw),
      s = sin(yaw)
    // Hind -> fore on the same side at a walk, then diagonal pairs at a
    // trot. For a gallop, stagger the fore pair opposite the hind pair.
    // Keep the phases unwrapped so each leg only shifts by a fraction of
    // a cycle. Limit the rate of that shift during a sudden acceleration.
    const sameSide = side < 0 ? 0.5 : 0
    const walk = sameSide + (fore ? 0 : 0.224 - 0.06 * g.prowl + 0.017 * g.rhythm)
    const diagonal = sameSide + (fore ? 0 : 0.5)
    const gallop = fore ? (side < 0 ? 0.937 : 0.048) : side < 0 ? 0.55 : 0.443
    const target = walk + (diagonal - walk) * trot + (gallop - diagonal) * run
    const maxShift = rate * dt * 0.42
    offset = jump ? target : offset + clamp(target - offset, -maxShift, maxShift)
    const phaseNow = (phase + offset) % 1
    const homeX = pad.x + (centerX - pad.x) * motion
    // Through the gathered phase, the hind pair passes outside the
    // departing forelegs. Separate the tracks before the feet cross.
    const widthChange = (fore ? -0.047 : 0.092) * smooth(run * 2.5)
    const homeZ = pad.z + (centerZ + side * (widthChange + (a.footing?.width || 0)) - pad.z) * motion
    if (jump) {
      px = x + c * pad.x - s * pad.z
      pz = z + s * pad.x + c * pad.z
      pyaw = yaw
      lastPhase = phaseNow
      lifting = false
      air = stanceT = 0
      weight = 0.65
    }
    const outside = hypot(px - (x + c * homeX - s * homeZ), pz - (z + s * homeX + c * homeZ))
    const crossed = lastPhase < stance && phaseNow >= stance
    // A pivot takes short steps around both girdles. A paw reaching the
    // end of its useful travel can release early, before the limb distorts.
    const turnOut = abs(angle(yaw - pyaw))
    const overdue = outside > 0.52 || turnOut > 0.75
    const withinSwing = phaseNow > stance && phaseNow < 0.94
    // Once momentum dies away, replace the most extended paw first.
    // A second paw must wait for it to take weight before it can lift.
    const gather = g.settle && outside > 0.152
    const step = pace > 0.035 && (crossed || overdue || (withinSwing && outside > 0.155 && stanceT > 0.09))
    if (!lifting && (step || gather)) {
      g.settle = false
      liftX = px
      liftZ = pz
      liftYaw = pyaw
      air = 0
      lifting = true
      goalX = undefined
    }
    lastPhase = phaseNow
    if (lifting) {
      // Landing time follows the shared clock. Catch up gradually when
      // the phase shifts, and complete a shortening step on deceleration.
      const swingSeconds = (1 - stance) / rate
      const nominal = (phaseNow - stance) / (1 - stance)
      const correction = phaseNow > stance ? clamp((nominal - air) * 2.6, -0.21, 0.43) : 0
      const frequency = pace < 0.1 ? 3.45 : (1 + correction) / swingSeconds
      air = min(1, air + dt * clamp(frequency, 1.35, 6))
      const ahead = (1 - air) / frequency + stance / (2 * rate)
      const theta = turn * ahead
      const arc = speed * ahead * (abs(theta) < 0.001 ? 1 : sin(theta * 0.5) / (theta * 0.5))
      const heading = yaw + theta
      const b = h ? bounds(h) : { width: Infinity, front: Infinity, back: -Infinity }
      // Place the next contact on the arc the body will follow. Freeze
      // the destination as the pads descend rather than dragging to it.
      const xt =
        clamp(x + arc * cos(yaw + theta * 0.5), -b.width, b.width) +
        cos(heading) * homeX -
        sin(heading) * homeZ
      const zt =
        clamp(z + arc * sin(yaw + theta * 0.5), b.back, b.front) + sin(heading) * homeX + cos(heading) * homeZ
      if (goalX === undefined) {
        goalX = xt
        goalZ = zt
        goalYaw = heading
      }
      const gain = 1 - Math.exp(-dt * 37 * (1 - smooth((air - 0.73) / 0.27)))
      goalX += (xt - goalX) * gain
      goalZ += (zt - goalZ) * gain
      goalYaw += angle(heading - goalYaw) * gain
      // Roll out with the wrist flexed, then reach forward. Hind paws
      // sweep slightly wider so they clear the departing forepaws.
      const foot = smooth(air) - (fore ? 0.045 : -0.022) * sin(PI * air) ** 2
      const width = side * (fore ? 0.018 : 0.041) * (1 - 0.52 * run) * sin(PI * air) ** 2
      // Continue the free leg behind the pelvis at push-off, then
      // extend past the future print before the paw returns to ground.
      const sweep = -0.217 * run * sin(circle * air) * sin(PI * air)
      px = liftX + (goalX - liftX) * foot - s * width + c * sweep
      pz = liftZ + (goalZ - liftZ) * foot + c * width + s * sweep
      pyaw = liftYaw + angle(goalYaw - liftYaw) * foot
      lifting = air < 1
      stanceT = 0
    } else stanceT += dt

    // The wrist rises first. The pad travels close to ground on approach,
    // then the shoulder absorbs the load over the first part of stance.
    const heightPhase = air + (fore ? 0.054 : 0.019) * sin(PI * air)
    rising = lifting ? sin(PI * heightPhase) ** 2 : 0
    const impact = lifting
      ? 0
      : smooth((stanceT * rate) / 0.105) * (1 - smooth((phaseNow - stance + 0.145) / 0.145))
    weight = damp(weight, impact, 21, dt)
    const lift = (0.082 + 0.046 * trot + 0.094 * run) * (1 - 0.35 * g.prowl + 0.08 * g.rhythm)
    const elevation = lift * (a.footing?.lift ?? 1) * rising * (0.41 + 0.59 * motion)
    const toe = lifting ? (-0.52 * sin(circle * air) - 0.136) * sin(PI * air) : 0
    // Resting cats extend the forepaws and tuck the hind toes.
    fold = smooth(((a.rest || 0) - (fore ? 0.11 : 0.04) - side * 0.038) / 0.84)
    adjust = sin(PI * fold) ** 2
    const goalForward = fore ? 0.936 - side * 0.031 : -0.224 + side * 0.026
    const width = side * (fore ? 0.143 : 0.197)
    const rx = px + (x + c * goalForward - s * width - px) * fold
    const rz = pz + (z + s * goalForward + c * width - pz) * fold
    const cx = cos(pyaw),
      sz = sin(pyaw)
    const floor = (x, z) => (h ? ground(h, x, z) : a.y || 0)
    const pitch = clamp(
      (floor(rx + 0.095 * cx, rz + 0.095 * sz) - floor(rx - 0.095 * cx, rz - 0.095 * sz)) / 0.19,
      -0.26,
      0.26
    )
    const bank = clamp(
      (floor(rx + 0.07 * sz, rz - 0.07 * cx) - floor(rx - 0.07 * sz, rz + 0.07 * cx)) / 0.14,
      -0.24,
      0.24
    )
    const height = floor(rx, rz)
    paw.position.set(
      c * (rx - x) + s * (rz - z),
      pad.y + height - (a.y || 0) + elevation + 0.043 * adjust,
      -s * (rx - x) + c * (rz - z)
    )
    paw.rotation.set(bank * (1 - rising), angle(yaw - pyaw), pitch * (1 - rising) + toe, 'YZX')
    contact.planted = !lifting && adjust < 0.01
    contact.x = rx
    contact.z = rz
    contact.y = height
    contact.load = (1 - rising) * (1 - adjust)
    contact.weight = weight
    contact.reach = paw.position.x - base.x
    contact.extended = outside
    const j = a.leap
    if (j?.lift) {
      // Continue planning the next print under the trajectory. Release the
      // forepaws first and tuck the hind feet through the forepaw landing.
      const u = j.phase
      const free = j.lift * (fore ? 1 - smooth((u - 0.77) / 0.23) : smooth(u / 0.14))
      const reach = smooth((u - 0.08 + side * 0.028) / 0.42)
      const tuck = smooth((u - 0.42 - side * 0.043) / 0.49)
      const stride = fore ? 0.57 + 0.61 * reach - 0.25 * tuck : -1.08 + 0.73 * tuck
      const up = fore
        ? 0.21 + 0.17 * sin(PI * reach) + 0.076 * reach - 0.21 * tuck
        : 0.097 + 0.163 * sin(PI * u) + 0.039 * tuck
      paw.position.x += (stride + 0.044 * side - paw.position.x) * free
      paw.position.y += (pad.y + up - paw.position.y) * free
      paw.position.z += (side * (fore ? 0.151 : 0.185) - paw.position.z) * free
      paw.rotation.x *= 1 - free
      paw.rotation.y *= 1 - free
      const roll = fore ? -0.96 + 0.93 * reach : -0.96 + 0.71 * tuck
      paw.rotation.z += (roll - paw.rotation.z) * free
      rising += ((fore ? 0.98 - 0.96 * reach : 0.47 * tuck) - rising) * free
      const support = j.height > 0 ? 0 : 1 - free
      contact.load *= support
      contact.weight *= support
      contact.planted &&= support > 0.99
    }
  }
  function solve(g, body) {
    const { spineBob, motion, run } = g
    paw.position.y -= spineBob
    const stride = paw.position.x - base.x
    // The scapula rides over the ribcage as the paw advances. As weight
    // transfers, lift the shoulder ridge above the loaded foreleg.
    const lift = motion * ((fore ? 0.047 : 0.018) * (weight - 0.5) + 0.029 * rising)
    upper.position.set(
      base.x + clamp(stride * (fore ? 0.42 : 0.28), -0.205, 0.205) + (fore ? 0.093 : 0) * fold,
      base.y + body - spineBob + lift + (fore ? 0.036 : 0.025) * fold,
      base.z + 0.22 * (paw.position.z - base.z) + (fore ? g.foreSway : g.hindSway) * 0.55
    )
    const flexion = clamp(
      (fore ? 0.15 : 0.39) + stride * 0.78 + rising * (fore ? -0.78 - run * 0.13 : 0.43),
      -0.94,
      1.2
    )
    const metacarpal = flexion + ((fore ? 1.48 : 1.49) - flexion) * fold
    hock.position.copy(paw.position)
    hock.position.x -= l2 * sin(metacarpal)
    hock.position.y += l2 * cos(metacarpal)
    // Analytic two-link solve from the sliding shoulder/hip to the hock.
    // When a planted paw is just out of reach, yield at the shoulder first.
    line.subVectors(hock.position, upper.position)
    const length = line.length(),
      reach = l0 + l1 - 0.002
    if (length > reach) upper.position.addScaledVector(line, (length - reach) / length)
    line.subVectors(hock.position, upper.position)
    const d = max(line.length(), abs(l0 - l1) + 0.001)
    line.normalize()
    const along = (l0 * l0 - l1 * l1 + d * d) / (2 * d),
      bend = Math.sqrt(max(0, l0 * l0 - along * along))
    pole.set(fore ? -1 : 1, 0, (0.16 + 0.23 * fold) * side)
    pole.addScaledVector(line, -pole.dot(line)).normalize()
    knee.position.copy(upper.position).addScaledVector(line, along).addScaledVector(pole, bend)
    for (let i = 0; i < 3; i++) {
      goal.subVectors(joints[i + 1].position, joints[i].position).normalize()
      joints[i].quaternion.setFromUnitVectors(axes[i], goal)
    }
  }
  return { plan, solve, fore, contact }
}

export function gait(bones) {
  const legs = [true, false].flatMap((f) => [-1, 1].map((s) => makeLeg(bones, f, s)))
  const contacts = legs.map((l) => l.contact)
  const [fl, fr, hl, hr] = contacts
  let prevX, prevZ, prevYaw, prevTime
  const g = {
    phase: 0,
    run: 0,
    trot: 0,
    motion: 0,
    prowl: 0,
    pace: 0,
    rate: 1,
    spineBob: 0,
    foreSway: 0,
    hindSway: 0,
  }
  return {
    contacts,
    advance(a, dt) {
      const { x = 0, z = 0, yaw = 0, speed, turn, time } = a
      const jump =
        prevX === undefined || time < prevTime || time - prevTime > 0.24 || hypot(x - prevX, z - prevZ) > 0.94
      const delta = jump ? 0 : hypot(x - prevX, z - prevZ, 0.55 * angle(yaw - prevYaw))
      prevX = x
      prevZ = z
      prevYaw = yaw
      prevTime = time
      const pace = min(8.5, dt > 0 && !jump ? delta / dt : hypot(speed, turn * 0.55))
      g.jump = jump
      g.pace = pace
      const blend = (prev, target, k) => (jump ? target : damp(prev, target, k, dt))
      g.motion = blend(g.motion, smooth(pace / 0.45), 14)
      g.trot = blend(g.trot, smooth((pace - 1.35) / 0.95), 10)
      g.run = blend(g.run, smooth((pace - 2.75) / 1.34), 9)
      const stalking = a.meal?.live && a.meal.stalk && !a.eat && !a.rest
      g.prowl = blend(g.prowl, stalking ? 1 - smooth((pace - 1.25) / 0.7) : 0, 6.6)
      g.stance = 0.644 + 0.071 * (1 - smooth(pace / 1.08)) + g.prowl * 0.052 - g.trot * 0.158 - g.run * 0.179
      // Shorten the inside step through a turn. Vary cadence around the
      // measured travel speed, leaving world-space support points fixed.
      const slow = 1 - g.trot
      g.rhythm = slow * (0.59 * sin(time * 1.53) + 0.41 * sin(time * 2.27 + 0.6))
      const stride = min(0.63 + 0.56 * pace, 1.27 + 0.4 * g.trot + 1.02 * g.run) * (1 - 0.086 * g.prowl)
      const pivot = smooth(abs(turn) / 1.34)
      g.rate = clamp(
        (pace / stride) * (a.footing?.cadence ?? 1) * (1 + 0.062 * g.rhythm + 0.14 * pivot * slow),
        0.51,
        3.31
      )
      g.phase = jump ? ((a.distance || 0) / stride) % 1 : (g.phase + g.rate * dt * smooth(pace / 0.072)) % 1
      const settling = !jump && pace < 0.035 && !a.meal && !a.rest && contacts.every((c) => c.planted)
      const farthest = settling ? contacts.reduce((a, b) => (a.extended > b.extended ? a : b)) : null
      for (const leg of legs) {
        g.settle = farthest === leg.contact
        leg.plan(a, dt, g)
      }
      g.frontLoad = 0.5 * (fl.weight + fr.weight)
      g.rearLoad = 0.5 * (hl.weight + hr.weight)
      g.foreSway = blend(g.foreSway, 0.053 * (fr.weight - fl.weight) * g.motion, 10)
      g.hindSway = blend(g.hindSway, 0.042 * (hr.weight - hl.weight) * g.motion, 9)
      g.frontTwist = blend(g.frontTwist, 0.134 * (fr.reach - fl.reach) * g.motion, 13)
      g.rearTwist = blend(g.rearTwist, 0.11 * (hr.reach - hl.reach) * g.motion, 13)
      return g
    },
    solve(a, dt, front, back) {
      for (const leg of legs) leg.solve(g, leg.fore ? front : back)
    },
  }
}
