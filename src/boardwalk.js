import { ink } from './resources.js'
import * as T from 'three'
import { extent } from './exhibits.js'
import { sectionName } from './trails.js'
const { hypot, atan2, cos, sin, PI } = Math

// A kiln-fired tile inset with a coloured section stripe. Both faces of a
// direction sign must be typeset separately to keep the arrows correct.
function tile(parent, x, y, z, width, height, yaw, draw) {
  const pixels = Math.round((768 * height) / width)
  const g = ink(768, pixels)
  if (!g) return
  const c = g.canvas
  g.fillStyle = '#fff3d8'
  g.fillRect(0, 0, 768, pixels)
  draw(g, pixels)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const sign = new T.Mesh(
    new T.PlaneGeometry(width, height),
    new T.MeshBasicMaterial({ map, toneMapped: false })
  )
  sign.rotation.y = yaw
  sign.position.set(x, y, z)
  parent.add(sign)
  return sign
}
export function placard(parent, add, h, i) {
  const x = h.aviary ? 4.45 : h.ocean ? 11.25 : 8.55
  const color = h.grazer
    ? '#785025'
    : h.ocean
      ? '#154968'
      : h.bear
        ? '#813f2c'
        : h.snake
          ? '#5b6132'
          : '#104e47'
  const number = String(i + 1).padStart(2, '0')
  for (const dx of [-1.12, 1.12]) {
    add('timber', x + dx, 1.27, 0.36, 0.15, 2.4, 0.17)
    add('trim', x + dx, 1.28, 0.36, 0.17, 0.075, 0.19)
  }
  add('metal', x, 2.04, 0.49, 2.93, 1.24, 0.12)
  add('oak', x, 2.7, 0.52, 3.08, 0.12, 0.33)
  add('trim', x, 1.41, 0.53, 2.95, 0.055, 0.19)
  tile(parent, x, 2.04, 0.557, 2.84, 1.16, 0, (g, H) => {
    g.fillStyle = color
    g.fillRect(0, 0, 768, 82)
    g.fillStyle = '#efc16f'
    g.fillRect(0, 0, 99, 82)
    g.fillStyle = '#162d27'
    g.font = 'bold 47px Arial'
    g.fillText(number, 22, 58)
    g.fillStyle = 'white'
    g.font = 'bold 32px Arial'
    g.letterSpacing = '4px'
    g.fillText(sectionName(h).toUpperCase(), 129, 53)
    g.letterSpacing = '0px'
    g.fillStyle = color
    g.font = 'bold 69px Georgia,serif'
    g.fillText(h.name, 28, 168, 706)
    g.font = 'italic 37px Georgia,serif'
    g.fillText(h.latin, 30, 220, 694)
    g.fillRect(30, 243, 705, 2)
    g.font = 'bold 25px Arial'
    g.fillText(h.place.toUpperCase(), 31, H - 24, 390)
    g.fillText(h.aviary ? 'WALK INSIDE   ↑' : 'FIELD GUIDE   •   G', 492, H - 24, 247)
  })
}
// The four directions from each named junction, in compass order.
// A blank entry denotes a closed side of the junction.
const routes = [
  ['Grasslands', 'Snakes', 'Crocodiles', ''],
  ['Grasslands', 'Pythons', 'Big cats', 'Anaconda'],
  ['Grasslands', 'Aviaries', 'Elephants', 'King cobra'],
  ['Grasslands', 'Butterflies', 'Elephants', 'Aviaries'],
  ['Snakes', 'Mugger', 'Saltwater croc', ''],
  ['Snakes', 'Tiger', 'Bears', 'Alligator'],
  ['Aviaries', 'Elephant', 'Bears', 'Lion'],
  ['Vultures', '', 'Hippos', 'Elephant'],
  ['Mugger', 'Saltwater croc', 'Park gate', ''],
  ['Big cats', 'Bears', 'Aquarium', 'Gharial'],
  ['Big cats', 'Black bear', 'Aquarium', 'Brown bear'],
  ['Elephant', '', 'Aquarium', 'Hippos'],
  ['Bears', 'Great white', '', 'Park gate'],
  ['Bears', 'Hippos', '', 'Tiger shark'],
  ['', '', 'Aquarium', 'Crocodiles'],
  ['World trail', 'Zebras', 'Snakes', ''],
  ['World trail', 'Giraffes', 'Pythons', 'Zebras'],
  ['World trail', 'Deer', 'Aviaries', 'Giraffes'],
  ['World trail', 'Butterflies', 'Vultures', 'Deer'],
  ['', 'Pandas', 'Grasslands', ''],
  ['', 'Kangaroos', 'Grasslands', 'Pandas'],
  ['', 'Camels', 'Grasslands', 'Kangaroos'],
  ['', '', 'Grasslands', 'Camels'],
  ['Grasslands', '', '', 'Butterflies'],
]
function fingerpost(parent, add, layout, x, z, i) {
  // Choose a free verge, leaving the whole bend passable.
  let best = 0,
    bx,
    bz
  for (let k = 0; k < 16; k++) {
    const px = x + 4.85 * cos((k * PI) / 8),
      pz = z + 4.85 * sin((k * PI) / 8)
    const { distance } = layout.project(px, pz)
    if (distance > best) {
      best = distance
      bx = px
      bz = pz
    }
  }
  add('timber', bx, 1.68, bz, 0.29, 3.36, 0.29)
  add('metal', bx, 0.4, bz, 0.34, 0.54, 0.34)
  add('lamp', bx, 3.27, bz, 0.24, 0.36, 0.24)
  add('metal', bx, 3.49, bz, 0.48, 0.08, 0.48)
  const lines = routes[i].map((name, d) => ({ name, d })).filter((l) => l.name)
  for (let j = 0; j < lines.length; j++) {
    const { name, d } = lines[j],
      y = 2.91 - 0.48 * j
    const dx = sin((d * PI) / 2),
      dz = -cos((d * PI) / 2)
    const sx = bx + dx * 1.12,
      sz = bz + dz * 1.12
    const yaw = ((1 - d) * PI) / 2
    add('metal', sx, y, sz, 2.08, 0.47, 0.123, yaw)
    for (const side of [1, -1]) {
      tile(
        parent,
        sx + side * sin(yaw) * 0.068,
        y,
        sz + side * cos(yaw) * 0.068,
        2.015,
        0.418,
        yaw + (side < 0 ? PI : 0),
        (g, H) => {
          g.fillStyle = ['#22553b', '#94522f', '#165571', '#6c4932'][d]
          g.fillRect(0, 0, 768, H)
          g.fillStyle = '#fff9eb'
          g.font = 'bold 76px Arial'
          g.fillText(name, side === 1 ? 36 : 174, 106, 552)
          g.fillStyle = '#ffda88'
          g.font = 'bold 107px Arial'
          g.fillText(side === 1 ? '→' : '←', side === 1 ? 611 : 22, 111)
        }
      )
    }
  }
}
// A timber portal marks the point where the garden path goes indoors.
function gateway(parent, add, x, z, yaw, title, caption) {
  const place = (id, dx, y, dz, w, h, d, tint) =>
    add(id, x + dx * cos(yaw) + dz * sin(yaw), y, z - dx * sin(yaw) + dz * cos(yaw), w, h, d, yaw, tint)
  for (const side of [-1, 1]) {
    place('timber', side * 2.87, 2.97, 0, 0.48, 5.94, 0.47)
    place('stoneWall', side * 2.87, 0.79, 0, 0.9, 1.6, 0.86)
    for (const y of [1.63, 4.41, 5.75]) place('trim', side * 2.87, y, 0, 0.54, 0.1, 0.55)
    place('lamp', side * 2.87, 3, 0.275, 0.16, 1.26, 0.08)
  }
  place('metal', 0, 5, 0, 6.26, 1.49, 0.33)
  place('oak', 0, 4.25, 0, 6.59, 0.17, 0.48)
  for (let j = -3; j <= 3; j++) place('oak', 0, 5.92 - Math.abs(j) * 0.092, j * 0.35, 7.46, 0.29, 0.365)
  for (const s of [-1, 1])
    tile(
      parent,
      x + s * sin(yaw) * 0.18,
      5,
      z + s * cos(yaw) * 0.18,
      5.24,
      1.29,
      yaw + (s > 0 ? 0 : PI),
      (g, H) => {
        g.fillStyle = '#143834'
        g.fillRect(0, 0, 768, H)
        g.fillStyle = '#f4cc88'
        g.textAlign = 'center'
        g.font = 'bold 29px Arial'
        g.letterSpacing = '6px'
        g.fillText(caption, 384, 52, 690)
        g.letterSpacing = '0px'
        g.fillStyle = '#fff6dd'
        g.font = 'bold 91px Georgia,serif'
        g.fillText(title, 384, 149, 725)
      }
    )
}
// Intersect adjacent offset lines so the rail follows the outside of the
// whole bend. Independent offsets would put an end post on the crossing.
export function railPoint(points, j, side, radius) {
  const normal = (a, b) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = hypot(dx, dz)
    return [dz / length, -dx / length]
  }
  const p = points[j]
  const [u, v] = normal(points[j - 1], p)
  const [x, z] = j < points.length - 1 ? normal(p, points[j + 1]) : [u, v]
  const w = (side * radius) / (1 + x * u + z * v)
  return [p[0] + w * (x + u), p[1] + w * (z + v)]
}
export function boardwalk(parent, data, batch, layout, random) {
  const { add, finish } = batch(parent, data)
  const vertices = [],
    uv = []
  function point(x, z) {
    vertices.push(x, 0.312, z)
    uv.push(x / 3.15, z / 3.15)
  }
  function disk(x, z, r) {
    for (let i = 0; i < 20; i++) {
      const a = (i * PI) / 10,
        b = a + PI / 10
      point(x, z)
      point(x + r * cos(b), z + r * sin(b))
      point(x + r * cos(a), z + r * sin(a))
    }
  }
  if (layout.standard) {
    const tanks = layout.stops.filter((s) => s.h.ocean).sort((a, b) => a.x - b.x)
    const numbers = tanks.map((s) => String(s.i + 1).padStart(2, '0')).join('  •  ')
    gateway(parent, add, tanks[0].x - 38, 249.15, -PI / 2, 'Aquarium', numbers)
    gateway(parent, add, tanks.at(-1).x + 38, 249.15, PI / 2, 'Aquarium', numbers)
    gateway(parent, add, -22, 224.8, 0.35 * PI, 'Virtual Zoo', 'GARDEN GATE')
    for (const [title, z] of [
      ['Grasslands', -51],
      ['World trail', -143],
    ]) {
      const gate = layout.project(100, z)
      const windows = layout.stops
        .filter((s) => s.zone === title)
        .map((s) => String(s.i + 1).padStart(2, '0'))
      gateway(parent, add, gate.x, gate.z, 0, title, windows.join('  •  '))
    }
  }
  // Use short, separately culled stretches of groundcover at path edges.
  const borders = new Map()
  let meter = 0,
    next = 10,
    edge = 0
  for (const { points, indoors } of layout.paths) {
    const r = indoors ? 1.97 : 2.65
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [X, Z] = points[i],
        length = hypot(X - x, Z - z)
      if (length < 0.001) continue
      const nx = (Z - z) / length,
        nz = (x - X) / length
      const yaw = atan2(z - Z, X - x)
      if (indoors) {
        const count = Math.ceil(length / 0.45)
        for (let q = 0; q < count; q++) {
          const t = (q + 0.5) / count
          add(
            'deck',
            x + (X - x) * t,
            0.175,
            z + (Z - z) * t,
            length / count - 0.009,
            0.31,
            r * 2,
            yaw,
            0xe0ba8c
          )
        }
        add('deck', X, 0.158, Z, r * 2, 0.319, r * 2, 0, 0xf5cdaa)
        if (i > 1)
          for (const side of [-1, 1]) {
            const [ax, az] = railPoint(points, i - 1, side, r - 0.08)
            const [bx, bz] = railPoint(points, i, side, r - 0.08)
            for (const y of [0.83, 1.29])
              add(
                y > 1 ? 'oak' : 'line',
                (ax + bx) / 2,
                y,
                (az + bz) / 2,
                hypot(bx - ax, bz - az),
                0.079,
                0.085,
                yaw
              )
            for (let k = i === 2 ? 0 : 1; k <= 4; k++)
              add('timber', ax + ((bx - ax) * k) / 4, 0.75, az + ((bz - az) * k) / 4, 0.123, 1.15, 0.123)
          }
        continue
      }
      const dx = nx * r,
        dz = nz * r
      point(x - dx, z - dz)
      point(X + dx, Z + dz)
      point(x + dx, z + dz)
      point(x - dx, z - dz)
      point(X - dx, Z - dz)
      point(X + dx, Z + dz)
      disk(x, z, r)
      if (i === points.length - 1) disk(X, Z, r)
      for (; edge < meter + length; edge += 1.05) {
        const t = (edge - meter) / length
        for (const side of [-1, 1]) {
          const cx = x + (X - x) * t,
            cz = z + (Z - z) * t,
            px = cx + side * nx * 2.68,
            pz = cz + side * nz * 2.68
          if (
            layout.project(px, pz).distance < 2.56 ||
            layout.stops.some(
              (s) => Math.abs(px - s.x) < (s.h.ocean ? 37 : 12.5) && Math.abs(pz - s.z - 3) < 6.25
            )
          )
            continue
          add('retaining', px, 0.25, pz, 1.07, 0.21, 0.22, yaw, 0xc6a282)
          const spread = random(0.54, 1.04),
            gx = px + side * nx * spread,
            gz = pz + side * nz * spread
          if (
            layout.project(gx, gz).distance < 3.02 ||
            layout.stops.some(
              (s) =>
                Math.abs(gx - s.x) < extent(s.h).width / 2 + 1 && gz < s.z + 1 && gz > s.z - extent(s.h).depth
            )
          )
            continue
          const key = Math.floor(gx / 32) + '/' + Math.floor(gz / 32)
          if (!borders.has(key)) borders.set(key, batch(parent, data))
          const bed = borders.get(key).add
          const r = random(0.6, 1.22)
          bed('blades', gx, 0.17, gz, r, r * 1.25, r, random(0, 6), 0xb7bf75)
          if (random() < 0.16) bed('stone', gx, 0.13, gz, r * 0.56, r * 0.28, r * 0.55, yaw, 0xbfb497)
          else if (random() < 0.39) bed('young', gx, 0.17, gz, r * 0.97, r * 1.4, r, random(0, 6), 0xd9e69b)
        }
      }
      for (; next < meter + length; next += 16) {
        const t = (next - meter) / length,
          side = Math.floor(next / 16) % 2 ? -1 : 1
        const px = x + (X - x) * t + side * nx * 3.06,
          pz = z + (Z - z) * t + side * nz * 3.06
        if (
          layout.project(px, pz).distance < 2.92 ||
          layout.stops.some((s) => Math.abs(px - s.x) < (s.h.ocean ? 37 : 17) && Math.abs(pz - s.z - 3) < 6)
        )
          continue
        add('metal', px, 0.71, pz, 0.16, 1.18, 0.16)
        add('lamp', px, 1.27, pz, 0.17, 0.21, 0.17)
        add('metal', px, 1.41, pz, 0.22, 0.07, 0.22)
      }
      meter += length
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.computeVertexNormals()
  const path = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      map: data.textures.large_sandstone_blocks_01_Diffuse,
      normalMap: data.textures.large_sandstone_blocks_01_nor_gl,
      normalScale: new T.Vector2(0.27, 0.27),
      roughness: 0.85,
      color: 0xe9ceac,
    })
  )
  path.receiveShadow = true
  parent.add(path)
  for (const b of borders.values()) b.finish()
  layout.junctions.forEach(([x, z], i) => fingerpost(parent, add, layout, x, z, i))
  finish()
}
