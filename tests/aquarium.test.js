import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, Ray, Vector3 } from 'three'
import { aquariumShell } from '../src/aquariumShell.js'
import { planTrails } from '../src/trails.js'
import { fullZoo } from './collection.mjs'

const tanks = planTrails(fullZoo.habitats).stops.filter((s) => s.h.ocean)
function shell(stops) {
  const panels = []
  for (const site of stops) {
    aquariumShell(
      (type, x, y, z, width, height, depth, spin) => {
        // The angled fins and light strips are decorative. The shell must
        // block sightlines into each tank even with those removed.
        if (type !== 'cladding' || spin) return
        const center = new Vector3(site.x + x, y, site.z + z)
        panels.push(new Box3().setFromCenterAndSize(center, new Vector3(width, height, depth)))
      },
      site,
      stops
    )
  }
  return (origin, destination) => {
    const from = new Vector3(...origin)
    const to = new Vector3(...destination)
    const ray = new Ray(from, to.clone().sub(from).normalize())
    const hit = new Vector3()
    return panels.some((p) => ray.intersectBox(p, hit) && from.distanceTo(hit) <= from.distanceTo(to))
  }
}

for (const stops of [tanks, tanks.slice(1, 2)]) {
  test(stops.length + ' aquarium bay(s) enclose the water on all sides and keep the walkway clear', () => {
    const blocks = shell(stops)
    const left = stops[0].x - 36
    const right = stops.at(-1).x + 36
    const z = stops[0].z
    for (const stop of stops) {
      const { x } = stop
      for (const dx of [-35.9, 0, 35.9]) {
        const centre = [x + dx, 2, z - 26]
        assert.ok(blocks([x + dx, 2, z - 81], centre))
        assert.ok(blocks([x + dx, 2, z + 13], centre))
        assert.ok(blocks([x + dx, 16, z - 26], centre))
      }
      assert.ok(!blocks([x, 1.96, z + 2], [x, 1, z - 20]), 'view blocked at the glass')
    }
    for (const edge of [left, right]) {
      const sign = edge === left ? -1 : 1
      for (const dz of [-69.7, -40, -1]) {
        assert.ok(blocks([edge + sign * 10, 1.96, z + dz], [edge - sign * 16, 3, z + dz]))
      }
    }
    for (const dz of [1.18, 3.15, 5.12]) {
      assert.ok(!blocks([left - 1, 1.96, z + dz], [right + 1, 1.96, z + dz]), 'blocked passage')
    }
  })
}
