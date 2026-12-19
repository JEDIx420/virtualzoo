import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createAviary, aviaryViews, roosts } from '../src/aviary.js'

for (const [id, count, kinds] of [
  ['aviary', 40, 7],
  ['vultures', 15, 4],
]) {
  const perches = roosts(id === 'vultures')
  const rig = createAviary({ id })
  const birds = rig.root.children
  const flyers = birds.slice(perches.length)
  test(id + ' keeps articulated birds up in the trees, away from the walking path', async () => {
    await rig.ready
    rig.audio(null, null, false)
    assert.equal(birds.length, count)
    assert.equal(new Set(birds.map((m) => m.name)).size, kinds)
    assert.equal(new Set(birds.map((m) => m.skeleton.getBoneByName('Crown'))).size, count)
    assert.ok(flyers.length >= 0.44 * count)
    const perched = birds.slice(0, perches.length)
    for (const [i, { eye, target }] of aviaryViews.slice(0, 4).entries()) {
      const view = new Vector3(...eye)
      const sight = new Vector3(...target).sub(view).normalize()
      assert.ok(
        perched.some((b) => {
          const d = b.position.clone().sub(view)
          return d.length() < 15 && d.normalize().dot(sight) > 0.96
        }),
        'a visible roost in the middle distance'
      )
      if (!i) continue
      const previous = new Vector3(...aviaryViews[i - 1].eye)
      for (let k = 0; k <= 40; k++) {
        const p = previous.clone().lerp(view, k / 40)
        for (const { position } of perched) {
          assert.ok(position.y > 2.4)
          assert.ok(Math.hypot(position.x - p.x, position.z - p.z) > 5, 'perch near the trail')
        }
      }
    }
    // Talons stay on their branch even during the longest head turn.
    rig.update(0, { time: 0 })
    rig.root.updateMatrixWorld(true)
    const anchors = birds
      .slice(0, perches.length)
      .map((m) => m.skeleton.getBoneByName('Base').matrixWorld.clone())
    const first = birds[0].skeleton.getBoneByName('Crown')
    const start = first.matrixWorld.clone()
    rig.update(0, { time: 4.5 })
    rig.root.updateMatrixWorld(true)
    assert.ok(!start.equals(first.matrixWorld))
    anchors.forEach((m, i) => assert.ok(m.equals(birds[i].skeleton.getBoneByName('Base').matrixWorld)))
  })
  test(id + ' flies continuous banked circuits, even at the loop seam', () => {
    rig.update(0, { time: 0 })
    const prev = flyers.map((m) => m.position.clone())
    const forward = new Vector3(),
      dir = new Vector3()
    const dt = 1 / 30
    const shoulder = flyers[0].skeleton.getBoneByName('Shoulder1')
    const tip = flyers[0].skeleton.getBoneByName('Wrist1')
    let span = 0,
      flex = 0,
      minGap = Infinity
    for (let n = 1; n <= 1800; n++) {
      rig.update(dt, { time: n * dt })
      for (const [j, bird] of flyers.entries()) {
        const p = bird.position
        assert.ok(p.y > 3.6 && p.y < 15 && Math.abs(p.x) < 16 && p.z > -34 && p.z < -5)
        dir.subVectors(p, prev[j])
        const speed = dir.length() / dt
        assert.ok(speed > 4 && speed < 7)
        assert.ok(forward.set(1, 0, 0).applyQuaternion(bird.quaternion).dot(dir.normalize()) > 0.98)
        prev[j].copy(p)
        for (let k = 0; k < j; k++) minGap = Math.min(minGap, p.distanceTo(flyers[k].position))
      }
      span = Math.max(span, Math.abs(shoulder.rotation.x))
      flex = Math.max(flex, Math.abs(tip.rotation.x))
    }
    assert.ok(span > 0.5 && flex > 0.16)
    assert.ok(minGap > 0.85)
  })
}
