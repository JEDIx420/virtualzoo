// Each action has a loading phase, a free or powered arc and a recovery.
// The rig and camera read height in enclosure metres. Keep the underlying
// terrain probes, waterline, shark depth and food simulation unmodified.
const { min, max, abs, sqrt, sin, PI } = Math
const unit = (n) => max(0, min(1, n))
const ease = (n) => unit(n) ** 2 * (3 - 2 * unit(n))

// [label, load, peak, recovery, forward effort, duration in water/on foot].
// A zero duration selects a gravity-driven flight.
const moves = {
  stag: ['Bound', 0.21, 1.21, 0.31, 0.82, 0],
  kangaroo: ['Hop', 0.16, 1.02, 0.28, 0.84, 0],
  zebra: ['Jump', 0.25, 0.69, 0.33, 0.67, 0],
  browse: ['Stretch', 0.58, 0, 0.78, 0, 0.99],
  tiger: ['Leap', 0.225, 0.91, 0.32, 0.81, 0],
  lion: ['Leap', 0.245, 0.8, 0.35, 0.79, 0],
  bear: ['Bound', 0.25, 0.36, 0.39, 0.68, 0],
  hop: ['Hop', 0.165, 0.145, 0.26, 0.59, 0],
  slide: ['Lunge', 0.21, 0.055, 0.23, 0.26, 0],
  lunge: ['Lunge', 0.19, 0.66, 0.38, 0.86, 0.81],
  surge: ['Surge', 0.32, 2.93, 0.46, 0.91, 2.54],
  push: ['Push off', 0.27, 0.33, 0.52, 0.76, 1.13],
  stamp: ['Stamp', 0.24, 0, 0.41, 0, 0.46],
  trunk: ['Raise trunk', 0.32, 0, 0.66, 0, 1.26],
}

function move(a, h) {
  if (h.grazer) return h.id === 'panda' ? 'bear' : h.id === 'giraffe' || h.id === 'camel' ? 'browse' : h.id
  if (h.ocean) return 'surge'
  if (h.bear) return 'bear'
  if (h.id === 'elephant') return 'trunk'
  if (h.id === 'hippo') return a.swim > 0.43 ? 'push' : 'stamp'
  if (h.id === 'crocodile') return a.swim > 0.45 ? 'lunge' : h.variant === 'gharial' ? 'slide' : 'hop'
  if (h.id === 'tiger' || h.id === 'lion') return h.id
}

export function leapLabel(a, h = a.h) {
  return moves[a.leap?.kind ?? move(a, h)]?.[0] ?? ''
}

export function triggerLeap(a, h = a.h) {
  if (a.leap || a.leapCooldown > 0 || a.meal || a.eat || a.roll) return false
  const kind = move(a, h)
  if (!kind) return false
  const [, load, peak, recovery, effort, duration] = moves[kind]
  const size = (a.scale || 1) * (h.id === 'crocodile' ? h.rigSize || 1 : 1)
  const surge = kind === 'surge'
  const power = h.id === 'blackBear' ? 1.16 : h.id === 'grizzly' ? 0.89 : h.reef ? 0.76 : 1
  // The aquarium ceiling is at y=12. Reserve room for a pitched snout,
  // dorsal fin and the ongoing depth controller over the entire stroke.
  const apex = surge ? max(0, min(peak * power, 9.1 - a.y)) : peak * size * power
  const flight = duration ? duration * sqrt(size) : sqrt((8 * apex) / 9.81)
  const windup = load * sqrt(size)
  const settle = recovery * sqrt(size)
  const reverse = a.speed < -0.1 && !surge
  a.leap = {
    kind,
    size,
    apex,
    windup,
    flight,
    settle,
    age: -0.44 * (a.rest || 0),
    speed: effort
      ? min(h.sprint, max(abs(a.speed), h.sprint * effort * sqrt(a.scale || 1) * (reverse ? 0.38 : 1)))
      : 0,
    reverse,
    height: 0,
    phase: 0,
    load: 0,
    impact: 0,
    lift: 0,
    pitch: 0,
    drive: 0,
  }
  return true
}

// Feed the impulse through the normal acceleration, collision, steering and
// bank limits. Preserve the direction of a backwards step at take-off.
export function leapSpeed(a, speed) {
  const j = a.leap
  if (!j?.speed || !j.drive) return speed
  const goal = (j.reverse ? -1 : 1) * max(abs(speed), j.speed)
  return speed + (goal - speed) * j.drive
}

export function updateLeap(a, dt) {
  const j = a.leap
  if (!j) {
    if (a.leapCooldown > 0) a.leapCooldown = max(0, a.leapCooldown - dt)
    return
  }
  const { kind, windup, flight, settle, apex } = j
  j.age += dt
  if (j.age <= 0) return
  const t = j.age - windup
  if (t >= flight + settle) {
    a.leap = null
    a.leapCooldown = max(0, (kind === 'surge' ? 0.85 : 0.22) - (t - flight - settle))
    return
  }
  const u = (j.phase = unit(t / flight))
  const load = unit(j.age / windup)
  const recovery = unit((t - flight) / settle)
  j.load = sin(PI * load ** 1.48) ** 2
  j.impact = sin(PI * recovery ** 0.64) ** 2
  j.drive = ease((load - 0.29) / 0.71) * (1 - ease((u - 0.76) / 0.24))
  // Transition the chest from climbing to landing before the hindquarters.
  // Keep the forelimbs free a little earlier and the hind limbs free later.
  j.lift = ease((load - 0.54) / 0.46) * (1 - ease(recovery / 0.56))
  j.pitch = j.lift * (1 - 2 * ease((u - 0.08) / 0.8))
  if (kind === 'surge' || kind === 'push' || kind === 'lunge') {
    // Buoyancy slows the return. A long snout traces a large arc so
    // start raising the shoulders before the body leaves the water
    // and continue lifting until the tail is driving at full power.
    const up = kind === 'surge' ? 0.49 : 0.42
    const x = u < up ? u / up : (1 - u) / (1 - up)
    const wet = kind === 'surge' ? 1 : ease(a.swim / 0.55)
    j.height = apex * ease(x) * (0.19 + 0.81 * wet)
    if (kind !== 'surge') {
      j.lift = ease((t + 0.56 * windup) / (0.56 * windup + 0.17 * flight)) * (1 - ease(recovery / 0.72))
      j.pitch = j.lift * (1 - 2 * ease((u - 0.12) / 0.69))
    } else {
      const slope = (u < up ? 1 / up : -1 / (1 - up)) * 6 * x * (1 - x)
      j.pitch = Math.atan2((slope * apex) / flight, max(2.55, abs(a.speed)))
      j.drive = ease(load) * (1 - ease((u - 0.68) / 0.32))
    }
  } else j.height = 4 * apex * u * (1 - u)
}
