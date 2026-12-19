import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fullZoo } from './collection.mjs'
import { newAnimal, toss, step, ground } from '../src/simulation.js'
import { remaining } from '../src/feeding.js'
import { createGoat } from '../src/goat.js'

const find = (key) => fullZoo.habitats.find((h) => h.key === key)

function eat(a, food) {
  const portions = remaining(a)
  assert.equal(toss(a, food), true, food)
  assert.equal(toss(a, food), false, 'cannot stack orders')
  const count = a.meals
  for (let i = 0; i < 2200 && a.meal; i++) {
    assert.equal(remaining(a), portions, 'a hunt in progress is not a completed meal')
    step(a, 1 / 40)
  }
  assert.equal(a.meals, count + 1)
}

test('the same fish allowance covers live prey, prepared food and both player modes', () => {
  const a = newAnimal(find('crocodile'))
  for (const [i, food] of ['Fish', 'Live fish', 'Fish'].entries()) {
    eat(a, food)
    assert.equal(remaining(a), 2 - i)
  }
  for (const food of [...a.h.food, ...a.h.live]) assert.equal(toss(a, food), false)
  assert.equal(remaining(newAnimal(find('alligator'))), 3)
  for (let i = 0; i < 7198; i++) step(a, 1 / 40)
  assert.equal(toss(a, 'Fish'), false)
  for (let i = 0; i < 4; i++) step(a, 1 / 40, true)
  assert.equal(remaining(a), 3)
  eat(a, 'Live fish')
  assert.equal(remaining(a), 2)
  eat(a, 'Goat')
  assert.equal(remaining(a), 0)
})

test('a single goat fills each eligible exhibit', () => {
  const allow = ['crocodile', 'mugger', 'alligator', 'lion', 'tiger']
  for (const h of fullZoo.habitats) {
    const a = newAnimal(h)
    if (allow.includes(h.key)) {
      eat(a, 'Goat')
      assert.equal(remaining(a), 0)
      assert.equal(toss(a, 'Goat'), false)
      assert.equal(toss(a, h.food[0]), false)
    } else {
      assert.equal(toss(a, 'Goat'), false, h.name)
      assert.equal(remaining(a), 3)
    }
  }
})

test('other meals use the same limits even in specialist habitats', () => {
  for (const [key, food, rest] of [
    ['anaconda', 'Live rabbit', 1],
    ['cobra', 'Snake', 2],
    ['grizzly', 'Apples', 2],
    ['bullShark', 'Live tuna', 1],
    ['lion', 'Deer', 0],
    ['hippo', 'Grass', 2],
  ]) {
    const a = newAnimal(find(key))
    eat(a, food)
    assert.equal(remaining(a), rest)
  }
})

test('all goat surface vertices have finite normalised skin weights and a valid skeleton', () => {
  const mesh = createGoat().getObjectByProperty('isSkinnedMesh', true)
  const { position, skinWeight, skinIndex } = mesh.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    assert.ok(Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i)))
    assert.ok(mesh.skeleton.bones[skinIndex.getX(i)])
    assert.ok(mesh.skeleton.bones[skinIndex.getY(i)])
    assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
  }
})

test('the backwater slopes down behind the anaconda shelf without altering the dry exhibits', () => {
  const river = find('anaconda')
  for (let x = -4.5; x < 4.5; x += 0.25) {
    for (let z = -9.3; z < -2; z += 0.25) assert.ok(ground(river, x, z) === 0)
    assert.ok(ground(river, x, -14) < -0.3)
    assert.equal(ground(find('rockpython'), x, -14), 0)
  }
})
