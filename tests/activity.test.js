import { test } from 'node:test'
import assert from 'node:assert/strict'
import { climate } from '../src/climate.js'
import { startLife, step, toss, bounds, ground } from '../src/simulation.js'
import { fullZoo } from './collection.mjs'

const land = fullZoo.habitats.filter((h) => !h.aviary && !h.snake && !h.ocean)
const dt = 1 / 40

function observe(h, hour, seed) {
  climate.hour = hour
  const a = startLife(h, () => seed)
  const { front, back, width } = bounds(h)
  let rest = 0,
    water = 0,
    forage = 0,
    sprint = 0,
    maxPause = 0,
    stopped = 0
  const decisions = [],
    arrivals = new Set()
  for (let i = 0; i < 600 / dt; i++) {
    const last = a.pause,
      goal = a.plan
    step(a, dt)
    // Grazers pick free coordinates across the pasture. Bin their actual
    // stops into grazing areas so tiny path variations cannot hide a loop.
    const grazingStop = h.grazer && goal && !a.plan && a.wait > 0
    if (grazingStop || (a.pause && last !== a.pause)) {
      decisions.push(grazingStop ? [Math.round(a.x / 5), Math.round(a.z / 6)].join('/') : a.pause.site)
      arrivals.add([a.x.toFixed(1), a.z.toFixed(1)].join())
    }
    if (a.rest > 0.66) rest += dt
    if (a.swim > 0.5) water += dt
    if (a.forage > 0.33 || a.browse) forage += dt
    if (a.speed > h.pace * 1.6) sprint += dt
    stopped = a.speed < 0.04 ? stopped + dt : 0
    maxPause = Math.max(stopped, maxPause)
    assert.ok(Math.abs(a.x) <= width && a.z <= front && a.z >= back && a.y >= ground(h, a.x, a.z) - 1e-5)
  }
  assert.ok(maxPause < 25, 'stalled at a stop')
  assert.ok(decisions.length > 18 && arrivals.size > 15, 'too few distinct stops')
  // A slightly different position or pause on a fixed loop used to hide
  // repetition. Compare the identities of selected sites, not coordinates.
  const phrases = decisions.slice(4).map((_, i) => decisions.slice(i, i + 5).join())
  assert.ok(new Set(phrases).size > phrases.length * 0.8, 'repeating sequence of five sites')
  return { rest, water, forage, sprint, distance: a.distance }
}

for (const h of land) {
  test(h.key + ' chooses varied routes over ten minutes and responds to the park clock', () => {
    const saved = climate.hour
    try {
      const day = observe(h, 12, 0.26),
        night = observe(h, 22, 0.26),
        morning = observe(h, 7.4, 0.67)
      if (h.id === 'lion' || h.id === 'tiger') {
        assert.ok(day.rest > night.rest + 65)
        assert.ok(night.distance > day.distance * 1.35)
      } else if (h.id === 'hippo') {
        assert.ok(day.water > night.water + 220)
        assert.ok(night.forage > day.forage + 45)
      } else if (h.wet) {
        assert.ok(night.water > morning.water + 120)
      } else if (h.grazer) {
        assert.ok(night.distance > day.distance * 1.1)
        assert.ok(day.forage > night.forage + 20 && morning.forage > 25)
        if (h.id !== 'panda') assert.ok(morning.sprint > 15)
      } else {
        assert.ok(morning.distance > day.distance * 1.08)
        assert.ok(morning.forage > 25)
      }
    } finally {
      climate.hour = saved
    }
  })
  test(h.key + ' breaks off an activity for food, then chooses a new goal', () => {
    for (const seed of [0.09, 0.48, 0.91]) {
      const a = startLife(h, () => seed)
      let stoppedAt
      for (let i = 0; i < 120 / dt; i++) {
        const goal = a.plan
        step(a, dt)
        stoppedAt = h.grazer ? !a.plan && goal : a.pause
        if (stoppedAt && a.wait > 1.7) break
      }
      const old = h.grazer ? stoppedAt : a.plan
      assert.ok(stoppedAt)
      assert.ok(toss(a, h.live?.[0] ?? h.food[0]))
      for (let i = 0; i < 42 / dt && a.meal; i++) step(a, dt)
      assert.equal(a.meals, 1)
      step(a, dt)
      // At the hand-feeding rail residents finish chewing for two seconds.
      if (h.grazer) for (let i = 0; i < 3 / dt && !a.plan; i++) step(a, dt)
      assert.ok(a.plan && a.plan !== old)
    }
  })
}
