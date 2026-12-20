import * as T from 'three'
import { ground, smooth } from './simulation.js'
import { surfaceAt } from './surface.js'

// One small atlas for all feet. Each ellipse is a pad, toe or nail,
// measured in fractions of the footprint. Positive v is forward.
const count = 9
function impressions() {
  const size = 64
  const pixels = new Uint8Array(size * size * count * 4)
  const toes = (n, space, y, rx, ry, arc) =>
    Array.from({ length: n }, (_, i) => {
      const k = i - (n - 1) / 2
      return [space * k, y - arc * k * k, rx, ry]
    })
  const shapes = [
    [[0, -0.12, 0.22, 0.18], ...toes(4, 0.16, 0.19, 0.072, 0.106, 0.045)], // cats
    [[0, -0.1, 0.22, 0.26], ...toes(5, 0.121, 0.23, 0.057, 0.077, 0.023)], // bears
    [[0, -0.025, 0.32, 0.35], ...toes(4, 0.14, 0.31, 0.062, 0.054, 0.039)], // elephants
    [[0, -0.1, 0.235, 0.2], ...toes(4, 0.16, 0.126, 0.079, 0.148, 0.041)], // hippos
    [[0, -0.13, 0.13, 0.17], ...toes(5, 0.113, 0.12, 0.041, 0.178, 0.024)], // crocodilian forefeet
    [[0, -0.108, 0.17, 0.217], ...toes(4, 0.135, 0.143, 0.058, 0.194, 0.031)], // hindfeet
    [
      [-0.11, 0, 0.1, 0.296],
      [0.11, 0, 0.1, 0.296],
    ], // cloven hoof
    [[0, 0.03, 0.235, 0.265]], // equine hoof
    [[0, -0.06, 0.078, 0.29], ...toes(3, 0.065, 0.23, 0.031, 0.132, 0.01)], // long hind paw
  ]
  for (const [tile, pads] of shapes.entries()) {
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const u = x / size - 0.5,
          v = y / size - 0.5
        let depth = 0
        for (const [cx, cy, rx, ry] of pads) {
          const splay = tile >= 4 && cy > 0 ? (v - cy) * cx * 1.24 : 0
          const d = Math.hypot((u - cx - splay) / rx, (v - cy) / ry)
          depth = Math.max(depth, smooth((1.21 - d) * 2.25))
        }
        const grain = 0.85 + 0.15 * Math.sin(61 * x + y) * Math.cos(41 * y - x)
        pixels[4 * (y * size * count + tile * size + x) + 3] = 255 * depth * grain
      }
  }
  const map = new T.DataTexture(pixels, size * count, size)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

const capacity = 64
const density = { mud: 0.59, sand: 0.44, earth: 0.31, grass: 0.16 }
export function createTracks() {
  // The pool is shared by the visible herd. Only update positions after
  // touchdown. The changing vertex alpha fades all prints in one draw.
  const geometry = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(capacity * 12), 3)
  const color = new T.BufferAttribute(new Float32Array(capacity * 16).fill(1), 4)
  const uv = new T.BufferAttribute(new Float32Array(capacity * 8), 2)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color.setUsage(T.DynamicDrawUsage))
  geometry.setAttribute('uv', uv)
  const indices = []
  for (let i = 0; i < 4 * capacity; i += 4) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geometry.setIndex(indices)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      map: impressions(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  )
  mesh.frustumCulled = false
  const history = Array.from({ length: 20 }, () => ({}))
  const marks = Array.from({ length: capacity }, () => ({}))
  let next = 0,
    used = 0
  function stamp(h, p, body, time, rain) {
    const { x, y: z, w } = p
    const soil = surfaceAt(h, x, z, ground(h, x, z))
    if (!density[soil]) return
    let yaw = body.yaw
    let tile = h.bear ? 1 : h.slot === 3 ? 2 : h.slot === 4 ? 3 : 0
    if (h.grazer) tile = h.id === 'panda' ? 1 : h.id === 'zebra' ? 7 : h.id === 'kangaroo' ? 8 : 6
    if (h.id === 'crocodile') {
      // Splay the toes away from the belly. Use the actual foot location
      // rather than relying on a rig-specific order of bones.
      const dx = x - body.x,
        dz = z - body.z
      const forward = dx * Math.cos(yaw) + dz * Math.sin(yaw)
      const lateral = dz * Math.cos(yaw) - dx * Math.sin(yaw)
      tile = forward > 0 ? 4 : 5
      yaw += Math.atan2(lateral, 1.55) * (tile === 4 ? 1 : 0.62)
    }
    const m = marks[next]
    m.start = time
    m.duration = (soil === 'mud' ? 14 : soil === 'grass' ? 3 : 9) * (1 - 0.65 * rain)
    m.strength = density[soil]
    const c = Math.cos(yaw) * w,
      s = Math.sin(yaw) * w
    for (let k = 0; k < 4; k++) {
      const u = k % 2,
        v = k >> 1
      const side = (u - 0.5) * (tile >= 4 ? 1.27 : 1.69),
        forward = (v - 0.5) * (tile === 4 ? 1.42 : 1.93)
      const px = x + c * forward - s * side,
        pz = z + s * forward + c * side
      const vertex = 4 * next + k
      position.setXYZ(vertex, px, ground(h, px, pz) + 0.009, pz)
      uv.setXY(vertex, (tile + u) / count, v)
    }
    position.needsUpdate = uv.needsUpdate = true
    used = Math.min(capacity, used + 1)
    next = (next + 1) % capacity
  }
  function update(parent, h, pads, lead, members, time, rain = 0) {
    if (parent !== mesh.parent) {
      mesh.removeFromParent()
      mesh.visible = false
      if (!pads) return
      parent.add(mesh)
      used = next = 0
      for (const f of history) f.loaded = undefined
    }
    // Use the same world-space pad vectors as the contact shadows. Hysteresis
    // keeps a planted foot from stamping again during a small weight shift.
    const n = 4 + 4 * (members?.length || 0)
    for (let i = 0; i < n; i++) {
      const p = pads[i],
        f = history[i]
      const loaded = p.z > (f.loaded ? 0.29 : 0.69)
      if (loaded && f.loaded === false && Math.hypot(f.x - p.x, f.z - p.y) > 0.57 * p.w) {
        const body = i < 4 ? lead : members[(i >> 2) - 1]
        if (!body.leap?.lift && !(body.swim > 0.5)) stamp(h, p, body, time, rain)
      }
      if (loaded || f.loaded === undefined) {
        f.x = p.x
        f.z = p.y
      }
      f.loaded = loaded
    }
    let visible = false
    for (let i = 0; i < used; i++) {
      const m = marks[i]
      const alpha = m.strength * smooth((1 - (time - m.start) / m.duration) * 1.47)
      if (alpha > 0) visible = true
      for (let k = 0; k < 4; k++) color.setW(4 * i + k, alpha)
    }
    mesh.visible = visible
    if (visible) {
      geometry.setDrawRange(0, 6 * used)
      color.needsUpdate = true
    } else used = next = 0
  }
  return { update, mesh }
}
