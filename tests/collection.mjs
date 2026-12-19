import { buildZoo, standardZoo } from '../src/exhibits.js'
export const fullZoo = buildZoo({
  title: 'Virtual Zoo',
  exhibits: [
    ...standardZoo.habitats.map((h) => h.key),
    'bullShark',
    'tigerShark',
    'grizzly',
    'brownBear',
    'blackBear',
    'aviary',
    'vultures',
    'anaconda',
    'reticulated',
    'rockpython',
    'cobra',
  ],
})

// Repeated pursuit and gait trials need the same position and velocity
// at the start of the next run. Advance only the digestion deadline.
// feeding.test.js exercises the full, unmodified interval in real steps.
export function digestBetweenTrials(a) {
  a.digestUntil = a.time
}
