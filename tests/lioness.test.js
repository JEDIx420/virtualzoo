import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigCat } from '../src/cats.js'
import { createGroup } from '../src/groups.js'
import { standardZoo } from '../src/exhibits.js'

test('lioness mane removal preserves the paw pads, chest skinning and the original male', async () => {
  const data = await readFile(new URL('../public/animals/lion.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  let scene
  try {
    const gltf = await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      ''
    )
    scene = gltf.scene
  } finally {
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
  const source = scene.getObjectByProperty('isSkinnedMesh', true)
  const geometry = source.geometry
  const original = geometry.attributes.position
  const positionCopy = original.array.slice()
  const h = standardZoo.habitats.find((h) => h.id === 'lion')
  const { members } = await createGroup(h, rigCat('lion', scene))
  const bind = source.skeleton.boneInverses[0].clone()
  bind.elements[13] += 0.735
  const v = new Vector3(),
    ref = new Vector3()
  for (const { rig, ears } of members) {
    const mesh = rig.root.getObjectByProperty('isSkinnedMesh', true)
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    const nape = new Box3()
    const crown = new Box3()
    let pads = 0
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(bind)
      ref.fromBufferAttribute(original, i).applyMatrix4(bind)
      if (ref.y < 0.16) {
        assert.ok(v.equals(ref))
        pads++
      }
      if (v.x > 0.738 && v.x < 0.817) nape.expandByPoint(v)
      if (v.x > 0.864 && v.x < 0.923) crown.expandByPoint(v)
      let sum = 0
      for (let k = 0; k < 4; k++) {
        assert.ok(skinIndex.getComponent(i, k) < mesh.skeleton.bones.length)
        sum += skinWeight.getComponent(i, k)
      }
      assert.ok(Math.abs(1 - sum) < 1e-6)
    }
    assert.ok(pads > 100)
    // A broad skull with a rounded forehead, and no spikes above the nape.
    assert.ok(crown.max.y > 1.17 && crown.max.y < 1.23)
    assert.ok(nape.max.y < crown.max.y && nape.max.z - nape.min.z < 0.395)
    for (const ear of ears) assert.equal(ear.parent, rig.root.getObjectByName('Head'))
  }
  assert.equal(source.geometry, geometry)
  assert.deepEqual(original.array, positionCopy)
})
