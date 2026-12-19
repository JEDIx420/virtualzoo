import * as T from 'three'
import { roosts } from './aviaryLayout.js'
import { birdRig } from './flight.js'
import { aviarySound } from './aviarySound.js'
export { aviaryLandscape } from './aviaryLandscape.js'

const { PI, sin, cos } = Math
const tau = 2 * PI
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)

function circuit(id, i, big) {
  // Offset the loops vertically to leave open air between adjacent wings.
  // A low pass over the boardwalk precedes a climb along the outer trellis.
  const level = big ? i : i % 5
  const pair = big ? i : Math.floor(i / 5)
  const direction = level % 2 ? 1 : -1,
    shift = level * 1.719
  const x = level % 2 ? 1 : -1
  const radius = big ? 12.4 - 0.56 * level : 9.64 - 0.46 * level
  const knots = Array.from({ length: 12 }, (_, j) => {
    const a = (j * tau) / 12
    return v(
      x + (radius + 0.8 * sin(a * 3 + shift)) * cos(a),
      (big ? 4.98 + level * 1.69 : 4.83 + level * 1.38) +
        0.38 * cos(a * 2 + 0.16 * level) +
        0.67 * sin(a + 0.15 * level),
      -18.45 + (11.75 - 0.58 * level) * sin(a) + 0.97 * cos(2 * a + shift)
    )
  })
  const loop = new T.CatmullRomCurve3(knots, true)
  const length = loop.getLength()
  const { root, pose } = birdRig(id, true)
  const p = v(),
    dir = v(),
    ahead = v(),
    cross = v()
  const speed = big ? 5.1 + 0.18 * level : 5.21 + 0.24 * level
  const offset = level * 0.216 + pair * 0.348
  return {
    root,
    advance(t) {
      const distance = speed * (t + 0.108 * sin(t * 0.51 + shift))
      const u = ((((direction * distance) / length + offset) % 1) + 1) % 1
      loop.getPointAt(u, p)
      loop.getTangentAt(u, dir).multiplyScalar(direction)
      loop.getTangentAt((u + 0.041 * direction + 1) % 1, ahead).multiplyScalar(direction)
      const bank = T.MathUtils.clamp(
        Math.atan2(-cross.crossVectors(dir, ahead).y, dir.dot(ahead)) * 1.16,
        -0.56,
        0.56
      )
      const time = t + i * 7.29
      root.position.copy(p)
      // A slow lateral drift breaks up successive passes over the same trees.
      // Apply it to position and heading so the beak stays aligned in a bank.
      root.position.x += 0.66 * sin(0.26 * time)
      root.position.z += 0.43 * cos(0.33 * time)
      root.position.y += 0.032 * sin(time * 4.91)
      dir.x += (0.66 * 0.26 * cos(0.26 * time)) / speed
      dir.z -= (0.43 * 0.33 * sin(0.33 * time)) / speed
      dir.normalize()
      root.rotation.set(bank, -Math.atan2(dir.z, dir.x), Math.asin(dir.y), 'YZX')
      pose(time, bank)
    },
  }
}

export function createAviary(h) {
  const big = h.id === 'vultures'
  const root = new T.Group()
  root.name = big ? 'Vulture eyrie' : 'Macaw canopy'
  const residents = roosts(big).map(([id, x, y, z, angle], i) => {
    const { root: bird, pose } = birdRig(id)
    bird.position.set(x, y, z)
    bird.rotation.y = -angle
    root.add(bird)
    let callStart = -Infinity,
      duration = 0,
      clock = 0
    return {
      root: bird,
      call(seconds) {
        callStart = clock
        duration = seconds
      },
      advance(t) {
        clock = t
        const since = t - callStart
        const voice =
          since < duration ? (0.56 + 0.44 * sin(since * 17)) * Math.min(1, (duration - since) * 12) : 0
        pose(t * (1 + 0.1 * sin(i * 2.1)) + i * 5.12, 0, voice)
      },
    }
  })
  const airborne = big
    ? ['condor', 'king', 'griffon', 'beard', 'condor', 'griffon']
    : [
        'blue',
        'scarlet',
        'green',
        'palm',
        'cobalt',
        'scarlet',
        'blue',
        'toucan',
        'green',
        'rainbow',
        'blue',
        'palm',
        'scarlet',
        'green',
      ]
  const flyers = airborne.map((id, i) => circuit(id, i, big))
  flyers.forEach(({ root: bird }) => root.add(bird))
  const birds = residents.concat(flyers)
  function update(dt, a) {
    birds.forEach(({ advance }) => advance(a.time))
  }
  update(0, { time: 0 })
  return { root, update, ...aviarySound(big, residents, flyers) }
}

export { aviaryViews, roosts } from './aviaryLayout.js'
