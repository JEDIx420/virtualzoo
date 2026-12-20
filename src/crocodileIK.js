import { Vector3, Quaternion, Matrix4, Euler } from 'three'
import { smooth, ground, clamp, damp } from './simulation.js'

const { sin, cos, PI, abs, max, min, hypot, sqrt } = Math
const size = 5.6 / 4.5
const v = () => new Vector3()
const q = () => new Quaternion()
const bind = new Matrix4().makeScale(size, size, size).setPosition(-0.46, -0.012, 0)
const body = new Matrix4(),
  chest = new Matrix4()

// All solves take place in the shoulder/hip parent's space. Fold onto the
// original elbow plane and preserve segment lengths even at full extension.
function chain(hip, knee, ankle, front, side) {
  const upper = knee.position.clone(),
    lower = ankle.position.clone()
  const L = upper.length(),
    M = lower.length()
  upper.normalize()
  lower.normalize()
  const axis = v(),
    joint = v(),
    pole = v(),
    shin = v()
  const back = q(),
    paw = q(),
    rotate = q(),
    euler = new Euler()
  const inv = new Matrix4()
  return (goal, frame, lift, step, weight, run) => {
    axis.copy(goal).applyMatrix4(inv.copy(frame).invert()).sub(hip.position)
    const length = clamp(axis.length(), abs(L - M) + 0.001, L + M - 0.001)
    axis.normalize()
    const along = (L * L - M * M + length * length) / (2 * length)
    pole.set(front ? -1 : 1, front ? 0.04 : 0.1 + run * 0.22, side * (0.19 + 0.25 * run))
    pole.addScaledVector(axis, -axis.dot(pole)).normalize()
    joint
      .copy(axis)
      .multiplyScalar(along)
      .addScaledVector(pole, sqrt(max(0, L * L - along * along)))
    shin.copy(axis).multiplyScalar(length).sub(joint).normalize()
    rotate.setFromUnitVectors(upper, joint.normalize())
    shin.applyQuaternion(back.copy(rotate).invert())
    hip.quaternion.slerp(rotate, weight)
    knee.quaternion.slerp(rotate.setFromUnitVectors(lower, shin), weight)
    frame.decompose(axis, paw, joint)
    paw.multiply(hip.quaternion).multiply(knee.quaternion).invert()
    paw.multiply(
      rotate.setFromEuler(euler.set(0, side * 0.075 * lift, -(0.26 + run * 0.32) * sin(step * TAU) * lift))
    )
    ankle.quaternion.slerp(paw, weight)
  }
}

// A bound starts at rear touchdown. The body gathers, the hind legs
// extend, all four feet leave the bank, then the forelegs catch the load.
// See Webb & Gans (1982), https://journals.australian.museum/webb-and-gans-1982-rec-aust-mus-3414-607618/
// and Hutchinson et al. (2019), https://doi.org/10.1038/s41598-019-55768-6.
// Timing is scaled for these adult rigs and their available running space.
const takeoff = 0.274,
  landing = 0.656
const TAU = PI * 2
function boundHeight(phase, hz, scale) {
  const flight = landing - takeoff
  // A parabolic free flight between two smooth contact arcs. Match the
  // vertical velocity at both ends so neither footfall jerks the shoulders.
  const peak = clamp((9.81 / (8 * scale)) * (flight / max(1.4, hz)) ** 2, 0.02, 0.087)
  const ext = 0.095
  const u = (phase - takeoff) / flight
  if (u >= 0 && u <= 1) return ext + 4 * peak * u * (1 - u)
  const push = 0.224
  const v = clamp(1 - (phase < takeoff ? takeoff - phase : phase - landing) / push)
  return ext * v * v * (3 - 2 * v) + ((4 * peak * push) / flight) * v * v * (v - 1)
}

// One gait clock drives the spine AND the toe contacts. Blend from a
// walking diagonal sequence into nearly paired footfalls on short, fast
// runs. Alligators keep a diagonal trot. Gharials propel a low belly slide.
function gaitClock(variant, root) {
  const bounding = !variant || variant === 'mugger'
  const state = { cycle: 0, hz: 0, run: 0, bound: 0, heave: 0, pitch: 0, flex: 0, load: 0 }
  let last = -1
  return (dt, a, fold, strike) => {
    const { time, speed, turn } = a
    // The group applies a second size factor after creating its female.
    const scale = root.scale.x * (root.parent?.scale.x || 1)
    const pace = hypot(speed, turn * 0.95)
    const elapsed = max(dt, time - last)
    const reset = last < 0 || time < last || time - last > 0.45
    last = time
    // Use world speed for gait changes and rig speed for stride length.
    const drive = variant === 'gharial' ? 0 : smooth((speed * scale - 1.42) / 1.34)
    const agile = 1 - 0.73 * smooth((abs(turn) - 0.58) / 1.04)
    const desired = drive * agile * (1 - smooth(fold * 3.5)) * (1 - 0.9 * smooth(strike))
    // Limit how quickly the two sides converge so a change in pace
    // cannot send a foot backwards through its swing.
    const change = min(3.2, max(1.1, state.hz * 1.75)) * dt
    state.run = reset ? desired : state.run + clamp(desired - state.run, -change, change)
    state.bound = bounding ? state.run : 0
    const { run, bound } = state
    const walkLength = 0.585 + 0.27 * smooth((pace - 0.33) / 1.52)
    const dashLength = 1.32 + 0.27 * smooth((pace - 1.66) / 3.2)
    const leapLength = 1.84 + 0.44 * smooth((pace - 2.24) / 2.43)
    const stride = walkLength + (dashLength - walkLength) * run + (leapLength - dashLength) * bound
    const hz = (pace / stride) * (1 + ((a.footing?.cadence ?? 1) - 1) * (1 - run))
    const load = smooth(pace / 0.36)
    state.load = reset ? load : damp(state.load, load, pace > 0.16 ? 15 : 8, dt)
    state.hz = max(hz, state.load > 0.03 || state.run > 0.01 ? 0.94 : 0)
    if (reset) state.cycle = time * state.hz
    else state.cycle += elapsed * state.hz
    state.reset = reset
    const phase = (state.cycle + 0.35) % 1
    const wave = sin(TAU * phase)
    const arc = sin(TAU * (phase - 0.135))
    const trot = run - bound
    const push = boundHeight(phase, hz, scale)
    const impact = smooth((-wave - 0.1) / 0.8)
    state.heave =
      bound * (0.047 + push - 0.027 * wave + 0.016 * impact) +
      trot * (0.106 + 0.032 * cos(2 * TAU * state.cycle))
    state.pitch = bound * (0.114 * wave + 0.057 * impact) + 0.021 * trot * cos(2 * TAU * state.cycle - 0.4)
    state.flex = bound * (0.086 * arc + 0.028 * impact) - 0.029 * trot * sin(2 * TAU * state.cycle)
    return state
  }
}

export function crocodileSteps(bones, variant, root) {
  const advance = gaitClock(variant, root)
  const limbs = []
  for (const side of [-1, 1])
    for (const front of [false, true]) {
      const n = (front ? 'Fore' : 'Hind') + (side > 0 ? 'R' : 'L')
      const hip = bones[n],
        knee = bones[n + 'B'],
        ankle = bones[n + 'C']
      ankle.userData.stance = { x: 0, z: 0, load: 0 }
      limbs.push({
        front,
        side,
        hip,
        knee,
        ankle,
        solve: chain(hip, knee, ankle, front, side),
        phase: (side > 0 ? 0.5 : 0) + (front ? 0.56 : 0),
        paired: 0.35 + (front ? 1 - landing : 0) + side * 0.012,
        pin: v(),
        start: v(),
        target: v(),
        air: false,
        settle: 0,
      })
    }
  const xyz = v()
  function place(dt, a, fold, gait) {
    if (!a.h) return
    const { x, z, y, yaw, speed, turn } = a
    const c = cos(yaw),
      s = sin(yaw)
    const pace = hypot(speed, turn * 0.95)
    const { cycle, run, bound, reset, hz, load } = gait
    const walking = 0.68 - 0.19 * smooth((pace - 0.74) / 1.2)
    bones.Body.updateMatrix()
    bones.Chest.updateMatrix()
    body.multiplyMatrices(bind, bones.Body.matrix)
    chest.multiplyMatrices(body, bones.Chest.matrix)
    for (const l of limbs) {
      const { pin, front, side, hip, knee, ankle, target, start } = l
      // The inside foot lands slightly sooner on a bend.
      const offset = l.phase + (l.paired - l.phase) * bound - (front ? 0.06 : 0) * (run - bound)
      const phase = (cycle + 1 + offset + 0.018 * run * side * turn) % 1
      const duty = walking + (0.455 - walking) * run + ((front ? 1 - landing : takeoff) - 0.455) * bound
      const reach = front ? 1.127 - 0.142 * run : -0.186 + 0.043 * run
      const track = front ? 0.67 - 0.153 * run : 0.744 - 0.183 * run
      const spread = (track + (a.footing?.width || 0) * (1 - run)) * side
      const wx = x + c * reach - s * spread,
        wz = z + s * reach + c * spread
      const sole = front ? 0.085 : 0.068
      const height = (px, pz) => ground(a.h, px, pz) + sole
      const offsetFromRest = hypot(pin.x - wx, pin.z - wz)
      if (reset || fold > 0.78 || offsetFromRest > 1.6) {
        pin.set(wx, height(wx, wz), wz)
        start.copy(pin)
        target.copy(pin)
        l.air = false
        l.settle = 0
      } else if (
        !l.settle &&
        !l.air &&
        offsetFromRest > 0.37 &&
        pace < 1.2 &&
        (pace < 0.12 || a.acceleration < -0.2) &&
        !fold &&
        phase < duty - 0.22
      ) {
        // A decelerating stride can leave a foot too far back for a
        // resting pose. Take a final short step instead of sliding it home.
        l.settle = 0.001
        start.copy(pin)
      }
      const swing = l.settle || clamp((phase - duty) / (1 - duty))
      const lift = sin(PI * swing) ** 2 * (l.settle ? 1 : load)
      if (l.settle) {
        pin.lerpVectors(start, target.set(wx, height(wx, wz), wz), smooth(l.settle))
        l.air = l.settle < 1
        l.settle = l.air ? min(1, l.settle + dt * 4.8) : 0
      } else if (swing > 0 && load > 0.025) {
        if (!l.air) start.copy(pin)
        // Trace the arc to the middle of the next stance. Integrate
        // translation at half the angle and orient the foot at contact.
        const lead = min(0.48, (1 - phase + duty * 0.48) / max(hz, 0.6))
        const rot = yaw + turn * lead
        const tangent = 0.5 * (yaw + rot)
        const px = x + cos(tangent) * lead * speed + cos(rot) * reach - sin(rot) * spread
        const pz = z + sin(tangent) * lead * speed + sin(rot) * reach + cos(rot) * spread
        target.set(px, height(px, pz), pz)
        pin.lerpVectors(start, target, smooth(swing))
        l.air = true
      } else {
        if (l.air) pin.y = height(pin.x, pin.z)
        l.air = false
      }
      const dx = pin.x - x,
        dz = pin.z - z
      const clearance = variant === 'gharial' ? 0.056 : (front ? 0.116 : 0.14) + 0.055 * run + 0.102 * bound
      xyz.set(
        dx * c + dz * s,
        pin.y - y + lift * clearance * (a.footing?.lift ?? 1),
        dz * c - dx * s + side * (0.05 + 0.11 * run) * lift
      )
      const j = a.leap
      if (j?.lift && fold < 1) {
        const u = j.phase
        const free = j.lift * (front ? smooth((1 - u) / 0.21) : smooth(u / 0.16))
        const sweep = front ? 0.15 * sin(PI * u) : -0.21 + 0.23 * smooth(u)
        xyz.x += (reach + sweep - xyz.x) * free
        xyz.y += (sole + 0.096 + 0.078 * sin(PI * u) - xyz.y) * free
        xyz.z += (spread - xyz.z) * free
      }
      // Retract feet progressively when weight transfers from land to water.
      hip.rotation.set(-0.17 * side, -side * (front ? 0.86 : 0.97), 0, 'YXZ')
      knee.rotation.set(-0.21 * side, -side * (front ? 0.69 : 0.29), front ? 0.18 : -0.18)
      ankle.rotation.set(0, -side * 0.23, 0)
      l.solve(xyz, front ? chest : body, lift, swing, 1 - smooth(fold), run)
      ankle.userData.planted = !l.air && fold < 0.08 && !j?.height
      ankle.userData.contact = pin
      const footprint = ankle.userData.stance
      footprint.x = pin.x
      footprint.z = pin.z
      const contact = smooth(phase / 0.047) * smooth((duty - phase) / 0.076)
      footprint.load = (1 - fold) * (1 - (j?.lift || 0)) * (l.settle ? 1 - lift : 1 + load * (contact - 1))
    }
  }
  return { advance, place }
}
