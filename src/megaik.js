// Work in the animal's frame. The renderer applies its world translation and
// yaw after posing the skeleton, so the previous frame's root transform must
// never be included in the leg solve.
import * as T from 'three'
import { clamp, smooth, ground, damp } from './simulation.js'
const { sin, cos, hypot, max, min, abs } = Math
const vec = () => new T.Vector3(),
  rot = () => new T.Quaternion()
const Y = new T.Vector3(0, 1, 0),
  rotIdentity = rot()
const tmp = vec(),
  delta = rot(),
  normal = vec(),
  aim = vec(),
  pole = vec(),
  kneeTarget = vec()
const parentWorld = new T.Matrix4(),
  matrix = new T.Matrix4()
const parentRotation = rot(),
  hipRotation = rot(),
  shinRotation = rot(),
  ankleRotation = rot()
const hip = vec(),
  knee = vec(),
  foot = vec(),
  goal = vec(),
  pad = vec(),
  marker = vec()
const hipAxis = vec(),
  shinAxis = vec(),
  tangent = vec()

function height(a, x, z) {
  if (!a.h) return 0
  return ground(a.h, x, z) - a.y
}

function level(a, x, z) {
  const c = cos(a.yaw || 0),
    s = sin(a.yaw || 0)
  const y = height(a, a.x + x * c - z * s, a.z + x * s + z * c)
  return a.h?.wet ? max(y, -0.98 - (a.drift || 0) - a.y) : y
}

// Fit a support plane through the four contact areas. Pivots are relative to
// the animal's center. The hippo is buoyant once its belly clears the bed.
export function makeSupport(fore, hind, width) {
  const plane = { pitch: 0, roll: 0, y: 0 }
  return (a, dt, reset) => {
    const fl = level(a, fore, width),
      fr = level(a, fore, -width)
    const hl = level(a, hind, width),
      hr = level(a, hind, -width)
    const rise = ((fl + fr - hl - hr) * 0.5) / (fore - hind)
    const bank = ((fr + hr - fl - hl) * 0.25) / width
    const y = (fl + fr + hl + hr) * 0.25 - (rise * (fore + hind)) / 2
    const k = reset ? 1 : 1 - Math.exp(-12 * dt)
    plane.pitch += k * (clamp(Math.atan(rise), -0.35, 0.35) - plane.pitch)
    plane.roll += k * (clamp(Math.atan(bank), -0.16, 0.16) - plane.roll)
    plane.y += k * (clamp(y, -0.13, 0.28) - plane.y)
    return plane
  }
}

// Analytic two-link solution in 3D. The bend pole points backwards at the
// elbow and forwards at the knee. Preserve authored twist and ankle roll by
// rotating each animated link onto the solved position, then reparenting.
function solve(upper, lower, ankle, fore) {
  const a = lower.position.length(),
    b = ankle.position.length()
  aim.subVectors(goal, hip)
  const distance = aim.length()
  aim.normalize()
  // Allow a small amount of compression in the shoulder girdle on slopes.
  // This avoids snapping the knee through the singular fully straight pose.
  const reach = a + b - 0.0015
  if (distance > reach) {
    const extension = min(distance - reach, (a + b) * 0.033)
    hip.addScaledVector(aim, extension)
    upper.position.addScaledVector(
      tmp.copy(aim).applyQuaternion(delta.copy(parentRotation).invert()),
      extension
    )
  }
  const d = clamp(tmp.subVectors(goal, hip).length(), abs(a - b) + 0.001, reach)
  const along = (a * a - b * b + d * d) / (2 * d)
  const bend = Math.sqrt(max(0, a * a - along * along))
  pole.set(fore ? -1 : 1, 0, 0)
  pole.addScaledVector(aim, -pole.dot(aim)).normalize()
  kneeTarget.copy(hip).addScaledVector(aim, along).addScaledVector(pole, bend)
  tmp.subVectors(kneeTarget, hip).normalize()
  hipRotation.premultiply(delta.setFromUnitVectors(hipAxis, tmp))
  tmp
    .copy(aim)
    .multiplyScalar(d - along)
    .addScaledVector(pole, -bend)
    .normalize()
  shinRotation.premultiply(delta.setFromUnitVectors(shinAxis, tmp))
  upper.quaternion.copy(parentRotation).invert().multiply(hipRotation)
  lower.quaternion.copy(hipRotation).invert().multiply(shinRotation)
  ankle.quaternion.copy(shinRotation).invert().multiply(ankleRotation)
}

// Each foot independently captures an absolute terrain point at touchdown
// and releases it on toe-off. Ground clearance comes from the authored
// elephant stride or the hippo's gait generator, depending on the rig.
export function makeLeg(model, ankle, fore, sole) {
  const lower = ankle.parent,
    upper = lower.parent
  const contact = (ankle.userData.stance = { x: 0, z: 0, load: 0 })
  const chain = []
  for (let n = upper.parent; n && n !== model.parent; n = n.parent) chain.unshift(n)
  const anchor = vec(),
    rest = upper.position.clone()
  const neutral = ankle.getWorldQuaternion(rot())
  const side = Math.sign(ankle.getWorldPosition(vec()).z)
  let planted = false,
    flex = 0
  return function plant(a, dt, reset, step) {
    const c = cos(a.yaw || 0),
      s = sin(a.yaw || 0)
    const ax = a.x || 0,
      az = a.z || 0
    const aquatic = step?.weight != null
    upper.position.copy(rest)
    parentWorld.identity()
    for (const n of chain) {
      n.updateMatrix()
      parentWorld.multiply(n.matrix)
    }
    parentRotation.setFromRotationMatrix(parentWorld)
    upper.updateMatrix()
    lower.updateMatrix()
    ankle.updateMatrix()
    matrix.multiplyMatrices(parentWorld, upper.matrix)
    hip.setFromMatrixPosition(matrix)
    hipRotation.multiplyQuaternions(parentRotation, upper.quaternion)
    matrix.multiply(lower.matrix)
    knee.setFromMatrixPosition(matrix)
    shinRotation.multiplyQuaternions(hipRotation, lower.quaternion)
    matrix.multiply(ankle.matrix)
    foot.setFromMatrixPosition(matrix)
    ankleRotation.multiplyQuaternions(shinRotation, ankle.quaternion)
    hipAxis.subVectors(knee, hip).normalize()
    shinAxis.subVectors(foot, knee).normalize()
    // The elephant's ankle marker follows the authored foot. The hippo's
    // ankle has no embedded animation, so it follows the generated swing.
    if (aquatic && step) {
      pad.set(step.x, step.lift, step.z)
      ankleRotation.setFromAxisAngle(tangent.set(0, 0, 1), step.roll)
    } else {
      pad.copy(sole).applyQuaternion(ankleRotation).add(foot)
      pad.y -= model.position.y + model.rotation.z * pad.x - model.rotation.x * pad.z
      if (step?.pivot) {
        pad.x += (step.x - pad.x) * step.pivot
        pad.z += (step.z - pad.z) * step.pivot
        pad.y += (step.lift - pad.y) * step.pivot
        ankleRotation.slerp(neutral, step.pivot)
      }
    }
    const wx = ax + pad.x * c - pad.z * s,
      wz = az + pad.x * s + pad.z * c
    const bed = height(a, wx, wz)
    const water = aquatic ? smooth((-bed - 0.035) / 0.27) : 0
    const weight = (aquatic ? step.weight : 1 - smooth((pad.y - 0.034) / 0.064)) * (1 - water)
    if (reset || weight < 0.01 || (wx - anchor.x) ** 2 + (wz - anchor.z) ** 2 > 0.56) {
      planted = false
    }
    if (!planted && weight > 0.82) {
      anchor.set(wx, 0, wz)
      planted = true
    }
    if (planted) {
      // Extreme pivot turns exceed the natural reach. Let the pad swivel
      // around its load point until the next lift resets the contact.
      const reach = (aquatic ? 0.18 : 0.29) * (1 - 0.78 * smooth(abs(a.turn) / 0.88))
      const f = clamp((hypot(wx - anchor.x, wz - anchor.z) - reach) / reach)
      anchor.x += (wx - anchor.x) * f
      anchor.z += (wz - anchor.z) * f
    }
    const lock = planted ? weight : 0
    let px = wx + (anchor.x - wx) * lock,
      pz = wz + (anchor.z - wz) * lock
    const dx = px - ax,
      dz = pz - az
    pad.x = dx * c + dz * s
    // A pivot can bring left and right feet together. Release the medial
    // component at the pad-width limit instead of crossing the stance.
    pad.z = side * max(aquatic ? 0.207 : 0.241, side * (dz * c - dx * s))
    px = ax + pad.x * c - pad.z * s
    pz = az + pad.x * s + pad.z * c
    const strideHeight = aquatic ? step.lift : max(0, pad.y) * smooth((pad.y - 0.01) / 0.026)
    contact.x = px
    contact.z = pz
    contact.load = weight
    const support = height(a, px, pz)
    const afloat = step?.float || 0
    flex = damp(flex, water, 12, dt)
    if (reset) flex = water
    pad.y = support * (1 - water) + water * afloat + strideHeight
    // Estimate the terrain normal across the pad width. Ignore large
    // discontinuities at a bank, where the foot is in suspension.
    const rise = height(a, px + 0.17, pz) - height(a, px - 0.17, pz)
    const tilt = height(a, px, pz + 0.17) - height(a, px, pz - 0.17)
    normal.set(-rise * c - tilt * s, 0.34, rise * s - tilt * c).normalize()
    if (!aquatic) ankleRotation.slerp(neutral, weight)
    delta.setFromUnitVectors(Y, normal)
    ankleRotation.premultiply(delta.slerp(rotIdentity, 1 - weight * 0.78))
    if (aquatic) ankleRotation.premultiply(delta.setFromAxisAngle(tangent.set(0, 0, 1), -0.36 * flex))
    marker.copy(sole).applyQuaternion(ankleRotation)
    goal.copy(pad).sub(marker)
    solve(upper, lower, ankle, fore)
  }
}
