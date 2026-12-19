import * as T from 'three'
import { smooth, clamp } from './simulation.js'

const sphere = new T.SphereGeometry(1, 20, 14)
const target = new T.Vector3()
function item(id) {
  const group = new T.Group()
  function part(color, x, y, z, l, h, w, r = 0) {
    const m = new T.Mesh(sphere, new T.MeshStandardMaterial({ color, roughness: 0.46 }))
    m.scale.set(l, h, w)
    m.position.set(x, y, z)
    m.rotation.z = r
    m.castShadow = true
    group.add(m)
  }
  if (['Fish', 'Tuna', 'Mackerel'].includes(id)) {
    part(0xd2e0d3, 0, 0, 0, 0.34, 0.103, 0.079)
    part(0x456277, 0, 0.047, 0, 0.32, 0.079, 0.069)
    for (const s of [-1, 1]) {
      part(0x334c52, -0.34, 0.065 * s, 0, 0.116, 0.035, 0.017, -s * 0.85)
      part(0x131d21, 0.216, 0.023, s * 0.062, 0.016, 0.016, 0.012)
    }
    part(0x60757a, -0.044, 0.124, 0, 0.095, 0.035, 0.008, -0.51)
  } else if (id === 'Mutton' || id === 'Chicken') {
    const meat = id === 'Mutton' ? 0xb24639 : 0xe9b291
    part(0xffebc4, -0.14, 0, 0, 0.21, 0.046, 0.046)
    for (const s of [-1, 1]) part(0xffebc4, -0.33, s * 0.031, 0, 0.047, 0.044, 0.06)
    part(meat, 0.042, 0, 0, 0.243, 0.149, 0.148)
    part(meat, 0.128, 0, 0, 0.177, 0.172, 0.167)
  } else if (id === 'Melon') {
    part(0x80a522, 0, 0, 0, 0.225, 0.19, 0.19)
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4
      part(0x4d731c, 0, 0.16 * Math.sin(a), 0.16 * Math.cos(a), 0.157, 0.034, 0.034)
    }
  } else if (id === 'Apples') {
    for (let j = 0; j < 5; j++)
      part(
        j % 2 ? 0xcb382a : 0x98b32c,
        0.16 * Math.sin(2 * j),
        0,
        0.16 * Math.cos(2 * j),
        0.096,
        0.099,
        0.096
      )
  } else {
    for (let j = 0; j < 21; j++) {
      const a = j * 2.41
      part(
        j % 2 ? 0x7f9a22 : 0x4a7b20,
        0.2 * Math.sin(a),
        0.043 * Math.cos(j),
        0.156 * Math.cos(a),
        0.23,
        0.037,
        id === 'Grass' ? 0.028 : 0.098,
        Math.sin(j) * 0.7
      )
    }
  }
  return group
}
export function mealDisplay(scene) {
  const models = new Map()
  let current
  return (a, rig) => {
    const { meal: m, h, eat: u } = a
    if (current) current.visible = false
    if (!m) return
    if (!models.has(m.food)) {
      const o = item(m.food)
      models.set(m.food, o)
      scene.add(o)
    }
    current = models.get(m.food)
    const elephant = h.id === 'elephant',
      lift = elephant ? 0.22 : 0.05
    const alpha = 1 - smooth((u - (elephant ? 0.51 : rig.feedPoint ? 0.44 : 0.09)) / 0.1)
    current.visible = alpha > 0
    if (!current.visible) return
    current.scale.setScalar(alpha)
    const v = m.stage === 'flight' ? clamp(m.age / 1.35) : 1
    current.position.set(
      h.x + m.x * v,
      1.48 * (1 - v) + m.y * v + 4.4 * v * (1 - v) + 0.02 * Math.sin(a.time * 4),
      m.z * v
    )
    current.rotation.set(0, 0.46, v * Math.PI * 2)
    if (a.roll) current.rotation.set(0, -a.yaw + 1.55, a.roll * Math.PI * 2, 'YXZ')
    if (u > lift) {
      if (rig.feedPoint) rig.feedPoint.getWorldPosition(target)
      else
        target.set(
          h.x + a.x + h.reach * Math.cos(a.yaw),
          a.y + (h.ocean ? -0.2 : h.height),
          a.z + h.reach * Math.sin(a.yaw)
        )
      current.position.lerp(target, smooth((u - lift) / (elephant ? 0.04 : 0.07)))
    }
  }
}
