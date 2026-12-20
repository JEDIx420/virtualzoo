import { Vector3 } from 'three'
import { clamp, smooth, angle, ground, damp } from './simulation.js'

const { sin, cos, PI, hypot, min, max, abs, acos, atan2 } = Math
const tau = 2 * PI
const mix = (a, b, t) => a + (b - a) * t

// Adult stride in metres at a walk and a sprint. The timings are touchdowns
// in fractions of a stride, measured from the right hind. An equid shifts
// through diagonal trot to a transverse gallop. The giraffe uses a rotary
// gallop, the buck bounds, the camel paces, and the panda keeps a short trot.
// Giraffe timing adapted from Basu et al. https://pmc.ncbi.nlm.nih.gov/articles/PMC6376938/
const patterns = {
  zebra: { walk: 1.38, fast: 3.92, lag: 0.246, beat: [0.53, 0.33, 0.16, 0], duty: 0.233, trot: true },
  giraffe: { walk: 2.67, fast: 5.38, lag: 0.138, beat: [0.33, 0.6, 0.15, 0], duty: 0.34 },
  stag: { walk: 1.1, fast: 3.34, lag: 0.26, beat: [0.495, 0.404, 0.061, 0], duty: 0.228, trot: true },
  panda: { walk: 0.78, fast: 1.47, lag: 0.175, beat: [1, 0.5, 0.5, 0], duty: 0.37 },
  kangaroo: { walk: 0.66, fast: 3.08, lag: 0.42, beat: [0.42, 0.42, 0, 0], duty: 0.253 },
  camel: { walk: 1.79, fast: 3.39, lag: 0.104, beat: [0.515, 0.015, 0.5, 0], duty: 0.359 },
}

// All the chains are bound to a common torso bone. Plan the individual
// footprints first so that load and reach can guide the chest and pelvis.
function limb(b, h, index, pattern) {
  const fore = index < 2,
    side = index % 2 ? 1 : -1
  const name = (fore ? 'Fore' : 'Hind') + (side < 0 ? 'L' : 'R')
  const joints = [0, 1, 2, 3].map((i) => b[name + i])
  const [upper, knee, ankle, foot] = joints
  const axes = joints.slice(1).map((j, i) => j.position.clone().sub(joints[i].position))
  const [l1, l2, l3] = axes.map((axis) => axis.length())
  axes.forEach((axis) => axis.normalize())
  const base = upper.position.clone(),
    home = foot.position.clone()
  const leg = base.y - home.y
  const reach = l1 + l2 + l3
  const rest = atan2(axes[2].x, -axes[2].y) - atan2(home.x - base.x, leg)
  // The left and right wrist landmarks on the kangaroo sit at slightly
  // different heights above the curled fingertips in the standing mesh.
  const hoofHeight = fore && h.id === 'kangaroo' ? (side < 0 ? 0.056 : 0.014) : home.y + b.Torso.position.y
  const roo = h.id === 'kangaroo',
    arm = roo && fore
  const panda = h.id === 'panda'
  const pivot = new Vector3(),
    aim = new Vector3(),
    normal = new Vector3()
  const contact = { x: 0, z: 0, load: 0, planted: false, weight: 0, reach: 0 }
  const diagonalLag = [1, 0.5, 0.5, 0][index]
  const walk = roo ? (fore ? pattern.lag : 0) : (side < 0 ? 0.5 : 0) + (fore ? pattern.lag : 0)
  let lag = walk,
    px,
    pz,
    heading,
    residualX = 0,
    residualZ = 0,
    residualYaw = 0
  let swinging = false,
    bend = 0,
    settle = 0,
    swing = 0

  function plan(a, g, dt) {
    const { s, c, t, reset, motion, trot, run, phase, rate } = g
    // Change the timing continuously so switching gaits cannot skip
    // a whole swing or reverse a leg.
    const diagonal = pattern.trot ? mix(walk, diagonalLag, trot) : walk
    const when = mix(diagonal, pattern.beat[index], run)
    const change = dt * rate * (swinging ? 0.39 : 0.115)
    if (reset || !g.moving) lag = when
    else lag += clamp(when - lag, -change, change)
    const duty = arm ? 0.49 : g.duty
    const stem = arm ? 0.604 : home.x
    // Send the recovering hind foot outside the front track in the
    // gathered part of a gallop. Leave room for both hooves to pass.
    const spread = roo || panda ? 0 : min(1.62, leg * 1.35) * (fore ? -0.018 : 0.074) * run
    const width = home.z + side * motion * ((a.footing?.width || 0) + spread)
    const extend = reset
      ? 0
      : hypot(px - a.x - s * (c * stem - t * width), pz - a.z - s * (t * stem + c * width)) / s
    // Release early while a new gait is gathering. A planted foot cannot
    // remain fixed for the slower walk duration as the body accelerates.
    let u = (phase - lag + 2) % 1
    if (reset) swing = 0
    if (!roo && g.moving && !swinging && extend > 0.515 * leg && u < duty && u > 0.21 * duty) {
      lag = max(-0.22, lag - (duty - u))
      u = duty
    }
    const progress = clamp((u - duty) / (1 - duty))
    // Finish a final step on deceleration. Do not freeze a raised foot.
    swing = g.moving ? progress : swing > 0 && swing < 1 ? min(1, swing + dt * 3.83) : 0
    const wave = sin(PI * swing)
    const height = sin(PI * (swing + (fore ? 0.072 : 0.032) * wave))
    // The planted foot stays at its actual world position through a turn.
    // Estimate its next print on the animal's curved track. Swing velocity
    // matches the ground at both ends of the step.
    const ahead = (duty * 0.5 - u + smooth(progress)) / rate
    const theta = a.turn * ahead
    const arc = (a.speed / s) * ahead * (abs(theta) < 0.001 ? 1 : sin(theta * 0.5) / (theta * 0.5))
    const reachX = stem * cos(theta) - width * sin(theta) + arc * cos(theta * 0.5)
    const reachZ = stem * sin(theta) + width * cos(theta) + arc * sin(theta * 0.5)
    const targetX = a.x + s * (c * reachX - t * reachZ)
    const targetZ = a.z + s * (t * reachX + c * reachZ)
    if (reset) {
      px = targetX
      pz = targetZ
      heading = a.yaw + theta
      residualX = residualZ = residualYaw = 0
      swinging = swing > 0
      settle = 0
    }
    if (swing && !swinging) {
      residualX = px - targetX
      residualZ = pz - targetZ
      residualYaw = angle(heading - a.yaw - theta)
    }
    swinging = swing > 0
    if (swinging) {
      const k = 1 - smooth(swing * 1.37)
      px = targetX + k * residualX
      pz = targetZ + k * residualZ
      heading = a.yaw + theta + k * residualYaw
    }
    // After braking, gather one extended limb at a time with a short
    // lift. Leave the less extended feet in their individual stances.
    if (g.still && !settle && !swinging && extend > 0.23 * leg) {
      settle = 0.001
      g.still = false
    }
    if (settle) {
      if (motion > 0.14 || swinging) settle = 0
      else {
        settle = min(1, settle + dt * 3.75)
        const gain = min(1, (dt * 7.5) / (1.04 - settle))
        px += gain * (targetX - px)
        pz += gain * (targetZ - pz)
        heading += gain * angle(a.yaw - heading)
        if (settle === 1) settle = 0
      }
    }
    const floor = ground(h, px, pz)
    const toeX = 0.062 * s * cos(heading),
      toeZ = 0.062 * s * sin(heading)
    const slope = (ground(h, px + toeX, pz + toeZ) - ground(h, px - toeX, pz - toeZ)) / (0.124 * s)
    let x = ((px - a.x) * c + (pz - a.z) * t) / s
    const z = ((pz - a.z) * c - (px - a.x) * t) / s + side * spread * 0.34 * wave * wave
    const rise = max(0, height) ** 1.58 * (0.37 + 0.63 * motion) + 0.47 * sin(PI * settle)
    const lift = rise * leg * (0.119 + 0.041 * trot + (fore ? 0.214 : 0.162) * run) * (a.footing?.lift || 1)
    bend = rise * (1.21 - 0.59 * swing)
    const j = a.leap
    const jump = g.lift
    let y = hoofHeight + (floor - a.y) / s + lift
    // Hand and tail support at a crawl. In flight the two hind limbs
    // recover together with the long toes pointed behind the ankle.
    if (roo && !fore) {
      if (swinging) x = mix(x, home.x + clamp(x - home.x, -0.46, 0.39), run * wave)
      y += g.air + 0.005 + 0.045 * rise
    }
    let toe = -bend * (roo ? 0.43 : 1) * (0.39 + 0.41 * run) + 0.23 * wave * max(0, 2 * swing - 1)
    if (jump) {
      const free = fore ? 1 - smooth((j.phase - 0.72) / 0.28) : smooth(j.phase / 0.18)
      const tuck = fore ? 1 - smooth((j.phase - 0.25) / 0.54) : smooth((j.phase - 0.28) / 0.52)
      const k = jump * free
      x = mix(x, home.x + leg * (fore ? 0.44 - 0.53 * tuck : -0.53 + 0.7 * tuck), k)
      y = mix(y, hoofHeight + leg * (0.15 + 0.27 * tuck), k)
      toe = mix(toe, -0.95 * tuck, k)
      bend = mix(bend, tuck, k)
    }
    const loaded = (1 - smooth(rise * 3)) * (1 - jump) * (arm ? smooth((g.brace - 0.76) / 0.24) : 1)
    contact.planted = !swinging && !settle && loaded > 0.985
    contact.load = loaded
    contact.weight = damp(contact.weight, loaded, 19, dt)
    contact.x = px / s
    contact.z = pz / s
    contact.reach = x - stem
    foot.position.set(x, y, z)
    foot.rotation.set(0, angle(a.yaw - heading), toe + clamp(slope, -0.29, 0.29) * (1 - rise), 'YZX')
  }

  function solve(g) {
    const torso = b.Torso.position
    const girdle = fore ? b.Chest : b.Hip
    const paw = foot.position
    paw.sub(torso)
    upper.position.copy(girdle.position)
    upper.position.z += base.z
    upper.position.y += base.z * g.bank
    if (arm) {
      // Fold each wrist into the chest when sitting or hopping. Keep the
      // paws ahead of the shoulder as the animal leans on its arms.
      const tuck = 0.032 * g.run * sin(tau * g.phase)
      const support = smooth((g.brace - 0.41) / 0.59)
      paw.x = mix(upper.position.x + 0.18 - 0.068 * g.run + tuck, paw.x, support)
      paw.y = mix(upper.position.y - 0.32 + 0.062 * g.run - tuck, paw.y, support)
      paw.z = mix(base.z, paw.z, support)
      foot.rotation.z = mix(-0.23 * g.run, foot.rotation.z, g.brace)
    } else {
      // Roll the shoulder blade with the upper limb, less at the hip.
      upper.position.x += clamp(contact.reach * (fore ? 0.21 : 0.112), -0.119 * leg, 0.119 * leg)
      upper.position.z += 0.12 * (paw.z - upper.position.z)
      upper.position.y += leg * 0.026 * bend
    }
    // Work in the plane through hip and hoof. Select the wrist/hock angle
    // inside the reachable cone of the first two links. A rigid third link
    // would otherwise pull the entire shoulder out of the ribcage.
    const joint = upper.position
    let d = aim.subVectors(paw, joint).length()
    const margin = 0.033 * leg
    const over = d - reach + 0.003
    if (over > -margin) {
      // Ease into full extension so an elbow or wrist does not snap
      // straight on the frame in which the foot leaves the ground.
      const excess = over > margin ? over : (over + margin) ** 2 / (4 * margin)
      const share = min(1, bend * 4) * 0.94
      paw.addScaledVector(aim, (-share * excess) / d)
      joint.addScaledVector(aim, ((1 - share) * excess) / d)
      d = aim.subVectors(paw, joint).length()
    }
    aim.normalize()
    const range = acos(clamp((d * d + l3 * l3 - (l1 + l2 - 0.001) ** 2) / (2 * d * l3), -1, 1))
    const curl = arm
      ? mix(0.16, -0.29, g.brace)
      : roo
        ? 0.97 - 0.45 * bend
        : rest + (fore ? -1 : 1) * bend * (panda ? 0.57 : 0.84 + 0.31 * g.run)
    const flex = range * Math.tanh(curl / max(0.001, range))
    normal.set(1, 0, 0).addScaledVector(aim, -aim.x).normalize()
    ankle.position
      .copy(paw)
      .addScaledVector(aim, -l3 * cos(flex))
      .addScaledVector(normal, -l3 * sin(flex))
    // Solve elbow and stifle on opposite sides of the limb. Segment
    // lengths and rotations agree even during cross-slope and turn steps.
    d = max(abs(l1 - l2) + 0.0001, aim.subVectors(ankle.position, joint).length())
    aim.normalize()
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d)
    const out = Math.sqrt(max(0, l1 * l1 - along * along))
    normal.set(fore ? -1 : 1, 0, 0.065 * side)
    normal.addScaledVector(aim, -normal.dot(aim)).normalize()
    knee.position.copy(joint).addScaledVector(aim, along).addScaledVector(normal, out)
    for (let i = 0; i < 3; i++) {
      pivot.subVectors(joints[i + 1].position, joints[i].position).normalize()
      joints[i].quaternion.setFromUnitVectors(axes[i], pivot)
    }
  }
  return {
    plan,
    solve,
    contact,
    get busy() {
      return swinging || !!settle
    },
  }
}

export function grazerStride(b, h) {
  const p = patterns[h.id],
    roo = h.id === 'kangaroo'
  const legs = [0, 1, 2, 3].map((i) => limb(b, h, i, p))
  const contacts = legs.map((l) => l.contact)
  let last, px, pz
  const g = { phase: 0, motion: 0, run: 0, trot: 0, brace: 0 }
  function advance(a, dt, graze) {
    const s = a.scale || 1
    const speed = abs(a.speed) / s,
      turn = abs(a.turn)
    const reset =
      last === undefined || a.time - last > 0.22 || a.time < last || hypot(px - a.x, pz - a.z) > 1.1
    last = a.time
    px = a.x
    pz = a.z
    g.s = s
    g.reset = reset
    g.c = cos(a.yaw)
    g.t = sin(a.yaw)
    const pace = max(speed, 0.55 * turn)
    const blend = (prev, value, k) => (reset ? value : damp(prev, value, k, dt))
    g.motion = blend(g.motion, smooth(pace / 0.51), 14)
    g.trot = p.trot ? blend(g.trot, smooth((speed - 1.51) / 1.23), 10) : 0
    const runAt = roo ? 1.22 : p.trot ? 3.3 : 1.1 * h.pace
    const runSpan = roo ? 0.83 : p.trot ? 1.92 : h.pace * 0.99
    g.run = blend(g.run, smooth((speed - runAt) / runSpan), 10)
    g.lift = a.leap?.kind === 'browse' ? 0 : a.leap?.lift || 0
    const fast = clamp((speed - h.pace) / (h.sprint - h.pace))
    const stride = mix(p.walk, p.fast, fast) * (1 - 0.33 * smooth(1 - speed / h.pace))
    const cadence = (a.footing?.cadence || 1) * (1 + 0.026 * sin(a.time * 1.38) * (1 - g.run))
    g.rate = max(0.53, (speed / stride) * cadence, turn * 1.26)
    g.duty = mix(0.628 + 0.056 * (1 - g.motion), p.duty, fast)
    // A short bound already has an aerial phase, even below a full sprint.
    g.duty -= g.run * (1 - fast) * (roo ? 0.305 : 0.115) + 0.037 * g.trot * (1 - g.run)
    const moving = pace > 0.024
    g.moving = moving
    if (reset) g.phase = ((a.distance || 0) / p.walk + 0.3 * a.time) % 1
    else if (moving) g.phase = (g.phase + g.rate * dt) % 1
    const flight = clamp((g.phase - g.duty) / (1 - g.duty))
    g.air = roo
      ? g.run * (1 - g.lift) * 4 * flight * (1 - flight) * min(0.215, 1.226 * ((1 - g.duty) / g.rate) ** 2)
      : 0
    // O'Connor et al. https://pmc.ncbi.nlm.nih.gov/articles/PMC4126630/
    // Leave time to raise the forequarters and fold the wrists near the rail.
    const support = max(graze, g.motion * (1 - g.run) * (1 - smooth((a.offer || 0) * 1.78)))
    g.brace = roo ? blend(g.brace, support * (1 - g.lift), 6) : 0
    g.still = !moving && g.motion < 0.13 && !legs.some((l) => l.busy)
    for (const l of legs) l.plan(a, g, dt)
    return g
  }
  return {
    advance,
    contacts,
    solve: (g) => {
      for (const l of legs) l.solve(g)
    },
  }
}
