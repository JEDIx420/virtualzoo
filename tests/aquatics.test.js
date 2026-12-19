import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigAquatic } from '../src/aquatics.js'
import { habitats, newAnimal, step, toss, ground } from '../src/simulation.js'

async function load(id) {
  const f = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const { scene } = await loader.parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length), '')
    return rigAquatic(id, scene)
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
test('crocodile transitions to swimming, snaps, rolls its body and recovers', async () => {
  const rig = await load('crocodile')
  const a = newAnimal(habitats[0]),
    dt = 1 / 60
  let submerged = false,
    inverted = false,
    open = false
  toss(a, 'Fish')
  for (let i = 0; i < 1000; i++) {
    step(a, dt, true)
    pose(rig, a, dt)
    const body = rig.root.getObjectByName('Body')
    const up = new Vector3(0, 1, 0).transformDirection(body.matrixWorld)
    if (a.swim > 0.8) submerged = true
    if (up.y < -0.9 && a.roll) inverted = true
    if (rig.root.getObjectByName('Jaw').rotation.z < -0.245) open = true
    for (const b of ['Tail9', 'ForeLC', 'Skull'])
      assert.ok(rig.root.getObjectByName(b).matrixWorld.elements.every(Number.isFinite))
    if (!a.meal) {
      assert.ok(up.y > 0.91)
      break
    }
  }
  assert.ok(open && inverted && submerged && a.meals === 1)
})
test('great white alternates gliding, banked turns and vertical travel without stopping', async () => {
  const rig = await load('shark')
  const a = newAnimal(habitats[5]),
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
