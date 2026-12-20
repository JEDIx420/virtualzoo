import { ground, damp, clamp, smooth } from './simulation.js'

// All distances are in enclosure metres. A calf can disappear into water
// that would leave the back of an adult visible.
function sizeOf(a) {
  return (a.scale || 1) * (a.h.rigSize || 1)
}

const threshold = (a) => (a.h.id === 'hippo' ? 1.72 : 0.73)
export function canDive(a) {
  if (!(a.h.id === 'hippo' || a.h.id === 'crocodile') || a.leap || a.meal || a.pose?.meal || a.eat || a.roll)
    return false
  return a.diving || -ground(a.h, a.x, a.z) >= threshold(a) * sizeOf(a)
}

export function toggleDive(a) {
  if (!canDive(a)) return false
  a.diving = !a.diving
  a.surfaceAt = a.diving ? a.time + (a.h.id === 'hippo' ? 18 : 24) : undefined
  a.breathTime = 0
  return true
}

// Leave time between breaths and phase each resident independently. Feeding,
// an approaching bank or a push-off takes priority over an ongoing dive.
export function advanceDive(a, floor, dt, playing, meal) {
  const depth = -floor / sizeOf(a)
  const hippo = a.h.id === 'hippo'
  const ready = threshold(a)
  if (meal || a.leap || depth < ready - 0.12 || (a.diving && a.time >= a.surfaceAt)) {
    a.diving = false
    a.surfaceAt = undefined
    a.breathTime = 0
  }
  if (!a.diving && !playing && !meal && !a.leap && depth >= ready) {
    a.breathTime = (a.breathTime || 0) + dt
    const phase = (a.index ?? -1) * 2.73 + 0.17 * a.x + 0.38 * a.z
    if (a.breathTime > (hippo ? 10 : 12) + 3.7 * Math.sin(phase)) {
      a.diving = true
      a.breathTime = 0
      a.surfaceAt = a.time + (hippo ? 6.7 : 4.9) + 1.55 * Math.cos(phase + 0.33 * a.time)
    }
  }
  const previous = a.submersion || 0
  const target = a.diving ? smooth((depth - ready + 0.12) / 0.14) : 0
  // A critically damped descent avoids an abrupt first-frame sink. The
  // ascent leads with the nose. Surface quickly when a strike is imminent.
  const k = a.leap ? 13 : meal ? 7 : hippo ? 2.4 : 3.15
  a.ballast = damp(a.ballast || 0, target, k, dt)
  a.submersion = damp(previous, a.ballast, k, dt)
  a.diveRate = dt ? clamp((a.submersion - previous) / dt, -1, 1) : 0
}

export function crocWaterline(a, floor, dt, playing, meal) {
  const size = sizeOf(a)
  a.swim = smooth((0.03 * size - floor) / (0.48 * size))
  advanceDive(a, floor, dt, playing, meal)
  const stalking = meal?.stage === 'hunt' && meal.stalk
  const s = a.scale || 1
  const distance = stalking ? Math.hypot(meal.x * s - a.x, meal.z * s - a.z) - a.h.reach : 0
  const ambush = 0.078 * smooth(distance - 0.9) + 0.17 * smooth((distance - 3) / 2.3)
  a.drift = damp(a.drift, size * ambush, 4, dt)
  const rest = -0.42 * size - a.drift + 0.018 * size * Math.sin(a.time * 1.68)
  const deep = Math.max(floor + 0.094 * size, -1.09 * size)
  a.y = Math.max(floor, rest + Math.min(0, deep - rest) * a.submersion)
}
