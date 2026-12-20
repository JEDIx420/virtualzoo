import * as T from 'three'
import { clamp, smooth } from './simulation.js'

// A muscular ribbon fixed inside the upper lip. Its tip sweeps under
// the spray of leaves, wraps around the twig, then draws it back.
// The branch and the tongue share a moving point in world space.
export function tonguePose(age) {
  const extend = smooth(age / 0.44)
  const pull = smooth((age - 0.68) / 0.51)
  return {
    extend,
    curl: smooth((age - 0.27) / 0.36) * (1 - smooth((age - 0.95) / 0.27)),
    gap: 0.21 * (1 - pull),
    open: smooth(age / 0.19) * (1 - smooth((age - 1.04) / 0.25)),
  }
}

export function giraffeTongue() {
  const length = 32,
    sides = 14
  const geometry = new T.BufferGeometry()
  const count = (length + 1) * sides
  const pos = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const color = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const faces = []
  const c = new T.Color()
  const tip = new T.Color(0x51435c)
  for (let i = 0; i <= length; i++) {
    const t = i / length
    for (let k = 0; k < sides; k++) {
      const a = i * sides + k,
        b = i * sides + ((k + 1) % sides)
      if (i < length) faces.push(a, b, a + sides, b, b + sides, a + sides)
      c.set(0x995562).lerp(tip, smooth(t * 2.2))
      c.multiplyScalar(0.82 + 0.15 * Math.cos((k * 2 * Math.PI) / sides) + 0.04 * Math.sin(i * 8.63 + k))
      color.setXYZ(a, c.r, c.g, c.b)
    }
  }
  geometry.setIndex(faces)
  geometry.setAttribute('position', pos)
  geometry.setAttribute('color', color)
  const tongue = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.39 })
  )
  tongue.name = 'Prehensile tongue'
  tongue.frustumCulled = false
  tongue.visible = false
  const axis = new T.Vector3(),
    up = new T.Vector3(),
    across = new T.Vector3()
  const curve = Array.from({ length: length + 1 }, () => new T.Vector3())
  const point = new T.Vector3(),
    flat = new T.Vector3(),
    tangent = new T.Vector3(),
    high = new T.Vector3()
  function shape(lip, grip, pose, scale) {
    const { extend, curl, open, gap } = pose
    tongue.visible = extend > 0.005 && open > 0.015
    if (!tongue.visible) return
    tongue.position.subVectors(lip, grip)
    axis.copy(tongue.position).normalize().negate()
    across.set(axis.z, 0, -axis.x).normalize()
    up.crossVectors(axis, across)
    const reach = (gap + 0.019 * scale * open) * extend
    for (let i = 0; i <= length; i++) {
      const t = i / length
      const u = clamp(t / 0.72)
      const v = clamp((t - 0.53) / 0.47)
      const arc = curl * smooth(v) * Math.PI * 1.135
      const radius = 0.038 * scale * open
      const along =
        -0.086 + (0.086 + reach) * (u * 0.5 + smooth(u) * 0.5) + v * (0.106 - 0.014 * curl) * extend * open
      curve[i]
        .copy(axis)
        .multiplyScalar(along)
        .addScaledVector(
          up,
          -0.021 * scale - 0.023 * Math.sin(u * Math.PI) * open - radius * smooth(u) * Math.cos(arc)
        )
        .addScaledVector(across, -radius * Math.sin(arc) + 0.013 * open * Math.sin(Math.PI * u))
    }
    // Spread the bend back along the tongue as the tip wraps the twig.
    // Keep the base and tip fixed, even while the branch is being pulled.
    for (let pass = 0; pass < 8; pass++) {
      point.copy(curve[0])
      for (let i = 1; i < length; i++) {
        tangent.copy(curve[i])
        curve[i]
          .multiplyScalar(0.5)
          .addScaledVector(point, 0.25)
          .addScaledVector(curve[i + 1], 0.25)
        point.copy(tangent)
      }
    }
    // Transport the cross section along the centreline. A flat underside
    // and shallow groove at the top distinguish the blade from a tube.
    for (let i = 0; i <= length; i++) {
      const t = i / length
      tangent.subVectors(curve[Math.min(i + 1, length)], curve[Math.max(i - 1, 0)]).normalize()
      if (i === 0) flat.copy(across)
      high.crossVectors(tangent, flat).normalize()
      flat.crossVectors(high, tangent).normalize()
      const width = (0.041 - 0.019 * t) * scale * Math.sqrt(1 - smooth((t - 0.888) / 0.112))
      for (let k = 0; k < sides; k++) {
        const theta = (k * Math.PI * 2) / sides
        const a = Math.cos(theta),
          b = Math.sin(theta)
        point
          .copy(curve[i])
          .addScaledVector(flat, width * a)
          .addScaledVector(high, width * (0.56 * b - 0.16 * Math.max(0, b) ** 9))
        pos.setXYZ(i * sides + k, point.x, point.y, point.z)
      }
    }
    pos.needsUpdate = true
    geometry.computeVertexNormals()
  }
  return { tongue, shape }
}
