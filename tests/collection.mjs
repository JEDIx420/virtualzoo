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
