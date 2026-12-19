import { digestBetweenTrials } from './collection.mjs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { buildZoo } from '../src/exhibits.js'
import { label, newAnimal, startLife, step, toss } from '../src/simulation.js'
import { climate } from '../src/climate.js'
import { createSnake } from '../src/snakes.js'

const { habitats } = buildZoo({
  title: 'Reptiles',
  exhibits: ['anaconda', 'reticulated', 'rockpython', 'cobra'],
})

// Opposite vertices of a ring give the center of the actual deformed skin.
function measure(mesh) {
  const { position: p, normal, uv } = mesh.geometry.attributes
  const a = new Vector3(),
    b = new Vector3(),
    last = new Vector3()
  let length = 0,
    lowest = Infinity
  let stride = 1
  while (uv.getY(stride) === 0) stride++
  for (let i = 0; i < p.count; i += stride) {
    a.fromBufferAttribute(p, i).lerp(b.fromBufferAttribute(p, i + (stride - 1) / 2), 0.5)
    if (i) length += a.distanceTo(last)
    last.copy(a)
    lowest = Math.min(lowest, p.getY(i))
    assert.ok(Math.abs(b.fromBufferAttribute(normal, i).length() - 1) < 0.001)
  }
  assert.ok(lowest >= -0.011, 'skin should stay above the soil')
  return length
}

for (const h of habitats) {
  const cobra = h.id === 'cobra'
  test(h.name + ' locates live prey, strikes, grips and feeds in one continuous pose', () => {
    const a = newAnimal(h)
    const rig = createSnake(h)
    const byName = (name) => rig.root.getObjectByName(name)
    const body = byName('Spine')
    const prey = byName(cobra ? 'Rat snake prey' : 'Rabbit')
    const lower = byName('Lower jaw')
    rig.update(0, a)
    const length = measure(body)
    assert.ok(length > 6)
    assert.equal(prey.visible, false)
    assert.equal(toss(a, h.live[0]), true)
    assert.equal(toss(a, h.food[0]), false)
    const initialX = a.meal.x
    const phases = new Set()
    let peak = 0,
      coil = 0,
      pulse = 0
    const dt = 1 / 60
    for (let frame = 0; frame < 16 / dt && a.meal; frame++) {
      step(a, dt)
      phases.add(label(a))
      if (a.meal?.stage === 'eat') {
        const m = a.meal
        assert.ok(initialX - m.x > 2)
        // Check attachment in the animal's jaw frame while it retracts.
        const dx = m.x - a.x,
          dz = m.z - a.z
        const d = Math.hypot(dx, dz)
        assert.ok(d > 0.22 && d < 0.34)
        assert.ok(Math.abs(dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) < 0.001)
      }
      coil = Math.max(coil, a.feeding.coil)
      pulse = Math.max(pulse, a.feeding.gulp)
      if (frame % 11 === 0 || Math.abs(a.time - 3.66) < 0.012 || !a.meal) {
        rig.update(dt, a)
        peak = Math.max(peak, -lower.rotation.z)
        rig.root.updateMatrixWorld()
        assert.ok(new Box3().setFromObject(lower.children[0], true).min.y > -0.005, 'jaw above ground')
        assert.ok(Math.abs(measure(body) - length) < 0.14, 'the lunge must use the existing body length')
        if (a.meal && a.feeding.swallowed < 0.96) {
          assert.ok(prey.visible)
          assert.ok(Math.abs(prey.position.x - a.meal.x) < 0.001)
        }
      }
    }
    for (const phase of [
      'Tracking',
      'Stalking',
      'Striking',
      cobra ? 'Envenomating' : 'Constricting',
      'Feeding',
      'Swallowing',
    ]) {
      assert.ok(phases.has(phase), phase)
    }
    assert.ok(peak > 0.49)
    assert.equal(coil, cobra ? 0 : 1)
    assert.equal(pulse, 1)
    assert.equal(a.meals, 1)
    assert.equal(a.meal, null)
    assert.equal(prey.visible, false)
    assert.equal(a.bite, 0)
    assert.equal(Math.abs(lower.rotation.z), 0)
  })
  test(h.name + ' accepts only its diet, with stable prepared prey and repeat meals', () => {
    const a = newAnimal(h)
    assert.equal(toss(a, 'Hay'), false)
    let n = 0
    for (const food of [...h.food, ...h.live]) {
      digestBetweenTrials(a)
      assert.ok(toss(a, food))
      const live = h.live.includes(food)
      assert.equal(a.meal.live, live)
      const x = a.meal.x
      let coil = 0
      for (let i = 0; i < 450 && a.meal; i++) {
        step(a, 1 / 27)
        if (!live && a.meal?.stage === 'hunt') assert.equal(a.meal.x, x)
        coil = Math.max(coil, a.feeding.coil)
      }
      assert.equal(coil, live && !cobra ? 1 : 0)
      assert.equal(a.meals, ++n)
      assert.equal(a.meal, null)
    }
  })
}

test('individual snake trails diverge and place prey at the current head', () => {
  for (const h of habitats) {
    let seed = 83
    const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const rig = createSnake(h),
      spine = rig.root.getObjectByName('Spine')
    const places = new Set()
    let reference
    for (let visit = 0; visit < 7; visit++) {
      const a = startLife(h, rng)
      places.add(Math.round(a.x) + ',' + Math.round(a.z))
      rig.update(0, a)
      const length = measure(spine)
      reference ??= length
      assert.ok(Math.abs(length - reference) < 0.14, 'body length changes at a turn')
      const { x, z } = a
      assert.ok(toss(a, h.live[0]))
      for (let i = 0; i < 111; i++) step(a, 1 / 30)
      assert.equal(a.meal.stage, 'eat')
      assert.ok(
        Math.abs(Math.hypot(a.x - x, a.z - z) - 1.02) < 0.01,
        'strike should be relative to current position'
      )
      rig.update(0, a)
      assert.ok(Math.abs(measure(spine) - reference) < 0.14)
      for (let i = 0; i < 340; i++) step(a, 1 / 30)
      assert.equal(label(a), 'Digesting')
    }
    assert.ok(places.size >= 3, h.name + ' always returns to one resting spot')
  }
})

test('daylight changes activity and each snake can travel and pause without jumping', () => {
  const previous = climate.hour
  try {
    for (const h of habitats) {
      const ranges = [10, 22].map((hour) => {
        climate.hour = hour
        const a = newAnimal(h),
          states = new Set()
        for (let i = 0; i < 2700; i++) {
          const { x, y, z } = a
          step(a, 1 / 30)
          states.add(label(a))
          assert.ok(Math.hypot(a.x - x, a.y - y, a.z - z) < 0.092, h.name + ' pose discontinuity')
          assert.ok(Math.abs(a.x) < 4.35 && a.z > -9.4 && a.z < -2.35, h.name + ' left the clearing')
        }
        assert.ok(states.has('Exploring') && states.size >= 2)
        return a.distance
      })
      const [day, night] = ranges
      assert.ok(h.id === 'cobra' ? day > night * 1.3 : night > day * 1.3)
    }
  } finally {
    climate.hour = previous
  }
})

test('the rabbit plants between bounds, listens, and moves its limbs independently', () => {
  const h = habitats.find((h) => h.id === 'reticulated')
  const a = newAnimal(h)
  const rig = createSnake(h)
  const rabbit = rig.root.getObjectByName('Rabbit')
  assert.ok(toss(a, 'Live rabbit'))
  const first = new Vector3()
  let spring = 0,
    land = 0,
    raised = false,
    pose
  for (let i = 0; i < 108; i++) {
    step(a, 1 / 30)
    rig.update(1 / 30, a)
    rabbit.updateMatrixWorld()
    const height = new Box3().setFromObject(rabbit, true).min.y
    assert.ok(height > -0.002, 'paws penetrated the ground')
    if (height > 0.04 && !raised) {
      raised = true
      spring++
    }
    if (height < 0.012 && raised) {
      raised = false
      land++
    }
    if (i === 37) first.copy(rabbit.position)
    if (i === 42) assert.ok(first.distanceTo(rabbit.position) < 0.01, 'the prey should pause between bursts')
    if (i === 14) pose = rabbit.geometry.attributes.position.array.slice()
  }
  assert.ok(spring >= 5 && land >= 5)
  assert.notDeepEqual(rabbit.geometry.attributes.position.array, pose)
})

test('grounded locomotion preserves body length and alternates belly contact', () => {
  for (const h of habitats) {
    const a = newAnimal(h),
      rig = createSnake(h)
    const body = rig.root.getObjectByName('Spine')
    const attrib = body.geometry.attributes
    const reference = attrib.uv.array.slice()
    let grip = false
    let first
    for (let n = 0; n < 34; n++) {
      for (let i = 0; i < 54; i++) step(a, 1 / 30)
      rig.update(1 / 30, a)
      const length = measure(body)
      first ??= length
      assert.ok(Math.abs(length - first) < 0.17, h.name + ' shortened in a bend')
      if (attrib.uv.array.some((v, i) => Math.abs(v - reference[i]) > 0.003)) grip = true
    }
    assert.ok(grip, h.name + ' kept a rigid belly through the whole passage')
  }
})
