import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigCat } from '../src/cats.js'
import { createGroup } from '../src/groups.js'
import { contactDistance } from '../src/hunt.js'
import { preyDisplay } from '../src/prey.js'
import { ground, newAnimal, toss } from '../src/simulation.js'
import { standardZoo } from '../src/exhibits.js'
const { habitats } = standardZoo
import { takedown } from '../src/takedown.js'

async function load(id) {
  const bytes = await readFile(new URL('../public/animals/' + id + '.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const glb = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ''
  )
  return glb.scene
}

for (const id of ['lion', 'tiger'])
  for (const prey of ['Deer', 'Goat'])
    test(id + ' takedown keeps both adult and companion muzzles on the ' + prey, async () => {
      const scene = new T.Scene()
      let rig, display
      globalThis.self = globalThis
      globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
      try {
        rig = rigCat(id, await load(id))
        display = preyDisplay(scene, await load('chicken'), await load('deer'))
      } finally {
        delete globalThis.self
        delete globalThis.createImageBitmap
      }
      const h = habitats.find((h) => h.id === id)
      const group = await createGroup(h, rig)
      const deer = scene.getObjectByName(prey)
      const mesh = deer.getObjectByProperty('isSkinnedMesh', true)
      const attr = mesh.geometry.attributes
      const names = mesh.skeleton.bones.map((b) => b.name)
      scene.add(rig.root, group.root)
      const v = new T.Vector3(),
        jaw = v.clone(),
        skull = v.clone()
      for (const member of [{ scale: 1, rig }, ...group.members]) {
        const { scale, rig: cat } = member
        const head = cat.root.getObjectByName('Head')
        const mandible = cat.root.getObjectByName('Jaw')
        for (const direction of [-2.31, -1.57, -0.31, 0.31, 1.57, 2.31]) {
          const a = newAnimal(h)
          a.x = 0
          a.z = -5
          a.y = ground(h, a.x, a.z)
          a.yaw = 0
          a.scale = scale
          toss(a, prey)
          const m = a.meal
          m.yaw = direction
          m.x = contactDistance(h, a, m)
          m.z = a.z
          m.y = ground(h, m.x, m.z)
          m.stage = 'eat'
          m.strike = 0
          cat.root.position.set(scale === 1 ? h.x : 0, a.y, a.z)
          cat.root.rotation.y = 0
          let rest
          for (const u of [0, 0.05, 0.1, 0.13, 0.17, 0.25, 0.41, 0.68]) {
            a.eat = u
            m.age = a.time = u * 5.2
            // Companions solve their skeletons in native model units.
            const p =
              scale === 1
                ? a
                : {
                    ...a,
                    h: member.pose.h,
                    y: a.y / scale,
                    z: a.z / scale,
                    meal: { ...m, x: m.x / scale, z: m.z / scale },
                  }
            cat.update(1 / 60, p)
            display(a, cat, false)
            scene.updateMatrixWorld(true)
            const contact = takedown(a)
            jaw.set(0.295, mandible.position.y - 0.049, mandible.position.z).applyMatrix4(head.matrixWorld)
            skull.set(0.118, 0.028, 0).applyMatrix4(head.matrixWorld)
            assert.ok(
              jaw.distanceTo(v.set(h.x + contact.mx, contact.my, contact.mz)) < 0.035,
              'lost upper canine contact'
            )
            let hide = Infinity,
              clearance = Infinity
            for (let i = 0; i < attr.position.count; i += 5) {
              const name = names[attr.skinIndex.getX(i)]
              mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
              if (name === 'Head' || name === 'Neck') clearance = Math.min(clearance, v.distanceTo(skull))
              else hide = Math.min(hide, v.distanceTo(jaw))
            }
            assert.ok(hide < 0.105, 'muzzle drifted from hide ' + hide)
            assert.ok(clearance > 0.13 * scale, 'head crossed the face ' + clearance)
            if (u >= 0.25) {
              if (!rest) rest = deer.position.clone()
              assert.ok(rest.distanceTo(deer.position) < 1e-5, 'prey moved while chewing')
            }
          }
        }
      }
    })
