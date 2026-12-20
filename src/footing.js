import { ground, clamp, smooth } from './simulation.js'
import { surfaceAt } from './surface.js'

// Half the support length and width in enclosure metres. Probe the actual
// footprint so calves can negotiate a different grade beside their mother.
const stances = {
  crocodile: [0.72, 0.57],
  elephant: [1.04, 0.39],
  hippo: [0.91, 0.38],
  bear: [0.58, 0.31],
  cat: [0.51, 0.19],
  zebra: [0.53, 0.14],
  giraffe: [0.68, 0.29],
  stag: [0.39, 0.13],
  panda: [0.36, 0.19],
  camel: [0.59, 0.19],
  kangaroo: [0.23, 0.16],
}
const resistance = { water: 1, mud: 0.89, sand: 0.56, rock: 0.22, grass: 0.06, earth: 0 }

export function footingPace(h, a, speed, dt) {
  if (h.ocean || h.aviary || h.snake || h.model || a.leap) return speed
  const heavy = h.id === 'elephant' || h.id === 'hippo'
  const stance = stances[h.id] || (h.bear ? stances.bear : stances.cat)
  const scale = (a.scale || 1) * (h.rigSize || 1)
  const length = stance[0] * scale
  const width = stance[1] * scale
  const c = Math.cos(a.yaw),
    s = Math.sin(a.yaw)
  // Look a fraction of a step ahead of the weight-bearing pair.
  const lead = clamp(speed * 0.14, -length * 0.55, length * 0.55)
  const x = a.x + c * lead,
    z = a.z + s * lead
  const front = ground(h, x + c * length, z + s * length)
  const back = ground(h, x - c * length, z - s * length)
  const left = ground(h, x + s * width, z - c * width)
  const right = ground(h, x - s * width, z + c * width)
  const grade = (front - back) / (2 * length)
  const bank = (left - right) / (2 * width)
  const medium = surfaceAt(h, x, z, ground(h, x, z))
  const loaded = 1 - smooth(a.swim || 0)
  // Uphill work and braking on a descent shorten the stride. Cross-slope
  // travel widens the tracks and soft ground needs more toe clearance.
  const climb = smooth((Math.abs(grade) - 0.025) / 0.26)
  const brace = smooth((Math.abs(bank) - 0.035) / 0.24)
  const loose = resistance[medium]
  const work = clamp(0.58 * climb + 0.42 * brace + 0.69 * loose) * loaded
  const uphill = grade * speed > 0
  const drag = (uphill ? 0.21 : 0.15) * climb + 0.08 * brace + (heavy ? 0.17 : 0.13) * loose
  // Filter across texture boundaries, never move a locked foot. Cadence
  // and swing height are relative to the individual rig's own stride.
  const k = a.footing ? 1 - Math.exp(-(heavy ? 5 : 8) * dt) : 1
  const f = (a.footing ??= { cadence: 1, lift: 1, width: 0, bank: 0, drag: 0 })
  f.cadence += k * (1 + 0.19 * work - f.cadence)
  f.lift += k * (1 + 0.46 * work - f.lift)
  f.width += k * (loaded * (0.048 * brace + 0.021 * loose) - f.width)
  f.bank += k * (loaded * clamp(bank * 0.57, -0.13, 0.13) - f.bank)
  f.drag += k * (Math.min(0.34, drag) - f.drag)
  // Ground resistance fades as the animal becomes buoyant. Keep the
  // final lunge fast enough to intercept a moving target.
  const burst = smooth((Math.abs(speed) / h.sprint - 0.53) / 0.32)
  return speed * (1 - f.drag * loaded * (1 - 0.68 * burst))
}
