import { climate } from './climate.js'

const { sin, cos, PI, hypot, max, min } = Math
const clamp = (x, a, b) => max(a, min(b, x))

// A private stream per individual. Decide only on arrival, loss of a route
// or a major lighting change, so frame rate and camera selection do not
// consume randomness. The encounter clock seeds a different visit each run.
function stream(a, h) {
  if (a.seed == null) {
    let seed = Math.round(a.time * 1000) + 7411 * ((a.index ?? -1) + 1)
    for (const c of h.variant || h.id) seed = Math.imul(31, seed) + c.charCodeAt(0)
    a.seed = seed >>> 0
  }
  return () => (a.seed = (Math.imul(a.seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

// Species preferences are soft weights, so two members of a pride can
// make different decisions in the same light. Dawn and dusk have equal
// light but different consequences for basking and leaving the water.
function preferences(h) {
  const sun = sin(((climate.hour - 6) * PI) / 12)
  const light = clamp(0.5 + 2.35 * sun, 0, 1)
  const heat = max(0, sun) ** 2 * (1 - 0.72 * climate.cloud)
  const twilight = Math.exp(-sun * sun * 6)
  if (h.wet) {
    const hippo = h.id === 'hippo'
    const morning = climate.hour < 12
    return {
      active: hippo ? 0.95 - 0.76 * light : 0.83 - 0.53 * light + 0.11 * twilight,
      water: hippo
        ? 0.06 + 0.93 * light
        : clamp(0.96 - (morning ? 0.89 : 0.58) * light + 0.44 * heat + 0.25 * climate.rain, 0, 1),
    }
  }
  if (h.bear)
    return { active: (h.id === 'blackBear' ? 0.23 + 0.44 * light : 0.56) + 0.37 * twilight - 0.21 * heat }
  if (h.id === 'elephant') return { active: 0.48 + 0.35 * light + 0.15 * twilight - 0.41 * heat }
  return { active: 0.92 - 0.47 * light - 0.36 * heat + 0.09 * twilight }
}

// The locations are feeding grounds, pools and resting sites, never an
// ordered itinerary. Recent visits, heading, terrain, neighbours and the
// light determine where to go. Jitter is local to a site, not to a frame.
function choose(h, a, sites, ground, leader) {
  const random = stream(a, h)
  const { active, water } = preferences(h)
  const cat = !h.model && (h.id === 'lion' || h.id === 'tiger')
  const hippo = h.id === 'hippo'
  const recent = (a.recent ??= [])
  const seekPool = h.wet && random() < water
  const digest = cat && a.meals && a.lastDigest !== a.meals
  if (digest) a.lastDigest = a.meals
  const candidates = sites.slice()
  // The dry shallows extend along the left bank. A hippo can graze along
  // this strip for much of the night without re-entering deep water.
  if (h.wet) candidates.push([-8.65, -5.37, 5], [-4.43, -5.05, 4], [-0.91, -4.88, 5], [4.9, -9.62, 4])
  else candidates.push([0.11, -9.6, 2], [9, -12, 2], [-5.8, -10.1, 3])
  let best = -Infinity,
    goal
  for (const [i, [sx, sz, stay]] of candidates.entries()) {
    const shelf = cat && sx === -2.75 && sz === -6.2
    const spread = shelf ? 0.17 : h.wet && sx < 0 && sz > -6 ? 0.65 : 1.74
    const x = sx + spread * (2 * random() - 1)
    const z = min(h.id === 'elephant' ? -4.8 : -4.09, sz + spread * (1.5 * random() - 0.75))
    const dx = x - a.x,
      dz = z - a.z,
      distance = hypot(dx, dz)
    const facing = (dx * cos(a.yaw) + dz * sin(a.yaw)) / max(distance, 0.01)
    if (h.wet && hypot(x + 8.6, z + 15.4) < 4.8) continue
    const wet = h.wet && ground(h, x, z) < -0.29
    const near = leader && hypot(x - leader.x, z - leader.z) < (h.wet ? 4.8 : 3.6)
    let score = random() * 3.25 + 0.89 * facing - 0.095 * distance
    if (recent.includes(i)) score -= 2.1
    if (distance < 3.1) score -= 5
    if (near) score -= 2.7
    if (h.wet && wet !== seekPool) score -= 5.1
    if (shelf) score += digest ? 20 : 1.78 * (1 - active)
    if (!h.wet && !cat && active < 0.4 && z < -10) score += 0.83
    if (score > best) {
      best = score
      goal = { x, z, i, stay, shelf, wet }
    }
  }
  recent.push(goal.i)
  if (recent.length > 3) recent.shift()
  const { x, z, stay, shelf, wet } = goal
  const pause = (shelf || random() > 0.54 * active) && (stay || random() > active * 0.61)
  const rest = cat && (shelf || (pause && random() < (1 - active) * 0.9 && z > -10.5))
  const forage = !wet && (hippo || h.bear || h.id === 'elephant') && pause && random() < 0.48 + active * 0.49
  let hold = pause ? (1.18 + stay * 0.51 + random() * 3.7) * (1.35 - active) : 0
  if (rest) hold = (5.6 + random() * 6.5) * (1.44 - active)
  if (forage) hold = (h.id === 'elephant' ? 5.9 : 3.6) + random() * 3.18
  if (hippo && wet && active < 0.4) hold += random() * 4.4
  if (h.id === 'elephant' && !forage && active < 0.53 && pause) hold += random() * 4.3
  const speed = 0.78 + 0.28 * active + random() * 0.14
  // Give long transfers a curved approach. Vary both apex and side so the
  // animal doesn't retrace its exact steps when it returns to a resource.
  const dx = x - a.x,
    dz = z - a.z,
    d = hypot(dx, dz)
  const lateral = (random() - 0.5) * min(d * 0.61, 5.8)
  const viaX = (x + a.x) * 0.5 - (lateral * dz) / max(d, 1)
  const viaZ = min(-4.64, (z + a.z) * 0.5 + (lateral * dx) / max(d, 1))
  const via = d > 5.3 && (!h.wet || hypot(viaX + 8.6, viaZ + 15.4) > 5)
  return {
    x,
    z,
    site: goal.i,
    hold,
    speed,
    rest,
    forage,
    via,
    viaX,
    viaZ,
    hour: climate.hour,
    until: a.time + (d / max(0.62, h.pace)) * 2.7 + 9 + max(0, a.wait),
  }
}

export function destination(a, h, sites, ground, leader) {
  const p = a.plan
  const hours = p ? Math.abs(((climate.hour - p.hour + 36) % 24) - 12) : 0
  if (!p || hours > 3 || a.time > p.until) {
    if (hours > 3) a.wait = min(a.wait, 1.2)
    a.plan = choose(h, a, sites, ground, leader)
  }
  const goal = a.plan
  if (goal.via && hypot(a.x - goal.viaX, a.z - goal.viaZ) < 1.86) {
    goal.via = false
    a.waypoint = (a.waypoint || 0) + 1
  }
  return goal
}

export function arrive(a, goal) {
  a.wait = goal.hold
  a.pause = goal
  a.plan = null
  a.waypoint = (a.waypoint || 0) + 1
}

export function foraging(a) {
  if (!a.pause?.forage || a.wait <= 0 || a.meal) return 0
  const t = a.pause.hold - a.wait
  return clamp(min(t, a.wait) / 0.87, 0, 1) * (0.86 + 0.14 * cos(t * 3.4))
}
