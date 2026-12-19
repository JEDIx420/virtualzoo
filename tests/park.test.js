import test from 'node:test'
import assert from 'node:assert/strict'
import { buildZoo, standardZoo } from '../src/exhibits.js'
import { fitMap, parkLayout } from '../src/park.js'

test('all entrances, section buttons and boardwalk stops have the same order', () => {
  const plan = parkLayout(standardZoo.habitats)
  assert.ok(plan.trail)
  assert.deepEqual(plan.zones, ['Crocodilians', 'Big cats', 'Giants', 'Aquarium'])
  assert.deepEqual(
    plan.stops.map((s) => s.zone),
    plan.zones.flatMap((z, i) => Array(i ? 2 : 4).fill(z))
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
