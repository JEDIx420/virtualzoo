import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { startLife, ground, step, toss } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
import { rigCat } from '../src/cats.js'
import { createGroup } from '../src/groups.js'

const { habitats } = standardZoo
const dt = 1 / 60

test('residents have distinct arrivals, advance between visits and still intercept food', () => {
  for (const h of habitats) {
    const positions = new Set()
    for (const seed of [0.07, 0.46, 0.85]) {
      const a = startLife(h, () => seed)
      positions.add([a.x.toFixed(1), a.z.toFixed(1)].join())
      assert.ok(a.z < -3 && a.z > -10 && Math.abs(a.x) < 7, h.key)
      assert.ok(a.y >= ground(h, a.x, a.z))
      const time = a.time
      for (let i = 0; i < (20 + seed * 48) / dt; i++) {
        const { x, z } = a
        step(a, dt)
        assert.ok(Math.hypot(a.x - x, a.z - z) <= dt * h.sprint, h.key)
        if (h.ocean) assert.ok(a.speed > 0)
      }
      assert.ok(a.time > time + 20 && a.distance > 4, h.key)
      assert.ok(toss(a, h.live?.[0] ?? h.food[0]))
      for (let i = 0; a.meal && i < 30 / dt; i++) {
        step(a, dt)
        if (h.variant === 'gharial') assert.equal(a.roll, 0)
      }
      assert.equal(a.meals, 1, h.key)
    }
    assert.equal(positions.size, 3, h.key)
  }
})

async function catRig(h) {
  const src = await readFile(new URL('../public/animals/' + h.id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const model = await loader.parseAsync(src.buffer.slice(src.byteOffset, src.byteOffset + src.length), '')
    return rigCat(h.id, model.scene)
  } finally {
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
}

for (const h of habitats.filter((h) => h.id === 'tiger' || h.id === 'lion')) {
  test(h.key + ' lies with extended forelegs on the shelf and rises before stepping', async () => {
    const a = startLife(h, () => 0.25)
    const rig = await catRig(h)
    const spine = rig.root.getObjectByName('Spine')
    assert.equal(a.rest, 1)
    assert.ok(a.y > 0.45)
    rig.update(dt, a)
    const resting = spine.position.y
    for (const paw of rig.contacts) {
      const reach = Math.cos(a.yaw) * (paw.x - a.x) + Math.sin(a.yaw) * (paw.z - a.z)
      if (paw.name.startsWith('Fore')) assert.ok(reach > 0.86)
      else assert.ok(reach < 0 && reach > -0.31)
      assert.ok(paw.planted)
      assert.equal(paw.y, ground(h, paw.x, paw.z))
    }
    toss(a, 'Deer')
    for (let i = 0; i < 30; i++) {
      const last = spine.position.y
      step(a, dt)
      rig.update(dt, a)
      if (a.rest > 0.25) assert.equal(a.speed, 0)
      assert.ok(Math.abs(spine.position.y - last) < 0.05)
    }
    assert.equal(a.rest, 0)
    assert.ok(spine.position.y > resting + 0.28)
    for (let i = 0; i < 15 / dt && a.meal; i++) step(a, dt)
    assert.equal(a.meals, 1)
    for (let i = 0; i < 70 / dt && a.rest < 1; i++) step(a, dt)
    assert.equal(a.rest, 1, 'returns to rest on a later patrol')
  })
}

test('a hidden pride keeps moving and finishes its meal without posing unseen skeletons', async () => {
  const h = habitats.find((h) => h.id === 'lion')
  const a = startLife(h, () => 0.5)
  const group = await createGroup(h, await catRig(h))
  a.hunters = group.members
  group.update(0, a)
  const initial = a.hunters.map((m) => m.rig.root.position.clone())
  toss(a, 'Deer')
  for (let i = 0; a.meal && i < 25 / dt; i++) {
    step(a, dt)
    group.update(dt, a, false)
  }
  assert.equal(a.meals, 1)
  for (const m of a.hunters) {
    assert.ok(m.distance > 0.5)
    assert.deepEqual(m.rig.root.position, initial[m.index])
  }
  step(a, dt)
  group.update(dt, a, true)
  for (const m of a.hunters) {
    assert.deepEqual(m.rig.root.position.toArray(), [m.x, m.y, m.z])
  }
})

for (const h of habitats.filter((h) => h.ocean)) {
  test(h.key + ' cruises in arcs, banks away from the glass and rejoins in either direction', () => {
    for (const start of [0.18, 0.49, 0.89]) {
      const a = startLife(h, () => start)
      const rate = 40
      const advance = (manual = false) => {
        const { turn, x, z } = a
        step(a, 1 / rate, manual, manual ? 1 : 0, 0, false, manual)
        assert.ok(Math.abs(a.turn - turn) * rate < 1.43, 'sudden heading change')
        assert.ok(a.speed > 1, 'stopped against the glass')
        assert.ok(Math.abs(a.turn) / a.speed < 0.35, 'turn tighter than body length allows')
        assert.ok(Math.hypot(a.x - x, a.z - z) > 1 / rate)
      }
      for (let i = 0; i < 38 * rate; i++) advance()
      for (let i = 0; i < 20 * rate; i++) advance(true)
      let east = -Infinity,
        west = Infinity
      for (let i = 0; i < 75 * rate; i++) {
        advance()
        east = Math.max(east, a.x)
        west = Math.min(west, a.x)
      }
      assert.ok(east - west > 25, 'stuck orbiting an old destination')
    }
  })
  test(h.key + ' holds forward speed during repeated tuna hunts from varied positions', () => {
    const rate = 40
    for (let i = 0; i < 36; i++) {
      const a = startLife(h, () => ((i * 7231) % 2323) / 2323)
      for (let j = 0; j < (i * 227) % 1701; j++) step(a, 1 / rate)
      toss(a, h.live[0])
      for (let j = 0; a.meal && j < rate * 30; j++) {
        step(a, 1 / rate)
        assert.ok(a.speed > 1, 'paused in pursuit')
        assert.ok(Math.abs(a.turn) / a.speed < 0.62, 'pivoted in pursuit')
      }
      assert.equal(a.meals, 1)
    }
  })
}
