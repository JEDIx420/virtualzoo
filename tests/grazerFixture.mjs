import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { rigGrazer } from '../src/grazerRig.js'

// Run the production skeleton and food mesh without allocating a WebGL context.
export async function loadRig(h) {
  const file = await readFile(new URL('../public/animals/' + h.id + '.glb', import.meta.url))
  globalThis.self = globalThis
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1 })
  try {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const { scene } = await loader.parseAsync(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
      ''
    )
    return rigGrazer(scene, h)
  } finally {
    delete globalThis.self
    delete globalThis.createImageBitmap
  }
}
