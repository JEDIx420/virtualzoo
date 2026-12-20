import { TextureLoader } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// Pick once, before the first download. Rotating a phone must not mix two
// sets of textures or invalidate any of the cached family rigs.
const mobile =
  typeof window !== 'undefined' &&
  (/Android|iPhone|iPod|iPad|Mobile/i.test(navigator.userAgent) ||
    ((navigator.maxTouchPoints > 0 || window.matchMedia?.('(pointer: coarse)').matches) &&
      (devicePixelRatio > 1 || Math.min(innerWidth, innerHeight) <= 600)) ||
    navigator.deviceMemory <= 4)

// A tab killed by the OS cannot report a WebGL error. Leave a short-lived
// marker in this tab while starting up, so even a browser restart of the
// page can take the lighter path. Storage may be disabled in private tabs.
const startupKey = 'zoo:starting'
function startupInterrupted() {
  try {
    const last = Number(sessionStorage.getItem(startupKey))
    sessionStorage.setItem(startupKey, String(Date.now()))
    return last > Date.now() - 5 * 60 * 1000
  } catch {
    return false
  }
}
export function readyToExplore() {
  if (!mobile) return
  try {
    sessionStorage.removeItem(startupKey)
  } catch {
    // Loading does not require storage.
  }
}
export const lite =
  (typeof window !== 'undefined' && new URLSearchParams(location.search).get('quality') === 'lite') ||
  (mobile && startupInterrupted())
export const compact = lite || mobile

const base = import.meta.env?.BASE_URL ?? './'
export const textureRoot = base + (compact ? 'mobile/' : '')

// Limit concurrent decodes, including embedded JPEGs in GLBs. A slow or
// interrupted download shouldn't cost the visitor an entire second tour load.
export async function loadAsset(loader, url) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await loader.loadAsync(url)
    } catch (cause) {
      if (attempt === 2) throw new Error('Could not load ' + url, { cause })
      await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)))
    }
  }
}

export async function inBatches(items, count, load) {
  let cursor = 0
  async function run() {
    while (cursor < items.length) {
      const index = cursor++
      await load(items[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(count, items.length) }, run))
}

const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
if (compact) {
  // Use the same HTML image upload path as the habitat textures. This avoids
  // a separate ImageBitmap decode path for the animals on mobile WebKit.
  models.register((parser) => {
    parser.textureLoader = new TextureLoader(parser.options.manager)
    return {
      name: 'ZooMobileTextures',
      // GLTFLoader can resolve a failed image as null. Retry the model
      // instead of silently presenting an animal with its coat missing.
      afterRoot({ scene }) {
        scene.traverse((node) => {
          if (!node.isMesh) return
          for (const material of [].concat(node.material)) {
            const index = parser.associations.get(material)?.materials
            const pbr = parser.json.materials?.[index]?.pbrMetallicRoughness
            if (pbr?.baseColorTexture && !material.map?.image?.width) {
              throw new Error('Animal colour texture could not be decoded')
            }
          }
        })
      },
    }
  })
}

export function loadAnimal(id) {
  const revision = import.meta.env?.ZOO_RIG_VERSIONS?.[id]
  return loadAsset(models, textureRoot + 'animals/' + id + '.glb' + (revision ? '?v=' + revision : ''))
}

export function loadCustom(path) {
  return loadAsset(models, base + path)
}

// All sign painters use logical pixels. Reuse that art at half resolution
// on a phone. Some WebKit devices refuse a new context under memory pressure.
export function ink(width, height) {
  for (const scale of lite ? [0.25] : compact ? [0.5, 0.25] : [1, 0.5]) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(width * scale)
    canvas.height = Math.round(height * scale)
    const pen = canvas.getContext('2d')
    if (pen) {
      pen.scale(scale, scale)
      return pen
    }
    canvas.width = canvas.height = 1
  }
  return null
}
