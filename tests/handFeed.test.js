import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Scene, PerspectiveCamera, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigGrazer } from '../src/grazerRig.js'
import { handFeeding } from '../src/handFeed.js'
import { newAnimal, toss, step } from '../src/simulation.js'
import { fullZoo } from './collection.mjs'

// Run the production skeleton and food mesh without allocating a WebGL context.
async function load(h) {
  const file = await readFile(new URL('../public/animals/' + h.id + '.glb', import.meta.url))
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.parseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
      ''
    )
    return rigGrazer(scene, h)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}

const point = new Vector3()
function gap(food, lip) {
  food.updateWorldMatrix(true, false)
  const p = food.geometry.attributes.position
  let best = Infinity
  for (let i = 0; i < p.count; i++)
    best = Math.min(best, point.fromBufferAttribute(p, i).applyMatrix4(food.matrixWorld).distanceTo(lip))
  return best
}

for (const h of fullZoo.habitats.filter((h) => h.grazer)) {
  test(h.id + ' takes a portion from the hand and keeps it at the muzzle while chewing', async () => {
    const rig = await load(h)
    const scene = new Scene()
    const draw = handFeeding(scene)
    const hand = scene.children[0]
    const a = newAnimal(h)
    const dt = 1 / 50
    for (const aspect of [390 / 664, 16 / 9]) {
      const camera = new PerspectiveCamera(50, aspect, 0.045, 106)
      assert.ok(toss(a, h.food[0]))
      let checked = 0
      for (let i = 0; i < 900 && a.meal; i++) {
        step(a, dt, true)
        rig.update(dt, a)
        rig.root.position.set(h.x + a.x, a.y, a.z)
        rig.root.rotation.y = -a.yaw
        draw(a, rig, camera)
        if (!a.meal || a.meal.age < 0.49 || a.meal.age > 1.56 || i % 4) continue
        assert.ok(hand.visible)
        const portion = hand.children.slice(1).find((c) => c.visible)
        const lip = rig.feedPoint.getWorldPosition(new Vector3())
        const distance = gap(portion, lip)
        assert.ok(distance < 0.078, h.id + ' missed food by ' + distance + ' m')
        camera.updateMatrixWorld()
        const screen = lip.project(camera)
        assert.ok(
          Math.abs(screen.x) < 0.7 && Math.abs(screen.y) < 0.56 && screen.z < 1,
          'muzzle out of frame'
        )
        checked++
      }
      assert.ok(checked >= 12)
      assert.equal(hand.visible, false)
    }
  })
}
