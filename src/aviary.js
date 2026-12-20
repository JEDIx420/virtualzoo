import * as T from 'three'
import { branchFlock } from './branchFlight.js'
import { birdRig } from './flight.js'
import { aviarySound } from './aviarySound.js'
export { aviaryLandscape } from './aviaryLandscape.js'

import { flightGroups } from './aviaryFlight.js'

export function createAviary(h, random = Math.random) {
  const big = h.id === 'vultures'
  const root = new T.Group()
  root.name = big ? 'Vulture eyrie' : 'Macaw canopy'
  const { birds: residents, update: move } = branchFlock(root, big, birdRig, random)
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
    move(a.time)
    fly(a.time)
  }
  update(0, { time: 0 })
  return { root, update, residents, flyers, ...aviarySound(big, residents, [...residents, ...flyers]) }
}

export { aviaryViews, viewsFor, roosts } from './aviaryLayout.js'
