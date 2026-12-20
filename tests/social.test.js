import test from 'node:test'
import assert from 'node:assert/strict'
import { habitats, newAnimal, step } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
import { clearance, limitTravel, steerClear } from '../src/social.js'

function encounter(h) {
  const a = Object.assign(newAnimal(h), { x: -7, z: -8, yaw: 0 })
  const b = Object.assign(newAnimal(h), { x: 0, z: -8, yaw: Math.PI / 2, scale: 0.81 })
  a.hunters = [b]
  return { a, b }
}

for (const h of standardZoo.habitats.filter((h) => !h.ocean)) {
  test(h.key + ' approaching head-on pass one another without stopping flank to flank', () => {
    const { a, b } = encounter(h)
    a.x = -5
    b.x = 5
    b.yaw = Math.PI
    const dt = 0.025
    for (let i = 0; i < 320; i++) {
      for (const resident of [a, b]) {
        const { x, z, yaw } = resident
        const heading = resident === a ? 0 : Math.PI
        const { speed, turn } = steerClear(a, resident, 1.5, 2 * Math.sin(heading - yaw), 0, false)
        resident.time += dt
        resident.turn = turn
        resident.speed = speed
        resident.yaw += turn * dt
        resident.x += Math.cos(resident.yaw) * speed * dt
        resident.z += Math.sin(resident.yaw) * speed * dt
        limitTravel(a, resident, x, z, yaw)
        assert.ok(clearance(a, b) > 0.16)
      }
    }
    assert.ok(a.x > 3 && b.x < -3)
  })

  test(h.key + ' curves around a stationary companion under forward input and resumes its heading', () => {
    const { a, b } = encounter(h)
    let peak = 0
    for (let i = 0; i < 400 && a.x < 3; i++) {
      const previous = a.x
      step(a, 0.025, true, 1, 0, false, true)
      peak = Math.max(peak, a.speed)
      assert.ok(clearance(a, b) > 0.15)
      assert.ok(a.x > previous, 'passes without stopping or backing up')
    }
    assert.ok(peak > 1)
    assert.ok(a.x >= 3)
    assert.ok(Math.abs(a.z + 8) > 1, 'takes a passing lane')
    assert.ok(Math.abs(a.yaw) < 0.12, 'returns to the original heading')
    assert.deepEqual([b.x, b.z], [0, -8])
    for (let i = 0; i < 80; i++) step(a, 0.025, true)
    assert.ok(a.speed < 0.01)
    const x = a.x
    for (let i = 0; i < 30; i++) step(a, 0.025, true, -1)
    assert.ok(a.x < x - 0.1)
  })
}

test('crocodiles anticipate head-on meetings and steer clear sooner than when following', () => {
  const { a, b } = encounter(standardZoo.habitats[0])
  a.x = -5.1
  a.speed = b.speed = 1.2
  const response = () => steerClear(a, a, 1.2, 0, 0, false)
  b.yaw = 0
  const following = response()
  b.yaw = Math.PI
  const meeting = response()
  assert.ok(meeting.speed < following.speed)
  assert.ok(meeting.turn > following.turn)
  assert.ok(steerClear(a, a, 1.2, 0, 0, true).turn > 0)
  assert.equal(steerClear(a, a, 1.2, -0.61, 0, true).turn, -0.61, 'explicit steering wins')
  assert.equal(a.course, null)
  assert.equal(steerClear(a, a, -1.2, 0, 0, true).speed, -1.2, 'manual reverse is still available')
})

test('switching to a smaller herd member still steers around the resting lead', () => {
  for (const h of habitats.filter((h) => h.grazer && h.id !== 'panda')) {
    const { a, b } = encounter(h)
    Object.assign(a, { x: 0, yaw: Math.PI / 2, wait: 15, player: b })
    Object.assign(b, { x: -7, yaw: 0, index: 0 })
    for (let i = 0; i < 400 && b.x < 3; i++) {
      step(a, 0.025, true, 1, 0, false, true)
      assert.ok(clearance(a, b) > 0.15, h.id + ' lost passing clearance')
      assert.ok(b.speed > 0, h.id + ' stopped or reversed')
    }
    assert.ok(b.x >= 3 && Math.abs(b.yaw) < 0.2, h.id + ' did not resume the original course')
  }
})

test('a stationary companion steps out of a player’s path at close range', () => {
  const { a, b } = encounter(standardZoo.habitats[0])
  a.x = -3
  b.wait = 10
  steerClear(a, a, 1.1, 0, 0, true)
  const response = steerClear(a, b, 0, 0, 0, false)
  assert.ok(response.speed > 0)
  assert.equal(b.wait, 0)
  assert.deepEqual([b.x, b.z], [0, -8], 'the companion must turn and move under its own drive')
})
