import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { rigBear } from '../src/bears.js'
import { bearCall } from '../src/bearCall.js'
import { newAnimal, step, toss, ground } from '../src/simulation.js'
import { buildZoo } from '../src/exhibits.js'
import { mealDisplay } from '../src/food.js'

const { habitats } = buildZoo({ title: 'Bear test', exhibits: ['grizzly', 'brownBear', 'blackBear'] })
async function source() {
  const data = await readFile(new URL('../public/animals/bear.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const { scene } = await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      ''
    )
    return scene
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}
const model = await source()
for (const h of habitats) {
  test(h.name + ' plants each paw through a turn, picks up food and chews', () => {
    const rig = rigBear(h, clone(model)),
      a = newAnimal(h),
      dt = 1 / 60
    const legs = ['ForeLPaw', 'ForeRPaw', 'HindLPaw', 'HindRPaw'].map((name) => ({
      joint: rig.root.getObjectByName(name),
      samples: 0,
      slip: 0,
      error: 0,
      lift: 0,
    }))
    const jaw = rig.root.getObjectByName('Jaw')
    const scene = new Scene()
    const showFood = mealDisplay(scene)
    function update() {
      rig.update(dt, a)
      rig.root.position.set(a.x, a.y, a.z)
      rig.root.rotation.y = -a.yaw
      rig.root.updateMatrixWorld(true)
    }
    for (let i = 0; i < 360; i++) {
      step(a, dt, true, 1, i > 180 ? 0.48 : 0)
      update()
      for (const l of legs) {
        const p = l.joint.localToWorld(new Vector3(0.036, -0.13, 0))
        const height = p.y - ground(h, p.x, p.z)
        if (l.joint.userData.stance.load > 0.98) {
          assert.ok(
            rig.contacts.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 0.032),
            'contact shadow under paw'
          )
          if (l.last) {
            l.samples++
            l.slip += l.last.distanceTo(p)
          }
          l.last = p
          l.error = Math.max(l.error, Math.abs(height))
        } else {
          l.last = null
          l.lift = Math.max(l.lift, height)
        }
      }
    }
    for (const l of legs) {
      assert.ok(l.samples > 160 && l.lift > 0.08 && l.error < 0.042, l.joint.name + ' contact')
      assert.ok(l.slip / (l.samples * dt) < 0.087, l.joint.name + ' slip')
    }
    for (const food of h.food) {
      assert.ok(toss(a, food))
      let grasped = false,
        raised = false,
        chewed = false
      for (let i = 0; i < 1100 && a.meal; i++) {
        step(a, dt)
        update()
        const p = rig.feedPoint.getWorldPosition(new Vector3())
        showFood(a, rig)
        if (a.eat > 0.14 && a.eat < 0.42) {
          const serving = scene.children.find((o) => o.visible)
          assert.ok(serving.position.distanceTo(p) < 0.001, 'meal follows the jaw')
          if (food === 'Apples') assert.ok(serving.children.length < 5, 'single apple portion')
        }
        assert.ok(Number.isFinite(p.length()))
        if (a.eat > 0.033 && a.eat < 0.105) {
          assert.ok(p.distanceTo(a.meal) < 0.066, 'food and muzzle should meet before the bite')
          grasped ||= jaw.rotation.z < -0.22
        }
        if (a.eat > 0.51 && a.eat < 0.77) {
          raised ||= p.y - a.y > 0.68
          chewed ||= jaw.rotation.z < -0.16
        }
      }
      assert.ok(grasped && raised && chewed && !a.meal, food)
    }
  })
}
test('bear growls start and end at silence and stay within the mix headroom', () => {
  let starts = 0
  const context = {
    createBuffer(channels, n, rate) {
      const data = new Float32Array(n)
      return { getChannelData: () => data, rate }
    },
    createBufferSource() {
      return {
        connect() {},
        start() {
          const pcm = this.buffer.getChannelData(0)
          let peak = 0
          for (const v of pcm) peak = Math.max(peak, Math.abs(v))
          assert.ok(peak > 0.3 && peak < 0.4)
          assert.ok(pcm[0] === 0 && pcm.at(-1) === 0)
          assert.ok(pcm.length / this.buffer.rate > 0.8)
          starts++
        },
      }
    },
  }
  for (const h of habitats) bearCall(context, {}, h)
  assert.equal(starts, 3)
})

test('bear silhouettes have distinct shoulder profiles and legs do not pull the belly along', () => {
  const rise = {}
  for (const h of habitats) {
    const rig = rigBear(h, clone(model))
    let pelt
    rig.root.traverse((mesh) => {
      if (mesh.isSkinnedMesh && mesh.material.map) pelt = mesh
    })
    const { position, skinIndex, skinWeight } = pelt.geometry.attributes
    let crest = 0,
      rump = 0,
      samples = 0,
      limb = 0
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i)
      if (x > 0 && x < 0.43) crest = Math.max(crest, y)
      if (x < -0.29 && x > -0.73) rump = Math.max(rump, y)
      if (h.id === 'grizzly' || x <= -0.25 || x >= 0 || y >= 0.51 || Math.abs(position.getZ(i)) >= 0.11)
        continue
      samples++
      let total = 0
      for (let j = 0; j < 4; j++) {
        const w = skinWeight.getComponent(i, j)
        const bone = pelt.skeleton.bones[skinIndex.getComponent(i, j)]
        total += w
        if (/Fore|Hind/.test(bone.name)) limb += w
      }
      assert.ok(Math.abs(total - 1) < 1e-5, 'skin weights must stay normalized')
    }
    rise[h.id] = crest - rump
    if (h.id !== 'grizzly') assert.ok(samples > 100 && limb / samples < 0.025)
  }
  assert.ok(rise.blackBear < -0.03)
  assert.ok(rise.brownBear > 0.025 && rise.brownBear < rise.grizzly * 0.65)
})

test('foraging sweeps the muzzle close to the ground and blends back into a normal stance', () => {
  for (const h of habitats) {
    const rig = rigBear(h, clone(model)),
      a = newAnimal(h)
    let minHeight = Infinity,
      left = Infinity,
      right = -Infinity,
      last
    for (let i = 0; i < 360; i++) {
      a.forage = i >= 25 && i < 290 ? 1 : 0
      a.time += 1 / 60
      rig.update(1 / 60, a)
      const p = rig.feedPoint.getWorldPosition(new Vector3())
      if (last) assert.ok(last.distanceTo(p) < 0.065, 'head jumped entering or leaving the search')
      if (i >= 90 && i < 290) {
        minHeight = Math.min(minHeight, p.y)
        left = Math.min(left, p.z)
        right = Math.max(right, p.z)
      }
      last = p
    }
    assert.ok(minHeight > 0 && minHeight < 0.2, h.name)
    assert.ok(right - left > 0.13)
    assert.ok(last.y > 0.6)
  }
})

test('guard hairs share the coat mesh and stay attached when the bear turns', () => {
  const skin = (root) => {
    let body
    root.traverse((mesh) => {
      if (mesh.isSkinnedMesh && mesh.material.map) body = mesh
    })
    return body
  }
  const original = skin(model).geometry
  const base = original.attributes.position.count
  const rig = rigBear(habitats[0], clone(model))
  const bear = skin(rig.root)
  const { index, attributes } = bear.geometry
  assert.notEqual(original, bear.geometry)
  assert.equal(original.attributes.position.count, base)
  const extra = index.count - original.index.count
  assert.ok(extra > 3000 && extra % 3 === 0)
  assert.equal(attributes.position.count, base + extra)
  const a = newAnimal(habitats[0])
  for (let frame = 0; frame < 80; frame++) {
    step(a, 1 / 30, true, 1, 0.55)
    rig.update(1 / 30, a)
  }
  rig.root.updateMatrixWorld(true)
  const point = (i) => bear.applyBoneTransform(i, new Vector3().fromBufferAttribute(attributes.position, i))
  for (let i = base; i < base + extra; i += 3 * 127) {
    const root = point(i).lerp(point(i + 1), 0.5)
    const length = point(i + 2).distanceTo(root)
    assert.ok(length > 0 && length < 0.073, 'coat stretched off the skin')
    for (const attr of [attributes.uv, attributes.skinIndex, attributes.skinWeight]) {
      for (let j = 0; j < attr.itemSize; j++) {
        assert.equal(attr.getComponent(i, j), attr.getComponent(i + 2, j))
      }
    }
  }
})
