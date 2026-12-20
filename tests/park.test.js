import test from 'node:test'
import assert from 'node:assert/strict'
import { fullZoo } from './collection.mjs'
import { buildZoo, extent } from '../src/exhibits.js'
import { mapPages } from '../src/park.js'
import { planTrails } from '../src/trails.js'

test('the nine map pages cover all 28 numbered windows exactly once, with distinct art', () => {
  const { habitats } = fullZoo
  const pages = mapPages(habitats)
  assert.deepEqual(
    pages.map((p) => p.name),
    [
      'Crocodiles',
      'Big cats',
      'Giants',
      'Aquarium',
      'Bears',
      'Aviaries',
      'Snakes',
      'Grasslands',
      'World trail',
    ]
  )
  assert.deepEqual(
    pages.map((p) => p.indices.length),
    [4, 2, 2, 4, 3, 3, 4, 3, 3]
  )
  const trail = planTrails(habitats)
  assert.ok(trail.standard)
  assert.deepEqual(
    pages.flatMap((p) => p.indices),
    trail.stops.map((s) => s.i)
  )
  for (const { name, indices } of pages) {
    for (const i of indices) {
      assert.equal(trail.stops[i].zone, name === 'Crocodiles' ? 'Crocodilians' : name)
      assert.equal(habitats[i].mapArt, 'map/' + habitats[i].key + '.webp')
    }
  }
})

test('custom routes keep unique visits, split long sections and support local art', () => {
  const { habitats } = buildZoo({
    title: 'Wetlands',
    exhibits: [
      'hippo',
      { template: 'alligator', mapArt: 'art/gator.webp' },
      'hippo',
      'elephant',
      'elephant',
      { template: 'hippo', latin: 'Choeropsis liberiensis' },
    ],
  })
  assert.equal(planTrails(habitats).standard, false)
  assert.deepEqual(mapPages(habitats), [
    { name: 'Giants 1', indices: [0, 2, 3, 4] },
    { name: 'Giants 2', indices: [5] },
    { name: 'Crocodiles', indices: [1] },
  ])
  assert.equal(habitats[1].mapArt, 'art/gator.webp')
  assert.equal(habitats[5].mapArt, 'map/grove.webp')
  assert.throws(
    () => buildZoo({ title: 'Park', exhibits: [{ template: 'lion', mapArt: '../x.jpg' }] }),
    /mapArt/
  )
})

test('one continuous network reaches every window, junction and aviary viewpoint without crossing a wall', () => {
  const layout = planTrails(fullZoo.habitats)
  const key = (p) => p.map((c) => c.toFixed(4)).join(',')
  const links = new Map()
  const join = (p, q) => {
    if (!links.has(key(p))) links.set(key(p), new Set())
    links.get(key(p)).add(key(q))
  }
  let length = 0
  for (const { points, indoors } of layout.paths) {
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1],
        b = points[j]
      join(a, b)
      join(b, a)
      const distance = Math.hypot(b[0] - a[0], b[1] - a[1])
      length += distance
      const n = Math.ceil(distance * 2)
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[1] + ((b[1] - a[1]) * k) / n
        const [px, pz] = layout.constrain(x, z)
        assert.ok(Math.hypot(px - x, pz - z) < 1e-5)
        for (const s of layout.stops) {
          if (s.h.aviary && indoors) continue
          const e = extent(s.h)
          const gap = Math.hypot(
            Math.max(0, Math.abs(x - s.x) - e.width / 2),
            Math.max(0, z - s.z, s.z - e.depth - z)
          )
          assert.ok(gap > 2.55, s.h.name + ' blocked at ' + x + ',' + z)
        }
      }
    }
  }
  const seen = new Set([links.keys().next().value])
  for (const p of seen) for (const q of links.get(p)) seen.add(q)
  assert.equal(seen.size, links.size)
  assert.ok(length > 1900)
  for (const s of layout.stops) {
    assert.ok(seen.has(key([s.x, s.z + 3.15])), s.h.name)
    assert.equal(layout.nearest(s.x, s.z + 3.15), s.i)
    if (s.h.aviary) assert.ok(seen.has(key([s.x + 7, s.z - 28])))
  }
  for (const p of layout.junctions) assert.ok(seen.has(key(p)))
})

import { railPoint } from '../src/boardwalk.js'
import { climate } from '../src/climate.js'
test('railings stay outside walking width at each aviary turn', () => {
  const layout = planTrails(fullZoo.habitats)
  for (const { points, indoors } of layout.paths)
    if (indoors) {
      for (const side of [-1, 1])
        for (let j = 2; j < points.length; j++) {
          const a = railPoint(points, j - 1, side, 1.89),
            b = railPoint(points, j, side, 1.89)
          for (let k = 0; k <= 20; k++) {
            const { distance } = layout.project(
              a[0] + ((b[0] - a[0]) * k) / 20,
              a[1] + ((b[1] - a[1]) * k) / 20
            )
            assert.ok(distance >= 1.65)
          }
        }
    }
})
test('the corridor between sharks stays indoors in every season', () => {
  const layout = planTrails(fullZoo.habitats)
  const tanks = layout.stops.filter((s) => s.h.ocean)
  assert.deepEqual(
    tanks.map((s) => s.h.id),
    ['shark', 'hammerhead', 'bullShark', 'tigerShark']
  )
  for (const [i, s] of tanks.entries()) {
    if (i) assert.equal(s.x - tanks[i - 1].x, extent(s.h).width)
    assert.equal(s.z, 246)
    for (let dx = -35; dx <= 35; dx++) {
      assert.equal(layout.nearest(s.x + dx, 249.15), s.i)
      assert.ok(layout.project(s.x + dx, 249.15).distance < 1e-6)
    }
  }
  for (let x = 24; x <= 296; x++) assert.equal(layout.galleryLight(x, 249), 1)
  assert.equal(layout.galleryLight(13, 249), 0)
  assert.equal(layout.galleryLight(308, 249), 0)
})
test('one day spans several fronts, with independent manual overrides', () => {
  const c = { ...climate },
    states = new Set()
  let day = false,
    night = false
  for (let k = 0; k < 4320; k++) {
    c.advance(0.1)
    states.add(c.state)
    day ||= c.day === 1
    night ||= c.day === 0
  }
  assert.equal(states.size, 4)
  assert.ok(day && night)
  c.weather = 'Rain'
  c.lighting = 'Dusk'
  for (let k = 0; k < 40; k++) c.advance(0.1)
  assert.ok(c.rain > 0.95 && c.warm > 0.95)
})

import { gallery } from '../src/gallery.js'
import { grassland } from '../src/grasslands.js'
import { terrainPair, surfaceAt } from '../src/surface.js'
import { ground } from '../src/simulation.js'

test('the northern runs have separate soils, clear feeding bays and closed perimeters', () => {
  const grazers = fullZoo.habitats.filter((h) => h.grazer)
  assert.equal(grazers.length, 6)
  assert.equal(new Set(grazers.map((h) => terrainPair(h).join('/'))).size, 6)
  const random =
    (seed) =>
    (a = 0, b = 1) =>
      a + (b - a) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  // No canvas is needed for the sign faces in this geometry check.
  const document = globalThis.document
  globalThis.document = {
    createElement() {
      return {
        getContext() {
          return null
        },
      }
    },
  }
  try {
    for (const h of grazers) {
      const { width, depth } = extent(h)
      assert.deepEqual([width, depth], [72, 60])
      const panels = []
      const batch = () => ({ add: (...piece) => panels.push(piece), finish() {} })
      gallery(null, h, 0, {}, batch)
      const back = panels.filter(([key, , , z]) => key === 'stoneWall' && Math.abs(z + depth - 0.8) < 0.01)
      assert.equal(back.length, width / 4, h.id)
      for (const sign of [-1, 1]) {
        assert.ok(
          panels.some(
            ([key, x, , , , , d]) => key === 'stoneWall' && x === sign * (width / 2 - 0.2) && d === depth
          )
        )
      }
      assert.ok(!panels.some(([key, x, y, z, w]) => key === 'window' && Math.abs(x) - w / 2 < 3), h.id)
      assert.ok(
        panels.some(([key, x, y]) => key === 'oak' && Math.abs(x) < 3 && y < 1),
        h.id
      )
      assert.equal(surfaceAt(h, -10, -10, ground(h, -10, -10)), 'water')
      const data = { geo: {}, mats: {}, textures: { rough_wood_Diffuse: null } }
      grassland(
        h,
        data,
        (name, x, y, z) => {
          assert.ok(Number.isFinite(x + y + z), name)
          assert.ok(Math.abs(x) > 3 || z < -13, h.id + ' feeding lane')
          assert.ok(Math.hypot(x + 10, z + 10) > 4.5, h.id + ' drinking pool')
        },
        random
      )
    }
  } finally {
    if (document) globalThis.document = document
    else delete globalThis.document
  }
})
