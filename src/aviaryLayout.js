import { flocks } from './flight.js'

export const aviaryViews = [
  { name: 'Archway', eye: [0, 1.91, 0], target: [1.4, 2.18, -3.55] },
  { name: 'Canopy', eye: [-6, 1.91, -10], target: [-8.42, 2.34, -11.92] },
  { name: 'Crossing', eye: [3, 1.91, -19], target: [1.12, 1.96, -21.4] },
  { name: 'Lookout', eye: [7, 1.91, -28], target: [9.6, 2.08, -29.8] },
  { name: 'Skywatch', eye: [3, 1.91, -19], target: [-5.95, 7.58, -22.45] },
]

// Each perch faces across the line of sight. The roost cylinders run
// perpendicular to the breast so that all four toes close on the wood.
export function roosts(big) {
  const foreground = big ? ['condor', 'griffon', 'king', 'beard'] : ['scarlet', 'toucan', 'blue', 'palm']
  const sites = foreground.map((id, i) => {
    const [x, y, z] = aviaryViews[i].target
    return [id, x, y - flocks[id][8] * (big ? 0.32 : 0.285), z, [2.84, 0.22, 0.24, 2.96][i]]
  })
  sites.push(
    ...(big
      ? [
          ['king', 4.27, 2.74, -4.56, 2.82],
          ['beard', -11.3, 3.05, -10.46, 0.86],
          ['condor', -1.9, 2.51, -23, 1.25],
          ['griffon', 13.1, 2.51, -29.8, 2.92],
          ['king', -11.52, 2.3, -25.2, 0.19],
        ]
      : [
          ['blue', 2.13, 1.73, -3.4, 2.49],
          ['green', 0.64, 2.31, -4.7, 0.68],
          ['palm', 3.13, 2.41, -3.9, 2.35],
          ['rainbow', -8.98, 1.75, -11.41, 0.16],
          ['toucan', -8.12, 1.87, -12.79, 1.21],
          ['scarlet', -9.31, 2.33, -12.32, 0.94],
          ['cobalt', 0.35, 1.54, -21.38, 0.73],
          ['green', 1.68, 1.93, -22.48, 1.22],
          ['scarlet', -0.71, 2.24, -21.81, 0.73],
          ['palm', 10.42, 2.07, -29.19, 2.24],
          ['rainbow', 8.85, 2.34, -30.28, 2.5],
          ['blue', 10.88, 1.15, -30.2, 2.69],
          ['green', -7.62, 3.32, -5.18, 0.38],
          ['blue', 1.8, 2.82, -13.72, 2.98],
          ['cobalt', 3.16, 3.21, -13.19, 2.03],
          ['palm', -5.54, 2.72, -15.81, 0.97],
          ['rainbow', 7.27, 1.55, -17.9, 3.35],
          ['scarlet', 9.13, 1.93, -17.48, 2.9],
          ['green', 12.94, 3.36, -20.1, 2.06],
          ['toucan', -9.62, 2.93, -19.52, 0.39],
          ['blue', 3.62, 2.75, -30.83, 1.25],
          ['rainbow', -0.12, 2.17, -26.33, 0.27],
        ])
  )
  return sites
}
