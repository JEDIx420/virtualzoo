import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector4 } from 'three'
import { standardZoo } from '../src/exhibits.js'
import { ground, newAnimal, toss } from '../src/simulation.js'
import { surfaceAt } from '../src/surface.js'
import { createTracks } from '../src/tracks.js'

const habitat = (id) => standardZoo.habitats.find((h) => h.id === id)
function trail(id, rain = 0) {
  const h = habitat(id),
    parent = new Group()
  const effect = createTracks()
  const pads = Array.from({ length: 8 }, () => new Vector4(-9, -5, 1, 0.17))
  const body = { x: -9, z: -5, yaw: 0 }
  const update = (time) => effect.update(parent, h, pads, body, [body], time, rain)
  update(0)
  function land(x, time = 1, i = 0) {
    pads[i].z = 0
    update(time - 0.05)
    pads[i].x = x
    pads[i].z = 1
    update(time)
  }
  return { ...effect, land, updateFrame: update, h }
}
test('marks follow loaded feet on the bank and disappear after rain or a change of exhibit', () => {
  const dry = trail('crocodile'),
    wet = trail('crocodile', 1)
  for (const t of [dry, wet]) {
    assert.equal(t.mesh.visible, false)
    t.land(-8)
    t.land(-8, 1.1)
    t.updateFrame(1.2)
    assert.equal(t.mesh.geometry.drawRange.count, 6)
    t.land(-6, 1.5, 5)
    assert.equal(t.mesh.geometry.drawRange.count, 12)
    const p = t.mesh.geometry.attributes.position
    for (let i = 0; i < 8; i++)
      assert.ok(Math.abs(p.getY(i) - ground(t.h, p.getX(i), p.getZ(i)) - 0.009) < 0.0001)
    t.updateFrame(5)
  }
  assert.equal(wet.mesh.visible, false)
  assert.equal(dry.mesh.visible, true)
  dry.update(new Group(), habitat('shark'), null)
  assert.equal(dry.mesh.parent, null)
  assert.equal(dry.mesh.visible, false)
})

test('stone and submerged ground stay clear, even after the herd fills the track pool', () => {
  const shore = trail('hippo'),
    ledge = trail('tiger')
  shore.land(4)
  ledge.land(-2)
  assert.equal(shore.mesh.visible, false)
  assert.equal(ledge.mesh.visible, false)
  for (let i = 0; i < 100; i++) shore.land(i % 2 ? -8 : -6, 2 + i * 0.1)
  assert.equal(shore.mesh.geometry.drawRange.count, 64 * 6)
  shore.updateFrame(30)
  assert.equal(shore.mesh.visible, false)
})
test('scaled feet feel the same texture as the adult at the same location', () => {
  const h = habitat('hippo')
  for (const [x, medium] of [
    [-8, 'mud'],
    [-6, 'sand'],
    [4, 'water'],
  ]) {
    const y = ground(h, x, -5)
    assert.equal(surfaceAt(h, x, -5, y), medium)
    assert.equal(surfaceAt({ terrain: h, rigScale: 0.5 }, x * 2, -10, y * 2), medium)
  }
})
test('a keeper avoids throwing prepared food straight through a calf in front of the lead animal', () => {
  const h = habitat('elephant')
  const lead = Object.assign(newAnimal(h), { x: 0, z: -6.8, yaw: 0 })
  const calf = Object.assign(newAnimal(h), { x: 3, z: -6.8, yaw: 0, scale: 0.51, speed: 0 })
  lead.hunters = [calf]
  assert.ok(toss(lead, 'Melon'))
  const dx = lead.meal.x - lead.x,
    dz = lead.meal.z - lead.z
  assert.ok(Math.hypot(dx, dz) > h.reach)
  assert.ok(dx < 0 || Math.abs(dz) > 2)
})
