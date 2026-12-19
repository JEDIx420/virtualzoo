import { readFile } from 'node:fs/promises'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { standardZoo } from '../src/exhibits.js'
import { rigAquatic, createAquatic } from '../src/aquatics.js'
import { newAnimal, step, toss, bounds } from '../src/simulation.js'
import { swimArc } from '../src/swim.js'

async function whiteShark() {
  const bytes = await readFile(new URL('../public/animals/shark.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const { scene } = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      ''
    )
    return rigAquatic('shark', scene)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}

for (const h of standardZoo.habitats.filter((h) => h.ocean)) {
  test(h.name + ' bends the nose and tail along the same arc, independent of frame rate', async () => {
    const rig = h.reef ? await createAquatic(h.id) : await whiteShark()
    const sensors = [rig.feedPoint, rig.root.getObjectByName('Tail9')]
    const p = new Vector3()
    // Both ends of a curved body must be inside a turn relative to its
    // tangent at the centre. Average over successive propulsive strokes.
    for (const rate of [40, 90]) {
      for (const side of [-1, 1]) {
        const state = Object.assign(newAnimal(h), { turn: 0.37 * side, speed: 2 })
        const sums = [0, 0]
        let count = 0
        for (let i = 1; i <= rate * 17; i++) {
          state.time = i / rate
          rig.update(1 / rate, state)
          if (i <= rate * 3) continue
          rig.root.updateMatrixWorld()
          count++
          sensors.forEach((bone, index) => {
            bone.getWorldPosition(p)
            sums[index] += side * p.z
          })
        }
        for (const sum of sums)
          assert.ok(sum / count > 0.14 && sum / count < 0.54, 'rear body skidded outside the turn')
      }
    }
  })
  test(
    h.name + ' cannot pivot at rest in open water, can bank clear of a wall and ascends to a prepared meal',
    () => {
      const a = newAnimal(h),
        b = bounds(h)
      assert.equal(Math.abs(swimArc(a, b, 0, 1, true).turn), 0)
      a.x = -b.width
      a.yaw = Math.PI
      assert.ok(Math.abs(swimArc(a, b, 0, 1, true).turn) > 0.2)
      const deep = Object.assign(newAnimal(h), { x: -10, z: -24, y: -4, depth: -4, speed: h.pace })
      assert.ok(toss(deep, h.food[0]))
      let bit = false
      for (let i = 0; i < 30 * 60 && deep.meal; i++) {
        const depth = deep.depth
        const speed = deep.speed
        step(deep, 1 / 60)
        assert.ok(
          Math.abs(deep.depth - depth) * 60 <= 0.45 * speed,
          'vertical movement exceeded swimming speed'
        )
        if (deep.meal?.stage === 'eat' && !bit) {
          assert.ok(Math.abs(deep.y - deep.meal.y) < 0.32, 'jaw not at fish depth')
          bit = true
        }
      }
      assert.ok(bit)
      assert.equal(deep.meals, 1)
    }
  )
}
