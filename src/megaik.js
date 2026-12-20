// Work in the animal's frame. The renderer applies its world translation and
// yaw after posing the skeleton, so the previous frame's root transform must
// never be included in the leg solve.
import * as T from 'three'
import { clamp, smooth, ground } from './simulation.js'
const { sin, cos, max, min, abs, PI } = Math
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
    const bankLimit = a.h?.wet ? 0.48 : 0.35
    plane.pitch += k * (clamp(Math.atan(rise), -bankLimit, bankLimit) - plane.pitch)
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
  // Ease into full extension before the knee reaches its singularity.
  // The shoulder girdle takes up the last centimetres of reach.
  const reach = a + b - 0.004
  const cushion = 0.047 * reach
  let d = max(distance, abs(a - b) + 0.001)
  if (d > reach - cushion) {
    d = reach - cushion * Math.exp((reach - cushion - d) / cushion)
    const extension = min(distance - d, (a + b) * 0.069)
    hip.addScaledVector(aim, extension)
    upper.position.addScaledVector(
      tmp.copy(aim).applyQuaternion(delta.copy(parentRotation).invert()),
      extension
    )
  }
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

// Hold a world-space print until toe-off. The next print is the point
// under this leg halfway through its next stance. Predicting a circular
// trajectory gives inside and outside feet different step lengths.
export function makeLeg(model, ankle, fore, sole, x, z, aquatic = false) {
  const lower = ankle.parent,
    upper = lower.parent
  // Short limbs have a smaller reachable step, even on dry ground.
  const compact = aquatic || lower.position.length() + ankle.position.length() < 1
  const contact = (ankle.userData.stance = { x: 0, z: 0, load: 0 })
  const chain = []
  for (let n = upper.parent; n && n !== model.parent; n = n.parent) chain.unshift(n)
  const anchor = vec(),
    rest = upper.position.clone()
  const neutral = ankle.getWorldQuaternion(rot())
  const side = Math.sign(z)
  let lastSwing = 0,
    wasMoving = false,
    swingEffort = 0,
    heading = 0
  return function plant(a, dt, reset, cycle, duty, frequency, effort, clearance, float = 0) {
    const yaw = a.yaw || 0
    const c = cos(yaw),
      s = sin(yaw)
    const ax = a.x || 0,
      az = a.z || 0
    const swing = clamp((cycle - duty) / (1 - duty))
    const arc = swing * swing * swing * (10 + swing * (6 * swing - 15))
    // Pick up the heel early, spend longer extending the toes into the
    // next print. A braking foot finishes its arc before taking the load.
    const recovery = swing + 0.047 * sin(PI * swing)
    const lift = sin(PI * recovery) ** 1.47
    swingEffort = swing > 0 && !reset ? max(swingEffort, effort) : effort
    const turning = clamp(abs(a.turn) / frequency)
    const width = z + side * (0.148 * turning + (a.footing?.width || 0))
    const pivot = clamp((a.turn * duty) / (2 * frequency), -0.35, 0.35)
    const stride = clamp((a.speed * duty) / (2 * frequency), compact ? -0.415 : -0.83, compact ? 0.415 : 0.83)
    const reach = pivot * x + (stride * pivot) / 2
    const dx = x * cos(pivot) - width * sin(pivot) + stride * (1 - (pivot * pivot) / 6)
    const dz = width * cos(pivot) + clamp(reach, -0.33, 0.33)
    const moving = effort > 0.018
    if (reset) {
      // A camera cut can land at any point in the stride.
      const offset = ((duty / 2 - cycle + arc) * 2) / duty
      const px = x + (dx - x) * offset
      const pz = width + (dz - width) * offset
      anchor.set(ax + px * c - pz * s, 0, az + px * s + pz * c)
      heading = yaw
    } else if (swing > 0 && (moving || wasMoving)) {
      // Interpolate only the remaining part of the swing. Retargeting in
      // flight now follows acceleration without dragging the loaded foot.
      const t = ((1 - swing) / frequency) * (1 - duty)
      const angle = a.turn * t,
        ca = cos(angle),
        sa = sin(angle)
      const px = dx * ca - dz * sa + a.speed * t * (1 - (angle * angle) / 6)
      const pz = dz * ca + dx * sa + (a.speed * t * angle) / 2
      const dxWorld = ax + px * c - pz * s - anchor.x
      const dzWorld = az + px * s + pz * c - anchor.z
      const limit = (compact ? 9.4 : 12.9) * dt
      const w = min(
        clamp((arc - lastSwing) / max(1e-7, 1 - lastSwing)),
        limit / max(1e-7, Math.hypot(dxWorld, dzWorld))
      )
      anchor.x += dxWorld * w
      anchor.z += dzWorld * w
      heading += Math.atan2(sin(yaw + angle + pivot - heading), cos(yaw + angle + pivot - heading)) * w
    }
    wasMoving = moving || (wasMoving && swing > 0)
    lastSwing = arc

    // Limit the exceptional reach needed after a sudden reversal or a
    // collision. Preserve the supporting side and never cross the midline.
    const rx = anchor.x - ax,
      rz = anchor.z - az
    const span = compact ? 0.47 : 0.94
    pad.x = x + clamp(rx * c + rz * s - x, -span, span)
    pad.z = side * clamp(side * (rz * c - rx * s), compact ? 0.192 : 0.223, 0.784)
    anchor.x = ax + pad.x * c - pad.z * s
    anchor.z = az + pad.x * s + pad.z * c
    const support = height(a, anchor.x, anchor.z)
    const water = aquatic ? smooth((-support - 0.049) / 0.135) * a.swim : 0
    let weight = (1 - smooth(lift * swingEffort * 3.1)) * (1 - water)
    const raise = lift * swingEffort * clearance * (a.footing?.lift ?? 1) * (1 - 0.53 * water)
    pad.y = support + (float - support) * water + raise - (compact ? 0.005 : 0.009)
    const j = a.leap
    let curl = 0
    if (j?.lift && compact) {
      if (j.kind === 'stamp') {
        // One front foot lifted deliberately. Keep the other three on
        // the existing stance solver throughout the weight transfer.
        if (fore && side > 0) {
          const up = j.lift * smooth((1 - j.phase) / 0.32)
          pad.y += 0.186 * up
          pad.x += 0.138 * up
          weight *= 1 - up
          curl = -0.163 * up
        }
      } else {
        const u = j.phase,
          reach = smooth((u - 0.08) / 0.54)
        const free = j.lift * (fore ? smooth((1 - u) / 0.2) : smooth(u / 0.18))
        const stretch = fore ? -0.071 + 0.401 * reach : -0.298 + 0.43 * smooth((u - 0.36) / 0.55)
        pad.x += (x + stretch * (aquatic ? 0.78 : 1) - pad.x) * free
        pad.z += (z - pad.z) * free
        pad.y += (0.124 + 0.116 * sin(PI * u) - pad.y) * free
        curl = (fore ? -0.53 + 0.57 * reach : -0.53 + 0.24 * reach) * free
        weight *= j.height > 0 ? 0 : 1 - free
      }
    }
    contact.x = anchor.x
    contact.z = anchor.z
    contact.load = weight

    if (compact) {
      upper.quaternion.identity()
      lower.quaternion.identity()
      ankle.quaternion.identity()
    }
    upper.position.copy(rest)
    if (compact) {
      // Slide the shoulder blade along the rib cage as the forefoot
      // advances. A smaller pelvic displacement keeps the hind knee
      // from locking at the end of a long downhill stride.
      upper.position.x += (fore ? 0.21 : 0.105) * (pad.x - x)
      upper.position.z += 0.16 * (pad.z - z)
    }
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
    hipAxis.subVectors(knee, hip).normalize()
    shinAxis.subVectors(foot, knee).normalize()
    // A loaded sole keeps its heading as the body banks above it. Roll
    // over the toe at release, then show the heel just before contact.
    const twist = clamp(Math.atan2(sin(yaw - heading), cos(yaw - heading)), -0.24, 0.24)
    ankleRotation.copy(neutral).premultiply(delta.setFromAxisAngle(Y, twist))
    const roll = -sin(2 * PI * recovery) * lift * swingEffort * (a.speed < 0 ? -0.34 : 0.34)
    ankleRotation.premultiply(delta.setFromAxisAngle(tangent.set(0, 0, 1), roll - water * 0.29 + curl))
    const rise = height(a, anchor.x + 0.17, anchor.z) - height(a, anchor.x - 0.17, anchor.z)
    const tilt = height(a, anchor.x, anchor.z + 0.17) - height(a, anchor.x, anchor.z - 0.17)
    normal.set(-rise * c - tilt * s, 0.34, rise * s - tilt * c).normalize()
    delta.setFromUnitVectors(Y, normal)
    ankleRotation.premultiply(delta.slerp(rotIdentity, 1 - weight * 0.78))
    marker.copy(sole).applyQuaternion(ankleRotation)
    goal.copy(pad).sub(marker)
    goal.y = min(goal.y, hip.y - (aquatic ? 0.29 : compact ? 0.42 : 0.95))
    solve(upper, lower, ankle, fore)
    return side * weight
  }
}
