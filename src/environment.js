import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { habitats, ground, smooth } from './simulation.js'
import { estuary, ocean } from './water.js'

const { sin, cos, PI } = Math
const cube = new T.BoxGeometry()
const base = import.meta.env.BASE_URL + 'env/'
const loader = new T.TextureLoader()
function mesh(parent, g, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(g, mat)
  m.position.set(x, y, z)
  m.receiveShadow = true
  parent.add(m)
  return m
}
function block(parent, mat, x, y, z, w, h, d) {
  const m = mesh(parent, cube, mat, x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  return m
}
function rng(seed) {
  return (a = 0, b = 1) => a + (b - a) * ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
}

async function assets() {
  const textures = {},
    geo = {},
    mats = {}
  const files = [
    'rainforest_trail',
    'mpumalanga_veld',
    'fern_02_alpha',
    'grass_medium_01_alpha',
    'island_tree_02_alpha',
    'dead_tree_trunk_diff_1k',
    'rock_moss_set_01_diff_1k',
    'rock_moss_set_01_nor_gl_1k',
    'island_tree_02_diff_1k',
    'island_tree_02_branches_diff_1k',
    'island_tree_02_leaves_diff_1k',
    'fern_02_diff_1k',
    'grass_medium_01_diff_1k',
  ]
  const floors = [
    'coast_sand_02',
    'forest_ground_04',
    'dry_ground_01',
    'grass_ground',
    'brown_mud_rocks_01',
    'brown_planks_07',
  ]
  for (const id of floors) files.push(id + '_Diffuse', id + '_nor_gl')
  await Promise.all([
    new GLTFLoader().loadAsync(base + 'habitat.gltf').then(({ scene }) => {
      for (const m of scene.children) geo[m.name] = m.geometry
    }),
    ...files.map(async (name) => {
      const t = await loader.loadAsync(base + name + '.webp')
      textures[name] = t
      if (!/nor_gl|_alpha/.test(name)) t.colorSpace = T.SRGBColorSpace
      if (name === 'rainforest_trail' || name === 'mpumalanga_veld') {
        t.mapping = T.EquirectangularReflectionMapping
        return
      }
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 4
      t.flipY = false
    }),
  ])
  function scanned(name, id, color = 0xffffff, alpha = '', normal = false) {
    const opts = { color, map: textures[id + '_diff_1k'], roughness: 0.9 }
    if (alpha)
      Object.assign(opts, { alphaMap: textures[alpha + '_alpha'], alphaTest: 0.4, side: T.DoubleSide })
    if (normal) opts.normalMap = textures[id + '_nor_gl_1k']
    mats[name] = new T.MeshStandardMaterial(opts)
  }
  scanned('tree', 'island_tree_02')
  scanned('branches', 'island_tree_02_branches')
  scanned('leaves', 'island_tree_02_leaves', 0xc2d395, 'island_tree_02')
  scanned('log', 'dead_tree_trunk')
  scanned('fern', 'fern_02', 0xb9db8e, 'fern_02')
  scanned('grass', 'grass_medium_01', 0xd4dba6, 'grass_medium_01')
  scanned('stone', 'rock_moss_set_01', 0xffffff, '', true)
  mats.boulder = mats.crag = mats.stone
  mats.young = mats.fern
  mats.tuft = mats.grass
  mats.wood = new T.MeshStandardMaterial({
    map: textures.brown_planks_07_Diffuse,
    normalMap: textures.brown_planks_07_nor_gl,
    color: 0xb49777,
  })
  mats.deck = mats.wood.clone()
  mats.deck.map = mats.wood.map.clone()
  mats.deck.normalMap = mats.wood.normalMap.clone()
  mats.deck.map.repeat.set(2, 3)
  mats.deck.normalMap.repeat.set(2, 3)
  mats.iron = new T.MeshStandardMaterial({ color: 0x35403a, roughness: 0.58, metalness: 0.5 })
  mats.soil = new T.MeshStandardMaterial({ color: 0x68593f, map: textures.forest_ground_04_Diffuse })
  mats.soil.map = mats.soil.map.clone()
  mats.soil.map.repeat.set(7.5, 2)
  mats.concrete = new T.MeshStandardMaterial({ color: 0x243036, roughness: 0.78 })
  mats.glass = new T.MeshPhysicalMaterial({
    color: 0x87bcca,
    transparent: true,
    opacity: 0.048,
    roughness: 0.24,
    depthWrite: false,
  })
  return { textures, geo, mats, floors }
}

// One draw per type and enclosure, including thousands of leaves and grass blades.
function batch(parent, { geo, mats }) {
  const lists = {},
    o = new T.Object3D()
  function add(name, x, y, z, w, h = w, d = w, spin = 0, color = 0xffffff, slope = 0) {
    o.position.set(x, y, z)
    o.rotation.set(0, spin, slope, 'YXZ')
    o.scale.set(w, h, d)
    o.updateMatrix()
    ;(lists[name] ??= []).push([o.matrix.clone(), new T.Color(color)])
  }
  function finish() {
    for (const [name, items] of Object.entries(lists)) {
      const m = new T.InstancedMesh(geo[name] || cube, mats[name], items.length)
      items.forEach(([matrix, c], i) => {
        m.setMatrixAt(i, matrix)
        m.setColorAt(i, c)
      })
      m.receiveShadow = true
      m.castShadow = name !== 'tuft' && name !== 'grass'
      parent.add(m)
    }
  }
  return { add, finish }
}
// Short-range occlusion under each torso complements the directional shadow.
function groundShade(material, i, parent) {
  const pose = new T.Vector4(0, 0, 1, 0)
  const half = [
    [2.16, 0.67],
    [1.14, 0.53],
    [1.2, 0.55],
    [2.07, 1.23],
    [1.82, 0.95],
    [4, 1.3],
  ][i]
  parent.userData.pose = pose
  material.onBeforeCompile = (shader) => {
    shader.uniforms.pose = { value: pose }
    shader.uniforms.radius = { value: new T.Vector2(...half) }
    shader.vertexShader =
      'varying vec2 groundPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundPoint=position.xz;'
      )
    shader.fragmentShader =
      'varying vec2 groundPoint; uniform vec4 pose; uniform vec2 radius;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 delta=groundPoint-pose.xy;
      vec2 d=vec2(dot(delta,pose.zw),dot(delta,vec2(-pose.w,pose.z)))/radius;
      float ao=exp(-dot(d,d)*1.25);
      float edge=length((groundPoint+vec2(0.,7.))*vec2(.087,.08));
      outgoingLight*=1.-ao*.72;
      outgoingLight*=1.-smoothstep(.38,1.2,edge)*.39;
      #include <opaque_fragment>
    `
      )
  }
}
function landscape(parent, h, i, assets) {
  const { textures, floors } = assets
  const n = h.ocean ? 52 : 24
  const g = new T.PlaneGeometry(n, h.ocean ? 50 : 22, 112, 96).rotateX(-PI / 2)
  g.translate(0, 0, h.ocean ? -25 : -11)
  const p = g.attributes.position,
    uv = g.attributes.uv,
    col = []
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      z = p.getZ(j),
      y = ground(h, x, z)
    p.setY(j, y)
    uv.setXY(j, x / 3.7, z / 3.7)
    const edge = Math.max(smooth((Math.abs(x) - 6.4) / 4.3), smooth((-z - 12.5) / 6))
    const c = new T.Color([0xfce7c5, 0xd6d9b0, 0xffce8c, 0xf0d7ad, 0xcfc9a0, 0x5fc8cc][i])
    c.lerp(new T.Color(h.ocean ? 0x196483 : 0x737547), edge * 0.78)
    c.multiplyScalar(0.95 + 0.07 * sin(x * 1.4 + z * 2.8) * cos(z * 1.87))
    if (h.wet) c.lerp(new T.Color(0x397971), smooth((0.14 - y) * 2.6))
    col.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  const id = floors[[0, 1, 2, 3, 4, 0][i]]
  const mat = new T.MeshStandardMaterial({
    map: textures[id + '_Diffuse'],
    normalMap: textures[id + '_nor_gl'],
    normalScale: new T.Vector2(0.63, 0.63),
    vertexColors: true,
    roughness: 0.91,
  })
  groundShade(mat, i, parent)
  mesh(parent, g, mat)
}

function plants(parent, h, i, assets) {
  const rnd = rng(6297 + i * 172)
  const { add, finish } = batch(parent, assets)
  const dry = i === 2 || i === 3
  const tint = dry ? 0xffcf7a : 0xcdffbc
  const tree = (x, z, scale, stretch = 1) => {
    const rot = rnd(-PI, PI),
      y = z > 0 ? -0.3 : ground(h, x, z) - 0.23
    for (const name of ['tree', 'branches', 'leaves'])
      add(name, x, y, z, scale, stretch * scale, scale, rot, name === 'leaves' ? tint : 0xffffff)
  }
  // Irregular rock faces, fallen timber, vegetation and overhanging canopy.
  for (let k = 0; k < 72; k++) {
    const x = k < 40 ? rnd(-11.2, 11.2) : rnd(10, 11.6) * (k % 2 ? -1 : 1)
    const z = k < 40 ? rnd(-19, -15.8) : rnd(-15.8, -3.25)
    const r = rnd(0.42, 1.66)
    add(
      k % 2 ? 'boulder' : 'crag',
      x,
      ground(h, x, z) - 0.38,
      z,
      r,
      r * rnd(0.5, i === 2 ? 1.56 : i === 3 ? 0.89 : 1.25),
      r,
      rnd(0, 6.28),
      dry ? 0xffcc9a : 0xd5dabd
    )
  }
  for (let k = 0; k < 43; k++) {
    const x = rnd(-11, 11),
      z = rnd(-18.5, -0.2)
    const edge = Math.abs(x) > 8.8 || z < -15 || z > -1.5
    if (z < -1.32 && (edge || (h.wet && x > 3 && z < -5.7))) {
      const s = rnd(0.26, 1.17)
      add('stone', x, ground(h, x, z) - s * 0.1, z, s, s * rnd(0.5, 1.6), s, rnd(0, 6))
    }
  }
  for (const [x, z, rot, r] of [
    [-5.9, -11.5, 2.84, 1.66],
    [7.7, -14, 1.14, 1.48],
    [-7.6, -1.74, 0.33, 1.28],
  ]) {
    add('log', x, Math.max(-0.15, ground(h, x, z)), z, r, r * 1.4, r, rot, 0xffefd9, 0.07)
  }
  for (let k = 0; k < (dry ? 3 : 9); k++) tree(rnd(-10, 10), rnd(-19, -16), rnd(1.7, 3.3), dry ? 0.86 : 1.19)
  tree(-9.75, -6.3, 3.2, dry ? 0.96 : 1.24)
  tree(10.45, -7.7, 2.72, 1.21)
  tree(-6.7, 7.1, 3.4)
  tree(7.1, 7.5, 2.3)
  for (let k = 0; k < 410; k++) {
    const x = rnd(-11.95, 11.95),
      z = rnd(-19.7, -0.16)
    const y = ground(h, x, z)
    if (y < -0.32 || (Math.abs(x) < 8.6 && z > -15.3 && z < -1.85)) continue
    if (z > -0.95 || (z > -1.8 && Math.abs(x) < 4.4)) continue
    const r = rnd(0.84, 2.95)
    add(
      dry ? 'grass' : k % 3 ? 'young' : 'fern',
      x,
      y - 0.035,
      z,
      r,
      r * rnd(0.9, 1.51),
      r,
      rnd(0, 6.28),
      tint
    )
  }
  for (let k = 0; k < 800; k++) {
    const x = rnd(-11.7, 11.7),
      z = rnd(-18.6, -1),
      y = ground(h, x, z)
    if (y < -0.06) continue
    const outside = Math.abs(x) > 6.5 || z < -8.5
    const r = outside ? rnd(0.86, 2.85) : rnd(0.41, 1.27)
    if (!outside && !dry && rnd() < 0.66) continue
    add(outside ? 'grass' : 'tuft', x, y - 0.024, z, r, r * 1.14, r, rnd(0, 6.28), tint)
  }
  // The other side of the boardwalk is planted all along the route.
  for (let k = 0; k < 70; k++) {
    const x = rnd(-12, 12),
      z = k % 4 ? rnd(5.58, 8.5) : rnd(7.45, 9.35),
      r = k % 4 ? rnd(1.3, 2.7) : rnd(0.77, 1.58)
    add(k % 4 ? 'fern' : 'boulder', x, k % 4 ? 0.01 : -0.52, z, r, r, r, rnd(0, 6.28), tint)
  }
  for (let k = 0; k < 29; k++) {
    const x = rnd(-11.5, 11.5),
      z = rnd(-18, -14.8)
    add('fern', x, ground(h, x, z), z, 3, 4, 3, rnd(-PI, PI), tint)
  }
  // Low vegetation breaks up the far bank. A few clusters frame the window.
  for (let j = 0; j < 104; j++) {
    let x = rnd(-9.8, 9.8),
      z = rnd(-16.8, -12.5)
    if (j < 32) {
      x = (j % 2 ? -1 : 1) * rnd(4.1, 8.5)
      z = rnd(-7.5, -3.4)
    }
    const scale = rnd(0.8, 2.57),
      y = ground(h, x, z)
    if (y < -0.4 && z > -10) continue
    if (h.wet && z < -11 && y < 0 && j % 3 === 0)
      add('stone', x, -0.13, z, scale, 0.91, scale, rnd(0, 6), 0x9baf83)
    if (dry) {
      for (let k = 0; k < 7; k++)
        add(
          'grass',
          x + rnd(-0.3, 0.3),
          y - 0.05,
          z + rnd(-0.13, 0.13),
          scale,
          scale * rnd(0.7, 1.38),
          scale,
          rnd(0, 6),
          tint
        )
    } else
      add(
        j % 2 ? 'fern' : 'young',
        x,
        Math.max(-0.22, y) - 0.05,
        z,
        scale,
        scale * 1.3,
        scale,
        rnd(0, 6),
        tint
      )
  }
  if (i === 1) {
    assets.geo.bamboo = new T.CylinderGeometry(0.055, 0.092, 8, 8)
    assets.mats.bamboo = new T.MeshStandardMaterial({
      map: assets.textures.island_tree_02_diff_1k,
      color: 0xb3c870,
    })
    for (let k = 0; k < 120; k++) {
      const x = [9.6, -9.6, 4, -3][k % 4] + rnd(-1.55, 1.55),
        z = Math.abs(x) < 8 ? rnd(-20, -16) : rnd(-19, -5)
      add('bamboo', x, ground(h, x, z) + 3.3, z, 1, rnd(1, 1.55), 1, rnd(0, 6), 0xffffff, rnd(-0.24, 0.24))
    }
  }
  finish()
}

function sign(parent, h, i, x, z, reverse = false) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 320
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#183d35'
  ctx.fillRect(0, 0, 1024, 320)
  ctx.strokeStyle = '#d7bc7b'
  ctx.lineWidth = 4
  ctx.strokeRect(13, 13, 998, 294)
  ctx.fillStyle = '#ffdb85'
  ctx.font = '600 42px sans-serif'
  ctx.fillText('0' + (i + 1) + '    /    ' + h.place.toUpperCase(), 55, 94)
  ctx.fillStyle = '#fffaed'
  ctx.font = '77px Georgia, serif'
  ctx.fillText(h.name, 55, 199)
  ctx.font = 'italic 40px Georgia,serif'
  ctx.fillText(h.latin, 55, 267)
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  const m = mesh(parent, new T.PlaneGeometry(1.55, 0.485), new T.MeshBasicMaterial({ map: tex }), x, 1.66, z)
  m.rotation.y = reverse ? PI : 0
}

function walkway(parent, h, i, assets) {
  const { add, finish } = batch(parent, assets)
  if (i !== 5) add('concrete', 0, -1.24, -0.09, 24, 2.94, 0.13)
  const start = i === 5 ? -24 : -12,
    end = i === 5 ? 21 : 12
  for (let x = start; x < end; x += 3) {
    add('deck', x + 1.5, 0.154, 2.35, 3, 0.28, 4.7)
    add('wood', x + 1.5, 1.32, 4.59, 3, 0.105, 0.16)
    add('wood', x, 0.68, 4.59, 0.15, 1.34, 0.15)
    for (const y of [0.61, 0.88, 1.14]) add('iron', x + 1.5, y, 4.59, 3, 0.018, 0.018)
    if (!h.ocean) {
      add('iron', x + 1.5, 0.39, 0, 3, 0.19, 0.18)
      add('glass', x + 1.5, 0.94, 0, 3, 1.1, 0.035)
      if (Math.abs(x) >= 6) add('iron', x, 0.91, 0, 0.085, 1.16, 0.09)
      if (x >= 6 || x < -6) add('wood', x + 1.5, 1.43, 0, 3, 0.083, 0.121)
    }
  }
  if (!h.ocean) {
    add('wood', -6.6, 0.92, 0, 0.12, 1.64, 0.12)
    sign(parent, h, i, -6.6, 0.1)
    add('wood', 5.7, 0.95, 4.58, 0.13, 1.69, 0.13)
    sign(parent, h, i, 5.7, 4.48, true)
    add('soil', 0, -0.38, 9, 24, 0.72, 9)
    if (i === 0) add('wood', -11.9, 1, 2.3, 0.2, 1.5, 4.65)
  } else {
    add('concrete', 0, 4.65, 4.89, 48, 9.4, 0.4)
    add('concrete', 0, 8.6, 2, 48, 0.6, 6)

    add('concrete', -22, 4, -0.15, 4, 9, 0.4)
    add('concrete', 21, 4, 1, 0.3, 9, 8)
    add('concrete', 0, -4.5, 0, 48, 9.45, 0.22)
    add('glass', 0, 4, 0, 44, 8, 0.08)
    for (const x of [-19, -10, 10, 19]) add('iron', x, 4.2, 0.08, 0.18, 8.4, 0.23)
    sign(parent, h, i, -21, 0.11)
    sign(parent, h, i, 0, 4.5, true)
  }
  finish()
}

export async function buildWorld(scene) {
  const data = await assets()
  const { textures } = data
  const sun = new T.DirectionalLight(0xffebc7, 2.75)
  const sky = new T.HemisphereLight(0xe3f7ff, 0xcdb792, 1.48)
  scene.add(sun, sky, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { near: 0.1, far: 61, left: -13, right: 13, top: 13, bottom: -13 })
  sun.shadow.normalBias = 0.019
  sun.shadow.bias = -0.00015
  const water = estuary()
  scene.add(water)
  const air = new T.FogExp2(0xadc0ae, 0.021),
    mist = new T.FogExp2(0x015b77, 0.071)
  let oceanTick
  const exhibits = habitats.map((h, i) => {
    const parent = new T.Group()
    parent.position.x = h.x
    scene.add(parent)
    landscape(parent, h, i, data)
    if (!h.ocean) plants(parent, h, i, data)
    else {
      const { add, finish } = batch(parent, data)
      const tank = new T.Group()
      parent.add(tank)
      parent.userData.tank = tank
      oceanTick = ocean(tank, add, finish)
    }
    const deck = new T.Group()
    deck.position.x = h.x
    scene.add(deck)
    walkway(deck, h, i, data)
    if (h.ocean) {
      const side = block(parent.userData.tank, data.mats.concrete, -23.83, 0.5, -23, 0.4, 20, 46)
      side.castShadow = false
    } else if (h.wet) {
      const pond = mesh(
        parent,
        new T.PlaneGeometry(24, 20),
        new T.MeshStandardMaterial({ color: 0x32796f, roughness: 0.18 }),
        0,
        0,
        -10
      )
      pond.rotation.x = -PI / 2
      parent.userData.pond = pond
    }
    return parent
  })
  let last = -1
  function update(i, x, a, time) {
    let h = habitats[i]
    if (last !== i) {
      const skyMap = i === 2 || i === 3 ? textures.mpumalanga_veld : textures.rainforest_trail
      scene.background = h.ocean ? new T.Color(0x015b77) : skyMap
      scene.environment = skyMap
      scene.environmentIntensity = h.ocean ? 0.25 : 0.32
      scene.backgroundIntensity = 0.93
      scene.backgroundBlurriness = 0.017
      scene.backgroundRotation.y = i === 1 ? 2.7 : 0.62
      scene.fog = h.ocean ? mist : air
      sun.color.set(h.ocean ? 0x9bedff : 0xffe6bd)
      sun.intensity = h.ocean ? 2.42 : 3.46
      sky.color.set(h.ocean ? 0x90faff : 0xe2f6ff)
      sky.groundColor.set(h.ocean ? 0x23759f : 0xddcaa2)
      sun.target.position.set(h.x, 0, -7)
      sun.position.set(h.x + 9, 12, -1)
      water.visible = !!h.wet
      last = i
    }
    for (let j = 0; j < exhibits.length; j++) {
      exhibits[j].visible = Math.abs(habitats[j].x - x) < (j === 5 ? 35 : 42)
      if (exhibits[j].userData.pond) exhibits[j].userData.pond.visible = i !== j
    }
    exhibits[5].userData.tank.visible = !!h.ocean || x > 106
    exhibits[i].userData.pose.set(a.x, a.z, cos(a.yaw), sin(a.yaw))
    if (water.visible) water.tick(a, time)
    if (exhibits[5].userData.tank.visible) oceanTick(time)
  }
  return { exhibits, update }
}
