// Look through the roosts into the main flight space. The eye positions are
// also the four vertices of the indoor boardwalk (see trails.js).
export const aviaryViews = [
  { name: 'Archway', eye: [0, 1.91, 0], target: [4.4, 4.45, -9.7] },
  { name: 'Canopy', eye: [-6, 1.91, -10], target: [-12.3, 4.42, -17.1] },
  { name: 'Crossing', eye: [3, 1.91, -19], target: [-5.7, 4.82, -26.6] },
  { name: 'Lookout', eye: [7, 1.91, -28], target: [14.85, 4.46, -32.35] },
  { name: 'Skywatch', eye: [3, 1.91, -19], target: [-6, 8.2, -21] },
]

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
export function roosts(big) {
  const sites = []
  for (const [cx, cz, branches] of groves) {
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
