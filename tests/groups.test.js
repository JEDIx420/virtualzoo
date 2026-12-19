import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigAquatic } from '../src/aquatics.js'
import { rigCat } from '../src/cats.js'
import { rigMegafauna } from '../src/megafauna.js'
import { createGroup } from '../src/groups.js'
import { bounds, ground, grove, habitats, newAnimal, step, toss } from '../src/simulation.js'

async function leader(id) {
  const data = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const glb = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
    if (id === 'crocodile') return rigAquatic(id, glb.scene)
    if (id === 'lion' || id === 'tiger') return rigCat(id, glb.scene)
    return rigMegafauna(id, glb)
  } finally {
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
}
const expected = {
  crocodile: ['Female'],
  tiger: ['Tigress'],
  lion: ['Lioness', 'Lioness'],
  elephant: ['Cow', 'Calf', 'Juvenile'],
  hippo: ['Mother', 'Calf', 'Calf', 'Calf'],
  shark: [],
}
const skinFor = (rig) => rig.root.getObjectByProperty('isSkinnedMesh', true)
for (const h of habitats)
  test(h.id + ' group uses independent rigs, scales and a shared texture', async () => {
    const rig = h.ocean ? null : await leader(h.id)
    const a = newAnimal(h)
    const { root, members, update } = await createGroup(h, rig)
    assert.deepEqual(
      members.map((m) => m.name),
      expected[h.id]
    )
    assert.equal(root.children.length, members.length)
    update(0, a)
    if (h.ocean) return
    const original = skinFor(rig)
    const skeletons = new Set([original.skeleton.bones[0]])
    const initial = members.map((m) => [m.x, m.y, m.z, m.yaw])
    for (const m of members) {
      const mesh = skinFor(m.rig)
      assert.notEqual(mesh.material, original.material)
      assert.equal(mesh.material.map, original.material.map)
      assert.ok(m.scale < 1 && m.scale > 0.29)
      assert.equal(m.rig.root.scale.x, m.scale)
      skeletons.add(mesh.skeleton.bones[0])
      const p = m.pose
      assert.ok(Math.abs(ground(p.h, p.x, p.z) * m.scale - ground(h, m.x, m.z)) < 1e-6)
      if (h.id === 'lion') {
        assert.equal(m.ears.length, 2)
        assert.notEqual(mesh.geometry, original.geometry)
        assert.ok(mesh.geometry.boundingBox.max.y < original.geometry.boundingBox.max.y - 0.08)
      }
    }
    assert.equal(skeletons.size, 1 + members.length)
    assert.equal(new Set(members.map((m) => m.scale)).size, members.length)

    const { width, back, front } = bounds(h)
    const dt = 1 / 40
    let together = 0,
      active = 0,
      chasing = 0
    for (let i = 0; i < 45 / dt; i++) {
      if (i === 40 && h.live) toss(a, h.live[0])
      step(a, dt)
      update(dt, a)
      for (const m of members) {
        assert.ok(Number.isFinite(m.y + m.speed + m.yaw + m.turn))
        assert.ok(Math.abs(m.x) <= width && m.z >= back && m.z <= front)
        if (h.wet) assert.ok(Math.hypot(m.x - grove.x, m.z - grove.z) >= grove.r - 1e-6)
        const distance = Math.hypot(a.x - m.x, a.z - m.z)
        assert.ok(distance > 0.51, 'overlaps playable animal')
        if (i > 15 / dt && m.index > 0) {
          active++
          if (Math.hypot(m.x - members[0].x, m.z - members[0].z) < 6.5) together++
        }
        if (a.meal?.live) {
          assert.ok(Math.hypot(a.meal.x - m.x, a.meal.z - m.z) > 0.72, 'companion crossed prey')
          if (m.speed > h.pace * 1.34) chasing++
        }
      }
    }
    if (['elephant', 'hippo'].includes(h.id))
      assert.ok(together > active * 0.89, 'young return to their mother')
    if (h.id === 'lion') assert.ok(chasing > 5, 'lionesses accelerate to flank prey')
    root.updateMatrixWorld(true)
    for (const m of members) {
      assert.ok(m.distance > 5, 'individual patrol')
      const mesh = skinFor(m.rig)
      for (const bone of mesh.skeleton.bones) assert.ok(bone.matrixWorld.elements.every(Number.isFinite))
    }
    const before = members.map((m) => [m.time, m.x, m.y, m.z, m.yaw])
    update(0, a)
    assert.deepEqual(
      members.map((m) => [m.time, m.x, m.y, m.z, m.yaw]),
      before
    )
    update(0, newAnimal(h))
    assert.deepEqual(
      members.map((m) => [m.x, m.y, m.z, m.yaw]),
      initial
    )
  })
