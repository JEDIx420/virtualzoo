// Fail a bad fork configuration at build time with the exact exhibit and
// available GLB clip names, before it can replace a working deployment.
import { readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { PropertyBinding } from 'three'
import config from '../zoo.config.js'
import { buildZoo } from '../src/exhibits.js'

const base = fileURLToPath(new URL('../public/', import.meta.url))
function asset(path) {
  const file = join(base, path)
  if (!statSync(file, { throwIfNoEntry: false })?.isFile()) throw new Error('Missing public/' + path)
  return file
}
function inspectModel(h) {
  const { src, clips, mouth, restPose } = h.model
  const file = readFileSync(asset(src))
  if (
    file.length < 20 ||
    file.toString('ascii', 0, 4) !== 'glTF' ||
    file.readUInt32LE(4) !== 2 ||
    file.readUInt32LE(8) !== file.length ||
    file.toString('ascii', 16, 20) !== 'JSON'
  ) {
    throw new Error('Expected a glTF 2.0 binary at public/' + src)
  }
  const data = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  if (!data.meshes?.length) throw new Error(src + ' has no meshes')
  const names = (data.animations || []).map((clip, i) => clip.name || 'animation_' + i)
  if (!names.length) console.warn(src + ' has no clips. It will move in a fixed pose.')
  for (const [role, name] of Object.entries(clips)) {
    if (!names.includes(name))
      throw new Error(
        h.key +
          ' needs ' +
          role +
          ' clip "' +
          name +
          '". Available clips in ' +
          src +
          ' are ' +
          names.join(', ')
      )
  }
  const nodes = new Set(
    (data.nodes || []).filter((n) => n.name).map((n) => PropertyBinding.sanitizeNodeName(n.name))
  )
  if (mouth.bone && !nodes.has(mouth.bone))
    throw new Error(h.key + ' needs mouth node "' + mouth.bone + '" in ' + src)
  for (const name of Object.keys(restPose)) {
    if (!nodes.has(name)) throw new Error(h.key + ' needs restPose node "' + name + '" in ' + src)
  }
}
try {
  const { title, habitats, cover } = buildZoo(config)
  if (cover) asset(cover.url)
  if (habitats.some((h) => h.bear)) asset('animals/bear.glb')
  if (habitats.some((h) => h.id === 'aviary')) {
    asset('calls/canopy.mp3')
    asset('calls/flock.mp3')
    asset('calls/aviary-credits.txt')
  }
  asset('map/paper.webp')
  asset('map/portrait.webp')
  asset('map/grove.webp')
  for (const h of habitats) asset(h.mapArt)
  for (const h of habitats) if (h.model) inspectModel(h)
  console.log(title + ' • ' + habitats.length + ' exhibits checked')
} catch (error) {
  console.error('Check zoo.config.js and the files in public/.\n' + error.message)
  process.exitCode = 1
}
