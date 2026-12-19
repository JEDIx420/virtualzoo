import * as T from 'three'
import { roosts } from './aviaryLayout.js'
import { birdRig } from './flight.js'
import { aviarySound } from './aviarySound.js'
export { aviaryLandscape } from './aviaryLandscape.js'

import { flightGroups } from './aviaryFlight.js'
import { climate } from './climate.js'
const { sin } = Math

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
        pose(t * (1 + 0.1 * sin(i * 2.1)) + i * 5.12, 0, voice, 0, 1 - climate.day)
      },
    }
  })
  const airborne = big
    ? ['condor', 'king', 'griffon', 'beard', 'condor', 'griffon', 'king']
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
        'cobalt',
        'rainbow',
        'palm',
        'blue',
      ]
  const { flyers, update: fly } = flightGroups(airborne, big, birdRig)
  flyers.forEach(({ root: bird }) => root.add(bird))
  function update(dt, a) {
    residents.forEach(({ advance }) => advance(a.time))
    fly(a.time)
  }
  update(0, { time: 0 })
  return { root, update, ...aviarySound(big, residents, flyers) }
}

export { aviaryViews, roosts } from './aviaryLayout.js'
