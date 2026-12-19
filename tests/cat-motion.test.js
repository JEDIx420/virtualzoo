import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigCat } from '../src/cats.js'
import { createGroup } from '../src/groups.js'
import { standardZoo } from '../src/exhibits.js'

async function loadCat(id) {
  const bytes = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const mesh = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      ''
    )
    return rigCat(id, mesh.scene)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}

// A level test track in native skeleton metres isolates the gait from
// steering, habitat slopes and the different scales of pride members.
function sample(rig, speed, prowl = false) {
  const dt = 1 / 60
  const a = { x: 0, y: 0, z: 0, yaw: 0, speed, time: 0, turn: 0, bite: 0, eat: 0 }
  if (prowl) a.meal = { live: true, stalk: true }
  const { contacts, root } = rig
  const paws = contacts.map((c) => root.getObjectByName(c.name + '3'))
  const head = root.getObjectByName('Head')
  const p = new Vector3()
  const previous = []
  let unsupported = 0,
    diagonal = 0,
    triple = 0,
    height = 0,
    closest = Infinity
  const landings = []
  for (let frame = 0; frame < 300; frame++) {
    a.time = frame * dt
    a.x = a.time * speed
    rig.update(dt, a)
    if (frame < 120) continue
    height += head.getWorldPosition(p).y
    const mask = contacts.reduce((bits, c, i) => bits | (c.planted ? 1 << i : 0), 0)
    if (mask === 0) unsupported++
    if (mask === 6 || mask === 9) diagonal++
    if ([7, 11, 13, 14].includes(mask)) triple++
    for (const [j, c] of contacts.entries()) {
      if (c.planted && previous[j]) {
        assert.equal(c.x, previous[j].x)
        assert.equal(c.z, previous[j].z)
      } else if (c.planted && frame > 120) landings.push(c.name)
      previous[j] = c.planted ? { x: c.x, z: c.z } : null
    }
    for (let side = 0; side < 2; side++)
      closest = Math.min(closest, paws[side].position.distanceTo(paws[side + 2].position))
  }
  return { unsupported, diagonal, triple, height: height / 180, closest, landings }
}

for (const id of ['lion', 'tiger'])
  test(id + ' and companions change support sequence from prowl through gallop', async () => {
    const h = standardZoo.habitats.find((h) => h.id === id)
    const leader = await loadCat(id)
    const group = await createGroup(h, leader)
    for (const cat of [leader, ...group.members.map((member) => member.rig)]) {
      const prowl = sample(cat, 0.77, true)
      const walk = sample(cat, 1.16)
      assert.ok(prowl.height < walk.height - 0.1)
      assert.ok(prowl.triple > walk.triple && walk.triple > 70)
      assert.equal(prowl.unsupported + walk.unsupported, 0)
      const trot = sample(cat, 2.36)
      assert.ok(trot.diagonal > 155)
      const run = sample(cat, 4.3)
      assert.ok(run.unsupported > 8 && run.unsupported < 60)
      assert.ok(run.closest > 0.145, 'hind paws pass outside the fore pair')
      assert.ok(run.landings.length >= 14)
      assert.equal(new Set(run.landings.slice(0, 4)).size, 4)
      run.landings.slice(4).forEach((name, i) => assert.equal(name, run.landings[i]))
    }
  })
