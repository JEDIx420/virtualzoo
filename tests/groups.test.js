import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigAquatic } from '../src/aquatics.js'
import { rigCat } from '../src/cats.js'
import { rigMegafauna } from '../src/megafauna.js'
import { remaining } from '../src/feeding.js'
import { contactDistance } from '../src/hunt.js'
import { triggerLeap } from '../src/leap.js'
import { toggleDive } from '../src/dive.js'
import { clearAngle, cycleMember, playerSubject, roster, control } from '../src/player.js'
import { createGroup } from '../src/groups.js'
import { clearance } from '../src/social.js'
import { act, bounds, ground, grove, newAnimal, step, toss } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

async function leader({ id, variant }) {
  const data = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const glb = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
    if (id === 'crocodile') return rigAquatic(id, glb.scene, true, variant)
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
  hammerhead: [],
}
const skinFor = (rig) => rig.root.getObjectByProperty('isSkinnedMesh', true)
for (const h of habitats)
  test(h.key + ' group uses independent rigs, scales and a shared texture', async () => {
    const rig = h.ocean ? null : await leader(h)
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

test('crocs pinned nose to nose at the front can turn out and hunt on the opposite bank', async () => {
  const h = habitats.find((h) => h.key === 'crocodile')
  const { members, update } = await createGroup(h, await leader(h))
  for (const food of ['Live chicken', 'Goat']) {
    const a = newAnimal(h)
    update(0, a)
    const z = bounds(h).front
    Object.assign(a, { x: -6.4, z, yaw: 2.1 })
    Object.assign(members[0], { x: -8.7, z, yaw: 1.4 })
    assert.ok(toss(a, food))
    for (let i = 0; a.meal && i < 30 * 40; i++) {
      step(a, 1 / 40)
      update(1 / 40, a, false)
      assert.ok(clearance(a, members[0]) > 0)
    }
    assert.ok(!a.meal, food + ' hunt never finished')
  }
})

// Run the same fixed substeps as main.js. Every hunt should engage the
// other animals even if the visitor never takes control of the adult.
for (const h of habitats.filter((h) => h.live && !h.ocean)) {
  test(h.key + ' group tracks and intercepts each kind of live prey', async () => {
    const { members, update } = await createGroup(h, await leader(h))
    for (const food of h.live) {
      const a = newAnimal(h)
      a.hunters = members
      update(0, a)
      assert.ok(toss(a, food))
      const prey = a.meal
      const dt = 1 / 60
      const moved = members.map(() => 0)
      let closing = 0
      let spread = 0
      let bothRunning = 0
      let postBite
      for (let frame = 0; a.meal && frame < 25 / dt; frame++) {
        step(a, dt, true)
        update(dt, a)
        const eating = prey.stage === 'eat'
        for (const m of members) {
          assert.ok(
            Math.hypot(m.x - m.oldX, m.z - m.oldZ) < dt * h.sprint * 2,
            'Sudden displacement at contact'
          )
          assert.ok(Math.hypot(m.x - a.x, m.z - a.z) > 0.8, 'Hunter overlaps lead body')
        }
        if (!eating) {
          for (const m of members) {
            assert.equal(m.pose.meal.live, true)
            assert.ok(Math.abs(m.pose.meal.x * m.scale - prey.x) < 1e-6)
            const d = Math.hypot(prey.x - m.x, prey.z - m.z)
            assert.ok(d > contactDistance(h, m, prey) - 0.05, 'Prey intersects a hunter')
            moved[m.index] = Math.max(moved[m.index], m.speed)
            if (
              m.speed > h.pace &&
              (prey.x - m.x) * Math.cos(m.yaw) + (prey.z - m.z) * Math.sin(m.yaw) > d * 0.75
            )
              closing++
          }
          if (h.id === 'lion') {
            const [left, right] = members
            assert.ok(left.flank === -right.flank && left.flank !== 0)
            assert.notEqual(left.cutoff, right.cutoff)
            const side = (m) => (m.z - prey.z) * Math.cos(left.axis) - (m.x - prey.x) * Math.sin(left.axis)
            spread = Math.max(spread, Math.abs(side(left) - side(right)))
            if (members.every((m) => m.speed > h.pace * 1.4)) bothRunning++
          }
        } else if (!postBite) {
          const hunter = prey.winner || a
          postBite = [hunter.x, hunter.z, hunter.yaw]
          const gap = Math.hypot(prey.x - hunter.x, prey.z - hunter.z) - contactDistance(h, hunter, prey)
          assert.ok(Math.abs(gap) < (h.wet ? 0.15 : 0.051), 'Bite at jaw distance')
        } else if (a.meal) {
          const hunter = prey.winner || a
          assert.deepEqual([hunter.x, hunter.z, hunter.yaw], postBite)
          for (const m of members) assert.equal(m.pose.eat, prey.winner === m ? a.eat : 0)
        }
      }
      assert.ok(postBite && a.meal === null, 'One complete capture')
      if (food === 'Goat') assert.equal(remaining(a), 0, 'one catch fills the entire group')
      assert.ok(
        moved.every((peak) => peak > h.pace * 1.3),
        'Each hunter accelerates'
      )
      assert.ok(closing > 3, 'Pursuit before bite')
      if (h.id === 'lion')
        assert.ok(spread > 3.2 && bothRunning > 10, 'Lionesses spread into separate lanes and run together')
      for (const m of members) assert.equal(m.pose.meal, null)
    }
  })

  test(h.key + ' companions can claim a catch and the others give way', async () => {
    const { members, update, root } = await createGroup(h, await leader(h))
    for (const hunter of members) {
      const a = newAnimal(h)
      a.hunters = members
      update(0, a)
      toss(a, h.wet && h.live.includes('Goat') ? 'Goat' : h.live[0])
      const prey = a.meal
      // Place a companion in ambush with the adult approaching from afar.
      hunter.yaw = 0
      hunter.x = prey.x - contactDistance(h, hunter, prey) - 0.02
      hunter.z = prey.z
      let maxBite = 0,
        maxRoll = 0,
        maxStrike = 0
      const dt = 1 / 60
      for (let i = 0; a.meal && i < 18 / dt; i++) {
        step(a, dt, true, 0, -0.22)
        update(dt, a)
        maxBite = Math.max(maxBite, hunter.pose.bite)
        maxRoll = Math.max(maxRoll, hunter.pose.roll)
        maxStrike = Math.max(maxStrike, hunter.strike)
        if (prey.stage === 'eat' && a.meal) {
          assert.ok(prey.winner === hunter, 'Ambusher secures the bite')
          assert.equal(hunter.pose.eat, a.eat)
          assert.ok(members.every((m) => m === hunter || !m.pose.meal))
        }
      }
      assert.ok(a.meals === 1 && maxBite > 0.61 && maxStrike > 0.8)
      if (h.wet && prey.food === 'Goat') assert.ok(maxRoll > 0.99, 'Female crocodile performs the roll')
      else assert.equal(maxRoll, 0)
      root.updateMatrixWorld(true)
      assert.ok(hunter.rig.feedPoint.matrixWorld.elements.every(Number.isFinite))
    }
  })
}

for (const h of habitats.filter((h) => !h.ocean)) {
  test(h.key + ' gives each resident steering, a bite and an independent movement action', async () => {
    const { members, update } = await createGroup(h, await leader(h))
    const dt = 1 / 40
    const a = newAnimal(h)
    a.hunters = members
    update(0, a)
    const names = roster(a).names
    assert.equal(new Set(names).size, members.length + 1)
    if (h.id === 'lion') assert.deepEqual(names, ['Male lion', 'Lioness 1', 'Lioness 2'])
    for (const member of members) {
      const positions = [a, ...members].map((b) => [b.x, b.z, b.yaw])
      assert.equal(cycleMember(a), member)
      assert.deepEqual(
        [a, ...members].map((b) => [b.x, b.z, b.yaw]),
        positions
      )
      assert.equal(roster(a).selected, member.index + 1)
      const heading = member.yaw
      act(member)
      for (let k = 0; k < 19; k++) {
        step(a, dt)
        update(dt, a, true, { drive: 1, side: -0.73, held: true })
      }
      assert.ok(member.bite > 0.9)
      assert.ok(Math.abs(member.yaw - heading) > 0.11)
      assert.equal(playerSubject(a).x, member.x)
      assert.ok(triggerLeap(member, h))
      for (let k = 0; k < 13; k++) {
        step(a, dt)
        update(dt, a, true, { drive: 1, side: 0 })
      }
      assert.ok(member.leap)
      assert.equal(member.pose.leap, member.leap)
      assert.equal(member.rig.root.position.y, member.y + member.leap.height)
      assert.ok(member.distance > 0.04)
      assert.ok(!a.leap)
      // Jump actions must complete even with this habitat hidden.
      control(a)
      for (let k = 0; k < 120; k++) {
        step(a, dt, true)
        update(dt, a, false)
      }
      assert.equal(member.leap, null)
      assert.equal(member.leapCooldown, 0)
      cycleMember(a, member.index + 1)
    }
    assert.equal(cycleMember(a), a)
    assert.equal(cycleMember(a, -1), members.at(-1))
  })
  test(h.key + ' completes a single prepared meal for the chosen animal after switching', async () => {
    const { members, update } = await createGroup(h, await leader(h))
    for (const [i, member] of members.entries()) {
      const a = newAnimal(h)
      a.hunters = members
      update(0, a)
      cycleMember(a, i + 1)
      assert.equal(toss(a, h.food[0]), true)
      assert.equal(a.meal.recipient, member)
      assert.equal(toss(a, h.food[0]), false)
      cycleMember(a)
      let fed = false
      for (let k = 0; k < 1200 && a.meal; k++) {
        step(a, 0.025, !a.player)
        update(0.025, a, false)
        if (member.eat > 0.4) fed = true
        assert.equal(remaining(playerSubject(a)), remaining(a))
      }
      assert.ok(fed)
      assert.equal(a.meal, null)
      assert.equal(a.meals, 1)
      assert.ok(remaining(a) < 3)
    }
  })
}

test('automatic camera lifts over a crossing adult and leaves a clear shot alone', () => {
  const h = habitats.find((h) => h.id === 'elephant')
  const calf = { x: 0, y: 0, z: -10, scale: 0.42, yaw: 0 }
  const a = { h, player: calf, hunters: [calf], x: 0, y: 0, z: -7, yaw: 0 }
  const focus = { x: h.x, y: 0.6, z: -10 }
  assert.ok(clearAngle(a, focus, Math.PI / 2, 5) > 0.7)
  assert.equal(clearAngle(a, focus, -Math.PI / 2, 5), 0)
  assert.equal(clearAngle(a, focus, 0, 5), 0)
})

for (const h of habitats.filter((h) => h.wet)) {
  test(h.name + ' companions dive individually at their own scale', async () => {
    const group = await createGroup(h, await leader(h))
    const a = Object.assign(newAnimal(h), { hunters: group.members })
    const dt = 1 / 40
    group.update(0, a)
    for (const m of group.members) {
      control(a, m)
      Object.assign(m, { x: 8, z: -12, yaw: 0 })
      if (m.diving) assert.ok(toggleDive(m))
      assert.ok(toggleDive(m))
      for (let i = 0; i < 180; i++) {
        step(a, dt)
        group.update(dt, a)
      }
      assert.ok(m.submersion > 0.97)
      assert.equal(m.pose.submersion, m.submersion)
      assert.ok(m.y >= ground(h, m.x, m.z))
      assert.equal(m.rig.root.position.y, m.y)
      const skin = skinFor(m.rig)
      m.rig.root.updateMatrixWorld(true)
      skin.computeBoundingBox()
      const top = skin.boundingBox.clone().applyMatrix4(skin.matrixWorld).max.y
      assert.ok(top < 0, m.name + ' still protrudes by ' + top)
      assert.ok(toggleDive(m))
      for (let i = 0; i < 160; i++) {
        step(a, dt)
        group.update(dt, a)
      }
      assert.ok(m.submersion < 0.01)
    }
  })
}
