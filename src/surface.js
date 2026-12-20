// Use the same two scanned textures for the renderer and the locomotion
// probes. The first layer is the base and the second shows through in patches.
const banks = {
  gharial: ['coast_sand_02', 'dry_ground_01'],
  mugger: ['brown_mud_rocks_01', 'grass_ground'],
  alligator: ['forest_ground_04', 'brown_mud_rocks_01'],
}
const grazingGround = {
  zebra: ['grass_ground', 'dry_ground_01'],
  giraffe: ['dry_ground_01', 'grass_ground'],
  stag: ['grass_ground', 'forest_ground_04'],
  panda: ['forest_ground_04', 'brown_mud_rocks_01'],
  kangaroo: ['dry_ground_01', 'coast_sand_02'],
  camel: ['coast_sand_02', 'dry_ground_01'],
}
const soils = [
  ['coast_sand_02', 'grass_ground'],
  ['forest_ground_04', 'grass_ground'],
  ['dry_ground_01', 'brown_mud_rocks_01'],
  ['grass_ground', 'dry_ground_01'],
  ['brown_mud_rocks_01', 'coast_sand_02'],
]
const grizzly = ['brown_mud_rocks_01', 'grass_ground']
const blackBear = ['grass_ground', 'grass_ground']
export function terrainPair(h) {
  if (h.grazer) return grazingGround[h.id]
  if (h.id === 'grizzly') return grizzly
  if (h.id === 'blackBear') return blackBear
  return banks[h.variant] ?? soils[h.slot]
}

const medium = {
  coast_sand_02: 'sand',
  grass_ground: 'grass',
  dry_ground_01: 'earth',
  brown_mud_rocks_01: 'mud',
  forest_ground_04: 'earth',
}
const { sin, cos, hypot } = Math
export function surfaceAt(h, x, z, height) {
  if (h.rigScale) return surfaceAt(h.terrain, x * h.rigScale, z * h.rigScale, height * h.rigScale)
  const floodplain = h.wet || (h.grazer && hypot(x + 10, z + 10) < 4.6)
  if (h.ocean || (floodplain && height < 0)) return 'water'
  if (floodplain && height < 0.09) return 'mud'
  // Mirror groundShade's material mask, including its rough stone edge.
  const stripe =
    0.48 * sin(0.73 * x + sin(0.32 * z)) +
    0.27 * sin(z * 0.85 + x * 0.39) +
    0.29 * cos(1.9 * z - 0.86 * x) +
    0.1 * sin(4 * x + z * 4.7)
  if (
    (h.id === 'tiger' || h.id === 'lion') &&
    hypot((x + 2.75) / 3.55, (z + 6.2) / 2.5) + 0.15 * stripe < 0.87
  )
    return 'rock'
  const pair = terrainPair(h)
  return pair ? medium[pair[stripe + 0.028 * hypot(x, z) > 0.445 ? 1 : 0]] : 'earth'
}
