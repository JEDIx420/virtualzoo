import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { fullZoo } from './collection.mjs'
import demo from '../examples/custom-zoo.js'
import { buildZoo, extent, standardZoo } from '../src/exhibits.js'
import { newAnimal, step, toss } from '../src/simulation.js'
import { rigCustomAnimal } from '../src/customAnimal.js'

test('a mixed roster can start in an aquarium, skip an exhibit and repeat templates', () => {
  const roster = [
    'hammerhead',
    { template: 'hippo', enabled: false },
    {
      template: 'lion',
      name: 'Southern pride',
      place: 'Savanna',
      play: 'lion',
      live: false,
      food: ['Chicken'],
    },
    'shark',
    'lion',
    { template: 'lion', key: 'north' },
  ]
  const { habitats, trail, nearest, title } = buildZoo({ title: 'River park', exhibits: roster })
  assert.equal(title, 'River park')
  assert.deepEqual(
    habitats.map((h) => h.slot),
    [6, 2, 5, 2, 2]
  )
  assert.deepEqual(
    habitats.map((h) => h.key),
    ['hammerhead', 'lion', 'shark', 'lion-2', 'north']
  )
  assert.deepEqual(
    habitats.map((h) => h.x),
    [12, 72, 132, 192, 240]
  )
  assert.equal(trail.left, -23.35)
  assert.equal(trail.right, 263.35)
  const southern = habitats[1],
    original = habitats[3]
  assert.equal(southern.name, 'Southern pride')
  assert.equal(southern.play, 'lion')
  assert.equal(southern.place, 'Savanna')
  assert.deepEqual(southern.food, ['Chicken'])
  assert.equal(toss(newAnimal(southern), 'Deer'), false)
  assert.equal(toss(newAnimal(original), 'Deer'), true)
  assert.equal(original.name, 'African lion')
  assert.equal(standardZoo.habitats.find((h) => h.id === 'lion').name, original.name)
  for (const [i, h] of habitats.entries()) {
    assert.equal(nearest(h.x), i)
    const edge = h.x + extent(h).width / 2
    assert.equal(nearest(edge - 0.01), i)
    assert.equal(nearest(edge + 0.01), Math.min(i + 1, habitats.length - 1))
    const actor = newAnimal(h)
    for (let n = 0; n < 600; n++) step(actor, 1 / 60)
    assert.ok(Number.isFinite(actor.x + actor.z + actor.y))
  }
})
test('invalid roster entries identify the template, slot, menu or model option to fix', () => {
  const build = (exhibits) => buildZoo({ title: 'Park', exhibits })
  assert.throws(() => build([]), /at least one exhibit/)
  assert.throws(() => build([{ template: 'shark', enabled: false }]), /enable at least/)
  assert.throws(() => build(['tiger', 'unknown']), /exhibits\[1\].*unknown template/)
  assert.throws(() => build(['lion', { template: 'tiger', key: 'lion' }]), /duplicate key/)
  assert.throws(() => build([{ template: 'elephant', food: ['Mutton'] }]), /unsupported choice/)
  assert.throws(() => build([{ template: 'tiger', model: { src: '../zoo.glb' } }]), /relative to public/)
  assert.throws(() => build([{ template: 'tiger', model: { src: 'zoo.glb', rotation: [1, 2] } }]), /rotation/)
  assert.throws(
    () => build([{ template: 'tiger', model: { src: 'zoo.glb', clips: { flap: 'wings' } } }]),
    /clips.flap/
  )
})

test('custom swim strokes stay continuous as speed changes and strikes play through on release', () => {
  const h = buildZoo({
    title: 'Ocean',
    exhibits: [{ template: 'shark', model: { src: 'tuna.glb', mouth: { bone: 'snout' } } }],
  }).habitats[0]
  const scene = new T.Group()
  const snout = new T.Bone()
  snout.name = 'snout'
  scene.add(snout)
  const animations = ['swim', 'bite'].map(
    (name, i) =>
      new T.AnimationClip(name, 1, [
        new T.VectorKeyframeTrack('snout.position', [0, 1], [0, 0, 0, 1 - i, i, 0]),
      ])
  )
  const rig = rigCustomAnimal(h, { scene, animations })
  const a = newAnimal(h)
  a.time = 102.45
  a.speed = h.pace
  rig.update(0.1, a)
  a.speed *= 1.9
  a.time += 0.01
  rig.update(0.01, a)
  assert.ok(Math.abs(snout.position.x - 0.119) < 0.001)
  a.bite = 1
  rig.update(0.25, a)
  assert.equal(snout.position.y, 0.25)
  a.bite = 0
  rig.update(0.25, a)
  assert.equal(snout.position.y, 0.5)
  rig.update(0.5, a)
  assert.equal(snout.position.y, 0)
})

test('a solitary imported GLB moves, eats, and updates its mouth without a built-in skeleton adapter', async () => {
  const { habitats } = buildZoo(demo)
  const h = habitats[0]
  const { src } = h.model
  assert.deepEqual(
    habitats.map((h) => h.slot),
    [3, 1, 6]
  )
  assert.equal(habitats[1].live, undefined)
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const data = await readFile(new URL('../public/' + src, import.meta.url))
  const oldSelf = globalThis.self,
    oldBitmap = globalThis.createImageBitmap
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  let gltf
  try {
    gltf = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')
  } finally {
    globalThis.self = oldSelf
    globalThis.createImageBitmap = oldBitmap
  }
  const rig = rigCustomAnimal(h, gltf),
    a = newAnimal(h)
  assert.equal(rig.group.members.length, 0)
  assert.equal(rig.feedPoint.parent.name, 'DEF-trunk_finger_up')
  assert.equal(rig.root.children[0].children[0].scale.x, 1)
  assert.equal(rig.root.children[0].children[0].rotation.y, Math.PI / 2)
  const point = () => rig.feedPoint.getWorldPosition(new T.Vector3())
  rig.update(0, a)
  const jaw = gltf.scene.getObjectByName('DEF-jaw')
  const first = jaw.quaternion.clone()
  for (let i = 0; i < 30; i++) rig.update(0, a)
  assert.ok(jaw.quaternion.angleTo(first) < 0.001, 'resting jaw offset should not accumulate on pause')
  const initial = point()
  for (let i = 0; i < 57; i++) {
    step(a, 1 / 60, true, 1)
    rig.update(1 / 60, a)
  }
  assert.ok(point().distanceTo(initial) > 0.05, 'walk animates the trunk')
  assert.equal(toss(a, 'Leaves'), true)
  let lift = 0
  for (let n = 0; a.meal && n < 1000; n++) {
    step(a, 1 / 60, true)
    rig.update(1 / 60, a)
    if (a.eat) lift = Math.max(lift, point().y - initial.y)
  }
  assert.equal(a.meals, 1)
  assert.ok(lift > 0.6, 'eating clip lifts the food marker')
  assert.ok(Number.isFinite(point().length()))
})

test('each standard species has an interactive field guide and only matching calls', async () => {
  const { hasVoice } = await import('../src/calls.js')
  const { fieldRecord } = await import('../src/fieldGuide.js')
  for (const h of fullZoo.habitats) {
    const guide = fieldRecord(h)
    assert.equal(guide.notes.length, 3, h.key)
    assert.equal(guide.headings.length, guide.notes.length, h.key)
    assert.ok(guide.headings.every(title => title.trim()), h.key)
    assert.equal(new Set(guide.headings).size, 3, h.key)
    assert.match(guide.source, /^https:\/\//)
    assert.equal(hasVoice(h), !(h.ocean || h.snake || h.aviary || h.grazer), h.key)
  }
  const fork = buildZoo({
    title: 'Wildlife',
    exhibits: [
      {
        template: 'lion',
        name: 'Leopard',
        latin: 'Panthera pardus',
        notes: ['Look up into the trees.'],
      },
    ],
  })
  assert.equal(hasVoice(fork.habitats[0]), false)
  assert.deepEqual(fieldRecord(fork.habitats[0]).notes, ['Look up into the trees.'])
  assert.throws(() => buildZoo({ title: 'Bad', exhibits: [{ template: 'lion', notes: [42] }] }), /notes/)
})
