// On entry the zoo is already active. Each choice specifies a starting
// position, yaw and seconds left at rest.
// The visitor only changes cameras. These are sampled once for the whole run.
const encounters = {
  crocodile: [
    [-2.5, -5.35, 0.11, 7],
    [-0.5, -5.2, 0.19, 2.7],
    [-3.8, -5.14, 0.18, 0],
  ],
  mugger: [
    [-2.4, -5.4, 0.31, 6],
    [3.8, -6.8, -0.29, 0],
    [-3.4, -6.05, 0.58, 0],
  ],
  alligator: [
    [-2.9, -5.56, 0.58, 3.8],
    [0.7, -8.94, 2.72, 0],
    [-0.8, -5.16, 0.13, 0],
  ],
  gharial: [
    [2.9, -6.76, 0.11, 0],
    [0.58, -8.95, 2.77, 2.4],
    [-1.2, -6.1, 0.32, 6],
  ],
  tiger: [
    [-2.75, -6.2, 0.75, 8.4],
    [0.6, -4.2, 0.38, 0],
    [-4.86, -6.57, 0.4, 0],
  ],
  lion: [
    [-2.75, -6.2, 0.29, 11],
    [-1.02, -4.11, 0.44, 0],
    [3.1, -4.6, 2.72, 3.6],
  ],
  elephant: [
    [-1.68, -6.62, 0.32, 0],
    [2.59, -6.51, 2.56, 6.9],
    [-4.8, -6.48, 0.46, 0],
  ],
  hippo: [
    [3.15, -6.09, 0.23, 5.6],
    [-0.1, -5.28, 0.34, 0],
    [-1.22, -5.28, 0.79, 6],
  ],
  shark: [
    [-5.98, -6.41, 0.08, 0],
    [1.69, -6.93, 2.98, 0],
    [-1.8, -7.81, 0.29, 0],
  ],
  hammerhead: [
    [-3.4, -7.07, 0.42, 0],
    [-5.71, -6.82, 0.08, 0],
    [-0.11, -6.5, 2.95, 0],
  ],
  bullShark: [
    [3.74, -6.13, 2.98, 0],
    [-2.46, -5.97, 0.04, 0],
    [0.88, -7.34, 0.31, 0],
  ],
  tigerShark: [
    [-4.04, -7.58, 0.28, 0],
    [2.63, -6.16, 3.09, 0],
    [-0.64, -6.32, -0.08, 0],
  ],
}

export function placeAnimal(a, random) {
  const { h } = a
  const choices = encounters[h.variant || h.id]
  const [x, z, yaw, hold] = choices[Math.floor(random() * choices.length)]
  const spread = () => random() - 0.5
  a.x = x + spread() * 0.49
  a.z = z + spread() * 0.37
  a.yaw = yaw + spread() * 0.28
  a.time = 1 + random() * 38
  a.wait = hold * (1 + spread() * 0.71)
  a.speed = hold ? 0 : h.pace * (0.73 + 0.29 * random())
  a.depth = 1.58 + spread() * 1.44
  a.rest = onLedge(a) ? 1 : 0
}

export function onLedge(a) {
  return !a.h.model && (a.h.id === 'tiger' || a.h.id === 'lion') && Math.hypot(a.x + 2.75, a.z + 6.2) < 0.74
}
