import * as T from 'three'
import { sectionName } from './park.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { habitats, extent, ground, title as zooTitle } from './simulation.js'

const { PI } = Math
export function materials({ geo, mats, textures }) {
  const physical = (id, color, rx, ry, scale = 0.54) => {
    const map = textures[id + '_Diffuse'].clone(),
      normalMap = textures[id + '_nor_gl'].clone()
    ;[map, normalMap].forEach((t) => t.repeat.set(rx, ry))
    return new T.MeshStandardMaterial({
      color,
      map,
      normalMap,
      normalScale: new T.Vector2(scale, scale),
      roughness: 0.84,
    })
  }
  mats.stoneWall = physical('large_sandstone_blocks_01', 0xddcebb, 1.82, 1.1)
  mats.retaining = physical('large_sandstone_blocks_01', 0xc8baa0, 2.6, 0.6)
  mats.panel = physical('brown_planks_09', 0x715541, 1.35, 2)
  mats.timber = physical('rough_wood', 0xd5a576, 0.18, 1.7)
  mats.oak = physical('brown_planks_09', 0xdba779, 1.23, 0.14)
  mats.cliff = physical('rock_face_03', 0xe3dccc, 1.4, 1.25, 0.95)
  geo.pebble = new T.DodecahedronGeometry(1, 0)
  mats.pebble = new T.MeshLambertMaterial({ color: 0xb6a588 })
  geo.cliff = geo.crag
  geo.oak = new RoundedBoxGeometry(1, 1, 1, 1, 0.13)
  geo.bolt = new T.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(PI / 2)
  geo.line = new T.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(PI / 2)
  mats.metal = new T.MeshStandardMaterial({ color: 0x203531, roughness: 0.4, metalness: 0.5 })
  mats.bolt = mats.line = new T.MeshStandardMaterial({ color: 0xbbafa0, roughness: 0.37, metalness: 0.76 })
  mats.trim = new T.MeshStandardMaterial({ color: 0xc79853, roughness: 0.42, metalness: 0.5 })
  mats.collar = mats.trim
  mats.lamp = new T.MeshBasicMaterial({ color: 0xffe5b5 })
  geo.lantern = new T.CylinderGeometry(0.099, 0.099, 0.285, 18)
  geo.cap = new T.LatheGeometry(
    [
      [0.001, 0],
      [0.13, 0],
      [0.13, 0.02],
      [0.105, 0.03],
      [0.075, 0.053],
      [0.001, 0.053],
    ].map(([x, y]) => new T.Vector2(x, y)),
    18
  )
  geo.collar = new T.TorusGeometry(0.102, 0.006, 4, 18).rotateX(PI / 2)
  mats.cap = mats.metal
  mats.lantern = new T.MeshStandardMaterial({ color: 0xe5d7a9, emissive: 0xac702d, roughness: 0.31 })
  mats.marine = new T.MeshBasicMaterial({ color: 0x88dddd })
  mats.wire = new T.MeshStandardMaterial({ color: 0x343b36, roughness: 0.68 })
  // Clear laminated viewing panels use Fresnel reflections, with blue-green
  // edge bands where successive panes meet. At normal incidence keep contrast.
  geo.window = new T.PlaneGeometry(1, 1)
  mats.window = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `
    varying vec2 coord;
    varying vec3 point;
    void main(){
      coord=uv;
      vec4 world=modelMatrix*instanceMatrix*vec4(position,1.);
      point=world.xyz;
      gl_Position=projectionMatrix*viewMatrix*world;
    }`,
    fragmentShader: `
    varying vec2 coord;
    varying vec3 point;
    void main(){
      vec3 d=normalize(cameraPosition-point);
      float edge=1.-smoothstep(0.,.008,min(coord.x,1.-coord.x));
      float rim=pow(1.-abs(d.z),2.8);
      float streak=smoothstep(.96,1.,cos(13.*d.x-4.*d.y+.4))*smoothstep(.1,.83,abs(d.x));
      gl_FragColor=vec4(mix(vec3(.42,.68,.67),vec3(.09,.28,.27),edge),.017+.31*rim+.24*edge+.046*streak);
    }`,
  })
}
const stopNumber = (i) => String(i + 1).padStart(2, '0')

function board(parent, x, y, z, w, height, title, subtitle, number, turn = 0) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 320
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#121a1a'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.strokeStyle = '#dfbf88'
  ctx.lineWidth = 3
  ctx.strokeRect(12, 12, 1000, 296)
  ctx.fillStyle = '#dfbf88'
  ctx.font = 'bold 39px Arial'
  ctx.letterSpacing = '3px'
  ctx.fillText(number, 44, 82, 936)
  ctx.font = '72px Georgia, serif'
  ctx.letterSpacing = '0px'
  ctx.fillStyle = '#f6f3e9'
  ctx.fillText(title, 42, 187, 940)
  ctx.fillStyle = '#d7d6cd'
  ctx.font = '38px Arial'
  ctx.fillText(subtitle, 45, 261, 927)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const sign = new T.Mesh(new T.PlaneGeometry(w, height), new T.MeshBasicMaterial({ map, toneMapped: false }))
  sign.rotation.y = turn
  sign.position.set(x, y, z)
  parent.add(sign)
  return sign
}
function serviceGate(parent, add, h, i) {
  const x = h.slot === 0 ? -10 : h.slot === 1 ? 10 : h.slot === 4 ? 11 : -8
  const y = ground(h, x, -37.5),
    z = -37.5
  const large = h.slot === 3,
    H = large ? 5.6 : 3.5,
    W = large ? 9 : 6.8
  const cladding = h.variant === 'alligator' ? 'panel' : 'stoneWall'
  const finish = h.variant === 'gharial' ? 0xffcc9c : h.variant === 'mugger' ? 0xb1c2af : 0xffffff
  add(cladding, x, y + H * 0.43, z, W, H * 1.24, 4, 0, finish)
  add('panel', x, y + H * 0.47, z + 2.07, W * 0.63, H * 0.92, 0.24)
  add('metal', x, y + H * 1.07, z, W + 1, 0.27, 5.3)
  add('oak', x, y + H * 1.03, z + 2.62, W + 1, 0.19, 0.18)
  add('metal', x, y + H * 0.39, z + 2.21, W * 0.34, H * 0.78, 0.09)
  for (let j = -4; j <= 4; j++)
    add('line', x + j * W * 0.033, y + H * 0.39, z + 2.29, H * 0.75, 0.06, 0.06, 0, 0xffffff, PI / 2)
  for (const s of [-1, 1]) add('timber', x + s * W * 0.31, y + H * 0.48, z + 2.23, 0.32, H * 1.1, 0.35)
  for (const yy of [0.22, 0.56, 0.84]) add('metal', x, y + H * yy, z + 2.32, W * 0.45, 0.09, 0.07)
  board(
    parent,
    x,
    y + H * 0.91,
    z + 2.36,
    1.96,
    0.59,
    'Keeper access',
    'Staff only',
    stopNumber(i) + '     /     SERVICE'
  )
}

// Standoff rail and glazing form a continuous barrier. All posts and hardware
// sit outside the visitor collision envelope, including at gallery transitions.
export function gallery(parent, h, i, data, batch) {
  const { add, finish } = batch(parent, data)
  const { width, depth } = extent(h)
  const marine = h.ocean
  const H = marine ? 7.45 : 4.45
  const bay = marine ? 6 : 4
  const start = -width / 2,
    end = width / 2
  const center = marine ? 3.5 : 1.72
  for (let x = start; x < end; x += bay) {
    const cx = x + bay / 2
    add('deck', cx, 0.17, 3.18, bay, 0.32, 6.42, 0, marine ? 0x697478 : 0xe9d4bd)
    add('retaining', cx, -1.28, 0, bay, 3.65, 0.34)
    add('metal', cx, 0.57, 0, bay, 0.145, 0.32)
    add('metal', cx, H, 0, bay, 0.22, 0.32)
    add('oak', cx, 1.205, 0.47, bay, 0.105, 0.16, 0, marine ? 0x789198 : 0xf1d0a4)
    add('metal', cx, 1.136, 0.47, bay, 0.045, 0.119)
    add('metal', x, 0.76, 0.47, 0.084, 0.85, 0.082)
    for (const y of [0.57, 0.81, 1.035]) add('line', cx, y, 0.47, bay, 0.014, 0.014)
    if (!marine) {
      add('soil', cx, -0.15, 9.5, bay, 0.81, 6.5)
      add('retaining', cx, 0.51, 6.19, bay, 0.77, 0.4)
      add('oak', cx, 0.95, 6.18, bay, 0.137, 0.51)
    } else {
      add('concrete', cx, 3.86, 6.33, bay, 7.72, 0.33)
      add('concrete', cx, H + 0.12, 3.17, bay, 0.4, 6.72)
      add('marine', cx, 0.48, 6.14, bay, 0.044, 0.044)
      add('metal', x, H * 0.5, 6.12, 0.28, H, 0.3)
    }
    if (Math.abs(cx) % 12 < 3 || marine) {
      add('timber', x, H * 0.5, 6, 0.24, H, 0.28, 0, marine ? 0x385974 : 0xfff2df)
      add('metal', x, H - 0.12, 3.1, 0.22, 0.31, 6.51)
      add(marine ? 'marine' : 'lamp', x, H - 0.284, 3.11, 0.092, 0.021, 2.56)
      if (!marine) {
        add('metal', x, 2.75, 5.85, 0.235, 0.52, 0.135)
        add('lantern', x, 2.75, 5.704, 1)
        for (const side of [-1, 1]) {
          add('cap', x, 2.75 + side * 0.14, 5.704, 1, 1, 1, 0, 0xffffff, side < 0 ? PI : 0)
          add('metal', x + side * 0.062, 2.75, 5.622, 0.011, 0.31, 0.014)
          add('collar', x, 2.75 + 0.094 * side, 5.704, 1)
        }
        add('bolt', x, 2.97, 5.773, 0.027, 0.027, 0.019)
        add('bolt', x, 2.53, 5.773, 0.027, 0.027, 0.019)
      }
    }
  }
  // Panoramic floor-to-ceiling glass with steel I-beams, mullions and clamps.
  const seams = [-center, center]
  for (let x = center + bay; x < end - 0.25; x += bay) seams.push(-x, x)
  seams.push(start, end)
  seams.sort((a, b) => a - b)
  for (let k = 0; k < seams.length; k++) {
    const x = seams[k],
      to = seams[k + 1]
    const post = marine ? 0.21 : 0.111
    if (to !== undefined) {
      add('window', (x + to) / 2, (H + 0.54) / 2, 0.01, to - x, H - 0.54, 1)
      if (!marine && Math.abs((x + to) / 2) > 14) {
        add('stoneWall', (x + to) / 2, 2.12, -0.31, to - x, 4.56, 0.39)
        add('panel', (x + to) / 2, 2.4, -0.09, to - x - 0.07, 3.51, 0.15)
      }
    }
    add('metal', x, H * 0.5, 0.03, post, H, 0.18)
    add('iron', x, H * 0.5, 0.138, post * 1.42, H, 0.038)
    add('trim', x, H * 0.5, 0.159, 0.012, H, 0.007)
    for (const y of [1.03, 1.94, 2.86, 3.77]) {
      add('metal', x, y, 0.154, post * 1.94, 0.16, 0.081)
      for (const s of [-1, 1]) add('bolt', x + s * post * 0.63, y, 0.202, 0.035, 0.035, 0.023)
    }
  }
  // Overhead shade slats, directional signs and inset seats between windows.
  if (!marine) {
    for (let j = 0; j < 16; j++) add('oak', 0, H + 0.17, j * 0.41, 16, 0.14, 0.22)
    for (let x of [-8, 8]) {
      add('timber', x, H * 0.51, 5.94, 0.32, H, 0.34)
      add('metal', x, H, 3.15, 0.32, 0.25, 6.78)
      add('oak', x, 1.02, 5.99, 3.41, 0.12, 0.61)
      add('timber', x, 1.3, 6.18, 3.41, 0.61, 0.1)
    }
    add('oak', 0, H + 0.12, 6.08, 16.4, 0.36, 0.27)
    for (const s of [-1, 1]) {
      add('stoneWall', s * 23.8, 2, -depth / 2, 0.4, 6, depth, 0, 0xd5cebb)
      for (let k = 0; k < 11; k++) {
        add('stoneWall', s * 23.41, 2.4, -2 - k * 4, 4, 7.4, 0.48, PI / 2)
        add('metal', s * 23.35, 6.19, -2 - k * 4, 4, 0.15, 0.6, PI / 2)
      }
    }
    for (let k = 0; k < 12; k++) {
      add('stoneWall', -22 + k * 4, 2.3, -43.2, 4, 7, 0.48)
      add('metal', -22 + k * 4, 5.86, -43.2, 4, 0.14, 0.7)
    }
    serviceGate(parent, add, h, i)
  }
  // Keeper dispenser is fixed to the habitat side of the glass.
  const feedHeight = marine ? 6.5 : 3.75
  add('metal', 0, (H + feedHeight) / 2, -0.42, 0.59, H - feedHeight + 0.12, 0.88)
  add('trim', 0, feedHeight + 0.04, -0.48, 0.64, 0.073, 1.01)
  add('iron', 0, feedHeight, -0.74, 0.59, 0.15, 0.56)
  const number = stopNumber(i) + '     /     ' + h.place.toUpperCase()
  for (const x of [-8.4, 8.4]) {
    add('metal', x, 1.66, 0.31, 2.04, 0.68, 0.095)
    add('metal', x, 1, 0.27, 0.13, 1.4, 0.11)
  }
  // The two plaques share one canvas and GPU texture.
  const plaque = board(parent, -8.4, 1.66, 0.365, 2, 0.63, h.name, h.latin, number)
  const opposite = plaque.clone()
  opposite.position.x = 8.4
  parent.add(opposite)
  for (let s of [-1, 1]) {
    const n = habitats[i + s]
    if (!n) continue
    const x = s * (end - 6)
    add('metal', x, 3.08, 3.15, 2.05, 0.66, 0.083, PI / 2)
    for (let f of [-1, 1]) {
      add('line', x, (3.38 + H) / 2, 3.15 + f * 0.8, H - 3.38, 0.048, 0.048, 0, 0xffffff, PI / 2)
    }
    add('metal', x, H, 3.15, 0.25, 0.17, 6.46)
    board(
      parent,
      x - s * 0.046,
      3.08,
      3.15,
      2,
      0.625,
      n.name,
      n.place,
      '↑     ' + stopNumber(i + s) + '     /     ' + sectionName(n).toUpperCase(),
      (-s * PI) / 2
    )
    board(parent, x + s * 0.046, 3.08, 3.15, 2, 0.625, h.name, h.place, '↑     ' + number, (s * PI) / 2)
  }
  // A one-stop collection needs both end walls.
  for (const side of [-1, 1]) {
    if (habitats[i + side]) continue
    const x = side * end
    add('stoneWall', x, 2.27, 3.18, 6.46, 5.6, 0.52, PI / 2)
    add('panel', x - side * 0.28, 2.47, 3.2, 4.6, 4, 0.13, PI / 2)
    board(
      parent,
      x - side * 0.36,
      2,
      3.1,
      3,
      0.94,
      zooTitle,
      side > 0
        ? 'Return along the boardwalk'
        : habitats.length === 1
          ? h.name
          : 'Explore ' + habitats.length + ' habitats along this trail',
      'WILDLIFE GALLERY',
      (-side * PI) / 2
    )
  }
  finish()
}
