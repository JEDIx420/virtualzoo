import { buildZoo, standardZoo } from '../src/exhibits.js'
export const fullZoo = buildZoo({
  title: 'Virtual Zoo',
  exhibits: [
    ...standardZoo.habitats.map((h) => h.key),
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
