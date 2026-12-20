import * as T from 'three'
import { plant } from './botany.js'
import { ground, extent } from './simulation.js'

// Canopy, foliage, stone, grass and seed. The same footprint has six different
// ecotones, from a humid bamboo grove to the open sand around a desert spring.
const palettes = {
  zebra: ['acacia', 0xffdf8a, 0xe8be94, 0xd4bd66, 201],
  giraffe: ['acacia', 0xf0ca6d, 0xffb67a, 0xbea358, 506],
  stag: ['tree', 0xb5d18c, 0xaab5a1, 0x85aa57, 170],
  panda: ['bamboo', 0xb6dd7b, 0x8b9d91, 0x759c41, 698],
  kangaroo: ['scrub', 0xaecc95, 0xe28852, 0xccab64, 334],
  camel: ['palm', 0xb5cc77, 0xe0a868, 0xa89c54, 812],
}

export function grassland(h, data, add, random) {
  const [tree, leaf, stone, grass, seed] = palettes[h.id]
  const rnd = random(seed)
  const { width, depth } = extent(h)
  const side = width / 2
  const forest = h.id === 'stag' || h.id === 'panda'
  const desert = h.id === 'camel'
  const dry = desert || h.id === 'kangaroo'
  const spin = () => rnd(0, 2 * Math.PI)
  const tint = (base) => new T.Color(base).multiplyScalar(rnd(0.74, 1.22))
  const floor = (x, z) => ground(h, x, z)
  if (tree === 'bamboo') {
    data.geo.cane ??= new T.CylinderGeometry(0.059, 0.097, 8, 9)
    data.mats.cane ??= new T.MeshStandardMaterial({ map: data.textures.rough_wood_Diffuse, color: 0xcfea7a })
  }

  function bamboo(x, z) {
    for (let k = 0; k < 7; k++) {
      const cx = x + rnd(-1.3, 1.3),
        cz = z + rnd(-1.6, 1.6),
        r = rnd(0.84, 1.72)
      const y = floor(cx, cz)
      add('cane', cx, y + 3.62 * r, cz, 1.16, r, 1, spin(), tint(leaf), rnd(-0.09, 0.09))
      for (let n = 0; n < 2; n++)
        plant(add, 'bamboo', cx, y + (4 + 2.66 * n) * r, cz, 1.34, 1.76, 1.34, spin(), tint(leaf))
    }
  }
  // Timber shade deck with deep eaves at the back of the paddock.
  const roof = floor(13, -50) + (h.id === 'giraffe' ? 6.7 : 4.6)
  for (const x of [8, 13, 18]) {
    for (const z of [-47, -53]) {
      const base = floor(x, z) - 0.32
      add('timber', x, (roof + base) / 2, z, 0.38, roof - base, 0.38)
      add('iron', x, roof - 0.36, z, 0.44, 0.23, 0.44)
    }
    add('oak', x, roof, -50, 0.37, 0.32, 8.5)
  }
  for (let i = 0; i < 26; i++) add('timber', 13, roof + 0.25, -54.2 + 0.336 * i, 13.3, 0.2, 0.29)
  for (const z of [-47, -53]) add('oak', 13, roof - 0.13, z, 12.2, 0.32, 0.33)

  // Leave the continuous running field free of solid scenery. Break up the
  // rear fence with outcrops and vary the tree line at either side of it.
  for (let j = 0; j < 66; j++) {
    const x = j < 26 ? rnd(-side + 4, side - 4) : (j % 2 ? -1 : 1) * rnd(side - 5.7, side - 2.8)
    const z = j < 26 ? rnd(2, 9) - depth : rnd(4 - depth, -4)
    if (z < -44 && x > -16 && x < 22) continue
    const r = rnd(1.1, 3.8)
    const cliff = j % 3 === 0 || dry
    add(
      cliff ? 'cliff' : 'stone',
      x,
      floor(x, z) - r * 0.19,
      z,
      r,
      r * rnd(0.65, dry ? 1.83 : 1.24),
      r * 0.95,
      spin(),
      tint(stone),
      rnd(-0.23, 0.23)
    )
  }
  for (let i = 0; i < 42; i++) {
    const x = i < 16 ? i * 4.16 - 31 : (i % 2 ? -1 : 1) * rnd(side - 6, side - 2)
    const z = i < 16 ? rnd(-58, -56) : rnd(-53, -3)
    if (x > -14 && x < -2 && z < -52) continue
    if (desert && i % 5 !== 1) continue
    if (!forest && !desert && i % (tree === 'acacia' ? 3 : 2) === 1) continue
    if (tree === 'bamboo' && i % 3 !== 0) {
      bamboo(x, z)
    } else {
      const r = rnd(2.2, 3.68)
      const species = tree === 'bamboo' ? 'tree' : tree === 'scrub' && i % 5 === 0 ? 'acacia' : tree
      plant(
        add,
        species,
        x,
        floor(x, z) - 0.21,
        z,
        r,
        r * (forest || h.id === 'giraffe' ? 1.39 : 1),
        r,
        spin(),
        tint(leaf)
      )
    }
  }
  // Keep some canopy in the visitor's sightline without planting in
  // running space. Banks of taller grass break up the distant service fence.
  for (let j = 0; j < 14; j++) {
    const x = j < 7 ? -24 + 2.1 * j : 3 + 2.7 * (j - 7)
    const z = rnd(-46, -42.6)
    if (h.id === 'panda') {
      bamboo(x, z)
    } else if (forest || j === 3 || j === 9 || (dry && j === 5)) {
      const s = rnd(1.5, 2.5)
      plant(add, tree, x, floor(x, z) - 0.15, z, s, s * (dry ? 1.07 : 1.6), s, spin(), tint(leaf))
    }
    for (let k = 0; k < 6; k++) {
      const px = x + rnd(-1.1, 1.1),
        pz = z + rnd(-1, 1)
      const r = rnd(0.8, 2.5)
      add(forest ? 'fern' : 'blades', px, floor(px, pz), pz, r, r * 1.9, r, spin(), tint(grass))
    }
  }
  // Short grass around the pond leaves unobstructed approaches for the herd.
  for (let j = 0; j < 72; j++) {
    const a = spin(),
      r = rnd(1.22, 1.56)
    const x = -10 + 4.04 * r * Math.cos(a),
      z = -10 + 3.28 * r * Math.sin(a)
    if (Math.abs(x) < 5 || Math.hypot(x + 10, z + 10) < 4.51) continue
    add('blades', x, floor(x, z) - 0.021, z, r, 0.56 * r, r, spin(), tint(0x809647))
  }
  // Soft cover thins out on the approaches to the spring and the keeper rail.
  const count = forest ? 2500 : desert ? 510 : 1960
  for (let j = 0; j < count; j++) {
    const x = rnd(-34.7, 34.7),
      z = rnd(-57.8, -1.26)
    if (Math.abs(x) < 4.1 && z > -15) continue
    const bank = Math.hypot(x + 10, z + 10)
    if (bank < 4.9) continue
    const border = Math.abs(x) > 27 || z < -43
    const near = bank < 6.3
    const patch = Math.sin(0.73 * x - 0.6 * z) + Math.cos(x * 0.38 + Math.sin(z * 0.79) * 1.8)
    if (!border && !near && (desert || patch < 0.36)) continue
    const r = rnd(0.62, 1.71)
    const y = floor(x, z) - 0.029
    const color = tint(near ? 0x82954c : grass)
    add('blades', x, y, z, r * 1.42, r * (border ? 1.73 : near ? 0.91 : 0.48), r, spin(), color)
    if (!border && !dry && patch > 0.72) {
      const px = x + rnd(-0.41, 0.41),
        pz = z + rnd(-0.41, 0.41)
      add(
        forest && j % 3 === 1 ? 'fern' : 'blades',
        px,
        floor(px, pz) - 0.021,
        pz,
        r * 1.23,
        r * 0.59,
        r * 1.41,
        spin(),
        tint(grass)
      )
    }
    if (border && forest && j % 4 === 0)
      add(j % 12 ? 'fern' : 'bush', x, y, z, r, r * 1.66, r, spin(), tint(leaf))
    if (dry && j % 3 === 0) add('pebble', x, y, z, r * 0.26, r * 0.12, r * 0.16, spin(), tint(stone))
  }
}
