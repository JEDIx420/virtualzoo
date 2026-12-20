// Look through the roosts into the main flight space. The eye positions are
// also the four vertices of the indoor boardwalk (see trails.js).
export const aviaryViews = [
  { name: 'Archway', eye: [0, 1.91, 0], target: [2.6, 5.49, -11] },
  { name: 'Canopy', eye: [-6, 1.91, -10], target: [-12.4, 4.87, -17.9] },
  { name: 'Crossing', eye: [3, 1.91, -19], target: [-7, 5.6, -24.1] },
  { name: 'Lookout', eye: [7, 1.91, -28], target: [10.2, 4.87, -16.26] },
  { name: 'Overhead', eye: [3, 16.4, -19], target: [-0.3, 3, -21.3] },
  { name: 'Skywatch', eye: [3, 1.91, -19], target: [-6, 8.2, -21] },
]

// The boardwalk is shared. Look down into the nectar beds instead of up
// into the crowns. The last station uses a telephoto lens from the rail.
const gardenViews = [
  { name: 'Archway', eye: aviaryViews[0].eye, target: [1.9, 2.08, -4.5], zoom: 0.78 },
  { name: 'Meadow', eye: aviaryViews[1].eye, target: [-9.1, 1.85, -9.2], zoom: 0.68 },
  { name: 'Petals', eye: aviaryViews[2].eye, target: [-0.4, 1.86, -20.3], zoom: 0.62 },
  { name: 'Lookout', eye: aviaryViews[3].eye, target: [10.5, 1.9, -26.8], zoom: 0.69 },
  aviaryViews[4],
  { name: 'Macro', eye: [3, 2.12, -19], target: [-0.4, 1.57, -20.3], zoom: 0.32 },
]
export const viewsFor = (h) => (h.butterfly ? gardenViews : aviaryViews)

// One deadwood crown supports a small group of birds. For each fork, take
// the height of the talons, distance from the trunk and direction of growth.
// Birds can face either way across the branch.
const groves = [
  [
    6.2,
    -9.4,
    [
      ['scarlet', 'condor', 3.55, 2.26, 2.87],
      ['blue', null, 2.86, 1.5, 1.61],
      ['green', 'king', 3.85, 1.9, 0.34],
      ['palm', null, 2.95, 1.62, -2.5],
    ],
  ],
  [
    -14.65,
    -16.7,
    [
      ['toucan', 'griffon', 3.21, 2.3, 0.4],
      ['rainbow', null, 3.56, 1.18, 1.4],
      ['scarlet', null, 4.46, 1.54, -0.72],
      ['blue', null, 2.74, 1.75, 2.36],
    ],
  ],
  [
    -6.7,
    -27.7,
    [
      ['blue', 'king', 3.63, 2.2, 0.22],
      ['cobalt', null, 2.72, 1.53, 1.72],
      ['palm', 'beard', 3.22, 2.27, 2.72],
      ['scarlet', null, 3.42, 1.29, -1.31],
    ],
  ],
  [
    14.5,
    -34.7,
    [
      ['palm', 'beard', 3.81, 1.97, 2.36],
      ['green', null, 3.22, 1.59, 1.39],
      ['rainbow', null, 3.83, 1.72, 0.43],
      ['toucan', null, 2.47, 1.66, -3.08],
    ],
  ],
  [
    -10.2,
    -4.25,
    [
      ['green', 'griffon', 3.46, 1.45, 0.13],
      ['blue', null, 2.73, 1.88, 1.92],
    ],
  ],
  [
    13.5,
    -19.8,
    [
      ['scarlet', 'condor', 3.26, 1.79, 3.09],
      ['cobalt', null, 3.8, 1.61, -1.81],
    ],
  ],
  [
    -0.75,
    -35,
    [
      ['rainbow', null, 3.65, 1.58, 1.97],
      ['palm', null, 2.81, 1.86, 0.21],
    ],
  ],
]
// Open forks give the residents somewhere to land before a second bird
// departs. The habitat and the flight planner use identical grip points.
const empty = [
  [
    13.6,
    -10.6,
    [
      ['green', 'condor', 3.91, 2.22, 2.4],
      ['blue', null, 3.13, 1.89, -1.64],
    ],
  ],
  [
    -11.6,
    -22.1,
    [
      ['scarlet', 'king', 3.72, 2.22, 0.27],
      ['cobalt', null, 3.12, 1.88, -1.37],
    ],
  ],
  [
    -1.46,
    -30.9,
    [
      ['palm', 'beard', 3.37, 1.97, 0.69],
      ['rainbow', null, 3.85, 1.83, 2.28],
    ],
  ],
]
export function roosts(big, includeEmpty = false) {
  const sites = []
  for (const [cx, cz, branches] of includeEmpty ? [...groves, ...empty] : groves) {
    for (const [parrot, vulture, height, span, angle] of branches) {
      const id = big ? vulture : parrot
      if (!id) continue
      const x = cx + Math.cos(angle) * span,
        z = cz + Math.sin(angle) * span
      const yaw = angle + ((Math.sin(angle + cx) < 0 ? -1 : 1) * Math.PI) / 2
      sites.push([id, x, height, z, yaw, cx, cz])
    }
  }
  return sites
}
