import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { ocean } from '../src/ocean.js'

function tank(id, template) {
  const display = new T.Group(),
    water = new T.Group()
  const floor = new T.Mesh(template, new T.MeshStandardMaterial())
  display.add(floor, water)
  const tick = ocean(
    water,
    () => {},
    () => {},
    false,
    id
  )
  return { water, floor, tick }
}

function sand() {
  const bed = new T.PlaneGeometry(72, 70, 48, 32).rotateX(-Math.PI / 2).translate(0, -9.7, -35)
  bed.setAttribute(
    'color',
    new T.Float32BufferAttribute(new Float32Array(bed.attributes.position.count * 3), 3)
  )
  return bed
}
test('estuary banks and lagoon channel leave the original ocean mesh intact', () => {
  const template = sand()
  const original = template.attributes.position.array.slice()
  const estuary = tank('bullShark', template),
    lagoon = tank('tigerShark', template)
  assert.deepEqual(template.attributes.position.array, original)
  assert.ok(estuary.water.getObjectByName('Mangrove roots'))
  const box = ({ floor }) => new T.Box3().setFromObject(floor)
  assert.ok(box(estuary).max.y > -4)
  assert.ok(box(lagoon).min.y < -12)
  assert.ok(box(lagoon).max.y < -8)
  assert.notEqual(
    estuary.water.children[0].material.uniforms.coastalWater,
    lagoon.water.children[0].material.uniforms.coastalWater
  )
})
test('lagoon rays glide, dodge a shark, settle, and hold position when paused', () => {
  const lane = tank('tigerShark', sand()),
    control = tank('tigerShark', sand())
  const ray = lane.water.getObjectByName('Spotted eagle ray')
  const twin = control.water.getObjectByName(ray.name)
  const shark = { h: { ocean: true }, x: 0, y: 0, z: 0 }
  lane.tick(0)
  control.tick(0)
  Object.assign(shark, ray.position)
  for (let i = 1; i <= 16; i++) {
    lane.tick(i / 30, shark)
    control.tick(i / 30)
  }
  assert.ok(ray.position.distanceTo(twin.position) > 1)
  const paused = ray.position.clone()
  lane.tick(16 / 30)
  assert.ok(ray.position.equals(paused))
  for (let i = 17; i <= 240; i++) {
    lane.tick(i / 30)
    control.tick(i / 30)
  }
  assert.ok(ray.position.distanceTo(twin.position) < 0.01)
  assert.ok(ray.position.distanceTo(paused) > 5)
})
