import * as T from 'three'
import { pelagic } from './ocean.js'
import { smooth, clamp } from './simulation.js'

const sphere = new T.SphereGeometry(1, 20, 14)
const target = new T.Vector3()
// Loft the keeper's provisions through cross-sections along the long axis.
// The offsets taper the ends, curve the shank and flatten the cut of mutton.
function portion(id) {
  const chicken = id === 'Chicken',
    melon = id === 'Melon'
  const points = chicken
    ? [
        [-0.218, 0.004, 0.024],
        [-0.208, 0.033, 0.024],
        [-0.183, 0.032, 0.02],
        [-0.169, 0.019, 0.017],
        [-0.152, 0.026, 0.01],
        [-0.114, 0.048, -0.003],
        [-0.072, 0.056, -0.012],
        [-0.014, 0.084, -0.009],
        [0.038, 0.093, 0],
        [0.092, 0.087, 0.004],
        [0.138, 0.066, 0],
        [0.168, 0.028, -0.012],
        [0.169, 0, -0.016],
      ]
    : melon
      ? Array.from({ length: 35 }, (_, i) => [
          -0.23 * Math.cos((i * Math.PI) / 34),
          0.184 * Math.sin((i * Math.PI) / 34),
          0,
        ])
      : [
          [-0.21, 0.01, 0],
          [-0.201, 0.051, 0],
          [-0.16, 0.087, -0.02],
          [-0.12, 0.093, -0.027],
          [-0.07, 0.098, -0.02],
          [-0.035, 0.089, 0.005],
          [0.03, 0.106, 0.016],
          [0.112, 0.129, 0.023],
          [0.164, 0.12, 0.01],
          [0.188, 0.076, 0.015],
          [0.197, 0.032, 0],
          [0.2, 0, 0],
        ]
  const xyz = [],
    colors = [],
    indices = [],
    n = melon ? 96 : 48
  const { cos, sin, PI } = Math
  for (let i = 0; i < points.length; i++) {
    const [x, r, y] = points[i]
    for (let k = 0; k < n; k++) {
      const a = (2 * PI * k) / n
      const fleck = sin(41 * a + 17 * i) * sin(89 * a - 39 * i)
      const rib = sin(3 * a + i * 0.31) * 0.083 + cos(5 * a + i * 0.16) * 0.057
      const w = r * (melon ? 1 : 1 + rib + 0.047 * fleck)
      const t = i / points.length
      const c = new T.Color()
      if (melon) {
        const lines = cos(a * 10 + 0.29 * sin(194 * x) + sin(68 * x) * 0.6 + 0.67 * fleck)
        c.set(0x164425).lerp(new T.Color(0x91aa39), smooth((lines + 0.41) * 1.2))
      } else if (chicken) {
        const skin = cos(2 * a + 0.6 * i) + fleck * 0.54
        c.set(i < 4 ? 0xdac6a7 : 0x9c5040)
        if (i >= 4) c.lerp(new T.Color(0xe8b488), smooth(0.52 + skin * 0.68))
      } else {
        const fat = sin(a * 4 + t * 6.2) + 0.29 * sin(9 * a - t * 11) + 0.2 * fleck
        c.set(0x8b2424).lerp(new T.Color(0xe3b387), smooth((fat - 0.86) * 3.4))
      }
      c.multiplyScalar(0.86 + 0.14 * fleck + 0.16 * cos(a))
      colors.push(c.r, c.g, c.b)
      xyz.push(
        x,
        y + w * cos(a) * (chicken || melon ? 1 : 0.76),
        w * sin(a) * (chicken ? 0.84 : melon ? 1 : 1.19)
      )
      if (!i) continue
      const j = i * n + k,
        m = i * n + ((k + 1) % n)
      indices.push(j - n, m - n, j, j, m - n, m)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: melon ? 0.53 : 0.36 })
  )
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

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
    const shape = pelagic(id === 'Fish' ? 'sardine' : 'bonito')
    const fish = new T.Mesh(
      shape,
      new T.MeshStandardMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        roughness: 0.34,
        metalness: 0.13,
      })
    )
    fish.scale.setScalar(id === 'Tuna' ? 0.95 : 0.72)
    fish.castShadow = true
    group.add(fish)
  } else if (['Mutton', 'Chicken', 'Melon'].includes(id)) {
    group.add(portion(id))
  } else if (id === 'Apple') {
    // The bear grasps one fruit in its jaw.
    part(0xad2517, 0, 0, 0, 0.083, 0.082, 0.083)
    part(0x51321e, -0.004, 0.088, 0, 0.005, 0.019, 0.005, 0.26)
    part(0x547223, 0.017, 0.098, 0, 0.028, 0.005, 0.012, 0.31)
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
  const neck = new T.Quaternion()
  const crosswise = new T.Quaternion().setFromEuler(new T.Euler(0, 1.56, -0.38, 'YXZ'))
  let current
  return (a, rig) => {
    const { meal: m, h, eat: u } = a
    if (current) current.visible = false
    if (!m || m.live || m.hand || h.snake) return
    const serving = h.bear && m.food === 'Apples' ? 'Apple' : m.food
    if (!models.has(serving)) {
      const o = item(serving)
      models.set(serving, o)
      scene.add(o)
    }
    current = models.get(serving)
    const elephant = h.id === 'elephant',
      lift = elephant ? 0.22 : 0.05
    const alpha = m.bite
      ? 1 - m.bite.swallow
      : h.bear
        ? 1 - smooth((u - 0.34) / 0.15)
        : 1 - smooth((u - (elephant ? 0.51 : rig.feedPoint ? 0.44 : 0.09)) / 0.1)
    current.visible = alpha > 0
    if (!current.visible) return
    const cat = h.id === 'tiger' || h.id === 'lion'
    const grip = smooth((u - lift) / 0.14)
    current.scale.setScalar(alpha * (1 - grip * (cat || h.bear ? 0.38 : h.ocean ? 0.29 : 0.13)))
    const v = m.stage === 'flight' ? clamp(m.age / 1.35) : 1
    current.position.set(
      h.x + m.x * v,
      (h.ocean ? 6.43 : 3.68) * (1 - v) +
        m.y * v +
        (h.ocean ? -1 : 2.25) * v * (1 - v) +
        (h.ocean || h.wet ? 0.02 * Math.sin(a.time * 4) : 0),
      -0.74 * (1 - v) + m.z * v
    )
    current.rotation.set(0, 0.46 + grip * (-a.yaw + 1.1), v * Math.PI * 2 - 0.38 * grip, 'YXZ')
    if (h.bear && serving === 'Fish') {
      // Present the fish crosswise so the pectoral fins clear the snout.
      m.present ??= Math.PI / 2 - Math.atan2(m.z - a.z, m.x - a.x)
      const turn = Math.PI / 2 - a.yaw - m.present
      current.rotation.y = m.present + Math.atan2(Math.sin(turn), Math.cos(turn)) * grip
      current.rotation.z += 0.27 * grip
    }
    if (m.bite) {
      current.rotation.set(0, 0.46, 0)
      current.quaternion.slerp(rig.feedPoint.getWorldQuaternion(neck).multiply(crosswise), smooth(u / 0.12))
    }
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
