import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, PerspectiveCamera, Vector3 } from 'three'
import { loadRig } from './grazerFixture.mjs'
import { handFeeding } from '../src/handFeed.js'
import { newAnimal, toss, step } from '../src/simulation.js'
import { fullZoo } from './collection.mjs'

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
    const scene = new Scene()
    const draw = handFeeding(scene)
    const hand = scene.children[0]
    const tongue = hand.getObjectByName('Prehensile tongue')
    const dt = 1 / 50
    const rig = await loadRig(h)
    for (const aspect of [390 / 844, 390 / 664, 16 / 9]) {
      const a = newAnimal(h)
      if (aspect < 0.5) {
        a.x = 12
        a.z = -15
      }
      const camera = new PerspectiveCamera(50, aspect, 0.045, 106)
      assert.ok(toss(a, h.food[0]))
      let checked = 0
      for (let i = 0; i < 900 && a.meal; i++) {
        step(a, dt, true)
        rig.update(dt, a)
        rig.root.position.set(h.x + a.x, a.y, a.z)
        rig.root.rotation.y = -a.yaw
        draw(a, rig, camera)
        if (a.meal?.elapsed > 1.5 && Math.hypot(a.x - a.meal.x, a.z - a.meal.z) > 2.5)
          assert.ok(Math.abs(hand.position.z + 0.71) < 0.01, 'glove followed animal across paddock')
        if (!a.meal || a.meal.age < 0.49 || a.meal.age > 1.56 || i % 4) continue
        assert.ok(hand.visible)
        const portion = hand.children.slice(1).find((c) => c.visible)
        const lip = rig.feedPoint.getWorldPosition(new Vector3())
        const distance = gap(portion, lip)
        if (h.id === 'giraffe' && a.meal.age < 1.08) {
          // The tongue bridges the gap until the leaves reach the lips.
          assert.ok(tongue.visible)
          assert.ok(gap(tongue, lip) < 0.05, 'tongue detached from muzzle')
          if (a.meal.age < 0.65) assert.ok(distance > 0.12, 'keeper pushed the food straight into the mouth')
          const q = new Vector3()
          const attr = tongue.geometry.attributes.position
          let contact = Infinity
          for (let j = 0; j < attr.count; j += 8)
            contact = Math.min(contact, gap(portion, tongue.localToWorld(q.fromBufferAttribute(attr, j))))
          assert.ok(contact < 0.02, 'tongue missed branch by ' + contact + ' m')
        } else {
          assert.ok(distance < 0.078, h.id + ' missed food by ' + distance + ' m')
          if (a.meal.age > 1.33 || h.id !== 'giraffe') assert.equal(tongue.visible, false)
        }
        camera.updateMatrixWorld()
        if (a.meal.age < 0.81) {
          const palm = hand.position.clone().project(camera)
          assert.ok(
            Math.abs(palm.x) < 0.84 && Math.abs(palm.y) < (aspect < 1 ? 0.48 : 0.76) && palm.z < 1,
            'keeper glove off screen ' + [aspect, palm.x, palm.y, palm.z]
          )
        }
        const release = hand.children[0].morphTargetInfluences[0]
        if (a.meal.age < 0.56) assert.ok(release < 0.01)
        if (a.meal.age > 1.14) assert.ok(release > 0.91)
        const screen = lip.project(camera)
        assert.ok(
          Math.abs(screen.x) < 0.7 && Math.abs(screen.y) < 0.56 && screen.z < 1,
          'muzzle out of frame'
        )
        if (a.meal.age < 0.75) {
          a.meal.watch = true
          const view = camera.clone()
          draw(a, rig, camera)
          assert.equal(hand.children[0].visible, false)
          assert.ok(hand.visible && portion.visible)
          assert.equal(tongue.visible, h.id === 'giraffe')
          assert.ok(view.position.equals(camera.position) && view.quaternion.equals(camera.quaternion))
          assert.equal(view.fov, camera.fov)
          a.meal.watch = false
        }
        checked++
      }
      assert.ok(checked >= 12)
      assert.equal(hand.visible, false)
    }
  })
}
