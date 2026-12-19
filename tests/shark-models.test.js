import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { createAquatic } from '../src/aquatics.js'

for (const [id, name, reach, length] of [
  ['bullShark', 'Bull shark', 1.8, 4.07],
  ['tigerShark', 'Tiger shark', 2.11, 4.914],
]) {
  test(name + ' has a weighted full-length skin, a responsive tail and an articulated bite', async () => {
    const { root, feedPoint, update } = await createAquatic(id)
    const mesh = root.getObjectByName(name)
    const { position, normal, pigmentUV, skinWeight, skinIndex } = mesh.geometry.attributes
    for (const attribute of [normal, position, pigmentUV]) {
      assert.equal(attribute.count, position.count)
      assert.ok(attribute.array.every(Number.isFinite))
    }
    // Measure the chord outside the body on both sides. A narrow or
    // collapsed foil here reads as a rod from the viewing window.
    const scale = reach / 1.8
    const fins = [[], []]
    let nose = 0,
      tail = 0
    for (let i = 0; i < position.count; i++) {
      const z = position.getZ(i) / scale
      if (Math.abs(Math.abs(z) - 0.51) < 0.019) fins[Number(z > 0)].push(position.getX(i) / scale)
      if (position.getX(i) > position.getX(nose)) nose = i
      if (position.getX(i) < position.getX(tail)) tail = i
      const sum = skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i)
      assert.ok(Math.abs(sum - 1) < 1e-6)
      assert.ok(
        skinIndex.getX(i) < mesh.skeleton.bones.length &&
          skinIndex.getY(i) < mesh.skeleton.bones.length &&
          skinIndex.getZ(i) < mesh.skeleton.bones.length
      )
    }
    for (const fin of fins) {
      const chord = Math.max(...fin) - Math.min(...fin)
      assert.ok(chord > (id === 'bullShark' ? 0.4 : 0.3) && chord < 0.55)
    }
    assert.ok(Math.abs(position.getX(nose) - position.getX(tail) - length) < 0.01)
    const point = new Vector3()
    const pose = { time: 0, speed: 0, turn: 0, pitch: 0, bite: 0, eat: 0 }
    function frame() {
      update(1 / 60, pose)
      root.updateMatrixWorld(true)
      mesh.skeleton.update()
      pose.time += 1 / 60
    }
    frame()
    feedPoint.getWorldPosition(point)
    assert.ok(Math.abs(point.x - reach) < 0.005)
    const jaw = root.getObjectByName('Jaw')
    assert.ok(Math.abs(jaw.rotation.z) < 0.04)
    pose.bite = 1
    frame()
    assert.ok(jaw.rotation.z < -0.62)
    assert.ok(mesh.material.userData.membrane.value > 0.95)
    pose.bite = 0
    pose.speed = 1.69
    pose.pitch = -0.22
    let lo = Infinity,
      hi = -Infinity
    for (let i = 0; i < 360; i++) {
      frame()
      mesh.getVertexPosition(tail, point)
      lo = Math.min(lo, point.z)
      hi = Math.max(hi, point.z)
    }
    assert.ok(hi - lo > 0.37 && hi - lo < 1.48, 'caudal stroke during a descent')
    assert.ok(Math.abs(jaw.rotation.z) < 0.04)
    assert.equal(mesh.material.userData.membrane.value, 0)
  })
}
