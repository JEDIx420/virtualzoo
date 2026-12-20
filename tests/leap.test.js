import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { leapLabel, triggerLeap, updateLeap } from '../src/leap.js'
import { bounds, newAnimal, step } from '../src/simulation.js'
import { rigCat } from '../src/cats.js'
import { rigBear } from '../src/bears.js'
import { rigAquatic, createAquatic } from '../src/aquatics.js'
import { rigMegafauna } from '../src/megafauna.js'
import { rigGrazer } from '../src/grazerRig.js'
import { fullZoo } from './collection.mjs'

const all = fullZoo.habitats
const find = (key) => all.find((h) => h.key === key)
const dt = 1 / 60

test('the action accepts every playable animal, respects busy states and recovers at different tick rates', () => {
  for (const h of all) {
    const a = newAnimal(h)
    if (h.snake || h.aviary) {
      assert.equal(leapLabel(a), '')
      assert.equal(triggerLeap(a), false)
      continue
    }
    for (const field of ['meal', 'eat', 'roll']) assert.equal(triggerLeap({ ...a, [field]: 1 }), false)
    for (const hz of [30, 60, 120]) {
      assert.ok(leapLabel(a))
      assert.ok(triggerLeap(a))
      assert.equal(triggerLeap(a), false)
      const j = a.leap
      let peak = 0
      for (let i = 0; i < 5 * hz && a.leap; i++) {
        updateLeap(a, 1 / hz)
        assert.ok(j.height >= 0 && j.height <= j.apex + 1e-7)
        peak = Math.max(peak, j.height)
      }
      assert.equal(a.leap, null)
      assert.ok(peak >= 0.97 * j.apex, h.name)
      assert.equal(triggerLeap(a), false)
      updateLeap(a, 1)
    }
  }
})

test('a lioness follows gravity in enclosure metres and lands without changing terrain height', () => {
  for (const scale of [0.75, 1]) {
    const a = Object.assign(newAnimal(find('lion')), { scale })
    const floor = a.y
    triggerLeap(a)
    const { flight, windup, apex } = a.leap
    updateLeap(a, windup)
    let prev = 0
    for (let n = 1; n <= 40; n++) {
      updateLeap(a, flight / 40)
      const t = (n * flight) / 40
      assert.ok(Math.abs(a.leap.height - 4.905 * t * (flight - t)) < 1e-8)
      if (n === 20) assert.ok(Math.abs(a.leap.height - apex) < 1e-8)
      if (n > 20) assert.ok(a.leap.height < prev)
      prev = a.leap.height
    }
    assert.equal(a.y, floor)
    assert.ok(Math.abs(apex - 0.8 * scale) < 1e-8)
  }
})

test('repeated rising surges stay within the aquarium while steering and returning to depth', () => {
  for (const h of all.filter((h) => h.ocean)) {
    const a = Object.assign(newAnimal(h), { depth: 7.6, y: 7.6, x: 24, z: -6, yaw: 0.66 })
    const b = bounds(h)
    let trips = 0,
      bank = 0,
      climb = 0,
      dip = 0
    for (let n = 0; n < 3600; n++) {
      if (triggerLeap(a)) trips++
      step(a, dt, true, 0.45, Math.sin(n / 98))
      assert.ok(a.y + (a.leap?.height || 0) < 9.11)
      assert.ok(a.z >= b.back && a.z <= b.front && Math.abs(a.x) <= b.width)
      bank = Math.max(bank, Math.abs(a.turn))
      climb = Math.max(climb, a.leap?.pitch || 0)
      dip = Math.min(dip, a.leap?.pitch || 0)
    }
    assert.ok(trips >= 13 && bank > 0.4 && climb > 0.4 && dip < -0.4, h.id)
  }
})

// Use the production GLBs, clips, joint hierarchies and IK. Stub image
// decoding only. No substitute animation or shadow calculations here.
async function rig(h) {
  if (h.ocean && h.id !== 'shark') return createAquatic(h.id)
  const file = await readFile(
    new URL('../public/animals/' + (h.bear ? 'bear' : h.id) + '.glb', import.meta.url)
  )
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const gltf = await loader.parseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
      ''
    )
    if (h.grazer) return rigGrazer(gltf.scene, h)
    if (h.bear) return rigBear(h, gltf.scene)
    if (h.id === 'lion' || h.id === 'tiger') return rigCat(h.id, gltf.scene)
    if (h.id === 'crocodile' || h.ocean) return rigAquatic(h.id, gltf.scene, true, h.variant)
    return rigMegafauna(h.id, gltf)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}
for (const h of all.filter((h) => !h.aviary && !h.snake)) {
  test(h.name + ' uses the animated skeleton through take-off and recovery', async () => {
    const { root, feedPoint, update, contacts } = await rig(h)
    for (const land of h.wet ? [true, false] : [true]) {
      const a = Object.assign(newAnimal(h), {
        x: land ? -8 : 0.5,
        z: h.ocean ? -15 : land ? -4.3 : -9.2,
        yaw: 0,
      })
      const point = () => feedPoint.getWorldPosition(new Vector3())
      function frame() {
        step(a, dt, true)
        update(dt, a)
        root.position.set(a.x, a.y + (a.leap?.height || 0), a.z)
        root.rotation.y = -a.yaw
        root.updateMatrixWorld(true)
      }
      for (let n = 0; n < 32; n++) frame()
      if (h.wet) assert.equal(a.swim < 0.45, land)
      assert.ok(triggerLeap(a))
      const start = point(),
        origin = a.x
      let last = start,
        up = 0,
        peak = 0,
        speed = 0
      for (let n = 0; n < 230; n++) {
        frame()
        const p = point()
        assert.ok(Number.isFinite(p.length()))
        up = Math.max(up, p.y - start.y)
        peak = Math.max(peak, a.leap?.height || 0)
        speed = Math.max(speed, p.distanceTo(last) / dt)
        if (contacts && a.leap?.height > 0) assert.ok(contacts.every((c) => !c.load))
        if (a.leap?.kind === 'browse')
          assert.ok(
            contacts.every((c) => c.load > 0.9),
            'hooves left the ground'
          )
        last = p
      }
      assert.ok(!a.leap && speed < 12, h.key + ' mouth speed ' + speed)
      if (h.id === 'elephant') assert.ok(peak === 0 && up > 1.65, 'grounded trunk raise')
      else if (h.id === 'hippo' && land) assert.ok(peak === 0 && up > 0.08, 'grounded stamp')
      else if (h.id === 'giraffe' || h.id === 'camel') {
        assert.equal(peak, 0)
        assert.ok(up > 0.11, h.name + ' stretches up to browse')
      } else {
        assert.ok(peak > 0.03 && a.x > origin + 0.08, h.key + ' moved forward and up')
        if (!land || h.ocean) assert.ok(up > peak * 0.7, h.key + ' head rises out of water')
      }
    }
  })
}
