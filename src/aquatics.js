import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { loadAnimal } from './resources.js'
import { requiemModel, requiemScale } from './requiem.js'
import { hammerheadModel } from './hammerhead.js'
import { crocodilians, sculptCrocodilian, maleFeatures } from './crocodilians.js'
import { templates } from './exhibits.js'
import { crocodileSteps } from './crocodileIK.js'
import { ground, damp, smooth } from './simulation.js'
import { cruiseEffort } from './swim.js'

const { sin, cos, PI, abs, min, max } = Math
const TAU = PI * 2
const clamp = T.MathUtils.clamp
let crocodileSource

// The GLBs contain the bind poses and skin weights. Drive the skeleton from
// actual distance and steering so a change of speed never restarts a cycle.
export async function createAquatic(id, variant) {
  // One fetch, decode and texture set across all four crocodilian habitats.
  if (id === 'crocodile') {
    crocodileSource ??= loadAnimal('crocodile')
    const { scene } = await crocodileSource
    return rigAquatic(id, clone(scene), true, variant)
  }
  if (requiemScale[id]) return rigAquatic(id, requiemModel(id))
  if (id === 'hammerhead') return rigAquatic(id, hammerheadModel())
  const { scene } = await loadAnimal(id)
  return rigAquatic(id, scene)
}

export function rigAquatic(id, scene, keepTemplate = true, variant) {
  // Variant geometry is shared by the pair. Clone before adding male-only
  // features, so the female gharial has a smooth nose.
  if (variant && scene.userData.variant !== variant) {
    scene.traverse((node) => {
      if (node.isSkinnedMesh) node.material = node.material.clone()
    })
    sculptCrocodilian(scene, variant)
    scene.userData.variant = variant
  }
  if (id === 'shark') greatWhiteSurface(scene)
  const template = keepTemplate && id === 'crocodile' ? clone(scene) : null
  if (variant && keepTemplate) maleFeatures(scene, variant)
  const root = new T.Group()
  const model = variant ? new T.Group() : root
  const size = variant ? templates.find((h) => h.variant === variant).rigSize : 1
  if (variant) {
    model.scale.setScalar(size)
    root.add(model)
  }
  const bones = {}
  scene.traverse((node) => {
    if (node.isBone) bones[node.name] = node
    if (node.isSkinnedMesh) {
      node.castShadow = node.receiveShadow = true
      node.frustumCulled = false
      if (node.material.map) {
        node.material.map.anisotropy = 4
        node.material.normalScale.setScalar(id === 'crocodile' ? 0.82 : 0.64)
      }
    }
  })
  const croc = id === 'crocodile'
  const hammer = id === 'hammerhead'
  const procedural = hammer || requiemScale[id]
  const scale = croc ? 5.6 / 4.5 : procedural ? 1 : 5.4 / 5
  scene.scale.setScalar(scale)
  scene.position.set(croc ? -0.46 : 0, croc ? -0.012 : procedural ? 0 : -0.82 * scale, 0)
  model.add(scene)
  // The neck lies on the jaw hinge's parent chain. Its marker follows the
  // midpoint of the bite through a roll without pitching with either jaw.
  const feedPoint = new T.Object3D()
  feedPoint.position.set(croc ? 0.93 : hammer ? 0.7 : 0.98, croc ? -0.028 : hammer ? -0.129 : -0.21, 0)
  if (variant) feedPoint.position.x = crocodilians[variant].mouth
  bones.Neck.add(feedPoint)
  const drive = croc
    ? crocodile(bones, model, variant, feedPoint)
    : sharkSwim(bones, id, feedPoint, scene.userData.membrane)
  const update = variant ? scalePose(drive, bones, size) : drive
  update(0, { time: 0, speed: 0, turn: 0, swim: 0, bite: 0, eat: 0, roll: 0 })
  return { root, template, update, feedPoint }
}

// A forward splash from the snap, then spray from the flanks as they break
// the surface. Sample ballistic arcs directly from meal time, even on pause.
function spray(root, variant) {
  let seed = 123
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const mouth = variant ? crocodilians[variant].mouth : 0.93
  const drops = Array.from({ length: variant === 'gharial' ? 150 : 720 }, (_, i) => {
    const snap = i < 150
    const side = random() > 0.54 ? -1 : 1
    const start = snap ? 0.19 + 0.13 * random() : 0.52 + random() * 1.55
    const energy = snap ? 0.62 : 0.55 + 0.52 * sin((start - 0.52) * 2.03)
    return {
      start,
      x: snap ? 1.8 + 1.24 * (mouth - 0.93) + 0.42 * random() : -1.5 + 3.17 * random(),
      z: side * (snap ? 0.14 : 0.33 + random() * 0.19),
      vx: (random() - 0.5) * 2.3,
      vy: energy * (1.3 + 2.1 * random()),
      vz: side * energy * (0.47 + 1.84 * random()),
      size: 0.005 + 0.015 * random(),
    }
  })
  const mist = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({
      color: 0xd5f9f4,
      roughness: 0.13,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
    drops.length
  )
  mist.frustumCulled = false
  mist.renderOrder = 3
  root.add(mist)
  const o = new T.Object3D(),
    up = new T.Vector3(0, 1, 0),
    direction = new T.Vector3()
  return (eat, swim, level, lunge, large) => {
    mist.visible = false
    if ((!eat && !lunge) || swim < 0.45) return
    let count = 0
    for (const { start, x, z, vx, vy, vz, size } of drops) {
      // The first fan follows the head leaving the water. A second sheet
      // breaks from the sides when the shoulders come down again.
      if (start > 0.5 && !lunge && !large) break
      const u = lunge
        ? lunge.age - lunge.windup - (start < 0.5 ? start - 0.19 : lunge.flight * (0.68 + 0.14 * start))
        : start > 0.5
          ? 4.12 * (eat - 0.44) - (start - 0.52) * 0.73
          : 3 * eat - start
      if (u <= 0 || u >= vy / 4.905) continue
      const height = u * (vy - 4.905 * u)
      const radius = size * min(1, height * 24)
      o.position.set(x + vx * u, level + height, z + vz * u)
      direction.set(vx, vy - 9.81 * u, vz)
      o.scale.set(radius, radius * (0.9 + 0.62 * direction.length()), radius)
      o.quaternion.setFromUnitVectors(up, direction.normalize())
      o.updateMatrix()
      mist.setMatrixAt(count++, o.matrix)
    }
    mist.visible = count > 0
    mist.count = count
    mist.instanceMatrix.needsUpdate = true
  }
}

// The gait solver uses the original scan's dimensions. Run it in native
// units, including the bank probes, then return the footprints to world
// units for the contact shadows. Companion rigs supply a second scale.
function scalePose(update, bones, size) {
  const stance = ['ForeLC', 'ForeRC', 'HindLC', 'HindRC'].map((name) => bones[name].userData.stance)
  const local = {},
    meal = {}
  let probe
  return (dt, a) => {
    if (!a.h) return update(dt, a)
    if (probe?.terrain !== a.h) probe = { terrain: a.h, rigScale: size }
    Object.assign(local, a, { h: probe, x: a.x / size, y: a.y / size, z: a.z / size, speed: a.speed / size })
    if (a.meal) {
      const m = a.meal
      // A prepared meal following a hunt has no winner or strike fields.
      // Assign every field explicitly so no live cue leaks into the next bite.
      meal.x = m.x / size
      meal.y = m.y / size
      meal.z = m.z / size
      meal.food = m.food
      meal.bite = m.bite
      meal.stage = m.stage
      meal.live = m.live
      meal.strike = m.strike
      meal.winner = m.winner
      local.meal = meal
    }
    update(dt, local)
    for (const point of stance) {
      point.x *= size
      point.z *= size
    }
  }
}

function crocodile(bones, root, variant, feedPoint) {
  const gharial = variant === 'gharial'
  const alligator = variant === 'alligator'
  const mugger = variant === 'mugger'
  const { Body, Chest, Neck, Skull, Jaw, EyeL, EyeR } = bones
  const splash = spray(root, variant)
  const target = new T.Vector3()
  const inverse = new T.Quaternion()
  let lastTime = 0
  const tail = Array.from({ length: 10 }, (_, i) => bones['Tail' + i])
  const feet = crocodileSteps(bones, variant, root)
  let wave = 0,
    support = 0,
    coil = 0,
    jaw = 0
  const history = new Float32Array(10)
  return (dt, a) => {
    const {
      time: t,
      speed,
      turn,
      swim,
      bite,
      eat,
      roll,
      x,
      y = -0.42,
      z,
      yaw = 0,
      h,
      gaze = 0,
      acceleration = 0,
    } = a
    // Skip unobserved cycles when the exhibit returns to the camera.
    const elapsed = max(dt, t - lastTime)
    lastTime = t
    const j = a.leap
    const height = j ? j.height / j.size : 0
    const lunge = j?.kind === 'lunge'
    const mealBite = a.meal?.bite
    splash(eat, swim, -y - height, lunge && j, mealBite?.large)
    const live = a.meal?.live
    const strike = live ? a.meal.strike : 0
    const shake = (mealBite?.shake || 0) * (gharial ? 0.64 : 1)
    const tilt = mealBite?.lift || 0
    const v = abs(speed)
    const move = min(1, v * 1.46 + 0.46 * abs(turn))
    support = damp(support, move, 7, dt)
    const walk = support * (1 - swim) * (1 - (j?.lift || 0))
    const spin = sin(roll * PI)
    const fold = max(swim, spin)
    const breath = sin(t * 1.14 + 0.26 * sin(0.64 * t)) + 0.12 * sin(t * 2.31)
    const chew = sin(eat * PI)
    const reach = smooth(eat * 12) * (1 - smooth((eat - 0.13) * 6))
    const gait = feet.advance(dt, a, fold, strike)
    const stride = gait.cycle * TAU
    const level = walk * (1 - 0.82 * gait.bound)
    wave += elapsed * (1.05 + min(6.8, v * 1.83) + spin * 3 + (lunge ? j.drive * 3.4 : 0))
    const sway =
      (gharial ? 0.13 : mugger ? 0.104 : 0.092) * sin(stride + 0.36) * level + 0.056 * sin(wave) * swim
    coil = damp(coil, turn, 4.2, dt)
    const snap = lunge ? j.lift * smooth((0.57 - j.phase) / 0.15) * 0.7 : 0
    const opening = max(bite, snap)
    jaw = damp(jaw, opening, opening > jaw ? 16 : 32, dt)
    const alert = smooth(0.5 + 0.5 * sin(0.62 * t + 0.78 * sin(0.91 * t)))
    const gape =
      (live || mealBite ? 0 : alligator ? 0.047 : gharial ? 0.079 : mugger ? 0.24 : 0.16) *
      alert *
      (1 - support) *
      (1 - swim) *
      (1 - chew)
    // Sample the banks beneath the hip, shoulder and snout. The head can
    // level independently when the animal slides off a bank into the pool.
    const dx = cos(yaw),
      dz = sin(yaw)
    const submerged = a.submersion || 0
    // Keep the tail and belly clear of the real bed without treating the
    // ordinary floating height as a solid floor during a dive.
    const buoyancy = Math.min(-0.42, y)
    function floor(u, v = 0) {
      if (!h) return 0
      const height = ground(h, x + u * dx - v * dz, z + u * dz + v * dx)
      return clamp(max(height, buoyancy) - y, -0.58, 0.58) * (1 - spin)
    }
    const rear = floor(-0.22),
      front = floor(1.03)
    const slope = clamp((front - rear) / 1.25, -0.23, 0.23)
    const rise = clamp(0.65 * rear + 0.35 * front, 0, 0.21)
    const lean = clamp((floor(0.36, -0.48) - floor(0.36, 0.48)) * 0.56, -0.09, 0.09) * (1 - swim)
    const snout = max(floor(gharial ? 2.57 : variant ? 2 : 2.15) - 0.19, -0.22 * (1 - swim))
    const nod = clamp((snout - (rise + 2 * slope)) * 0.8, -0.04, 0.29)
    // The gharial slides on its belly instead of lifting the trunk into a high walk.
    const lift = gharial ? 0.11 : alligator ? 1.13 : 1
    const thrust = gait.heave * (1 - fold)
    const heave = lift * (0.062 + 0.017 * cos(stride * 2)) * walk * (1 - gait.run) + thrust / 1.244
    Body.position.y = 0.25 + rise / 1.244 + heave + 0.032 * swim + 0.11 * spin * (1 - swim)
    Body.position.z = 0.037 * level * cos(stride)
    Body.position.x = 0.5 + 0.056 * reach + 0.094 * strike
    Body.rotation.set(
      TAU * roll + lean + 0.053 * sin(stride) * level,
      sway + 0.048 * coil - 0.032 * shake,
      slope + gait.pitch - 0.009 * clamp(acceleration, -4, 4) - 0.069 * (a.diveRate || 0),
      'YXZ'
    )
    Chest.rotation.set(
      0.022 * breath - 0.08 * spin,
      -sway * 1.66 - 0.06 * coil + 0.087 * shake,
      gait.flex + 0.013 * breath + 0.025 * chew
    )
    Neck.rotation.set(
      0.035 * sin(t * 0.92) - 0.074 * shake,
      0.238 * shake - 0.09 * coil - 0.23 * gaze + 0.036 * sin(t * 0.73 + 0.4 * breath),
      0.192 * tilt +
        0.065 * strike +
        0.082 +
        0.1 * swim -
        0.098 * submerged +
        0.085 * alert * (1 - support) +
        0.022 * breath +
        0.128 * chew -
        0.092 * reach +
        nod -
        0.56 * gait.pitch -
        0.69 * gait.flex
    )
    if (j) {
      // Drive the upper body out with the tail still pushing underwater.
      // The snout levels first as the breast settles back onto the surface.
      // A landing animal meets the bank with its forefeet. Limit the
      // nose-down angle so the long lower jaw clears the substrate.
      const thrust = lunge ? 0.156 * j.lift + 0.218 * j.pitch : max(-0.031, 0.101 * j.pitch)
      Body.position.y -= 0.042 * j.load + 0.034 * j.impact
      Body.rotation.z += thrust - gait.pitch * j.lift
      Chest.rotation.z += 0.19 * thrust - 0.061 * j.load
      Neck.rotation.z += 0.24 * thrust - 0.091 * j.impact
    }
    Skull.rotation.z = 0.005 * breath + (live ? 0.58 : 0.46) * jaw + gape + 0.125 * tilt
    Jaw.rotation.z = -0.012 - 0.31 * jaw - 0.006 * breath - 0.19 * gape
    if (variant) {
      if (gharial) {
        // A lateral sweep brings a fish into line with the long tooth rows.
        // Follow with a small toss rather than twisting the narrow snout.
        const sweep = live ? 0.27 * sin(PI * strike) * (1 - smooth(eat * 12)) : 0
        Neck.rotation.y += sweep + 0.046 * sin(wave * 0.72) * swim * (1 - strike)
        Neck.rotation.z += 0.12 * tilt - 0.055 * swim
        Skull.rotation.z *= 0.62
        Jaw.rotation.z *= 0.7
      } else if (alligator) {
        Skull.rotation.z *= 0.87
        Jaw.rotation.z *= 1.19
        Neck.rotation.z += 0.05 * swim * alert
      } else {
        Neck.rotation.z += 0.058 * reach
      }
    }
    // Tuck the snout toward the spin axis before going belly-up. On land
    // the shoulders lift slightly to clear the bank as the legs fold in.
    if (spin) {
      Neck.rotation.z *= 1 - spin
      Neck.rotation.y *= 1 - spin
      Chest.rotation.z *= 1 - spin
    }
    // During the last two metres solve the look direction from the actual
    // neck joint. This removes yaw from steering and the swimming wave, and
    // places the prey midway between the open jaws as the head comes down.
    const m = a.meal
    const midpoint = 0.5 * (Skull.rotation.z + Jaw.rotation.z)
    // Draw the grip toward the throat only once the head has tipped back.
    const draw = (mealBite?.swallow || 0) * smooth((1 - eat) / 0.09)
    const length = ((variant ? crocodilians[variant].mouth : 0.93) - Skull.position.x) * (1 - 0.51 * draw)
    feedPoint.position.x = Skull.position.x + length * cos(midpoint)
    feedPoint.position.y = -0.034 + length * sin(midpoint)
    if (m && m.stage !== 'flight' && !m.winner && eat < 0.11) {
      const px = m.x - x,
        pz = m.z - z
      const ahead = px * dx + pz * dz
      const across = pz * dx - px * dz
      const gap = Math.hypot(px, pz) - feedPoint.position.x * 1.244 - 0.99
      const gain =
        smooth(1.65 - gap) * smooth((0.96 - abs(Math.atan2(across, ahead))) / 0.7) * (1 - smooth(eat / 0.11))
      if (gain > 0) {
        // Aim at the body above the prey's ground origin.
        const chest = m.food === 'Goat' ? 0.49 : m.food === 'Live chicken' ? 0.262 : 0
        const height = chest / (root.scale.x * (root.parent?.scale.x || 1))
        target
          .set(ahead, m.y + height - y, across)
          .sub(Body.parent.position)
          .divideScalar(Body.parent.scale.x)
          .sub(Body.position)
          .applyQuaternion(inverse.copy(Body.quaternion).invert())
          .sub(Chest.position)
          .applyQuaternion(inverse.copy(Chest.quaternion).invert())
          .sub(Neck.position)
        const heading = -Math.atan2(target.z, target.x)
        const angle =
          Math.atan2(target.y, Math.hypot(target.x, target.z)) -
          Math.atan2(feedPoint.position.y, feedPoint.position.x)
        Neck.rotation.y += gain * (clamp(heading, -0.48, 0.48) - Neck.rotation.y)
        Neck.rotation.z += gain * (clamp(angle, -0.225, 0.36) - Neck.rotation.z)
      }
    }
    const blink = max(spin, Math.pow(max(0, cos(t * 1.13 + 2.7)), 208))
    EyeL.scale.y = EyeR.scale.y = 1 - 0.85 * blink
    EyeL.position.z = -0.109 + 0.015 * blink
    EyeR.position.z = 0.109 - 0.015 * blink
    // Combine a lateral wave with a chain of short floor probes so the tip
    // trails along the shore even while the front half is already afloat.
    let tx = -0.36,
      tz = 0,
      ty = rise - 0.52 * Body.rotation.z + 1.244 * heave + height
    let bend = sway,
      pitch = Body.rotation.z
    for (let i = 0; i < tail.length; i++) {
      const f = i / (tail.length - 1)
      const amp =
        0.013 + 0.088 * level + swim * (gharial ? 1.22 : alligator ? 0.89 : 1) * (0.073 + move * 0.112)
      history[i] = damp(history[i], i ? history[i - 1] : turn, 6.3 + v * 3, dt)
      tail[i].rotation.y =
        amp *
          (0.65 + 0.79 * f) *
          ((1 - swim) * sin(stride * 0.5 - i * 0.38 + 0.32 * t) + swim * sin(wave - i * 0.58)) -
        0.112 * history[i] * (1 - 0.35 * f)
      bend += tail[i].rotation.y
      tx -= 0.305 * cos(bend)
      tz += 0.305 * sin(bend)
      // The lifting wave trails the pelvis down the tail. Keep the tip
      // low as the hind toes leave the ground, then carry it over the bank.
      const trail = smooth(cos(stride - TAU * (0.146 + 0.035 * i)))
      const base = floor(tx, tz) + 0.093 * swim + 0.125 * gait.bound * (1 - f) * trail
      const incline = clamp((ty - base) / 0.46, -0.46, 0.46)
      tail[i].rotation.z = clamp(incline - pitch, -0.23, 0.23)
      pitch += tail[i].rotation.z
      ty -= 0.305 * sin(pitch)
    }
    feet.place(dt, a, fold, gait)
  }
}

function sharkSwim(bones, id, feedPoint, membrane) {
  const hammer = id === 'hammerhead'
  const tiger = id === 'tigerShark'
  const size = requiemScale[id]
  // Peak curvature, onset along the spine, wave delay, beat/speed factor.
  // The bull drives from its deep trunk. The tiger's longer upper lobe
  // sweeps a broader arc and stays under power during descents.
  const [bendMax, onset, delay, cadence] = {
    shark: [0.68, 1.74, 2.64, 0.92],
    hammerhead: [0.59, 1.22, 3.27, 1.08],
    bullShark: [0.642, 1.39, 3.11, 1.18],
    tigerShark: [0.613, 1.24, 3.32, 0.944],
  }[id]
  const { Body, Chest, Neck, Skull, Jaw, FinL, FinR, GillL, GillR } = bones
  const tail = Array.from({ length: 10 }, (_, i) => bones['Tail' + i])
  let phase = 0,
    bank = 0,
    flex = 0,
    amplitude = 0,
    power = 0,
    lastTime = 0,
    dorsum = 0,
    lock = 0,
    trim = 0,
    aim = 0
  // Sample the turn and the ascent as they travel along the animal.
  // A joint receives the previous joint's orientation after moving one
  // joint spacing, at any swimming speed. Store curvature in rad/m.
  const span = abs(tail[1].position.x) * (hammer || size ? 1 : 1.08)
  const arc = new Float32Array(10)
  const climb = new Float32Array(10)
  const gillBase = GillR.position.z
  function transport(distance, curve, pitch) {
    const steps = Math.ceil(distance / span)
    if (!steps) return
    const mix = distance / (steps * span)
    for (let n = 0; n < steps; n++) {
      for (let i = arc.length - 1; i >= 0; i--) {
        arc[i] += ((i ? arc[i - 1] : curve) - arc[i]) * mix
        climb[i] += ((i ? climb[i - 1] : pitch) - climb[i]) * mix
      }
    }
  }
  return (dt, a) => {
    const { time: t, speed, turn, bite, eat, acceleration = 0, gaze = 0, meal } = a
    // Send the climb through the existing vertebral history too. The tail
    // is still climbing when the nose tips down over the crest.
    const lift = a.leap?.lift || 0
    const pitch = clamp((a.pitch || 0) * (1 - lift * 0.66) + (a.leap?.pitch || 0), -0.81, 0.81)
    if (t < lastTime) {
      arc.fill(0)
      climb.fill(pitch)
      power = bank = flex = phase = amplitude = dorsum = aim = lock = trim = 0
    }
    const elapsed = max(dt, t - lastTime)
    lastTime = t
    const velocity = abs(speed)
    const moving = smooth(velocity / 1.25)
    const strike = meal?.live ? meal.strike || 0 : 0
    const feeding = meal?.stage === 'eat'
    // Approach with the jaw at prey depth. Shifting the body pitch before
    // contact avoids pitching the head through the fish as the shark rises.
    if (meal?.stage === 'hunt' || (feeding && meal.age === 0)) {
      const range = Math.hypot(meal.x - a.x, meal.z - a.z)
      const dy = meal.y - a.y + (size ? 0.175 * size : hammer ? 0.17 : 0.27)
      trim = damp(
        trim,
        clamp(Math.atan2(dy, max(0.45, range - (size ? 0.27 * size : hammer ? 0.34 : 0.43))), -0.29, 0.29),
        28,
        dt
      )
      const bearing = Math.atan2(meal.z - a.z, meal.x - a.x) - a.yaw
      // Track the actual bearing through a jink. Fade the steering wave
      // along the front vertebrae while leaving thrust in the tail.
      const headTurn = Math.atan2(sin(bearing), cos(bearing))
      lock = damp(lock, smooth((5.1 - range) / 2.45) * smooth((1.73 - abs(headTurn)) / 1.08), 13, dt)
      aim = damp(aim, clamp(headTurn, -0.29, 0.29), 35, dt)
    } else {
      lock = damp(lock, 0, 4.7, dt)
    }
    // The hammerhead periodically glides banked, using its large dorsal
    // fin for lift. Level the cephalofoil when homing on a target.
    const roll =
      hammer && !meal
        ? moving * Math.tanh(2.25 * sin(t * 0.216 + 0.36 * sin(t * 0.13))) * smooth((t - 1.5) / 3.6)
        : 0
    dorsum = damp(dorsum, roll * (1 - smooth(abs(turn) / 0.37)) * (1 - lift), meal || lift ? 1.74 : 0.68, dt)
    power = damp(power, clamp(acceleration * 0.19 + abs(turn) * 0.34 + strike * 0.7, 0, 1), 5.6, dt)
    const surge = smooth(cruiseEffort(t))
    const shake = meal?.live
      ? sin(38 * eat + 2.1 * cos(12 * eat)) * smooth((eat - 0.054) * 14) * (1 - smooth((eat - 0.39) * 3.6))
      : 0
    const activity = min(1, abs(speed) / (hammer ? 4.75 : 5.6))
    // Let momentum carry a descending or decelerating animal between beats.
    const coast =
      clamp(0.59 * (1 - surge) - 0.6 * acceleration - 0.95 * pitch - 0.46 * power, 0, tiger ? 0.27 : 1) *
      (1 - activity)
    const drive = (0.82 + activity * 0.51 + 0.125 * surge) * (1 - 0.7 * coast) + 0.28 * power
    amplitude = damp(amplitude, drive * moving, 3.7, dt)
    // Do not freeze a bent tail at the end of a group of beats. Thrust
    // eases out first, then the beat frequency falls as the animal glides.
    const beat = (1.54 + cadence * velocity + 0.68 * power) * (1 - 0.32 * coast)
    phase += elapsed * beat * moving
    // Bank into the turn. Lateral acceleration is forward speed times
    // angular velocity, so a slow turn produces a shallow lean.
    const lateral = turn * velocity
    const desiredBank = Math.atan2(lateral, hammer ? 4.06 : 4.15) + 0.048 * gaze * moving
    const bankTarget = clamp(desiredBank, -0.62, 0.62) * (1 - 0.72 * lock)
    bank += clamp(damp(bank, bankTarget, 3.05, dt) - bank, -1.25 * dt, 1.25 * dt)
    flex = damp(flex, turn * moving, 5.7, dt)
    const curve = clamp(flex / max(1.21, velocity), -0.375, 0.375)
    if (elapsed > 0.3) {
      // The camera returned after several seconds of background motion.
      arc.fill(curve)
      climb.fill(pitch)
    } else transport(velocity * elapsed, curve, pitch)
    const glide = sin(phase) * (hammer ? 0.052 : 0.034) * amplitude
    const swallow = sin(PI * eat)
    const sweep = hammer
      ? 0.067 * sin(0.68 * phase - 0.73) * (1 - lock) * (1 - smooth(abs(turn))) * moving
      : 0
    const pitchTarget = pitch + 0.018 * cos(t * 0.82) + 0.044 * swallow
    const free = 1 - lock
    const target = lock * aim * (hammer ? 1.12 : 1)
    // Apply roll around the animal's inclined long axis. Rolling in
    // world space would swing the nose sideways every time it pitched up.
    const lean = bank * (1 - abs(dorsum)) + dorsum * 0.886 + 0.018 * sin(phase * 0.57) + 0.044 * shake
    Body.rotation.set(
      lean,
      (glide - 0.21 * curve) * free - 0.44 * target,
      pitchTarget + (trim - pitchTarget) * lock,
      'YZX'
    )
    const cosBank = cos(lean),
      sinBank = sin(lean)
    const chestBend = (0.54 * curve + 0.024 * gaze * moving) * free + 0.395 * target
    const neckBend = (0.64 * curve + 0.052 * gaze * moving) * free + 0.77 * target
    Chest.rotation.y = -0.68 * glide * free - chestBend * cosBank + 0.034 * shake
    Chest.rotation.z = chestBend * sinBank
    Neck.rotation.y = sweep + 0.112 * shake - 0.39 * glide * free - neckBend * cosBank
    Neck.rotation.z = neckBend * sinBank
    // Clamp once at contact, then compress the throat in two smaller pulses.
    const grip = feeding ? smooth(11 * eat) * (1 - smooth((eat - 0.43) * 4)) : 0
    const gulp = grip * (0.5 + 0.5 * cos(PI * eat * 8))
    const gape = clamp(bite * (1 - 0.62 * grip) + 0.102 * grip + 0.094 * gulp, 0, 1)
    // Protract the bite, then draw the lower jaw back with the swallow.
    if (size) {
      if (membrane) membrane.value = smooth((gape - 0.59) / 0.31)
      Jaw.position.x = size * (0.47 + 0.024 * gape - 0.01 * gulp)
      Jaw.position.y = size * (-0.144 - 0.017 * gape)
      Jaw.rotation.z = 0.014 - (tiger ? 0.754 : 0.698) * gape + 0.014 * cos(t * 2.25)
      Skull.rotation.z = 0.082 * gape + 0.017 * strike
      feedPoint.position.set(size * (0.73 - 0.09 * gulp), -size * (0.161 + 0.084 * gape), 0)
    } else {
      // Lead with the mandible. The cephalofoil remains nearly horizontal.
      Jaw.position.x = (hammer ? 0.39 : 0.735) + (hammer ? 0.017 : 0.031) * gape - 0.012 * gulp
      Jaw.position.y = (hammer ? -0.074 : -0.22) - (hammer ? 0.009 : 0.016) * gape
      Skull.rotation.z = (hammer ? 0.045 : 0.114) * gape + 0.017 * strike
      Jaw.rotation.z =
        (hammer ? 0.012 : 0.316) - (hammer ? 0.598 : 0.762) * gape + (hammer ? 0.011 : 0.028) * cos(t * 2.25)
      feedPoint.position.y = (hammer ? -0.094 : -0.191) - (hammer ? 0.08 : 0.068) * gape
      feedPoint.position.x = (hammer ? 0.703 : 0.98) - (hammer ? 0.08 : 0.108) * gulp
    }
    const flare =
      (0.006 * (1 + sin(t * 2.25)) + 0.012 * gape + 0.018 * gulp) * (hammer ? 0.38 : size ? 0.54 * size : 1)
    GillL.position.z = -gillBase - flare
    GillR.position.z = gillBase + flare
    const fin = 0.042 * sin(phase * 0.5) - 0.042 * swallow + 0.41 * pitch - 0.06 * power + 0.04 * shake
    const trimFin = -0.13 * bank + 0.12 * dorsum
    FinL.rotation.x = -fin + trimFin
    FinR.rotation.x = fin + trimFin
    // Tuck the inside fin and sweep both tips aft through acceleration.
    FinL.rotation.y = -0.069 * power + 0.075 * min(0, flex)
    FinR.rotation.y = 0.069 * power + 0.075 * max(0, flex)
    FinL.rotation.z = FinR.rotation.z = 0.075 * pitch - 0.041 * swallow
    // Drive the heading along the spine, then take differences to obtain
    // local joint angles. The previous beat travels aft under a new turn.
    let previousYaw = 0
    let previousPitch = pitch
    const stroke = min(1.21, amplitude) * (1 - 0.24 * abs(flex))
    for (let i = 0; i < tail.length; i++) {
      const f = (i + 1) / tail.length
      // The white keeps a stiffer trunk. The hammer starts its stroke
      // further forward. Both unload the fin just after the tail reverses.
      const envelope = bendMax * f ** onset
      const lag = f * delay
      const heading =
        stroke * (envelope * sin(phase - lag) - 0.265 * smooth((f - 0.77) / 0.23) * sin(phase - lag - 0.19))
      // Aft bones point along -X. Their positive local yaw therefore
      // brings the tail *inside* a positive turn, onto the previous path.
      // Undo the bank when translating that path into local yaw and pitch.
      const bend = span * arc[i] * (i ? 0.96 : 0.68)
      const rise = (climb[i] - previousPitch) * 0.88
      tail[i].rotation.y = heading - previousYaw + bend * cosBank + rise * sinBank
      tail[i].rotation.z = rise * cosBank - bend * sinBank
      previousYaw = heading
      previousPitch = climb[i]
    }
  }
}

// The white shark scan is quantized in model-space metres. Keep the
// original UV seams, rig weights and tooth rows while adding taper to
// the rostrum, breadth over the shoulders and finer edges on the fins.
function greatWhiteSurface(scene) {
  const mesh = scene.getObjectByName('great-white-shark_1')
  if (!mesh) return
  scene.updateMatrixWorld(true)
  const { skeleton } = mesh
  const bind = skeleton.bones[0].matrixWorld
    .clone()
    .multiply(skeleton.boneInverses[0])
    .multiply(mesh.bindMatrix)
  const inverse = bind.clone().invert()
  const { position } = mesh.geometry.attributes
  // New fin tips and snout extend beyond the original signed 16-bit box.
  const adjusted = new T.BufferAttribute(new Float32Array(3 * position.count), 3)
  const v = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = v.fromBufferAttribute(position, i).applyMatrix4(bind)
    const shoulder = smooth((x + 1.32) / 1.42) * smooth((1.88 - x) / 0.61)
    const fin = smooth((abs(z) - 0.49) / 0.77)
    const rostrum = smooth((x - 2.27) / 0.23)
    const dorsal = smooth((y - 1.3) / 0.46)
    v.x += 0.044 * rostrum - 0.094 * fin - 0.052 * dorsal
    v.y += 0.074 * dorsal - 0.061 * fin + 0.033 * shoulder * (y - 0.82) + 0.014 * rostrum
    v.z *= 1 + 0.052 * shoulder + 0.037 * fin - 0.18 * rostrum
    v.applyMatrix4(inverse)
    adjusted.setXYZ(i, v.x, v.y, v.z)
  }
  mesh.geometry.setAttribute('position', adjusted)
  mesh.geometry.computeBoundingBox()
  mesh.geometry.computeBoundingSphere()
  const mat = mesh.material
  mat.roughness = 0.425
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 whiteBind;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwhiteBind=position*2.5+vec3(0.,.085,0.);'
      )
    shader.fragmentShader =
      `
      varying vec3 whiteBind;
      float denticle(vec3 p) {
        p = fract(p*vec3(.103,.119,.131));
        p += dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 p=whiteBind;
      float lightness=dot(diffuseColor.rgb,vec3(.22,.72,.06));
      vec3 grey=vec3(lightness);
      // Blue-grey back with a warm, pale ventral side. Fine denticles
      // catch the light across the flank while the shark turns.
      diffuseColor.rgb=mix(diffuseColor.rgb,grey,.4)*vec3(1.02,1.025,1.);
      float dark=1.-smoothstep(.09,.52,lightness);
      float hide=smoothstep(-.22,.01,p.y)+smoothstep(.24,.45,abs(p.z));
      float speck=denticle(floor(p*vec3(139.,292.,314.)))-.5;
      diffuseColor.rgb+=vec3(.014,.018,.023)*dark*min(1.,hide);
      diffuseColor.rgb*=1.+.15*speck;
      float lateral=exp(-abs(p.y-.08-.045*sin(p.x*2.1))*156.)*smoothstep(.16,.51,abs(p.z));
      float fine=exp(-abs(p.y-.155+.039*sin(2.*p.x))*278.)*smoothstep(.55,.76,-p.x);
      float scar=(1.-smoothstep(.0,.114,abs(p.x-.84)))*exp(-abs(p.y+.21*p.x-.42)*207.);
      scar+=.76*(1.-smoothstep(.0,.08,abs(p.x-.86)))*exp(-abs(p.y+.19*p.x-.35)*202.);
      diffuseColor.rgb+=.026*lateral+.014*fine+.087*scar;
      vec2 sensors=p.xz*vec2(142.,124.);
      float pores=smoothstep(.6,.91,denticle(vec3(floor(sensors),1.3)))*(1.-smoothstep(.04,.21,length(fract(sensors)-.5)));
      diffuseColor.rgb*=1.-.48*smoothstep(2.17,2.41,p.x)*pores;
    `
      )
  }
  const teeth = scene.getObjectByName('great-white-shark_2')
  if (teeth) teeth.material.color.set(0xece0ca)
}
