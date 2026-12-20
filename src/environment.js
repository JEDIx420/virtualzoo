import * as T from 'three'
import { compact, lite, textureRoot, loadAsset, inBatches } from './resources.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { habitats, ground, smooth, extent } from './simulation.js'
import { ocean } from './ocean.js'
import { gallery, materials } from './gallery.js'
import { plants, grow, wind } from './habitat.js'
import { butterflyLandscape } from './butterflies.js'
import { aviaryLandscape } from './aviary.js'
import { climate } from './climate.js'
import { daylight, reserve, specialGarden } from './reserve.js'
import { terrainPair } from './surface.js'
import { createTracks } from './tracks.js'
import { spring } from './spring.js'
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
    'island_tree_02_diff_1k',
    'fern_02_alpha',
    'grass_medium_01_alpha',
    'dead_tree_trunk_diff_1k',
    'rock_moss_set_01_diff_1k',
    'rock_moss_set_01_nor_gl_1k',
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
    loadAsset(new GLTFLoader(), base + 'habitat.gltf').then(({ scene }) => {
      for (const m of scene.children) geo[m.name] = m.geometry
    }),
    inBatches(files, compact ? 4 : 10, async (name) => {
      const t = await loadAsset(loader, textureRoot + 'env/' + name + '.webp')
      textures[name] = t
      if (!/nor_gl|_alpha/.test(name)) t.colorSpace = T.SRGBColorSpace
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
  return { textures, geo, mats, floors, terrain: {} }
}

// A sphere around a long planted strip also encloses the camera on the
// opposite side of the glass. Tight boxes skip its triangles in both the
// primary view and the independent water reflection and shadow cameras.
const projection = new T.Matrix4(),
  planes = new T.Frustum(),
  box = new T.Box3()
function cullPatch(mesh) {
  mesh.computeBoundingBox()
  mesh.boundingBox.expandByScalar(0.27)
  const n = mesh.count
  function clip(camera) {
    planes.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    )
    box.copy(mesh.boundingBox).applyMatrix4(mesh.matrixWorld)
    mesh.count = planes.intersectsBox(box) ? n : 0
  }
  mesh.onBeforeRender = (_renderer, _scene, camera) => clip(camera)
  mesh.onBeforeShadow = (_renderer, _mesh, _camera, shadow) => clip(shadow)
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    mesh.count = n
  }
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
      if (items.length * (m.geometry.index?.count || 0) > 3600) cullPatch(m)
      m.castShadow = ![
        'tuft',
        'grass',
        'blades',
        'window',
        'aquariumGlass',
        'line',
        'bolt',
        'lamp',
        'marine',
        'cladding',
        'pebble',
        'lily',
        'lotus',
        'bamboo',
        'young',
        'scrub',
        'scrubBark',
      ].includes(name)
      parent.add(m)
    }
  }
  return { add, finish }
}
// Short-range occlusion under each torso complements the directional shadow.
function groundShade(material, i, parent, textures, h) {
  const pose = new T.Vector4(0, 0, 1, 0)
  const members = Array.from({ length: 4 }, () => new T.Vector4(100, 100, 1, 0))
  const pads = Array.from(
    { length: 20 },
    () => new T.Vector4(0, 0, 0, h.grazer ? 0.106 + h.reach * 0.05 : [0.19, 0.15, 0.16, 0.35, 0.24][i])
  )
  const half = h.grazer
    ? [h.reach * 0.77, h.id === 'panda' ? 0.41 : 0.36 + h.reach * 0.11]
    : [
        [2.16, 0.67],
        [1.14, 0.53],
        [1.2, 0.55],
        [2.07, 1.23],
        [1.82, 0.95],
        [4, 1.3],
      ][i]
  parent.userData.pose = pose
  parent.userData.pads = pads
  parent.userData.members = members
  const ledge = !h.bear && (i === 1 || i === 2)
  material.customProgramCacheKey = () => (ledge ? 'rock-shelf' : 'terrain')
  material.onBeforeCompile = (shader) => {
    shader.uniforms.auxGround = { value: textures[terrainPair(h)[1] + '_Diffuse'] }
    shader.uniforms.pose = { value: pose }
    shader.uniforms.pads = { value: pads }
    shader.uniforms.members = { value: members }
    shader.uniforms.radius = { value: new T.Vector2(...half) }
    shader.vertexShader =
      'varying vec2 groundPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ngroundPoint=position.xz;'
      )
    if (ledge) {
      shader.uniforms.rock = { value: textures.rock_face_03_Diffuse }
      shader.fragmentShader =
        'uniform sampler2D rock;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        float ledge = length((groundPoint + vec2(2.75,6.2))/vec2(3.55,2.5));
        float worn = 1. - smoothstep(.7,1.04,ledge + .15*stripe);
        vec3 slab = texture2D(rock, groundPoint*.22 + .021*stripe).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb,slab*vec3(1.18,1.04,.89),worn);`
        )
    }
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
      'varying vec2 groundPoint; uniform vec4 pose, pads[20], members[4]; uniform vec2 radius;\n' +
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
      for(int i=0;i<4;i++){
        vec2 offset=groundPoint-members[i].xy;
        vec2 heading=members[i].zw;
        vec2 local=vec2(dot(offset,heading),dot(offset,vec2(-heading.y,heading.x)))/radius;
        float q=dot(local,local);
        if(q<9.){
          outgoingLight*=1.-.71*exp(-1.17*q);
          for(int j=0;j<4;j++){
            vec4 sole=pads[4+i*4+j];
            vec2 off=(groundPoint-sole.xy)/sole.w;
            outgoingLight*=1.-.86*sole.z*exp(-dot(off,off)*1.18);
          }
        }
      }
      outgoingLight*=1.-smoothstep(.38,1.2,edge)*.28;
      #include <opaque_fragment>
    `
      )
  }
}
function terrainGeometry(h, i) {
  const { width, depth } = extent(h)
  const g = new T.PlaneGeometry(width, depth, 145, 129).rotateX(-PI / 2)
  g.translate(0, 0, -depth / 2)
  const p = g.attributes.position,
    uv = g.attributes.uv,
    col = new Float32Array(p.count * 3)
  const groundColor = new T.Color([0xfce7c5, 0xd6d9b0, 0xffce8c, 0xf0d7ad, 0xcfc9a0, 0x5fc8cc, 0xd6dfbe][i])
  const border = new T.Color(h.ocean ? 0x196483 : 0x737547)
  const submerged = new T.Color(0x397971)
  const c = new T.Color()
  for (let j = 0; j < p.count; j++) {
    const x = p.getX(j),
      z = p.getZ(j),
      y = ground(h, x, z)
    p.setY(j, y)
    uv.setXY(j, x / 3.7, z / 3.7)
    const edge = Math.max(
      smooth((Math.abs(x) / (h.grazer ? 1.5 : 1) - 14.4) / 7.3),
      smooth((-z * (44 / depth) - 24.5) / 13)
    )
    c.copy(groundColor).lerp(border, edge * 0.78)
    c.multiplyScalar(0.95 + 0.07 * sin(x * 1.4 + z * 2.8) * cos(z * 1.87))
    if (h.id === 'anaconda') {
      c.lerp(submerged, smooth(-y * 2.4))
      c.multiplyScalar(0.94 - 0.32 * smooth((-z - 7.6) * 0.53))
    }
    if (h.wet) c.lerp(submerged, smooth((0.14 - y) * 2.6))
    c.toArray(col, j * 3)
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}
const banks = {
  gharial: { tint: 0xfff1cb, sun: 0xffdeaf },
  mugger: { tint: 0xefffdd, sun: 0xffeccb },
  alligator: { tint: 0xd0dab9, sun: 0xffdda4 },
}
function landscape(parent, h, i, assets) {
  const { textures, floors, terrain } = assets
  // The simulation uses one height field per template. Share its indexed
  // mesh and normals, including all four crocodilian banks.
  const key = h.grazer
    ? 'pasture'
    : h.id === 'anaconda'
      ? 'backwater'
      : h.snake || h.aviary
        ? 'flat'
        : h.bear
          ? 'woodland'
          : i
  const g = (terrain[key] ??= terrainGeometry(h, i))
  const bank = banks[h.variant]
  const id =
    h.id === 'anaconda'
      ? 'brown_mud_rocks_01'
      : h.id === 'cobra'
        ? 'grass_ground'
        : h.id === 'rockpython'
          ? 'dry_ground_01'
          : (terrainPair(h)?.[0] ?? floors[h.ocean ? 0 : i])
  const mat = new T.MeshStandardMaterial({
    color:
      bank?.tint ??
      { kangaroo: 0xffc192, stag: 0xb8e379, panda: 0xb8e379, zebra: 0xd4ea8f }[h.id] ??
      0xffffff,
    map: textures[id + '_Diffuse'],
    normalMap: textures[id + '_nor_gl'],
    normalScale: new T.Vector2(0.63, 0.63),
    vertexColors: true,
    roughness: 0.91,
  })
  if (!h.ocean && !h.aviary && !h.snake) groundShade(mat, i, parent, textures, h)
  mesh(parent, g, mat)
}

export async function buildWorld(scene, layout, floatTargets = true) {
  const data = await assets()
  materials(data)
  grow(data, rng(169))
  const campus = new T.Group()
  scene.add(campus)
  const park = reserve(scene, campus, data, batch, rng, layout)
  const waterColor = new T.Color(0x015b77)
  if (!lite && floatTargets) scene.environment = daylight()
  const sun = new T.DirectionalLight(0xffebc7, 2.75)
  const sky = new T.HemisphereLight(0xe3f7ff, 0xcdb792, 1.48)
  scene.add(sun, sky, sun.target)
  sun.castShadow = !lite
  const shadowSize = compact ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  Object.assign(sun.shadow.camera, { near: 0.1, far: 88, left: -19, right: 19, top: 19, bottom: -19 })
  sun.shadow.normalBias = 0.019
  sun.shadow.bias = -0.00015
  const water = habitats.some((h) => h.wet || h.id === 'anaconda') ? estuary(floatTargets) : null
  if (water) scene.add(water)
  const air = new T.FogExp2(0xb0c9c6, 0.0136),
    mist = new T.FogExp2(0x015b77, 0.071)
  const decks = []
  const halfWidths = habitats.map((h) => extent(h).width / 2)
  const exhibits = habitats.map((h, i) => {
    const parent = new T.Group()
    const site = layout.stops[i]
    parent.position.set(site.x, 0, site.z)
    campus.add(parent)
    // Terrain, plantings and contact shadows belong to the template.
    // Only the route and wayfinding use the stop's position in the list.
    landscape(parent, h, h.slot, data)
    if (h.grazer) spring(parent, h, data, batch, rng)
    if (h.snake || h.aviary) {
      specialGarden(parent, h, i, data, batch, rng)
      if (h.butterfly) butterflyLandscape(parent, h, data, batch, rng)
      else if (h.aviary) aviaryLandscape(parent, h, data, batch)
    } else if (!h.ocean) plants(parent, h, h.slot, data, batch, h.bear ? (s) => rng(s + i * 54) : rng)
    else {
      const tank = new T.Group()
      parent.add(tank)
      parent.userData.tank = tank
      const { add, finish } = batch(tank, data)
      parent.userData.oceanTick = ocean(tank, add, finish, h.reef, h.id)
    }
    const deck = new T.Group()
    deck.position.copy(parent.position)
    campus.add(deck)
    if (!h.aviary) gallery(deck, h, i, data, batch, layout)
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
  // Companion rigs solve their limbs at full scale in model coordinates.
  // Retain the mutable contact points and project each pad onto world ground.
  const tracks = createTracks()
  const contacts = new WeakMap()
  function contactPoints(rig) {
    if (rig.contacts) return rig.contacts
    if (!contacts.has(rig)) {
      const pads = []
      rig.root.traverse((node) => {
        if (node.userData.stance) pads.push(node.userData.stance)
      })
      contacts.set(rig, pads)
    }
    return contacts.get(rig)
  }
  const tint = new T.Color()
  function update(i, x, a, time, inside, animals, rigs, visitorZ = 3, camera) {
    const h = habitats[i],
      site = layout.stops[i]
    campus.position.set(h.x - site.x, 0, -site.z)
    const px = site.x + x - h.x + (inside ? a.x : 0),
      pz = site.z + (inside ? a.z : visitorZ)
    const immersion = inside ? Number(!!h.ocean) : layout.galleryLight(px, pz)
    const { day, warm, east, cloud, fog, rain } = climate
    const bright = (0.19 + 0.81 * day) * (1 - 0.38 * cloud)
    air.density = 0.018 + fog * (0.012 + day * 0.007) + rain * 0.01
    air.color
      .set(0x1b2b40)
      .lerp(tint.set(0xb0c9c6), day * day)
      .lerp(tint.set(0xf2ad77), warm * day * 0.74 * (1 - cloud * 0.92))
    mist.color.copy(air.color).lerp(waterColor, immersion)
    mist.density = T.MathUtils.lerp(air.density, 0.071, immersion)
    scene.fog = mist
    scene.background = mist.color
    scene.environmentIntensity = T.MathUtils.lerp(0.36 * bright, 0.25, immersion)
    sun.color
      .set(0xabcaff)
      .lerp(tint.set(banks[h.variant]?.sun ?? 0xffe6bd), day)
      .lerp(tint.set(0xff9748), warm)
      .lerp(tint.set(h.id === 'bullShark' ? 0xfff2c2 : h.reef ? 0xbfffee : 0x9bedff), immersion)
    sun.intensity = T.MathUtils.lerp(
      3.46 * bright * (1 - 0.71 * cloud),
      h.id === 'bullShark' ? 2.88 : h.reef ? 2.84 : 2.42,
      immersion
    )
    sky.color.set(0xe2f6ff).lerp(tint.set(0x90faff), immersion)
    sky.groundColor
      .set(0xddcaa2)
      .lerp(tint.set(h.id === 'bullShark' ? 0x6b976b : h.reef ? 0x50a395 : 0x23759f), immersion)
    sky.intensity = T.MathUtils.lerp((h.aviary ? 1.92 : 1.48) * bright + 0.48 * cloud, 1.48, immersion)
    if (water)
      water.visible =
        (h.wet || h.id === 'anaconda') && (inside || (Math.abs(x - h.x) < 30 && Math.abs(visitorZ) < 16))
    park(px, pz, time, immersion, camera)
    wind(time)

    const subject = a.player || a
    const cx = inside ? h.x + subject.x : x,
      cz = inside ? Math.min(-9, subject.z) : visitorZ - 10
    sun.target.position.set(cx, 0, cz)
    sun.position.set(
      cx + T.MathUtils.lerp(26 * east, 17, immersion),
      6 + 19 * Math.max(day, immersion),
      cz + 4 + 8 * immersion
    )
    for (let j = 0; j < exhibits.length; j++) {
      const p = exhibits[j],
        s = layout.stops[j]
      const dx = Math.abs(s.x - px) - halfWidths[j],
        dz = pz - s.z
      const margin = Math.hypot(Math.max(0, dx), Math.max(dz - 6, 0, -extent(s.h).depth - dz))
      p.visible = inside ? i === j : margin < 32
      decks[j].visible = inside ? i === j : margin < (s.h.ocean ? 108 : 80)
      if (s.h.ocean) {
        // No underwater skyboxes or schools of fish on the outdoor walks.
        // Looking lengthwise down the hall requires the next bay a little early.
        p.userData.tank.visible = p.visible && (inside || (dz >= 0 && dz <= 6.4 && dx < 17))
        if (p.userData.tank.visible) p.userData.oceanTick(time, animals[j], Number(!!s.h.reef))
      }
      if (p.userData.pond) p.userData.pond.visible = i !== j || !water?.visible
      if (s.h.grazer) p.userData.poolTime = time
      const b = animals[j]
      if (p.userData.pose) {
        p.userData.pose.set(b.x, b.z, cos(b.yaw), sin(b.yaw))
        rigs[j]?.group?.members.forEach((m, n) => {
          const s = m.scale
          p.userData.members[n].set(m.x, m.z, cos(m.yaw) / s, sin(m.yaw) / s)
          contactPoints(m.rig).forEach(({ x, z, load }, k) => {
            p.userData.pads[4 + n * 4 + k].set(x * s, z * s, load, p.userData.pads[k].w * s)
          })
        })
        rigs[j]?.contacts?.forEach(({ x, z, load }, k) => {
          const pad = p.userData.pads[k]
          pad.set(x, z, load, pad.w)
        })
      }
    }
    const active = exhibits[i]
    tracks.update(active, h, active.userData.pads, a, rigs[i]?.group?.members, time, rain)
    if (water?.visible) water.tick(a, time, rigs[i]?.group?.members || [])
  }
  // Upload all the maps, including off-axis signs and foliage, while the
  // entry screen is still up. The regular warmup views compile the shaders.
  async function prewarm(renderer) {
    const textures = new Set(scene.environment ? [scene.environment] : [])
    scene.traverse((node) => {
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      for (const material of materials) {
        if (!material) continue
        for (const map of Object.values(material)) {
          if (map?.isTexture && !map.isRenderTargetTexture) textures.add(map)
        }
      }
    })
    let count = 0
    for (const map of textures) {
      renderer.initTexture(map)
      if (compact && ++count % 12 === 0) await new Promise(requestAnimationFrame)
    }
  }
  return { exhibits, update, prewarm }
}
