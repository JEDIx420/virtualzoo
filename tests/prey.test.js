import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { preyDisplay } from '../src/prey.js'
import { newAnimal, step, toss } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

// Use actual meshopt geometry and skin matrices in Node. Only the browser
// image decoder is stubbed here, and the tour separately exercises textures.
async function setup() {
  async function load(id) {
    const bytes = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const glb = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      ''
    )
    return glb.scene
  }
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const scene = new T.Scene()
    const display = preyDisplay(scene, await load('chicken'), await load('deer'))
    const rig = { feedPoint: new T.Object3D() }
    const effects = scene.getObjectByName('Bite effects')
    return { scene, display, rig, effects }
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}

test('prey skins, catch point, injury toggle and cleanup through each live hunt', async () => {
  const { scene, display, rig, effects } = await setup()
  const parent = scene.getObjectByName('Live prey')
  display.warm(true)
  assert.ok(parent.children.every((n) => n.visible))
  display.warm(false)
  assert.ok(parent.children.every((n) => !n.visible))
  for (const h of habitats.filter((h) => h.live)) {
    for (const name of h.live) {
      const animal = newAnimal(h)
      const pose = scene.getObjectByName(name)
      const root = pose.children[0]
      const mesh = root.isMesh ? root : root.getObjectByProperty('isSkinnedMesh', true)
      const joint = root.getObjectByName(name === 'Deer' || name === 'Goat' ? 'ForeL3' : 'LegL2')
      const aquatic = name === 'Live tuna' || name === 'Live fish'
      const id = h.id + ' eating ' + name
      assert.equal(toss(animal, name), true, id)
      let peak = -Infinity,
        low = Infinity,
        covered = false
      const up = new T.Vector3()
      for (let frame = 0; frame < 2200 && animal.meal; frame++) {
        step(animal, 0.025, true)
        const { meal, eat, x, y, z, yaw } = animal
        rig.feedPoint.position.set(
          h.x + x + h.reach * Math.cos(yaw),
          y + h.height,
          z + h.reach * Math.sin(yaw)
        )
        display(animal, rig, true)
        scene.updateMatrixWorld(true)
        if (!meal) break
        if (h.id === 'crocodile' && eat > 0.14 && eat < (name === 'Goat' ? 0.78 : 0.44)) {
          const bite = name === 'Goat' ? [0.13, 0.5, 0] : aquatic ? [0.035, 0.005, 0] : [0.025, 0.205, 0]
          const marker = root.localToWorld(new T.Vector3(...bite))
          assert.ok(pose.visible && pose.scale.x === 1, id + ' consumed before the swallow')
          assert.ok(marker.distanceTo(rig.feedPoint.position) < 0.002, id + ' lost its grip')
        }
        assert.ok(pose.matrixWorld.elements.every(Number.isFinite), id)
        if (meal.stage === 'hunt') {
          assert.equal(effects.visible, false)
          assert.ok(pose.visible)
          assert.ok(Math.abs(pose.position.x - (h.x + meal.x)) < 1e-6)
          assert.ok(Math.abs(pose.position.z - meal.z) < 1e-6)
          // Monitor changing tail flex or distal leg clearance in the
          // prey's own frame, independent of travel across the habitat.
          const v = aquatic
            ? mesh.geometry.attributes.position.getZ(0)
            : joint.getWorldPosition(up).y - meal.y
          low = Math.min(low, v)
          peak = Math.max(peak, v)
        } else if (!covered && eat > 0.23) {
          covered = true
          assert.equal(effects.visible, true)
          assert.equal(effects.getObjectByName('Dispersing plume').visible, aquatic)
          if (name !== 'Deer' && (name !== 'Goat' || h.wet)) {
            const p = new T.Vector3(
              ...(name === 'Goat' ? [0.13, 0.5, 0] : aquatic ? [0.035, 0.005, 0] : [0.025, 0.205, 0])
            )
            assert.ok(
              root.localToWorld(p).distanceTo(rig.feedPoint.position) < 0.002,
              id + ' detached after capture'
            )
          }
          display(animal, rig, false)
          assert.equal(effects.visible, false, id + ' failed to hide effects')
        }
      }
      assert.ok(peak - low > (aquatic ? 0.03 : 0.045), id + ' missing gait or tail movement')
      assert.ok(covered, id + ' never reached feeding')
      assert.equal(animal.meals, 1)
      assert.ok(
        parent.children.every((n) => !n.visible),
        id + ' stale scene'
      )
    }
  }
})
