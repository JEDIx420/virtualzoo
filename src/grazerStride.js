import { Vector3 } from 'three'
import { clamp, smooth, angle, ground, damp } from './simulation.js'

const { sin, cos, PI, hypot, min, max, abs, acos, atan2 } = Math
const tau = 2 * PI
const mix = (a, b, t) => a + (b - a) * t

// Adult stride in metres at a walk and a sprint. The timings are touchdowns
// in fractions of a stride, measured from the right hind. An equid shifts
// through diagonal trot, canter and transverse gallop. The giraffe uses a rotary
// gallop, the buck bounds, the camel paces, and the panda keeps a short trot.
// Giraffe timing adapted from Basu et al. https://pmc.ncbi.nlm.nih.gov/articles/PMC6376938/
const patterns = {
  zebra: { walk: 1.56, fast: 4.34, lag: 0.246, beat: [0.538, 0.34, 0.156, 0], duty: 0.211, trot: true },
  giraffe: { walk: 2.67, fast: 5.38, lag: 0.138, beat: [0.33, 0.6, 0.15, 0], duty: 0.34 },
  stag: { walk: 1.1, fast: 3.34, lag: 0.26, beat: [0.495, 0.404, 0.061, 0], duty: 0.228, trot: true },
  panda: { walk: 0.825, fast: 1.41, lag: 0.365, beat: [0.986, 0.486, 0.5, 0], duty: 0.438 },
  kangaroo: { walk: 0.785, lag: 0.442, beat: [0.442, 0.442, 0, 0] },
  camel: { walk: 2.22, fast: 3.86, lag: 0.132, beat: [0.53, 0.03, 0.5, 0], duty: 0.37 },
}
const canter = [0.51, 0.25, 0.25, 0]

// The tail drives the pelvis forward while the two long feet swing through.
// Forepaws land first, then the tail, then both rear feet leave together.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC4126630/
function kangarooSupport(g, a, graze, dt) {
  const { phase, motion, run, lift, duty, rate } = g
  const support = max(graze, motion * (1 - run) * (1 - smooth((a.offer || 0) * 1.78))) * (1 - lift)
  g.brace = g.reset ? support : damp(g.brace, support, support > g.brace ? 10 : 7, dt)
  const push = (phase + 1 - 0.53) % 1
  const rolling = smooth((push - 0.486) / 0.514)
  g.tailLoad = g.brace * motion * smooth(push / 0.081) * (1 - smooth((push - 0.418) / 0.068))
  g.tailReach = (g.brace * (0.243 - push + rolling) * (a.speed / g.s)) / rate

  // At take-off and landing, match the slope of the compression curve
  // to the vertical speed of the ballistic path. The player jump has its
  // own arc, so fade out this lift while it is in progress.
  const airborne = (1 - duty) / rate
  const hop = run * (1 - lift)
  const flight = clamp((phase - duty) / (1 - duty))
  g.flight = flight
  g.air = hop * 4.905 * airborne ** 2 * flight * (1 - flight)
  const depth = min(0.067, (4.905 * airborne * duty) / (PI * rate))
  g.compression = hop * depth * sin(PI * clamp(phase / duty))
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
  const hoofHeight = fore && h.id === 'kangaroo' ? (side < 0 ? 0.056 : 0.058) : home.y + b.Torso.position.y
  const roo = h.id === 'kangaroo',
    arm = roo && fore
  const panda = h.id === 'panda',
    zebra = h.id === 'zebra',
    camel = h.id === 'camel'
  const roll = zebra || camel || panda
  // Distances from the ankle pivot to the front of the sole in bind pose.
  const toeLength = panda ? (fore ? 0.211 : 0.171) : camel ? 0.171 : fore ? 0.126 : 0.143
  const heelLength = panda ? (fore ? 0.078 : 0.117) : camel ? 0.076 : 0.019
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
  let heelPitch = 0,
    swinging = false,
    bend = 0,
    settle = 0,
    swing = 0

  function plan(a, g, dt) {
    const { s, c, t, reset, motion, trot, run, phase, rate } = g
    // Change the timing continuously so switching gaits cannot skip
    // a whole swing or reverse a leg.
    const diagonal = pattern.trot ? mix(walk, diagonalLag, trot) : walk
    const beat = zebra ? mix(canter[index], pattern.beat[index], g.gallop) : pattern.beat[index]
    const when = mix(diagonal, beat, run)
    const change = dt * rate * (swinging ? 0.39 : 0.115)
    if (reset || !g.moving) lag = when
    else lag += clamp(when - lag, -change, change)
    const duty = arm ? 0.573 : g.duty + (roll ? (fore ? 0.012 : -0.012) : 0)
    // Leave space for the other foot when the ipsilateral legs cross.
    const span = panda ? 0.016 + 0.055 * run : zebra ? 0.033 * trot : 0
    const stem = arm
      ? 0.608
      : roo
        ? mix(home.x, mix(0.26, 0.139, run), motion)
        : home.x + motion * (fore ? span : -span)
    // Send the recovering hind foot outside the front track in the
    // gathered part of a gallop. Leave room for both hooves to pass.
    const spread = roo
      ? (fore ? -0.044 : 0.063) * (1 - run)
      : panda
        ? 0
        : min(1.62, leg * 1.35) * (fore ? -0.018 : 0.074) * run
    const width = home.z + side * motion * ((a.footing?.width || 0) + spread)
    const extend = reset
      ? 0
      : hypot(px - a.x - s * (c * stem - t * width), pz - a.z - s * (t * stem + c * width)) / s
    // Release early while a new gait is gathering. A planted foot cannot
    // remain fixed for the slower walk duration as the body accelerates.
    let u = (phase - lag + 2) % 1
    if (reset) swing = 0
    if (
      !roo &&
      g.moving &&
      !swinging &&
      extend > (roll ? 0.67 : 0.515) * leg &&
      u < duty &&
      u > 0.21 * duty
    ) {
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
    // Forefeet recover sooner than the hind feet. Slow the reaching hoof
    // before landing and let it travel back under the body on contact.
    const advance = roll ? (fore ? 0.046 : -0.023) * (1 - 0.59 * run) : 0
    const ahead = (duty * 0.5 - u + smooth(progress + advance * sin(PI * progress))) / rate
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
    if (g.still && !settle && !swinging && (!arm || g.brace > 0.5) && extend > 0.23 * leg) {
      settle = 0.001
      if (!roo) g.still = false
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
    const bank =
      roll || roo ? (ground(h, px - toeZ, pz + toeX) - ground(h, px + toeZ, pz - toeX)) / (0.124 * s) : 0
    let x = ((px - a.x) * c + (pz - a.z) * t) / s
    let z = ((pz - a.z) * c - (px - a.x) * t) / s + side * spread * 0.34 * wave * wave
    const rise = max(0, height) ** 1.58 * (0.37 + 0.63 * motion) + 0.47 * sin(PI * settle)
    let lift = rise * leg * (0.119 + 0.041 * trot + (fore ? 0.214 : 0.162) * run) * (a.footing?.lift || 1)
    bend = rise * (1.21 - 0.59 * swing)
    const j = a.leap
    const jump = g.lift
    let toe = -bend * (roo ? 0.43 : 1) * (0.39 + 0.41 * run) + 0.23 * wave * max(0, 2 * swing - 1)
    let toeIn = 0
    if (roll) {
      const drive = 0.29 + (0.38 + 0.33 * g.extension) * motion
      const fold = sin(PI * smooth(swing / (fore ? 0.93 : 0.86)))
      const rollOff = smooth(swing / 0.205) * (1 - smooth((swing - 0.205) / 0.47))
      const flip = sin(PI * smooth((swing - 0.55) / 0.45))
      const groundLift = leg * (a.footing?.lift || 1)
      if (panda) {
        // Short low steps with a pigeon-toed forefoot and a wide recovery.
        // Davis, The Giant Panda, pp. 25–27.
        toeIn = side * motion * (fore ? 0.152 + 0.112 * wave : 0.037)
        toe = drive * (-rollOff * (fore ? 0.253 : 0.346) + 0.079 * flip)
        z += side * (fore ? 0.048 : 0.026) * wave * wave * motion
        bend = drive * fold * 0.63
        lift = (0.056 + 0.047 * run) * wave * wave
      } else if (camel) {
        // The broad hind pad clears the foreleg on the outside. Keep the
        // toe low on the return to avoid the high knee of an equid.
        toe = drive * (-rollOff * (0.414 + 0.113 * run) + 0.058 * flip)
        z += side * (fore ? -0.019 : 0.078) * motion * wave * wave
        bend = drive * fold * 0.69
        lift = (0.053 + 0.066 * run) * wave * wave
      } else {
        // A horse's hoof rises sharply after breakover, then flicks up
        // again near full protraction. The carpus stays folded longer.
        const recover = sin(PI * smooth(swing / (fore ? 0.81 : 0.74)))
        toe = drive * (-rollOff * (0.523 + 0.248 * run) + (fore ? 0.149 : 0.083) * flip)
        bend = drive * fold * (fore ? 1.03 : 0.87)
        lift = (0.064 + 0.036 * trot) * recover + 0.038 * flip
        lift += (fore ? 0.183 : 0.122) * run * wave * wave
      }
      // Pivot about the front edge of the pad as the heel comes up.
      // An ankle rotation about its own origin buries the toe in the soil.
      const rollAngle = max(0, -toe)
      const heel = hoofHeight * sin(rollAngle) + toeLength * (1 - cos(rollAngle))
      x += heel * (1 - smooth((swing - 0.12) / 0.31))
      lift =
        (drive * lift + 0.052 * sin(PI * settle)) * groundLift +
        toeLength * sin(rollAngle) +
        heelLength * sin(max(0, toe)) -
        hoofHeight * (1 - cos(toe))
    }
    let y = hoofHeight + (floor - a.y) / s + lift
    // Hand and tail support at a crawl. In flight the two hind limbs
    // recover together with the long toes pointed behind the ankle.
    if (arm) {
      y += 0.029 * wave * wave
    } else if (roo) {
      // Lengthen the push behind the pelvis, fold the ankle under the
      // knee and reach both heels forward to meet the next landing.
      const recovery = sin(PI * smooth(swing / 0.89))
      const drive = sin(PI * smooth(swing / 0.72))
      const reach = sin(PI * smooth((swing - 0.48) / 0.52))
      const arc = wave * wave
      const legSpan = clamp(x - stem, -0.431, 0.39)
      x = mix(x, stem + legSpan, run * smooth(wave * 4))
      // The stance pivot is the ball of the foot. The heel rolls up
      // before the toes leave the soil and trails behind during recovery.
      const load = clamp(u / duty)
      const pivotAngle = 1.16
      const heel = swinging
        ? pivotAngle - 0.7 * smooth(swing)
        : 0.46 - 0.177 * sin(PI * load) + 0.7 * smooth((load - 0.53) / 0.47)
      heelPitch = mix(0.224 + 0.29 * recovery, heel, run)
      toe = -(0.21 + 0.96 * run) * drive + 0.105 * run * reach
      bend = mix(0.48 * recovery, 0.54 * recovery - 0.33 * reach, run)
      const toeRise = 0.179 * sin(max(0, -toe)) + 0.052 * sin(max(0, toe))
      y =
        hoofHeight +
        (floor - a.y) / s +
        g.air +
        0.005 +
        toeRise +
        (0.053 - 0.021 * run) * arc +
        0.029 * sin(PI * settle)
    }
    if (jump && roo && !arm) {
      // During a voluntary high hop the airborne pose follows one long
      // arc. Cancel the ordinary repeating heel cycle until touchdown.
      const phase = j.phase
      const gather = smooth((phase - 0.18) / 0.68)
      const clear = sin(PI * phase)
      const k = jump * smooth(phase / 0.13) * smooth((1 - phase) / 0.13)
      x = mix(x, -0.235 + 0.72 * gather, k)
      y = mix(y, hoofHeight + 0.166 * clear, k)
      heelPitch = mix(heelPitch, 1.19 - 0.77 * gather, k)
      toe = mix(toe, -1.1 * sin(PI * smooth(phase / 0.83)), k)
    } else if (jump) {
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
    const pressure = roll && g.moving ? mix(1, 1.25 * sin(PI * clamp(u / duty)), motion) : 1
    contact.weight = damp(contact.weight, loaded * pressure, 19, dt)
    contact.x = px / s
    contact.z = pz / s
    contact.reach = x - stem
    foot.position.set(x, y, z)
    const support = (1 - rise) * (1 - jump)
    foot.rotation.set(
      -clamp(bank, -0.23, 0.23) * support,
      angle(a.yaw - heading) + toeIn,
      toe + clamp(slope, -0.29, 0.29) * support,
      'YZX'
    )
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
      const support = smooth((g.brace - 0.18) / 0.77)
      paw.x = mix(upper.position.x + 0.18 - 0.068 * g.run + tuck, paw.x, support)
      paw.y = mix(upper.position.y - 0.32 + 0.062 * g.run - tuck, paw.y, support)
      paw.z = mix(base.z, paw.z, support)
      foot.rotation.x *= support
      foot.rotation.y *= support
      foot.rotation.z = mix(-0.23 * g.run, foot.rotation.z, g.brace)
    } else {
      // Roll the shoulder blade with the upper limb, less at the hip.
      const stride = roll ? (fore ? 0.255 : 0.17) : fore ? 0.21 : 0.112
      const slide = (roll ? 0.174 : 0.119) * leg
      upper.position.x += clamp(contact.reach * stride, -slide, slide)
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
        ? PI * 0.5 - heelPitch - atan2(aim.x, -aim.y)
        : rest + (fore ? -1 : 1) * bend * (panda ? 0.52 : 0.84 + 0.31 * g.run)
    const flex = roo && !arm ? clamp(curl, -range, range) : range * Math.tanh(curl / max(0.001, range))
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
    roo = h.id === 'kangaroo',
    zebra = h.id === 'zebra'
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
    g.extension = smooth(speed / h.pace)
    const trot = zebra ? (speed - 1.68) / 0.94 : (speed - 1.51) / 1.23
    g.trot = p.trot ? blend(g.trot, smooth(trot), 10) : 0
    const runAt = roo ? 1.18 : zebra ? 3.44 : p.trot ? 3.3 : 1.1 * h.pace
    const runSpan = roo ? 0.73 : zebra ? 1.1 : p.trot ? 1.92 : h.pace * 0.99
    g.run = blend(g.run, smooth((speed - runAt) / runSpan), 10)
    g.gallop = zebra ? blend(g.gallop, smooth((speed - 5.05) / 1.82), 9) : g.run
    g.lift = a.leap?.kind === 'browse' ? 0 : a.leap?.lift || 0
    const fast = clamp((speed - h.pace) / (h.sprint - h.pace))
    const stride = mix(p.walk, p.fast ?? p.walk, fast) * (0.67 + 0.33 * g.extension)
    const cadence = (a.footing?.cadence || 1) * (1 + 0.026 * sin(a.time * 1.38) * (1 - g.run))
    g.rate = max(0.53, (speed / stride) * cadence, turn * 1.26)
    if (roo) {
      // Hops lengthen with speed. Red kangaroos keep almost the same
      // cadence over this range. https://spot.colorado.edu/~kram/kangaroo.pdf
      const hopRate = (2.06 + 0.11 * fast) / Math.sqrt(s)
      g.rate = mix(min(1.84, max(g.rate, turn * 1.65)), hopRate * (1 + 0.15 * (cadence - 1)), g.run)
      const arc = 0.396 + 0.355 * fast
      g.duty = mix(0.615, clamp((arc * g.rate) / max(0.1, speed), 0.2, 0.476), g.run)
    } else if (zebra) {
      // Keep the supporting arc short while lengthening the stride in
      // suspension. Collect the diagonal pair for the canter's second beat.
      const trotDuty = mix(0.467, 0.361, clamp((speed - 2.4) / 1.22))
      g.duty = mix(mix(0.616, trotDuty, g.trot), mix(0.315, p.duty, clamp((speed - 4.67) / 4.03)), g.run)
    } else if (h.id === 'camel') {
      g.duty = mix(0.632, p.duty, smooth((speed - 1.57) / 3.6))
    } else if (h.id === 'panda') {
      g.duty = mix(0.678, p.duty, smooth((speed - 0.85) / 2.33))
    } else {
      g.duty = mix(0.628 + 0.056 * (1 - g.motion), p.duty, fast)
      g.duty -= g.run * (1 - fast) * 0.115 + 0.037 * g.trot * (1 - g.run)
    }
    const moving = pace > 0.024
    if (reset) g.phase = ((a.distance || 0) / p.walk + 0.3 * a.time) % 1
    else if (roo && moving && !g.moving) g.phase = 0
    else if (moving) g.phase = (g.phase + g.rate * dt) % 1
    // A high hop can start at any point in a bound. Synchronise the
    // underlying cycle while both legs are free so the next contact
    // is at landing, independent of the speed at takeoff.
    const flight = a.leap?.phase
    if (roo && flight > 0 && flight < 1) {
      const target = g.duty + (1 - g.duty) * flight
      const correction = angle(tau * (target - g.phase)) / tau
      g.phase = (1 + g.phase + correction * smooth(flight / 0.2)) % 1
    }
    g.moving = moving
    if (roo) kangarooSupport(g, a, graze, dt)
    else g.air = 0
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
