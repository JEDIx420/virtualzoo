import test from 'node:test'
import assert from 'node:assert/strict'
import { climate } from '../src/climate.js'
import { roostLine, highRoosts } from '../src/aviaryFlight.js'
import { createAviary } from '../src/aviary.js'

for (const [id, big, airborne, night] of [
  ['aviary', false, 18, 3],
  ['vultures', true, 7, 1],
]) {
  test(id + ' varies its turns, lands at dusk and takes off into the flock at dawn', (t) => {
    const { clock, ...previous } = climate
    t.after(() => Object.assign(climate, previous))
    Object.assign(climate, { hour: 12, lighting: 'Day', day: 1 })
    const rig = createAviary({ id })
    const flyers = () => rig.flyers.map((bird) => bird.root)
    const poles = highRoosts(big)
    const dt = 1 / 15
    const turns = flyers().map(() => new Set())
    let prev = flyers().map((b) => b.position.clone())
    let minGap = Infinity,
      peakSpeed = 0
    for (let frame = 1; frame <= 230 / dt; frame++) {
      const seconds = frame * dt
      if (seconds > 120) {
        climate.lighting = seconds < 160 ? 'Night' : 'Day'
        climate.advance(dt)
      }
      rig.update(dt, { time: seconds })
      const flock = flyers()
      assert.equal(flock.length, airborne)
      for (const [j, b] of flock.entries()) {
        const p = b.position
        if (seconds <= 120 && Math.abs(b.rotation.x) > 0.4) turns[j].add(Math.sign(b.rotation.x))
        assert.ok(Math.abs(p.x) < 13 && p.z >= roostLine && p.z < -5)
        assert.ok(p.y > 5.4 && p.y + 1.95 < 18.5 - 5.5 * (p.x / 23) ** 2)
        for (let k = 0; k < j; k++) minGap = Math.min(minGap, p.distanceTo(flock[k].position))
        // The folded and spread plumages share a position on touchdown.
        // Swapping the meshes must not teleport a bird across the hall.
        const distance = Math.min(...prev.map((q) => q.distanceToSquared(p)))
        peakSpeed = Math.max(peakSpeed, Math.sqrt(distance) / dt)
      }
      if (seconds === 120)
        assert.ok(
          turns.every((directions) => directions.size === 2),
          'each bird banked in both directions'
        )
      if (seconds === 155) {
        const resting = flock.filter((b) => b.position.z === roostLine)
        assert.equal(resting.length, airborne - night)
        assert.ok(resting.every((b) => poles.includes(b.position.y)))
      }
      prev = flock.map((b) => b.position.clone())
    }
    assert.ok(
      flyers().every((b) => b.position.z > roostLine + 2),
      'left the evening roosts'
    )
    assert.ok(minGap > (big ? 1.82 : 0.92), 'clearance in flight')
    assert.ok(peakSpeed < 7.1, 'no jumps at a lighting change')
  })
}

for (const id of ['aviary', 'vultures']) {
  test(id + ' residents cross the boardwalk, find new branches and settle after dusk', (t) => {
    const { clock, ...previous } = climate
    t.after(() => Object.assign(climate, previous))
    Object.assign(climate, { day: 1, rain: 0 })
    let seed = 21346
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    const { update, residents } = createAviary({ id }, random)
    const tracked = residents.map((b) => ({
      seats: new Set([b.seat]),
      point: b.root.position.clone(),
      rotation: b.root.quaternion.clone(),
    }))
    const dt = 1 / 24
    let crossings = 0,
      landings = 0
    for (let i = 1; i <= 150 / dt; i++) {
      if (i * dt >= 135) climate.day = 0
      update(dt, { time: i * dt })
      const reserved = new Set()
      for (const [j, b] of residents.entries()) {
        const state = tracked[j],
          p = b.root.position
        const seat = b.route?.to || b.seat
        assert.ok(!reserved.has(seat))
        reserved.add(seat)
        assert.ok(p.distanceTo(state.point) < 7.4 * dt, 'continuous movement')
        assert.ok(b.root.quaternion.angleTo(state.rotation) < 11 * dt, 'no heading flips')
        if (!b.perched && p.x * state.point.x < 0 && p.z > -26) crossings++
        if (b.perched) {
          assert.ok(p.equals(b.seat.point))
          if (!state.seats.has(b.seat)) landings++
          state.seats.add(b.seat)
        }
        state.point.copy(p)
        state.rotation.copy(b.root.quaternion)
      }
    }
    assert.ok(residents.every((b) => b.perched))
    assert.ok(tracked.every((t) => t.seats.size >= 2))
    assert.ok(landings > residents.length * 2)
    assert.ok(crossings > 3)
  })
}
