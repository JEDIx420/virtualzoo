import { Vector3, Quaternion, Matrix4, Euler } from 'three'
import { smooth, ground, clamp, damp } from './simulation.js'

const { sin, cos, PI, abs, max, hypot, sqrt } = Math
const size = 5.6 / 4.5
const v = () => new Vector3()
const q = () => new Quaternion()
const bind = new Matrix4().makeScale(size, size, size).setPosition(-0.46, -0.012, 0)
const pose = new Matrix4(),
  body = new Matrix4(),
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
  return (goal, frame, lift, step, weight) => {
    axis.copy(goal).applyMatrix4(inv.copy(frame).invert()).sub(hip.position)
    const length = clamp(axis.length(), abs(L - M) + 0.001, L + M - 0.001)
    axis.normalize()
    const along = (L * L - M * M + length * length) / (2 * length)
    pole.set(front ? -1 : 1, 0.04, side * 0.19)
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
    paw.multiply(rotate.setFromEuler(euler.set(0, side * 0.075 * lift, -0.26 * sin(step * 2 * PI) * lift)))
    ankle.quaternion.slerp(paw, weight)
  }
}

export function crocodileSteps(bones) {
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
        pin: v(),
        start: v(),
        target: v(),
        aim: v(),
        air: false,
      })
    }
  let last = -1,
    cycle = 0,
    load = 0
  const xyz = v()
  return (dt, a, fold) => {
    const { x, z, y, yaw, speed, turn, time } = a
    if (!a.h) return
    const c = cos(yaw),
      s = sin(yaw)
    const pace = hypot(speed, turn * 0.95)
    const reset = last < 0 || time < last || time - last > 0.45
    last = time
    const stride = 0.585 + 0.27 * smooth((pace - 0.33) / 1.52)
    const duty = 0.68 - 0.19 * smooth((pace - 0.74) / 1.2)
    const hz = pace / stride
    cycle += dt * max(hz, load > 0.03 ? 0.87 : 0)
    load = damp(load, smooth(pace / 0.36), pace > 0.16 ? 15 : 8, dt)
    bones.Body.updateMatrix()
    bones.Chest.updateMatrix()
    body.multiplyMatrices(bind, bones.Body.matrix)
    chest.multiplyMatrices(body, bones.Chest.matrix)
    for (const l of limbs) {
      const { pin, front, side, hip, knee, ankle, target, start, aim } = l
      const phase = (cycle + l.phase) % 1
      const swing = clamp((phase - duty) / (1 - duty))
      const lift = sin(PI * swing) ** 2 * load
      const reach = front ? 1.127 : -0.186
      const spread = (front ? 0.67 : 0.744) * side
      const sole = 0.065
      const wx = x + c * reach - s * spread,
        wz = z + s * reach + c * spread
      const height = (px, pz) => ground(a.h, px, pz) + sole
      if (reset || fold > 0.78 || hypot(pin.x - wx, pin.z - wz) > 0.62) {
        pin.set(wx, height(wx, wz), wz)
        start.copy(pin)
        target.copy(pin)
        l.air = false
      }
      if (swing > 0 && load > 0.025) {
        if (!l.air) start.copy(pin)
        // Predict the next footprint half a stance ahead. Rotate the footprint
        // around the pelvis so the two sides take different strides in turns.
        const lead = Math.min(0.45, (1 - phase + duty * 0.48) / max(hz, 0.6))
        const rot = yaw + turn * lead
        const px = x + c * lead * speed + cos(rot) * reach - sin(rot) * spread
        const pz = z + s * lead * speed + sin(rot) * reach + cos(rot) * spread
        target.set(px, height(px, pz), pz)
        pin.lerpVectors(start, target, smooth(swing))
        l.air = true
      } else {
        if (l.air) pin.copy(target)
        l.air = false
        if (pace < 0.04) pin.lerp(aim.set(wx, height(wx, wz), wz), 1 - Math.exp(-dt * 5))
      }
      const dx = pin.x - x,
        dz = pin.z - z
      xyz.set(
        dx * c + dz * s,
        pin.y - y + lift * (front ? 0.116 : 0.14),
        dz * c - dx * s + side * 0.05 * lift
      )
      // Retract feet progressively when weight transfers from land to water.
      hip.rotation.set(-0.17 * side, -side * (front ? 0.86 : 0.97), 0, 'YXZ')
      knee.rotation.set(-0.21 * side, -side * (front ? 0.69 : 0.29), front ? 0.18 : -0.18)
      ankle.rotation.set(0, -side * 0.23, 0)
      l.solve(xyz, front ? chest : body, lift, swing, 1 - smooth(fold))
      ankle.userData.planted = !l.air && fold < 0.08
      ankle.userData.contact = pin
      const footprint = ankle.userData.stance
      footprint.x = pin.x
      footprint.z = pin.z
      footprint.load = (1 - lift) * (1 - fold)
    }
  }
}
