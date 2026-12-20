import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'

// Only the bundled rigs have the embedded JPEG + meshopt layout handled below.
// Leave a fork's own GLBs and any external texture references alone.
const models = new Set([
  'giraffe',
  'zebra',
  'stag',
  'panda',
  'kangaroo',
  'camel',
  'bear',
  'chicken',
  'crocodile',
  'deer',
  'elephant',
  'hippo',
  'lion',
  'shark',
  'tiger',
])
const resize = (image, size) => image.resize(size, size, { fit: 'inside', withoutEnlargement: true })
const padding = (size) => (4 - (size % 4)) % 4

async function mobileModel(file, prey) {
  const jsonEnd = 20 + file.readUInt32LE(12)
  const gltf = JSON.parse(file.toString('utf8', 20, jsonEnd))
  const binary = file.subarray(jsonEnd + 8)
  const { images, bufferViews, textures } = gltf
  const compressed = bufferViews.slice(images.length).map((v) => v.extensions?.EXT_meshopt_compression)
  if (
    !compressed.length ||
    compressed.some((v) => v?.buffer !== 0) ||
    images.some(
      (img, i) => img.mimeType !== 'image/jpeg' || img.bufferView !== i || bufferViews[i].buffer !== 0
    )
  ) {
    throw new Error('Expected embedded JPEGs followed by meshopt data')
  }
  const meshStart = Math.min(...compressed.map((v) => v.byteOffset))
  const limits = images.map(() => 512)
  for (const m of gltf.materials) {
    const color = m.pbrMetallicRoughness?.baseColorTexture
    if (m.normalTexture) limits[textures[m.normalTexture.index].source] = 768
    if (color && !prey) limits[textures[color.index].source] = 1024
  }

  const parts = []
  let offset = 0
  for (const [i, size] of limits.entries()) {
    const view = bufferViews[i]
    const end = view.byteOffset + view.byteLength
    if (end > meshStart) throw new Error('Unexpected interleaved GLB data')
    const original = binary.subarray(view.byteOffset, end)
    const input = sharp(original)
    const { width, height } = await input.metadata()
    const jpeg =
      Math.max(width, height) <= size
        ? original
        : await resize(input, size).jpeg({ quality: 89, chromaSubsampling: '4:4:4' }).toBuffer()
    const pad = Buffer.alloc(padding(jpeg.length))
    parts.push(jpeg, pad)
    view.byteOffset = offset
    view.byteLength = jpeg.length
    offset += jpeg.length + pad.length
  }

  // The compressed bytes move as one block. The parent views describe the
  // *decoded* buffer, so only update offsets inside EXT_meshopt_compression.
  for (const view of compressed) view.byteOffset += offset - meshStart
  parts.push(binary.subarray(meshStart))
  gltf.buffers[0].byteLength = offset + binary.length - meshStart

  const json = Buffer.from(JSON.stringify(gltf))
  const spaces = Buffer.alloc(padding(json.length), 0x20)
  const header = Buffer.from(file.subarray(0, 20))
  const binHeader = Buffer.from(file.subarray(jsonEnd, jsonEnd + 8))
  header.writeUInt32LE(json.length + spaces.length, 12)
  binHeader.writeUInt32LE(gltf.buffers[0].byteLength, 0)
  const result = Buffer.concat([header, json, spaces, binHeader, ...parts])
  result.writeUInt32LE(result.length, 8)
  return result
}

export function mobileAssets() {
  const assets = new Map()
  return {
    name: 'zoo-mobile-assets',
    configResolved({ publicDir }) {
      for (const name of readdirSync(join(publicDir, 'animals'))) {
        if (!name.endsWith('.glb') || !models.has(name.slice(0, -4))) continue
        const file = join(publicDir, 'animals', name)
        assets.set('animals/' + name, () =>
          mobileModel(readFileSync(file), name === 'chicken.glb' || name === 'deer.glb')
        )
      }
      for (const name of readdirSync(join(publicDir, 'env'))) {
        if (!name.endsWith('.webp')) continue
        const file = join(publicDir, 'env', name)
        assets.set('env/' + name, () => resize(sharp(file), 512).webp({ quality: 85 }).toBuffer())
      }
    },
    async generateBundle() {
      for (const [name, generate] of assets) {
        this.emitFile({ type: 'asset', fileName: 'mobile/' + name, source: await generate() })
      }
    },
    configureServer(server) {
      const cache = new Map()
      server.watcher.on('change', (file) => {
        if (file.startsWith(server.config.publicDir)) cache.clear()
      })
      server.middlewares.use(server.config.base + 'mobile/', async (req, res, next) => {
        const name = req.url.split('?')[0].slice(1)
        const generate = assets.get(name)
        if (!generate) return next()
        try {
          if (!cache.has(name)) cache.set(name, generate())
          const data = await cache.get(name)
          res.setHeader('Content-Type', name.endsWith('.glb') ? 'model/gltf-binary' : 'image/webp')
          res.setHeader('Content-Length', data.length)
          res.end(data)
        } catch (error) {
          cache.delete(name)
          next(error)
        }
      })
    },
  }
}
