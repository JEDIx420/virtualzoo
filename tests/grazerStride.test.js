import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { fullZoo } from './collection.mjs'
import { loadRig } from './grazerFixture.mjs'
import { newAnimal, ground } from '../src/simulation.js'
import { triggerLeap, updateLeap } from '../src/leap.js'

function advance(a, rig, speed, turn, dt) {
  a.speed = speed * a.scale
  a.turn = turn
  const yaw = a.yaw + turn * dt * 0.5
  a.x += a.speed * dt * Math.cos(yaw)
  a.z += a.speed * dt * Math.sin(yaw)
  a.yaw += turn * dt
  a.y = ground(a.h, a.x, a.z)
  a.time += dt
  updateLeap(a, dt)
  rig.update(dt, a)
  rig.root.scale.setScalar(a.scale)
  rig.root.position.set(a.x, a.y + (a.leap?.height || 0), a.z)
  rig.root.rotation.y = -a.yaw
  rig.root.updateMatrixWorld()
}

for (const h of fullZoo.habitats.filter((h) => h.grazer)) {
  test(h.id + ' plants its feet through acceleration, curved travel, stops and backing up', async () => {
    const rig = await loadRig(h)
    const joint = (name) => rig.root.getObjectByName(name)
    const feet = ['ForeL', 'ForeR', 'HindL', 'HindR'].map((name, i) => {
      const chain = [0, 1, 2, 3].map((k) => joint(name + k))
      const segments = chain.slice(1).map((j, k) => j.position.distanceTo(chain[k].position))
      return { chain, segments, plant: rig.contacts[i], last: new Vector3(), locked: false }
    })
    const xyz = new Vector3()
    for (const [dt, scale] of [
      [1 / 60, 1],
      [1 / 40, 0.75],
    ]) {
      const a = Object.assign(newAnimal(h), { x: -8, z: -18, scale, yaw: 0 })
      let samples = 0
      for (let i = 0; i < 10 / dt; i++) {
        const t = i * dt
        const v =
          t < 2
            ? h.pace
            : t < 4
              ? h.pace + ((h.sprint - h.pace) * (t - 2)) / 2
              : t < 5
                ? h.sprint
                : t < 7
                  ? (h.sprint * (7 - t)) / 2
                  : t < 8
                    ? -h.pace * 0.56
                    : 0
        advance(a, rig, v, t < 7 ? 0.48 * Math.sin(1.3 * t) : t < 8 ? 1.1 : 0, dt)
        for (const [k, f] of feet.entries()) {
          const [root, , , foot] = f.chain
          const girdle = joint(k < 2 ? 'Chest' : 'Hip')
          const separation = Math.hypot(
            root.position.x - girdle.position.x,
            root.position.y - girdle.position.y
          )
          assert.ok(separation < h.height * 0.26, 'limb detached by ' + separation)
          for (const [n, len] of f.segments.entries()) {
            const actual = f.chain[n].position.distanceTo(f.chain[n + 1].position)
            assert.ok(Math.abs(actual - len) < 0.001, 'segment stretched by ' + (actual - len))
          }
          xyz.setFromMatrixPosition(foot.matrixWorld)
          if (i > 0 && f.plant.planted && f.locked && t < 8) {
            assert.ok(xyz.distanceTo(f.last) < 0.003, 'planted foot slid ' + xyz.distanceTo(f.last))
            samples++
          }
          f.locked = f.plant.planted
          f.last.copy(xyz)
        }
      }
      assert.ok(samples > 5 / dt)
      assert.ok(
        rig.contacts.slice(h.id === 'kangaroo' ? 2 : 0).every((c) => c.planted),
        'all feet settle after braking'
      )
      assert.ok(triggerLeap(a))
      for (let i = 0; i < 3 / dt; i++) {
        advance(a, rig, 0.5, 0, dt)
        if (a.leap?.height > 0.005) assert.ok(rig.contacts.every((c) => !c.planted))
      }
      assert.equal(a.leap, null)
    }
  })

  test(
    h.id + ' uses its species footfall pattern at a run and keeps its head clear when browsing',
    async () => {
      const rig = await loadRig(h)
      const a = Object.assign(newAnimal(h), { x: -13, z: -22, scale: 1, yaw: 0 })
      const counts = [0, 0, 0, 0]
      let pace = 0,
        diagonal = 0,
        together = 0,
        flying = 0
      for (let i = 0; i < 240; i++) {
        advance(a, rig, h.sprint, 0, 1 / 60)
        const [l, r, bl, br] = rig.contacts.map((p) => p.planted)
        rig.contacts.forEach((p, j) => (counts[j] += +p.planted))
        if ((l && bl) || (r && br)) pace++
        if ((l && br) || (r && bl)) diagonal++
        if (bl && br) together++
        if (!l && !r && !bl && !br) flying++
        if (h.id === 'kangaroo') assert.equal(bl, br)
      }
      assert.ok(Math.min(...counts.slice(2)) > 20)
      if (h.id === 'kangaroo') assert.ok(counts[0] + counts[1] === 0 && flying > 90)
      if (h.id === 'camel') assert.ok(pace > 140 && diagonal < 5)
      if (h.id === 'panda') assert.ok(diagonal > 140 && pace < 5)
      if (h.id === 'stag' || h.id === 'zebra') assert.ok(together > 5 && flying > 12)
      if (h.id === 'giraffe') assert.ok(together > 20 && pace > diagonal && pace < 80)
      a.x = 2
      a.z = -6
      a.forage = 1
      const muzzle = new Vector3()
      for (let i = 0; i < 100; i++) advance(a, rig, 0, 0, 1 / 60)
      rig.feedPoint.getWorldPosition(muzzle)
      const clearance = muzzle.y - ground(h, muzzle.x, muzzle.z)
      if (h.id === 'giraffe') assert.ok(clearance > 4.4)
      else assert.ok(clearance > 0 && clearance < 0.26, 'browse height ' + clearance)
    }
  )
}

// Test the skinned surface as well as the bone axes. The underside of
// the tail can penetrate terrain even with a correctly placed tail joint.
test('kangaroo leans onto its forepaws and tail to graze', async () => {
  const h = fullZoo.habitats.find((h) => h.id === 'kangaroo')
  const rig = await loadRig(h)
  const a = Object.assign(newAnimal(h), { x: 2, z: -6, scale: 1, yaw: 0, forage: 1 })
  for (let i = 0; i < 75; i++) advance(a, rig, 0, 0, 1 / 60)
  assert.ok(rig.contacts.every((c) => c.planted))
  let mesh
  rig.root.traverse((o) => {
    if (o.isSkinnedMesh && o.geometry.index) mesh = o
  })
  const skin = mesh.geometry.attributes.skinIndex
  const point = new Vector3()
  const joints = mesh.skeleton.bones
  const floor = { Tail: Infinity, ForeL3: Infinity, ForeR3: Infinity, HindL3: Infinity, HindR3: Infinity }
  for (let i = 0; i < skin.count; i++) {
    const name = joints[skin.getX(i)].name
    if (!(name in floor)) continue
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    floor[name] = Math.min(floor[name], point.y - ground(h, point.x, point.z))
  }
  for (const [name, gap] of Object.entries(floor)) assert.ok(Math.abs(gap) < 0.04, name + ' clearance ' + gap)
})
