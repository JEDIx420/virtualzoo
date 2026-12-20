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
    const bone = joints[skin.getX(i)].name
    const name = bone.startsWith('Tail') ? 'Tail' : bone
    if (!(name in floor)) continue
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    floor[name] = Math.min(floor[name], point.y - ground(h, point.x, point.z))
  }
  for (const [name, gap] of Object.entries(floor)) assert.ok(Math.abs(gap) < 0.04, name + ' clearance ' + gap)
})

// Measure the rendered feet over a complete stride. Use consecutive right
// hind touchdowns so that this also catches skipped steps and phase drift.
async function strideSample(id, pace) {
  const h = fullZoo.habitats.find((h) => h.id === id)
  const speed = typeof pace === 'number' ? pace : h[pace]
  const rig = await loadRig(h)
  const a = Object.assign(newAnimal(h), { x: -15, z: -22, yaw: 0, time: 0, scale: 1 })
  const feet = ['ForeL3', 'ForeR3', 'HindL3', 'HindR3'].map((name) => rig.root.getObjectByName(name))
  let previous = true
  const frames = []
  const rate = 120
  for (let i = 0; i < 5 * rate; i++) {
    advance(a, rig, speed, 0, 1 / rate)
    const down = rig.contacts.map((foot) => foot.planted)
    if (down[3] && !previous && frames.length) break
    const record = frames.length || (down[3] && !previous)
    previous = down[3]
    if (!record) continue
    const ankle = feet.map((foot) => new Vector3().setFromMatrixPosition(foot.matrixWorld))
    frames.push({
      down,
      toe: feet[0].rotation.z,
      yaw: feet[0].rotation.y,
      gap: Math.min(ankle[0].distanceTo(ankle[2]), ankle[1].distanceTo(ankle[3])),
      height: ankle[0].y - ground(h, ankle[0].x, ankle[0].z),
    })
  }
  assert.ok(frames.length > 30 && frames.length < 2 * rate, 'no regular stride')
  const timing = feet.map((_, i) => {
    const hits = frames.flatMap((f, n) => (f.down[i] && !frames.at(n - 1).down[i] ? [n / frames.length] : []))
    if (id === 'kangaroo' && speed > h.pace && i < 2) return null
    assert.equal(hits.length, 1, id + ' unexpected touchdown count for ' + feet[i].name)
    return hits[0]
  })
  return { frames, timing, period: frames.length / rate }
}

test('zebra separates walk, diagonal trot, three-beat canter and four-beat gallop', async () => {
  const walk = await strideSample('zebra', 'pace')
  const trot = await strideSample('zebra', 2.95)
  const canter = await strideSample('zebra', 4.8)
  const gallop = await strideSample('zebra', 'sprint')
  assert.ok(walk.timing[1] > 0.22 && walk.timing[1] < 0.28)
  assert.ok(walk.frames.every((f) => f.down.filter(Boolean).length >= 2))
  assert.ok(Math.min(...walk.frames.map((f) => f.toe)) < -0.41, 'no breakover')
  assert.ok(Math.max(...walk.frames.map((f) => f.toe)) > 0.08, 'no late toe flip')
  assert.ok(trot.timing[0] === 0 && Math.abs(trot.timing[1] - trot.timing[2]) < 0.02)
  assert.ok(
    trot.frames.some((f) => !f.down.some(Boolean)),
    'no suspension'
  )
  assert.ok(Math.abs(canter.timing[1] - canter.timing[2]) < 0.02 && canter.timing[0] > 0.45)
  assert.ok(gallop.timing[1] - gallop.timing[2] > 0.14)
  assert.ok(gallop.timing[0] - gallop.timing[1] > 0.15)
})

test('camel lengthens the walk into a paired lateral pace', async () => {
  const walk = await strideSample('camel', 'pace')
  const pace = await strideSample('camel', 'sprint')
  assert.ok(walk.period > 1.35)
  assert.ok(walk.timing[1] > 0.1 && walk.timing[1] < 0.2)
  assert.ok(walk.frames.every((f) => f.down.filter(Boolean).length >= 2))
  assert.ok(pace.timing[1] < 0.05 && pace.timing[0] - pace.timing[2] < 0.05)
})

test('panda rolls its inward-facing forepaw, clears the hind paw and takes low steps', async () => {
  for (const pace of ['pace', 'sprint']) {
    const { timing, frames } = await strideSample('panda', pace)
    if (pace === 'pace') assert.ok(timing[1] > 0.33 && timing[1] < 0.41)
    assert.ok(frames.every((f) => f.yaw < -0.1 && f.gap > 0.16 && f.height < 0.21))
    assert.ok(frames.some((f) => f.toe < -0.2))
  }
})

test('kangaroo transfers its weight over the hands and lengthens hops at near-steady cadence', async () => {
  const slow = await strideSample('kangaroo', 0.76)
  assert.ok(slow.timing[0] === slow.timing[1] && slow.timing[2] === 0)
  assert.ok(slow.frames.every(({ down }) => (down[0] && down[1]) || (down[2] && down[3])))
  const short = await strideSample('kangaroo', 2.65)
  const fast = await strideSample('kangaroo', 'sprint')
  assert.ok(Math.abs(fast.period - short.period) < 0.047)
  const support = (hop) => hop.frames.filter((f) => f.down[3]).length
  assert.ok(support(short) > support(fast) * 1.43)
  for (const hop of [short, fast]) {
    assert.ok(hop.frames.every(({ down }) => !down[0] && !down[1] && down[2] === down[3]))
  }
})

test('planted hooves, pads and paws meet the slope across the trail', async () => {
  const point = new Vector3()
  for (const id of ['zebra', 'camel', 'panda', 'kangaroo']) {
    const h = fullZoo.habitats.find((h) => h.id === id)
    const rig = await loadRig(h)
    const a = Object.assign(newAnimal(h), { x: -1.5, z: -22, scale: 1, yaw: 0, time: 0 })
    let mesh
    rig.root.traverse((o) => {
      if (o.isSkinnedMesh && o.geometry.index) mesh = o
    })
    const skin = mesh.geometry.attributes.skinIndex
    const names = ['ForeL3', 'ForeR3', 'HindL3', 'HindR3']
    const soles = names.map(() => [])
    for (let i = 0; i < skin.count; i++) {
      const index = names.indexOf(mesh.skeleton.bones[skin.getX(i)].name)
      if (index !== -1) soles[index].push(i)
    }
    const covered = new Set()
    for (let i = 0; i < 120; i++) {
      advance(a, rig, h.pace, 0, 1 / 60)
      if (i % 6) continue
      for (const [k, foot] of rig.contacts.entries()) {
        if (!foot.planted) continue
        let gap = Infinity
        for (const v of soles[k]) {
          mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld)
          gap = Math.min(gap, point.y - ground(h, point.x, point.z))
        }
        assert.ok(Math.abs(gap) < 0.016, id + ' ' + names[k] + ' lost ground contact by ' + gap + ' m')
        covered.add(k)
      }
    }
    assert.equal(covered.size, 4)
  }
})

test('manual kangaroo hop returns both long feet to stance at touchdown from any stride', async () => {
  const h = fullZoo.habitats.find((h) => h.id === 'kangaroo')
  const rig = await loadRig(h)
  for (const fps of [30, 60]) {
    for (let i = 0; i < 6; i++) {
      const a = Object.assign(newAnimal(h), { x: -18, z: -21, yaw: 0, scale: 1, time: i * 10 })
      const dt = 1 / fps,
        speed = i < 3 ? 2.82 : h.sprint
      for (let n = 0; n < fps * (0.66 + 0.075 * i); n++) advance(a, rig, speed, 0, dt)
      assert.ok(triggerLeap(a))
      let touched = false
      for (let n = 0; n < 2 * fps && a.leap; n++) {
        const before = a.leap.phase
        advance(a, rig, speed, 0, dt)
        if (before < 1 && a.leap?.phase === 1) {
          touched = true
          for (const limb of ['HindR', 'HindL']) {
            const heel = rig.root.getObjectByName(limb + '2')
            const toe = rig.root.getObjectByName(limb + '3')
            const joint = toe.getWorldPosition(new Vector3())
            assert.ok(heel.position.y > toe.position.y, 'heel below toe at touchdown')
            assert.ok(Math.abs(toe.rotation.z) < 0.18, 'landed on pointed toes')
            assert.ok(Math.abs(joint.y - ground(h, joint.x, joint.z) - 0.055) < 0.026, 'airborne at landing')
          }
        }
      }
      assert.ok(touched)
    }
  }
})
