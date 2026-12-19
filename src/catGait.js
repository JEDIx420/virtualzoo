import { Vector3 } from 'three'
import { angle, bounds, clamp, damp, ground, smooth } from './simulation.js'

const { abs, sin, cos, max, min, PI, hypot } = Math
const circle = 2 * PI

// The GLBs store the shoulder, elbow/stifle, carpus/hock and paw as siblings.
// Solve in the animal's frame so each segment keeps its own bind length.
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
  const centerZ = pad.z * (fore ? 1.15 : 0.8)
  let px,
    pz,
    pyaw,
    liftX,
    liftZ,
    liftYaw,
    offset,
    air = 0,
    lifting = false
  let prevX,
    prevZ,
    prevTime,
    stanceT = 0,
    lastPhase,
    goalX,
    goalZ,
    goalYaw
  function update(a, dt, g, body) {
    const { x = 0, z = 0, y = 0, yaw = 0, time = 0, h, speed, turn } = a
    const { phase, run, pace, motion, rate, spineBob } = g
    const c = cos(yaw),
      s = sin(yaw)
    const floor = (x, z) => (h ? ground(h, x, z) : y)
    const reset =
      px === undefined || time < prevTime || time - prevTime > 0.24 || hypot(x - prevX, z - prevZ) > 0.94
    prevX = x
    prevZ = z
    prevTime = time
    // Four beats at walking pace. As the cat bounds, the hind paws gather
    // before pushing off together, then the forepaws catch its weight.
    const walkPhase = (side < 0 ? 0.5 : 0) + (fore ? 0 : 0.21)
    const boundPhase = (fore ? -0.26 : 0.21) + (side < 0 ? 0.13 : 0)
    const target = walkPhase + (boundPhase - walkPhase) * run
    offset = reset ? target : damp(offset, target, 3.7, dt)
    const phaseNow = (phase + offset + 2) % 1
    const stance = 0.63 - 0.315 * run
    const swingSeconds = (1 - stance) / rate
    const homeX = pad.x + (centerX - pad.x) * motion
    const homeZ = pad.z + (centerZ - pad.z) * motion
    if (reset) {
      px = x + c * pad.x - s * pad.z
      pz = z + s * pad.x + c * pad.z
      pyaw = yaw
      lastPhase = phaseNow
      lifting = false
      air = 0
      stanceT = 0
    }
    const outside = hypot(px - (x + c * homeX - s * homeZ), pz - (z + s * homeX + c * homeZ))
    const crossed = lastPhase < stance && phaseNow >= stance
    // Standstill to first stride, or prolonged pivoting at low speed.
    const overdue = stanceT > 0.13 && (outside > 0.425 || abs(angle(yaw - pyaw)) > 0.72)
    if (
      !lifting &&
      motion > 0.08 &&
      pace > 0.04 &&
      (crossed || overdue || (phaseNow > stance && stanceT > 0.08 && outside > 0.12))
    ) {
      liftX = px
      liftZ = pz
      liftYaw = pyaw
      air = 0
      lifting = true
      goalX = undefined
    }
    lastPhase = phaseNow
    if (lifting) {
      // Predict the middle of the next support interval on a circular path.
      // Blending two fixed endpoints in the world prevents treadmill motion.
      air = min(1, air + dt / max(0.11, swingSeconds * (pace < 0.1 ? 0.58 : 1)))
      const ahead = (1 - air) * swingSeconds + stance / (2 * rate)
      const theta = turn * ahead
      const arc = speed * ahead * (abs(theta) < 0.001 ? 1 : sin(theta * 0.5) / (theta * 0.5))
      const heading = yaw + theta

      // Clamp the predicted body path at the enclosure edge. At abrupt
      // stops a planted paw stays put and the airborne paw finishes its arc.
      const b = h ? bounds(h) : { width: Infinity, front: Infinity, back: -Infinity }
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
      const correction = 1 - Math.exp(-dt * 34 * (1 - smooth((air - 0.76) / 0.24)))
      goalX += (xt - goalX) * correction
      goalZ += (zt - goalZ) * correction
      goalYaw += angle(heading - goalYaw) * correction
      const t = smooth(air),
        width = side * (0.031 + 0.029 * run) * sin(PI * air) ** 2
      px = liftX + (goalX - liftX) * t - s * width
      pz = liftZ + (goalZ - liftZ) * t + c * width
      pyaw = liftYaw + angle(goalYaw - liftYaw) * t
      lifting = air < 1
      stanceT = 0
    } else stanceT += dt

    const swing = lifting ? sin(PI * air) ** 2 : 0
    const elevation = (0.109 + 0.142 * run) * swing * (0.44 + 0.56 * motion)
    const toe = lifting ? -0.54 * sin(circle * air) * sin(PI * air) : 0
    // A resting cat reaches with each forepaw and tucks the hind toes
    // beneath the belly. Move the contact itself, before the two-link IK.
    const fold = smooth(((a.rest || 0) - (fore ? 0.11 : 0.04) - side * 0.038) / 0.84)
    const adjust = sin(PI * fold) ** 2
    const goalForward = fore ? 0.936 - side * 0.031 : -0.224 + side * 0.026
    const width = side * (fore ? 0.143 : 0.197)
    const rx = px + (x + c * goalForward - s * width - px) * fold
    const rz = pz + (z + s * goalForward + c * width - pz) * fold
    const cx = cos(pyaw),
      sz = sin(pyaw)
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
      pad.y + height - y + elevation + 0.043 * adjust - spineBob,
      -s * (rx - x) + c * (rz - z)
    )
    paw.rotation.set(bank * (1 - swing), angle(yaw - pyaw), pitch * (1 - swing) + toe, 'YZX')
    contact.planted = !lifting && adjust < 0.01
    contact.x = rx
    contact.z = rz
    contact.y = height
    contact.load = (1 - swing) * (1 - adjust)
    const stride = paw.position.x - base.x
    // The feline scapula slides along the rib cage. The hock remains raised
    // as the toes leave the ground and folds backward under the pelvis.
    upper.position.set(
      base.x + clamp(stride * (fore ? 0.34 : 0.22), -0.19, 0.19) + (fore ? 0.093 : 0) * fold,
      base.y + body - spineBob + 0.029 * swing + (fore ? 0.036 : 0.025) * fold,
      base.z + 0.15 * (paw.position.z - base.z)
    )
    const flexion = clamp((fore ? 0.15 : 0.39) + stride * 0.75 + swing * (fore ? -0.68 : 0.43), -0.88, 1.2)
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
  return { update, fore, contact }
}

export function gait(bones) {
  const legs = [true, false].flatMap((f) => [-1, 1].map((s) => makeLeg(bones, f, s)))
  let prevX, prevZ, prevYaw, prevTime
  const g = { phase: 0, run: 0, motion: 0, pace: 0, rate: 1, spineBob: 0 }
  return {
    contacts: legs.map((leg) => leg.contact),
    advance(a, dt) {
      const { x = 0, z = 0, yaw = 0, speed, turn, time } = a
      const jump =
        prevX === undefined || time < prevTime || time - prevTime > 0.24 || hypot(x - prevX, z - prevZ) > 0.94
      const delta = jump ? 0 : hypot(x - prevX, z - prevZ, 0.55 * angle(yaw - prevYaw))
      prevX = x
      prevZ = z
      prevYaw = yaw
      prevTime = time
      const pace = dt > 0 && !jump ? delta / dt : hypot(speed, turn * 0.55)
      g.pace = pace
      if (jump) {
        g.motion = smooth(pace / 0.42)
        g.run = smooth((pace - 1.5) / 2.36)
      }
      g.run = damp(g.run, smooth((pace - 1.5) / 2.36), 6.8, dt)
      g.motion = damp(g.motion, smooth(pace / 0.42), 12, dt)
      const stride = min(1.17 + 1.21 * g.run, 0.74 + pace * 0.43)
      g.rate = max(0.89, pace / stride)
      // After an unobserved interval rebuild the gait from real travel.
      const distance = min(stride, max(0.04, pace / 0.89))
      g.phase = jump ? ((a.distance || 0) / stride) % 1 : (g.phase + delta / distance) % 1
      return g
    },
    solve(a, dt, front, back) {
      for (const leg of legs) leg.update(a, dt, g, leg.fore ? front : back)
    },
  }
}
