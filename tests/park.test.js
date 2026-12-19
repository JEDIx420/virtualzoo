import test from 'node:test'
import assert from 'node:assert/strict'
import { fullZoo } from './collection.mjs'
import { buildZoo, extent } from '../src/exhibits.js'
import { fitMap, parkLayout } from '../src/park.js'

test('all entrances, section buttons and boardwalk stops have the same order', () => {
  const plan = parkLayout(fullZoo.habitats)
  assert.ok(plan.trail)
  assert.deepEqual(plan.zones, [
    'Crocodilians',
    'Big cats',
    'Giants',
    'Aquarium',
    'Bears',
    'Aviaries',
    'Snakes',
  ])
  assert.deepEqual(
    plan.stops.map((s) => s.zone),
    plan.zones.flatMap((z, i) => Array([4, 2, 2, 4, 3, 2, 4][i]).fill(z))
  )
  for (const [w, h] of [
    [302, 326],
    [810, 280],
    [1180, 610],
    [1530, 832],
  ]) {
    for (const zone of plan.zones) {
      const points = plan.stops.filter((p) => p.zone === zone)
      const { zoom, x, y } = fitMap(points, w, h)
      assert.ok(zoom > 1 && zoom <= 4)
      for (const p of points) {
        const px = p.x * w * zoom + Math.max(w * (1 - zoom), Math.min(x, 0))
        const py = p.y * h * zoom + Math.max(h * (1 - zoom), Math.min(y, 0))
        assert.ok(px >= 20 && px <= w - 20 && py >= 20 && py <= h - 48, zone + ' has an unreachable target')
      }
    }
  }
})
test('a custom route labels only present sections and keeps duplicate exhibits separate', () => {
  const { habitats } = buildZoo({ title: 'Wetlands', exhibits: ['hippo', 'alligator', 'hippo'] })
  const plan = parkLayout(habitats)
  assert.equal(plan.trail, false)
  assert.deepEqual(plan.zones, ['Giants', 'Crocodilians'])
  assert.equal(new Set(plan.stops.map((s) => s.x + ',' + s.y)).size, 3)
  assert.deepEqual(fitMap([], 360, 485), { zoom: 1, x: 0, y: 0 })
})

test('one continuous network reaches every window, junction and aviary viewpoint without crossing a wall', () => {
  const { layout } = parkLayout(fullZoo.habitats)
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
  const { layout } = parkLayout(fullZoo.habitats)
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
  const { layout } = parkLayout(fullZoo.habitats)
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
