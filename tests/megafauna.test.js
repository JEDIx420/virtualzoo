import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigMegafauna } from '../src/megafauna.js'
import { step, toss, newAnimal, ground } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo

// Use the real compressed geometry, joint weights, and animation tracks in CI.
// The bitmap decoder is the only browser dependency needed by the GLB loader.
async function load(id) {
  const file = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const gltf = await loader.parseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
      ''
    )
    return rigMegafauna(id, gltf)
  } finally {
    delete globalThis.createImageBitmap
    delete globalThis.self
  }
}
const dt = 1 / 60
const vec = () => new Vector3()
function soleSamples(mesh, bone) {
  // Find the bottom of the actual foot rather than assuming the ankle origin
  // is the contact point. Average a small central disc to filter toe roll.
  const { skinIndex, skinWeight } = mesh.geometry.attributes
  const joint = mesh.skeleton.bones.indexOf(bone)
  const candidates = []
  let lowest = Infinity
  for (let i = 0; i < skinIndex.count; i++)
    for (let j = 0; j < 4; j++) {
      if (skinIndex.getComponent(i, j) !== joint || skinWeight.getComponent(i, j) < 0.7) continue
      const p = mesh.getVertexPosition(i, vec()).applyMatrix4(mesh.matrixWorld)
      candidates.push({ p, i })
      lowest = Math.min(lowest, p.y)
    }
  const sole = candidates.filter(({ p }) => p.y < lowest + 0.015)
  const mean = sole.reduce((v, { p }) => v.add(p), vec()).divideScalar(sole.length)
  const core = sole.sort((a, b) => a.p.distanceToSquared(mean) - b.p.distanceToSquared(mean)).slice(0, 16)
  assert.ok(core.length)
  const sample = vec()
  return function position() {
    const center = vec()
    for (const { i } of core) center.add(mesh.getVertexPosition(i, sample).applyMatrix4(mesh.matrixWorld))
    return center.divideScalar(core.length)
  }
}
for (const id of ['elephant', 'hippo']) {
  const habitat = habitats.find((h) => h.id === id)
  const elephant = id === 'elephant'
  const joints = elephant
    ? ['DEF-pad_foreL', 'DEF-pad_foreR', 'DEF-pad_hindL', 'DEF-pad_hindR']
    : ['ForeLAnkle', 'ForeRAnkle', 'HindLAnkle', 'HindRAnkle']
  test(id + ' plants all four feet and clears the ground during the swing', async () => {
    const rig = await load(id),
      a = Object.assign(newAnimal(habitat), { x: -9, z: -5, yaw: 0, y: ground(habitat, -9, -5) })
    const root = rig.root
    rig.update(dt, a)
    root.updateMatrixWorld(true)
    const mesh = root.getObjectByProperty('isSkinnedMesh', true)
    const feet = joints.map((name) => ({
      name,
      sample: soleSamples(mesh, root.getObjectByName(name)),
      contact: 0,
      slip: 0,
      lift: 0,
    }))
    // This straight stretch crosses uneven dry terrain without hitting the shore.
    const frames = elephant ? 360 : 300
    for (let i = 0; i < frames; i++) {
      step(a, dt, true, 1)
      rig.update(dt, a)
      root.position.set(a.x, a.y, a.z)
      root.updateMatrixWorld(true)
      if (i < 60) continue
      for (const foot of feet) {
        const p = foot.sample()
        p.y -= ground(habitat, p.x, p.z)
        foot.lift = Math.max(foot.lift, p.y)
        if (Math.abs(p.y) < 0.024 && Math.abs(foot.last?.y) < 0.024) {
          foot.contact++
          foot.slip += Math.hypot(p.x - foot.last.x, p.z - foot.last.z)
        }
        foot.last = p
      }
    }
    for (const foot of feet) {
      const speed = foot.slip / (dt * foot.contact)
      assert.ok(foot.contact > (frames - 60) * 0.24, foot.name + ' rarely contacts the terrain')
      assert.ok(foot.lift > 0.055, foot.name + ' does not swing')
      assert.ok(speed < 0.11, foot.name + ' contact drift ' + speed + ' m/s')
    }
  })
  test(id + ' keeps the planted soles fixed in world space while turning', async () => {
    const rig = await load(id)
    const a = Object.assign(newAnimal(habitat), { x: -10, z: -5.3, yaw: 0, y: ground(habitat, -10, -5.3) })
    const root = rig.root
    rig.update(0, a)
    root.updateMatrixWorld(true)
    const mesh = root.getObjectByProperty('isSkinnedMesh', true)
    const feet = joints.map((name) => ({ sample: soleSamples(mesh, root.getObjectByName(name)) }))
    let contact = 0,
      slip = 0
    for (let i = 0; i < 240; i++) {
      step(a, dt, true, 0, 1)
      rig.update(dt, a)
      root.position.set(a.x, a.y, a.z)
      root.rotation.y = -a.yaw
      root.updateMatrixWorld(true)
      if (i < 18) continue
      for (const foot of feet) {
        const p = foot.sample()
        p.y -= ground(habitat, p.x, p.z)
        if (Math.abs(p.y) < 0.024 && Math.abs(foot.last?.y) < 0.024) {
          contact++
          slip += Math.hypot(p.x - foot.last.x, p.z - foot.last.z)
        }
        foot.last = p
      }
    }
    assert.ok(contact > 240, 'no sustained stance in turn')
    const speed = slip / (dt * contact)
    assert.ok(speed < 0.14, 'turn contact drift ' + speed + ' m/s')
  })
  test(id + ' steps round a pivot without crossing its stance', async () => {
    const rig = await load(id),
      a = Object.assign(newAnimal(habitat), { x: -5, z: -5, y: ground(habitat, -5, -5) })
    const pads = joints.map((name) => rig.root.getObjectByName(name))
    const lifts = pads.map(() => 0)
    for (let i = 0; i < 300; i++) {
      step(a, dt, true, 0, 1)
      rig.update(dt, a)
      const p = pads.map((b) => b.getWorldPosition(vec()))
      for (let j = 0; j < 4; j++) lifts[j] = Math.max(lifts[j], p[j].y)
      for (const j of [0, 2]) assert.ok(Math.abs(p[j].z - p[j + 1].z) > 0.32, 'feet intersect during turn')
    }
    assert.ok(
      lifts.every((y) => y > 0.205),
      'turn did not lift all feet'
    )
  })
  test(id + ' reaches food, articulates the jaw and returns to resting pose', async () => {
    const rig = await load(id),
      a = newAnimal(habitat)
    const jaw = rig.root.getObjectByName(elephant ? 'DEF-jaw' : 'Jaw')
    const rest = jaw.quaternion.clone()
    if (elephant) assert.ok(jaw.rotation.x < 0.6, 'elephant jaw dropped open in the rest pose')
    toss(a, habitat.food[0])
    let pickup = Infinity,
      opening = 0,
      delivered = 0
    for (let i = 0; i < 1100 && a.meal; i++) {
      step(a, dt, true)
      rig.update(dt, a)
      rig.root.position.set(a.x, a.y, a.z)
      rig.root.rotation.y = -a.yaw
      if (!a.eat) continue
      const p = rig.feedPoint.getWorldPosition(vec())
      if (a.eat < 0.35) pickup = Math.min(pickup, p.distanceTo(new Vector3(a.meal.x, a.meal.y, a.meal.z)))
      if (a.eat > 0.48) delivered = Math.max(delivered, p.y - a.y)
      opening = Math.max(opening, jaw.quaternion.angleTo(rest))
    }
    assert.equal(a.meals, 1)
    assert.ok(pickup < (elephant ? 0.19 : 0.42), 'pickup distance ' + pickup)
    assert.ok(opening > 0.5, 'jaw never opened while feeding')
    if (elephant) assert.ok(delivered > 1.9, 'trunk did not reach the mouth')
    assert.ok(jaw.quaternion.angleTo(rest) < 0.17, 'jaw remained open')
  })
}
