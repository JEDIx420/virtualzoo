import { digestBetweenTrials } from './collection.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { act, bounds, extent, ground, grove, label, newAnimal, step, toss } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats, nearest, trail } = standardZoo

// Exercise both the usual 60 Hz update and the largest physics substep used by main.js.
const dt = 1 / 60
const croc = habitats.find((h) => h.id === 'crocodile')

function checkPose(a) {
  const { width, front, back } = bounds(a.h)
  assert.ok(Math.abs(a.x) <= width && a.z >= back && a.z <= front, a.h.key + ' escaped')
  assert.ok(Number.isFinite(a.y) && Math.abs(a.yaw) <= Math.PI)
  assert.ok(Number.isFinite(a.speed) && Number.isFinite(a.turn))
  assert.ok(a.y + 1e-6 >= ground(a.h, a.x, a.z))
  for (const v of [a.bite, a.swim, a.roll, a.eat]) assert.ok(v >= 0 && v <= 1)
}

function advance(a, seconds, ...controls) {
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    step(a, dt, ...controls)
    checkPose(a)
  }
}

test('each exhibit is reachable from the walking route', () => {
  assert.deepEqual(
    habitats.map((h) => h.key),
    [
      'crocodile',
      'gharial',
      'mugger',
      'alligator',
      'tiger',
      'lion',
      'elephant',
      'hippo',
      'shark',
      'hammerhead',
    ]
  )
  for (const [i, h] of habitats.entries()) {
    assert.equal(nearest(h.x), i)
    if (i === 0) continue
    const mid = h.x - extent(h).width / 2
    assert.equal(mid, habitats[i - 1].x + extent(habitats[i - 1]).width / 2)
    assert.equal(nearest(mid - 0.01), i - 1)
    assert.equal(nearest(mid + 0.01), i)
  }
  assert.equal(nearest(-100), 0)
  assert.equal(nearest(1000), habitats.length - 1)
})

for (const h of habitats) {
  test(h.key + ' completes repeated throws of every food without overlapping meals', () => {
    const a = newAnimal(h)
    assert.ok(h.food.length > 0)
    assert.equal(toss(a, 'invalid'), false)
    assert.equal(a.meal, null)
    let count = 0
    for (const delta of [dt, 0.025, 1 / 90, dt]) {
      for (const food of h.food) {
        digestBetweenTrials(a)
        assert.equal(toss(a, food), true)
        const meal = a.meal
        assert.equal(meal.food, food)
        assert.equal(meal.stage, 'flight')
        assert.equal(label(a), 'Keeper feeding')
        assert.equal(toss(a, h.food[0]), false)
        assert.equal(a.meal, meal)
        const stages = new Set()
        let maxBite = 0,
          maxEat = 0
        const start = a.time
        while (a.meal && a.time - start < 30) {
          stages.add(a.meal.stage)
          step(a, delta, count % 2 === 0)
          checkPose(a)
          if (a.time - start < 1.3) assert.equal(a.meal.stage, 'flight')
          if (a.time - start > 1.4) assert.notEqual(a.meal?.stage, 'flight')
          if (a.eat > 0) assert.equal(a.meal.stage, 'eat')
          if (h.id !== 'crocodile' || h.variant === 'gharial') assert.equal(a.roll, 0)
          maxBite = Math.max(maxBite, a.bite)
          maxEat = Math.max(maxEat, a.eat)
        }
        assert.equal(a.meal, null, food + ' timed out')
        assert.deepEqual([...stages], ['flight', 'hunt', 'eat'])
        assert.ok(maxBite > 0.7 && maxEat > 0.95)
        assert.equal(a.meals, ++count)
        assert.equal(a.eat, 0)
        assert.equal(a.roll, 0)
      }
    }
  })

  test(h.key + ' stays in bounds and resumes its patrol after manual control', () => {
    const a = newAnimal(h)
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      a.yaw = yaw
      advance(a, 9, true, 1, 0, false, true)
    }
    advance(a, 3, true, -1, 1)
    const before = a.waypoint
    advance(a, 100, false)
    assert.ok(a.waypoint >= before + 6, 'did not reach six destinations')
    if (h.ocean) {
      assert.equal(a.swim, 1)
      assert.ok(a.speed > 0)
    }
  })

  test(h.key + ' yields to steering and reacquires food when input stops', () => {
    const a = newAnimal(h)
    toss(a, h.food[0])
    advance(a, 1.5, true)
    assert.equal(a.meal.stage, 'hunt')
    assert.equal(a.meal.auto, true)
    advance(a, 0.5, true, -0.5, 1)
    assert.equal(a.meal.auto, false)
    assert.ok(a.turn > 0)
    assert.ok(label(a).includes(h.food[0]))
    advance(a, 4, true)
    assert.equal(a.meal.auto, false)
    advance(a, 2.1, true)
    assert.equal(a.meal.auto, true)
    advance(a, 24, true)
    assert.equal(a.meal, null)
    assert.equal(a.meals, 1)
  })
}

test('crocodile stalks or chases according to the food, then rolls in water', () => {
  assert.deepEqual(new Set(croc.food), new Set(['Fish', 'Chicken', 'Mutton']))
  for (const food of croc.food) {
    const a = newAnimal(croc)
    toss(a, food)
    const states = new Set()
    let maxRoll = 0
    for (let i = 0; a.meal && i < 20 / dt; i++) {
      step(a, dt, true)
      states.add(label(a))
      if (a.roll > 0) {
        assert.ok(a.swim > 0.45 && a.eat > 0)
        assert.equal(label(a), 'Death roll')
        assert.ok(a.roll >= maxRoll)
        maxRoll = a.roll
      }
    }
    assert.equal(a.meals, 1)
    assert.equal(states.has('Stalking'), food !== 'Chicken')
    assert.ok(states.has('Chasing') && states.has('Feeding'))
    assert.ok(maxRoll > 0.99)
    assert.equal(a.roll, 0)
  }
})

test('a manual snap catches food only within reach and facing it', () => {
  const a = newAnimal(croc)
  toss(a, 'Fish')
  advance(a, 1.5, true, 0, 1)
  act(a)
  advance(a, 0.75, true)
  assert.equal(a.meal.stage, 'hunt')
  a.x = a.meal.x - croc.reach
  a.z = a.meal.z
  a.yaw = Math.PI
  advance(a, 0.5, true, 0, 0, true)
  assert.ok(a.bite > 0.95)
  assert.equal(a.meal.stage, 'hunt')
  a.yaw = 0
  advance(a, 0.25, true)
  assert.equal(a.meal.stage, 'hunt')
  act(a)
  advance(a, 0.1, true)
  assert.equal(a.meal.stage, 'eat')
  advance(a, 4, true)
  assert.ok(a.bite < 0.01)
  assert.equal(a.meals, 1)
})

test('returning to visitor mode restores automatic feeding immediately', () => {
  const a = newAnimal(croc)
  toss(a, 'Chicken')
  advance(a, 1.6, true, -1, -1)
  assert.equal(a.meal.auto, false)
  step(a, dt, false)
  assert.equal(a.meal.auto, true)
  advance(a, 15, false)
  assert.equal(a.meals, 1)
})

test('animals recover from manual feeding near enclosure corners', () => {
  for (const h of habitats) {
    const { width, back, front } = bounds(h)
    for (const x of [-width, width]) {
      for (const z of [back, front]) {
        // Start facing the wall, then steer away from the throw during flight.
        const a = Object.assign(newAnimal(h), { x, z, yaw: x > 0 ? 0 : Math.PI })
        toss(a, h.food[0])
        advance(a, 2, true, 1, 0.45)
        advance(a, 30, true)
        assert.equal(a.meals, 1, h.key + ' failed to recover at ' + [x, z])
        assert.equal(a.meal, null)
      }
    }
  }
})

test('visitor trail stays between the standoff rail, seating and end walls', () => {
  assert.ok(trail.near > 0.55 + 0.28 && trail.far < 5.68 - 0.28)
  const end = habitats.at(-1)
  assert.ok(trail.left > -extent(habitats[0]).width / 2 + 0.5)
  assert.ok(trail.right < end.x + extent(end).width / 2 - 0.5)
})
for (const h of habitats.filter((h) => h.wet))
  test(h.key + ' detours around the planted island and still catches food', () => {
    const a = Object.assign(newAnimal(h), { x: -15, z: -18.4, yaw: 0.4 })
    advance(a, 3, true, 1, 0, false, true)
    assert.ok(Math.hypot(a.x - grove.x, a.z - grove.z) >= grove.r - 1e-6)
    toss(a, h.food[0])
    for (let i = 0; i < 60 * 28; i++) {
      step(a, dt, true)
      assert.ok(Math.hypot(a.x - grove.x, a.z - grove.z) >= grove.r - 1e-6)
    }
    assert.equal(a.meals, 1)
  })
