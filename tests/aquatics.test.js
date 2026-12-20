import { digestBetweenTrials } from './collection.mjs'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { createAquatic, rigAquatic } from '../src/aquatics.js'
import { newAnimal, step, toss, ground } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

async function load(id, variant) {
  const f = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const { scene } = await loader.parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')
    return rigAquatic(id, scene, true, variant)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}
function pose(rig, a, dt) {
  rig.update(dt, a)
  rig.root.position.set(a.x, a.y, a.z)
  rig.root.rotation.y = -a.yaw
  rig.root.updateMatrixWorld(true)
}

test('crocodile contacts alternate and remain planted over dry terrain', async () => {
  const rig = await load('crocodile')
  const a = newAnimal(habitats[0]),
    dt = 1 / 60
  Object.assign(a, { x: -10, z: -4.75, yaw: 0 })
  const legs = ['ForeLC', 'ForeRC', 'HindLC', 'HindRC'].map((name) => ({
    joint: rig.root.getObjectByName(name),
    drift: 0,
    height: 0,
    steps: 0,
    n: 0,
    clearance: 0,
  }))
  for (let i = 0; i < 330; i++) {
    step(a, dt, true, 1)
    pose(rig, a, dt)
    for (const leg of legs) {
      const { joint } = leg
      const p = joint.getWorldPosition(new Vector3())
      const y = p.y - ground(a.h, p.x, p.z)
      if (!joint.userData.planted) {
        if (leg.last) leg.steps++
        leg.last = null
        leg.clearance = Math.max(leg.clearance, y)
      } else {
        if (leg.last) {
          leg.drift += leg.last.distanceTo(p)
          leg.n++
        }
        leg.last = p
        leg.height = Math.max(leg.height, Math.abs(y - 0.065))
      }
    }
  }
  for (const l of legs) {
    const speed = l.drift / (l.n * dt)
    console.log(
      l.joint.name,
      'slip',
      speed,
      'height error',
      l.height,
      'clearance',
      l.clearance,
      'steps',
      l.steps
    )
    assert.ok(l.n > 110 && l.steps >= 6 && l.clearance > 0.146)
    assert.ok(speed < 0.1 && l.height < 0.052, 'foot planting')
  }
})
test('crocodile locks onto a goat, shakes, rolls its body and recovers', async () => {
  const rig = await load('crocodile')
  const a = newAnimal(habitats[0]),
    dt = 1 / 60
  let left = 0,
    right = 0,
    inverted = false,
    open = false
  toss(a, 'Goat')
  for (let i = 0; i < 1000; i++) {
    step(a, dt, true)
    pose(rig, a, dt)
    const body = rig.root.getObjectByName('Body')
    const up = new Vector3(0, 1, 0).transformDirection(body.matrixWorld)
    if (a.meal?.bite?.phase === 'Head shake') {
      const yaw = rig.root.getObjectByName('Neck').rotation.y
      left = Math.min(left, yaw)
      right = Math.max(right, yaw)
      assert.ok(!inverted && !a.roll)
    }
    if (up.y < -0.9 && a.roll) inverted = true
    if (rig.root.getObjectByName('Jaw').rotation.z < -0.245) open = true
    for (const b of ['Tail9', 'ForeLC', 'Skull'])
      assert.ok(rig.root.getObjectByName(b).matrixWorld.elements.every(Number.isFinite))
    if (!a.meal) {
      assert.ok(up.y > 0.91)
      break
    }
  }
  assert.ok(open && inverted && a.meals === 1)
  assert.ok(right - left > 0.35)
})
test('great white alternates gliding, banked turns and vertical travel without stopping', async () => {
  const rig = await load('shark')
  const a = newAnimal(habitats.find((h) => h.id === 'shark')),
    dt = 1 / 60
  const body = rig.root.getObjectByName('Body'),
    tip = rig.root.getObjectByName('Tail9')
  let bank = 0,
    low = 9,
    high = -9,
    flex = 0
  for (let i = 0; i < 3200; i++) {
    step(a, dt)
    pose(rig, a, dt)
    bank = Math.max(bank, Math.abs(body.rotation.x))
    low = Math.min(low, a.y)
    high = Math.max(high, a.y)
    flex = Math.max(flex, Math.abs(tip.rotation.y))
    if (i > 90) assert.ok(a.speed > 1, 'shark stalled')
  }
  assert.ok(high - low > 3 && bank > 0.23 && flex > 0.1 && a.waypoint >= 8)
})

test('hammerhead has a broad rigid hammer, independent jaws, and alternating rolled glides', async () => {
  const rig = await createAquatic('hammerhead')
  const skin = rig.root.getObjectByName('Great hammerhead')
  const body = rig.root.getObjectByName('Body')
  const head = rig.root.getObjectByName('Skull')
  const attributes = skin.geometry.attributes
  const vertex = new Vector3()
  let left = 0,
    right = 0
  for (let i = 0; i < attributes.position.count; i++) {
    vertex.fromBufferAttribute(attributes.position, i)
    if (vertex.x > 1.8) {
      if (vertex.z < attributes.position.getZ(left)) left = i
      if (vertex.z > attributes.position.getZ(right)) right = i
    }
    const weights = attributes.skinWeight
    assert.ok(Math.abs(1 - weights.getX(i) - weights.getY(i) - weights.getZ(i)) < 1e-6)
  }
  assert.notEqual(head, rig.root.getObjectByName('Jaw'))
  assert.ok(attributes.position.getZ(right) - attributes.position.getZ(left) > 1.15)
  const a = newAnimal(habitats.find((h) => h.id === 'hammerhead'))
  const dt = 1 / 60
  let low = 0,
    high = 0
  for (let i = 0; i < 25 / dt; i++) {
    a.time += dt
    a.speed = a.h.pace
    pose(rig, a, dt)
    low = Math.min(low, body.rotation.x)
    high = Math.max(high, body.rotation.x)
    if (i % 20 === 0) {
      const tip = (j) => skin.applyBoneTransform(j, new Vector3().fromBufferAttribute(attributes.position, j))
      const width = tip(left).distanceTo(tip(right))
      assert.ok(width > 1.21 && width < 1.26, 'cephalofoil flexed during the roll')
    }
  }
  assert.ok(low < -0.78 && high > 0.78)
})

for (const h of habitats.filter((h) => h.ocean)) {
  test(h.name + ' aligns the feeding point before closing its jaws and swims through the catch', async () => {
    const rig = h.id === 'hammerhead' ? await createAquatic(h.id) : await load(h.id)
    const jaw = rig.root.getObjectByName('Jaw')
    const grip = new Vector3()
    for (const dt of [1 / 40, 1 / 60, 1 / 90]) {
      const a = newAnimal(h)
      for (let run = 0; run < 4; run++) {
        digestBetweenTrials(a)
        assert.equal(toss(a, h.live[0]), true)
        const meal = a.meal
        let start
        let opened,
          closed = false
        for (let i = 0; a.meal && i < 30 / dt; i++) {
          step(a, dt, true)
          pose(rig, a, dt)
          if (meal.stage !== 'eat') continue
          if (!start) {
            start = a.distance
            opened = jaw.rotation.z
            const error = rig.feedPoint.getWorldPosition(grip).distanceTo(new Vector3(meal.x, meal.y, meal.z))
            assert.ok(error < 0.42, 'jaw missed prey by ' + error + ' m')
            assert.ok(opened < -0.24, 'mouth closed before prey reached jaws')
          }
          if (jaw.rotation.z > opened + 0.23) closed = true
          assert.ok(a.speed > 1, 'feeding shark stopped')
        }
        assert.ok(!a.meal && closed && a.distance - start > 4, 'no sustained feeding pass')
      }
    }
  })
}

for (const h of habitats.filter((h) => h.id === 'crocodile')) {
  test(h.name + ' has a fitted bite, reaches a live fish and recovers', async () => {
    const rig = await load(h.id, h.variant)
    const skin = rig.root.getObjectByName('crocodile_1')
    const base = rig.feedPoint.getWorldPosition(new Vector3())
    assert.ok(Math.abs(base.x - h.reach) < 0.025, 'jaw width and simulation reach diverged')
    assert.equal(!!rig.root.getObjectByName('Ghara'), h.variant === 'gharial')
    assert.equal(rig.template.getObjectByName('Ghara'), undefined, 'only mature males have a ghara')
    if (h.variant) {
      assert.equal(skin.material.vertexColors, true)
      assert.ok(skin.geometry.attributes.position.array.every(Number.isFinite))
      assert.ok(skin.geometry.attributes.normal.array.every(Number.isFinite))
    }
    for (const dt of [1 / 40, 1 / 60, 1 / 90]) {
      const a = newAnimal(h)
      assert.ok(toss(a, 'Live fish'))
      let miss = Infinity,
        submerged = false,
        left = 0,
        right = 0
      const m = a.meal
      for (let i = 0; a.meal && i < 30 / dt; i++) {
        step(a, dt, true)
        pose(rig, a, dt)
        if (m.stage !== 'eat') continue
        if (miss === Infinity) {
          const p = rig.feedPoint.getWorldPosition(new Vector3())
          miss = p.distanceTo(new Vector3(m.x, m.y, m.z))
          assert.ok(rig.root.getObjectByName('Jaw').rotation.z < -0.12, 'strike with closed jaw')
        }
        assert.equal(a.roll, 0)
        if (a.swim > 0.8) submerged = true
        if (a.meal?.bite?.phase === 'Head shake') {
          const yaw = rig.root.getObjectByName('Neck').rotation.y
          left = Math.min(left, yaw)
          right = Math.max(right, yaw)
        }
      }
      assert.equal(a.meals, 1)
      assert.ok(miss < 0.18, 'feeding marker missed fish by ' + miss + ' m')
      assert.ok(submerged && right - left > 0.22, 'fish requires a lateral head shake')
    }
  })
}

test('reshaping a white shark cannot wrap the snout or tail through the body', async () => {
  const rig = await load('shark')
  const geometry = rig.root.getObjectByName('great-white-shark_1').geometry
  const { position } = geometry.attributes
  const index = geometry.index.array
  let span = 0
  // In the source quantization space the entire animal spans two units.
  // A wrapped tip creates a triangle linking the tail to the snout.
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = position.getX(index[i + k]),
        b = position.getX(index[i + ((k + 1) % 3)])
      span = Math.max(span, Math.abs(a - b))
    }
  }
  assert.ok(span < 0.2, 'unexpected longitudinal mesh edge of ' + span)
})

for (const h of habitats.filter((h) => h.ocean)) {
  test(h.name + ' banks into turns and tucks the inside fin', async () => {
    const rig = h.reef ? await createAquatic(h.id) : await load(h.id)
    const body = rig.root.getObjectByName('Body')
    const left = rig.root.getObjectByName('FinL'),
      right = rig.root.getObjectByName('FinR')
    const a = newAnimal(h)
    a.speed = 3.8
    for (const sign of [-1, 1]) {
      a.turn = sign * 0.9
      for (let i = 0; i < 90; i++) {
        a.time += 1 / 60
        pose(rig, a, 1 / 60)
      }
      assert.ok(sign * body.rotation.x > 0.36 && Math.abs(body.rotation.x) < 0.74)
      assert.ok(sign * (left.rotation.y + right.rotation.y) > 0.045)
    }
  })
}

for (const h of habitats.filter((h) => h.id === 'crocodile')) {
  test(h.name + ' changes gait under sprint input on the dry bank', async () => {
    const rig = await load(h.id, h.variant)
    const body = rig.root.getObjectByName('Body')
    const chest = rig.root.getObjectByName('Chest')
    const feet = ['ForeLC', 'ForeRC', 'HindLC', 'HindRC'].map((name) => rig.root.getObjectByName(name))
    for (const hz of [30, 60, 90]) {
      const dt = 1 / hz
      const a = newAnimal(h)
      Object.assign(a, { x: -13.5, z: -4.65, yaw: 0 })
      const prev = []
      let low = Infinity,
        high = -Infinity,
        air = 0,
        rear = 0,
        fore = 0,
        diagonal = 0,
        catches = 0,
        last = 15,
        frames = 0
      for (let i = 0; i < 4 * hz; i++) {
        const t = i * dt
        step(a, dt, true, t < 2.74 ? 1 : 0, 0, false, true)
        pose(rig, a, dt)
        const running = t > 0.7 && t < 2.7
        let contact = 0
        for (const [index, joint] of feet.entries()) {
          const p = joint.getWorldPosition(new Vector3())
          const planted = joint.userData.planted
          if (planted) contact |= 1 << index
          if (prev[index]) {
            const drift = p.distanceTo(prev[index].p)
            assert.ok(drift < 14 * dt, 'abrupt gait transition at ' + t)
            if (running && planted && prev[index].planted) assert.ok(drift < 0.004, 'planted foot slid')
          }
          prev[index] = { planted, p }
        }
        if (!running) continue
        frames++
        const center = body.getWorldPosition(new Vector3()).lerp(chest.getWorldPosition(new Vector3()), 0.6)
        const rise = center.y - ground(h, center.x, center.z)
        low = Math.min(low, rise)
        high = Math.max(high, rise)
        // Contact bits in leg order: fore left, fore right, hind left, hind right.
        if (!contact) air++
        if (contact === 3) fore++
        if (contact === 12) rear++
        if (contact === 6 || contact === 9) diagonal++
        if (!last && contact & 3) catches++
        last = contact
        const nose = rig.feedPoint.getWorldPosition(new Vector3())
        assert.ok(nose.y - ground(h, nose.x, nose.z) > 0.1, 'head hit the bank')
      }
      if (h.variant === 'gharial') {
        assert.ok(!air && high - low < 0.045, 'belly slide')
      } else if (h.variant === 'alligator') {
        assert.ok(diagonal > 0.68 * frames && air < 0.16 * frames && high - low > 0.045, 'fast diagonal trot')
      } else {
        assert.ok(air > 0.2 * frames && air < 0.5 * frames && high - low > 0.11, 'bounding flight')
        assert.ok(fore > 0.19 * frames && rear > 0.16 * frames && catches >= 3, 'paired push and landing')
      }
    }
  })
}

for (const id of ['shark', 'hammerhead']) {
  test(id + ' transfers the swimming stroke aft while stabilizing the head', async () => {
    const rig = id === 'hammerhead' ? await createAquatic(id) : await load(id)
    const names = ['Skull', 'Tail3', 'Tail7', 'Tail9']
    const body = rig.root.getObjectByName('Body')
    const nodes = names.map((name) => rig.root.getObjectByName(name))
    const axis = new Vector3(1, 0, 0),
      point = new Vector3()
    const sweep = names.map(() => [])
    for (let frame = 1; frame <= 900; frame++) {
      rig.update(1 / 60, { time: frame / 60, speed: 2.08, turn: 0, bite: 0, eat: 0, pitch: 0 })
      if (frame <= 120) continue
      rig.root.updateMatrixWorld(true)
      // Remove roll to measure the stroke in the plane of the fins.
      nodes.forEach((bone, i) => {
        bone.getWorldPosition(point).applyAxisAngle(axis, -body.rotation.x)
        sweep[i].push(point.z)
      })
    }
    const [head, base, shaft, tip] = sweep.map((s) => Math.max(...s) - Math.min(...s))
    assert.ok(head < 0.16 && base < 0.24 && shaft > base * 2 && tip > shaft)
    assert.ok(tip > 0.64 && tip < 1.28, 'unexpected sweep in metres: ' + tip)
    assert.ok(
      sweep[3].slice(1).every((z, i) => Math.abs(z - sweep[3][i]) < 0.07),
      'tail jumped'
    )
  })
}
