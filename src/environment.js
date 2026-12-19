import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { habitats, ground, smooth, extent } from './simulation.js'
import { ocean } from './ocean.js'
import { gallery, materials } from './gallery.js'
import { plants, grow, wind } from './habitat.js'
import { estuary } from './water.js'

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
    'rough_wood',
    'brown_planks_09',
    'rock_face_03',
    'large_sandstone_blocks_01',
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
      m.castShadow = !['tuft', 'grass', 'blades', 'window', 'line', 'bolt', 'lamp', 'marine'].includes(name)
      parent.add(m)
    }
  }
  return { add, finish }
}
// Short-range occlusion under each torso complements the directional shadow.
function groundShade(material, i, parent, textures) {
  const pose = new T.Vector4(0, 0, 1, 0)
  const pads = Array.from({ length: 4 }, () => new T.Vector4(0, 0, 0, [0.19, 0.15, 0.16, 0.35, 0.24][i]))
  const half = [
    [2.16, 0.67],
    [1.14, 0.53],
    [1.2, 0.55],
    [2.07, 1.23],
    [1.82, 0.95],
    [4, 1.3],
  ][i]
  parent.userData.pose = pose
  parent.userData.pads = pads
  material.onBeforeCompile = (shader) => {
    shader.uniforms.auxGround = {
      value:
        textures[
          i === 1 || i === 0
            ? 'grass_ground_Diffuse'
            : i === 4
              ? 'coast_sand_02_Diffuse'
              : i === 3
                ? 'dry_ground_01_Diffuse'
                : 'brown_mud_rocks_01_Diffuse'
        ],
    }
    shader.uniforms.pose = { value: pose }
    shader.uniforms.pads = { value: pads }
    shader.uniforms.radius = { value: new T.Vector2(...half) }
    shader.vertexShader =
      'varying vec2 groundPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundPoint=position.xz;'
      )
    shader.fragmentShader =
      'uniform sampler2D auxGround;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec2 p=groundPoint;
      float stripe=.48*sin(.73*p.x+sin(.32*p.y))+.27*sin(p.y*.85+p.x*.39)+.29*cos(1.9*p.y-.86*p.x)+.1*sin(4.*p.x+p.y*4.7);
      float mask=smoothstep(-.39,.93,stripe+.028*length(p));
      vec3 aux=texture2D(auxGround,mat2(.86,.5,-.5,.86)*p*.23+stripe*.018).rgb;
      diffuseColor.rgb=mix(diffuseColor.rgb,aux*.84,mask*.72);
      vec3 breakup=texture2D(auxGround,p*.041+sin(p.yx*.91)*.007).rgb;
      float cover=smoothstep(.12,.41,dot(breakup,vec3(.39,.5,.11))+.12*stripe);
      diffuseColor.rgb*=mix(vec3(.68,.76,.62),vec3(1.12,1.03,.96),cover);
    `
      )
    shader.fragmentShader =
      'varying vec2 groundPoint; uniform vec4 pose, pads[4]; uniform vec2 radius;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec2 delta=groundPoint-pose.xy;
      vec2 d=vec2(dot(delta,pose.zw),dot(delta,vec2(-pose.w,pose.z)))/radius;
      float ao=exp(-dot(d,d)*1.25);
      float edge=length((groundPoint+vec2(0.,7.))*vec2(.043,.034));
      outgoingLight*=1.-ao*.69;
      for(int i=0;i<4;i++){
        vec2 off=(groundPoint-pads[i].xy)/pads[i].w;
        outgoingLight*=1.-.82*pads[i].z*exp(-dot(off,off)*1.27);
      }
      outgoingLight*=1.-smoothstep(.38,1.2,edge)*.28;
      #include <opaque_fragment>
    `
      )
  }
}
function landscape(parent, h, i, assets) {
  const { textures, floors } = assets
  const { width, depth } = extent(h)
  const g = new T.PlaneGeometry(width, depth, 164, 152).rotateX(-PI / 2)
  g.translate(0, 0, -depth / 2)
  const p = g.attributes.position,
    uv = g.attributes.uv,
    col = []
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      z = p.getZ(j),
      y = ground(h, x, z)
    p.setY(j, y)
    uv.setXY(j, x / 3.7, z / 3.7)
    const edge = Math.max(smooth((Math.abs(x) - 14.4) / 7.3), smooth((-z - 24.5) / 13))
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
  if (!h.ocean) groundShade(mat, i, parent, textures)
  mesh(parent, g, mat)
}

export async function buildWorld(scene) {
  const data = await assets()
  materials(data)
  grow(data, rng(169))
  const { textures } = data
  const sun = new T.DirectionalLight(0xffebc7, 2.75)
  const sky = new T.HemisphereLight(0xe3f7ff, 0xcdb792, 1.48)
  scene.add(sun, sky, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { near: 0.1, far: 88, left: -19, right: 19, top: 19, bottom: -19 })
  sun.shadow.normalBias = 0.019
  sun.shadow.bias = -0.00015
  const water = estuary()
  scene.add(water)
  const air = new T.FogExp2(0xb2c4b6, 0.0138),
    mist = new T.FogExp2(0x015b77, 0.071)
  let oceanTick
  const decks = []
  const exhibits = habitats.map((h, i) => {
    const parent = new T.Group()
    parent.position.x = h.x
    scene.add(parent)
    landscape(parent, h, i, data)
    if (!h.ocean) plants(parent, h, i, data, batch, rng)
    else {
      const tank = new T.Group()
      parent.add(tank)
      parent.userData.tank = tank
      const { add, finish } = batch(tank, data)
      oceanTick = ocean(tank, add, finish)
    }
    const deck = new T.Group()
    deck.position.x = h.x
    scene.add(deck)
    gallery(deck, h, i, data, batch)
    decks.push(deck)
    if (h.wet) {
      const pond = mesh(
        parent,
        new T.PlaneGeometry(48, 44),
        new T.MeshStandardMaterial({ color: 0x32796f, roughness: 0.18 }),
        0,
        0,
        -22
      )
      pond.rotation.x = -PI / 2
      parent.userData.pond = pond
    }
    return parent
  })
  let last = -1
  function update(i, x, a, time, inside, animals, rigs) {
    let h = habitats[i]
    if (last !== i) {
      const skyMap = i === 2 || i === 3 ? textures.mpumalanga_veld : textures.rainforest_trail
      scene.background = h.ocean ? new T.Color(0x015b77) : skyMap
      scene.environment = skyMap
      scene.environmentIntensity = h.ocean ? 0.25 : 0.32
      scene.backgroundIntensity = i === 2 || i === 3 ? 0.69 : 0.84
      scene.backgroundBlurriness = 0.017
      scene.backgroundRotation.y = i === 1 ? 2.7 : 0.62
      scene.fog = h.ocean ? mist : air
      sun.color.set(h.ocean ? 0x9bedff : 0xffe6bd)
      sun.intensity = h.ocean ? 2.42 : 3.46
      sky.color.set(h.ocean ? 0x90faff : 0xe2f6ff)
      sky.groundColor.set(h.ocean ? 0x23759f : 0xddcaa2)

      water.visible = !!h.wet
      last = i
    }
    wind(time)
    const cx = inside ? h.x + a.x : x,
      cz = inside ? Math.min(-9, a.z) : -8
    sun.target.position.set(cx, 0, cz)
    sun.position.set(cx + 17, 25, cz + (h.ocean ? 12 : 4))
    for (let j = 0; j < exhibits.length; j++) {
      const p = exhibits[j],
        dx = Math.abs(habitats[j].x - x)
      p.visible = inside || h.ocean ? j === i : dx < (j === 5 ? 49 : 42)
      decks[j].visible = h.ocean && inside ? j === i : dx < 106
      if (p.userData.pond) p.userData.pond.visible = i !== j
      const b = animals[j]
      if (p.userData.pose) {
        p.userData.pose.set(b.x, b.z, cos(b.yaw), sin(b.yaw))
        rigs[j]?.contacts.forEach(({ x, z, load }, k) => {
          const pad = p.userData.pads[k]
          pad.set(x, z, load, pad.w)
        })
      }
    }
    exhibits[5].userData.tank.visible = h.ocean || x > 212
    if (water.visible) water.tick(a, time)
    if (exhibits[5].userData.tank.visible) oceanTick(time, a)
  }
  return { exhibits, update }
}
