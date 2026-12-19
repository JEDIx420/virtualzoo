import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { makeSupport, makeLeg } from './megaik.js'
import { clamp, damp, smooth } from './simulation.js'

const { abs, sin, cos, PI, max } = Math
let source
export async function createBear(h) {
  // Share the source mesh and textures. Every occupant has its own skeleton.
  source ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(import.meta.env.BASE_URL + 'animals/bear.glb')
  return rigBear(h, clone((await source).scene))
}

function pelage(scene, h) {
  const black = h.id === 'blackBear'
  const grizzly = h.id === 'grizzly'
  scene.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return
    mesh.frustumCulled = false
    mesh.castShadow = mesh.receiveShadow = true
    if (!mesh.material.map) return
    const mat = (mesh.material = mesh.material.clone())
    mat.map.anisotropy = 4
    mat.normalScale.setScalar(0.77)
    mat.roughness = 0.96
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.bearColor = { value: new T.Vector2(black ? 1 : 0, grizzly ? 1 : 0) }
      shader.vertexShader =
        'varying vec3 pelt;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        pelt=position;
      `
        )
      shader.fragmentShader =
        'varying vec3 pelt; uniform vec2 bearColor;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 brown=diffuseColor.rgb;
        float value=dot(brown,vec3(.299,.587,.114));
        float muzzle=smoothstep(.94,1.057,pelt.x)*smoothstep(.78,.93,pelt.y)*(1.-smoothstep(1.06,1.135,pelt.y));
        float top=smoothstep(.62,1.22,pelt.y);
        float silver=smoothstep(.07,.41,value)*top*(1.-smoothstep(.54,.74,pelt.x));
        vec3 tips=mix(brown*vec3(.76,.91,1.),vec3(value)*vec3(1.52,1.23,.93),.57*silver);
        vec3 umber=mix(brown*vec3(.36,.44,.49),brown*.74,max(muzzle,.16*silver));
        vec3 charcoal=vec3(.175,.185,.191)*value+.022*brown;
        charcoal+=vec3(.037,.029,.023)*silver;
        charcoal=mix(charcoal,brown*vec3(.52,.65,.74),muzzle);
        diffuseColor.rgb=mix(mix(umber,tips,bearColor.y),charcoal,bearColor.x);
      `
        )
    }
    mat.customProgramCacheKey = () => 'bear-pelt'
    if (grizzly) return
    // Redistribute mass along the back, chest and flanks without changing
    // paw heights or the lip seam. The black bear's rump sits above its
    // withers. The brown bear keeps a broad muscular shoulder crest.
    const geo = (mesh.geometry = mesh.geometry.clone())
    const { position: p, skinIndex, skinWeight } = geo.attributes
    const torso = mesh.skeleton.bones.map(({ name }) => ['Spine', 'Chest', 'Hip'].includes(name))
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const shoulder = smooth((x + 0.23) / 0.45) * smooth((0.8 - x) / 0.43)
      const crest = shoulder * smooth((y - 0.61) / 0.8)
      const ears = smooth((y - 1.196) / 0.113) * smooth((abs(z) - 0.105) / 0.055) * smooth((x - 0.63) / 0.125)
      const hip = smooth((-x + 0.14) / 0.65) * smooth((y - 0.72) / 0.52)
      const bridge =
        smooth((x - 0.927) / 0.127) *
        smooth((1.182 - x) / 0.095) *
        smooth((y - 0.99) / 0.12) *
        smooth((0.106 - abs(z)) / 0.046)
      const trunk = smooth((0.95 - x) / 0.32) * smooth((y - 0.24) / 0.44)
      const abdomen = smooth((x + 0.6) / 0.32) * smooth((0.28 - x) / 0.28)
      const under = abdomen * smooth((0.93 - y) / 0.49)
      const tail = smooth((-x - 0.96) / 0.23)
      const top = black
        ? -0.235 * crest + 0.047 * hip + 0.036 * ears + 0.035 * bridge
        : -0.111 * crest + 0.026 * hip
      const girth = black
        ? -(0.156 + 0.139 * shoulder) * trunk + 0.15 * ears
        : (0.042 - 0.149 * shoulder) * trunk
      const belly = under * (black ? 0.04 : 0.079) * smooth((y - 0.21) / 0.2)
      p.setXYZ(i, x + 0.087 * tail, y + top - belly + (0.935 - y) * 0.65 * tail, z * (1 + girth))
      // Some underside vertices were weighted to the shins. Keep their
      // volume under the spine instead of pulling it into the next stride.
      if (abdomen && y > 0.39 && y < 0.78 && abs(z) < 0.28) {
        const blend =
          abdomen * smooth((0.28 - abs(z)) / 0.17) * smooth((0.78 - y) / 0.21) * smooth((y - 0.39) / 0.07)
        let support = -1,
          influence = 0
        for (let j = 0; j < 4; j++) {
          const value = skinWeight.getComponent(i, j)
          if (torso[skinIndex.getComponent(i, j)] && value > influence) {
            support = j
            influence = value
          }
        }
        if (support === -1) continue
        for (let j = 0; j < 4; j++) {
          if (torso[skinIndex.getComponent(i, j)]) continue
          const value = skinWeight.getComponent(i, j)
          skinWeight.setComponent(i, j, value * (1 - blend))
          influence += value - skinWeight.getComponent(i, j)
        }
        skinWeight.setComponent(i, support, influence)
      }
    }
    p.needsUpdate = true
  })
}

function face(bones) {
  const { Head, Jaw } = bones
  const round = new T.SphereGeometry(1, 18, 12)
  const make = (parent, color, x, y, z, w, h, d, roughness) => {
    const shape = new T.Mesh(round, new T.MeshStandardMaterial({ color, roughness }))
    shape.position.set(x, y, z)
    shape.scale.set(w, h, d)
    parent.add(shape)
    return shape
  }
  const tongue = make(Jaw, 0x813941, 0.091, -0.008, 0, 0.089, 0.014, 0.046, 0.51)
  const throat = make(Jaw, 0x341419, 0.024, 0.007, 0, 0.062, 0.055, 0.059, 0.79)
  const eyes = [],
    teeth = []
  const ivory = new T.MeshStandardMaterial({ color: 0xe9d6b4, roughness: 0.32 })
  const tooth = new T.CylinderGeometry(0.009, 0.002, 0.039, 9)
  for (const side of [-1, 1]) {
    const iris = make(Head, 0x25180f, 0.232, 0.018, side * 0.091, 0.012, 0.011, 0.018, 0.21)
    iris.rotation.y = -side * 0.47
    eyes.push(iris)
    for (const upper of [true, false]) {
      const canine = new T.Mesh(tooth, ivory)
      if (upper) {
        Head.add(canine)
        canine.position.set(0.331, -0.161, side * 0.043)
        canine.rotation.z = -0.16
      } else {
        Jaw.add(canine)
        canine.scale.set(0.75, 0.69, 0.75)
        canine.position.set(0.14, 0.005, side * 0.032)
        canine.rotation.z = PI + 0.16
      }
      teeth.push(canine)
    }
  }
  const feedPoint = new T.Object3D()
  feedPoint.position.set(0.337, -0.171, 0)
  Head.add(feedPoint)
  return {
    feedPoint,
    pose(t, gape) {
      for (const part of teeth) part.visible = gape > 0.12
      tongue.visible = throat.visible = gape > 0.12
      const lid = 1 - 0.86 * max(0, sin(1.58 * t + 0.43 * sin(0.9 * t))) ** 221
      for (const eye of eyes) eye.scale.y = 0.011 * lid
    },
  }
}

function paws(model, bones, width) {
  const plants = []
  for (const fore of [true, false])
    for (const left of [false, true]) {
      const id = (fore ? 'Fore' : 'Hind') + (left ? 'L' : 'R')
      const paw = bones[id + 'Paw']
      const plant = makeLeg(
        model,
        paw,
        fore,
        new T.Vector3(0.036, -0.13, 0),
        fore ? 0.412 : -0.657,
        width * (fore ? 0.295 : 0.276) * (left ? -1 : 1)
      )
      plants.push({ plant, fore, left, stance: paw.userData.stance, contact: {} })
    }
  return plants
}

export function rigBear(h, model) {
  const root = new T.Group(),
    size = new T.Group()
  const s = h.id === 'grizzly' ? 1.073 : h.id === 'brownBear' ? 0.98 : 0.845
  size.scale.setScalar(s)
  root.add(size)
  size.add(model)
  const bones = {}
  model.traverse((node) => {
    if (node.isBone) bones[node.name] = node
  })
  pelage(model, h)
  const muzzle = face(bones)
  const { Spine, Hip, Chest, Neck, Head, Jaw, EarL, EarR, Tail } = bones
  const black = h.id === 'blackBear'
  const width = black ? 0.86 : h.id === 'brownBear' ? 0.94 : 1
  const legs = paws(model, bones, width)
  const support = makeSupport(0.412, -0.657, 0.291 * width)
  const goal = new T.Vector3(),
    tip = new T.Vector3()
  const inverse = new T.Quaternion()
  const neckRest = Neck.position.clone()
  const local = { h: { terrain: h, rigScale: s }, swim: 0 }
  let cycle = 0,
    last = -1,
    weight = 0,
    lean = 0,
    gaze = 0,
    dip = 0,
    forage = 0,
    open = 0
  function update(dt, a) {
    const { time: t, speed, turn, bite, eat: u, meal: m } = a
    const reset = last <= 0 || t < last || t - last > 0.225
    last = t
    local.x = a.x / s
    local.y = a.y / s
    local.z = a.z / s
    local.yaw = a.yaw
    local.turn = turn
    local.speed = speed / s
    const j = (local.leap = a.leap)
    const plane = support(local, dt, reset)
    model.rotation.set(plane.roll, 0, plane.pitch, 'ZXY')
    model.position.y = plane.y
    const pace = max(abs(local.speed), abs(turn) * 0.72)
    // Plantigrade bears use a lateral sequence walk and a running walk
    // before the split fore/hind contacts of a canter.
    const canter = smooth((abs(local.speed) - 2.28) / 1.31)
    const quick = smooth((pace - 0.92) / 1.65)
    const effort = smooth(pace / 0.48)
    const stride = 1.025 + 0.27 * quick + 0.59 * canter + 0.034 * (1 - quick) * sin(t * 1.57)
    const rate = max(0.58, pace / stride, abs(turn) * 1.19)
    cycle = reset ? ((a.distance || 0) / 1.24) % 1 : (cycle + dt * rate) % 1
    weight = reset ? effort : damp(weight, effort, effort > weight ? 16 : 7, dt)
    lean = reset ? 0 : damp(lean, clamp((a.acceleration || 0) * 0.008, -0.038, 0.05), 6.5, dt)
    const step = cycle * 2 * PI
    const strideWeight = weight * (1 - (j?.lift || 0))
    const bound = strideWeight * canter
    const walk = strideWeight - bound
    const balance = cos(step + 0.19)
    const heft = cos(step * 2 - 1.21)
    const breathing = sin(t * 1.58 + 0.6 * sin(0.57 * t))
    const attention = clamp((a.gaze || 0) * 0.55 + 0.16 * turn, -0.54, 0.54)
    gaze = reset ? attention : damp(gaze, attention, 6, dt)
    const angle = sin(t * 0.73 + 0.24 * cos(1.66 * t))
    const sniff = max(0, sin(t * 0.94 - 0.4)) ** 6
    const feeding = m?.stage === 'eat'
    const range = m ? Math.hypot(m.x - a.x, m.z - a.z) : Infinity
    const approach = m?.stage === 'hunt' ? smooth((h.reach + 2.04 - range) / 1.51) : 0
    const search = m ? 0 : (a.forage || 0) * (1 - weight)
    forage = reset ? search : damp(forage, search, 6, dt)
    const lower = feeding
      ? 1 - smooth((u - 0.146) / 0.227)
      : approach + forage * (0.89 + 0.054 * sin(3.8 * t))
    dip = reset ? lower : damp(dip, lower, 14, dt)
    const chew = feeding ? smooth((u - 0.21) / 0.13) * smooth((0.96 - u) / 0.21) : 0
    const chewBeat = 0.5 + 0.5 * cos(13 * PI * u)
    const held = feeding ? 1 - smooth((u - 0.38) / 0.15) : 0
    const gape = feeding
      ? (1 - smooth((u - 0.056) / 0.065)) * 0.48 + 0.38 * held + chew * (0.14 + 0.32 * chewBeat)
      : bite * 0.93
    open = reset ? gape : damp(open, gape, 20, dt)
    const swivel =
      (0.04 * angle - gaze * 0.7) * (1 - dip) + forage * 0.18 * sin(1.83 * t + 0.37 * sin(2.7 * t))
    const flex = clamp(turn * 0.062, -0.12, 0.12)
    const headLift = 0.086 * chew - 0.022 * chewBeat * chew
    const relaxed = 1 - weight
    const ready = (a.prepare || 0) * relaxed
    Spine.position.set(
      0.092 * dip + 0.032 * ready,
      0.832 +
        0.011 * breathing -
        0.022 * ready -
        0.061 * dip -
        0.038 * walk -
        0.049 * bound +
        0.017 * walk * heft +
        0.046 * bound * sin(step - 0.75),
      0.037 * walk * balance + 0.038 * flex + 0.022 * ready * gaze
    )
    Spine.rotation.set(
      0.041 * walk * sin(step) - flex * 0.52,
      -0.026 * walk * balance + 0.23 * flex,
      -0.198 * dip + lean + 0.072 * bound * cos(step - 0.32),
      'ZXY'
    )
    Hip.rotation.set(
      -0.034 * walk * balance,
      0.054 * walk * sin(step) + 0.45 * flex,
      0.085 * bound * sin(step + 0.58)
    )
    Chest.rotation.set(
      0.036 * walk * sin(step + 0.8),
      -0.055 * walk * sin(step) - flex,
      0.011 * breathing + 0.017 * walk * heft - 0.064 * bound * cos(step) - 0.065 * dip
    )
    if (j) {
      Spine.position.y -= 0.097 * j.load + 0.108 * j.impact
      Spine.rotation.z += 0.139 * j.pitch + 0.047 * j.load - 0.054 * j.impact
      Chest.rotation.z += 0.058 * j.pitch
      Hip.rotation.z -= 0.062 * j.pitch
    }
    Neck.position.copy(neckRest)
    Neck.position.x += 0.057 * dip
    Neck.position.y -= 0.1 * forage
    // The muzzle hangs forward of the shoulders and follows the ground
    // while walking. Relinquish this offset to the feeding solve on approach.
    const carriage = (black ? 0.238 : h.id === 'brownBear' ? 0.161 : 0.055) * (1 - dip) * (1 - chew)
    Neck.rotation.set(
      0.018 * angle,
      swivel,
      0.018 * breathing +
        0.029 * walk * heft -
        carriage -
        0.22 * forage -
        0.092 * bound * sin(step) -
        0.49 * dip -
        (0.13 * relaxed + 0.09 * walk) * sniff * (1 - dip) +
        headLift,
      'YXZ'
    )
    Head.rotation.set(
      0.032 * sin(t * 1.25) - 0.38 * Spine.rotation.x,
      0.56 * swivel + 0.066 * walk * sin(step),
      0.024 * cos(1.74 * t) -
        0.068 * dip -
        0.023 * walk * heft +
        0.41 * carriage +
        0.055 * bound * sin(step) -
        0.027 * chewBeat * chew,
      'YXZ'
    )
    if (j) {
      Neck.rotation.z -= 0.137 * j.pitch - 0.07 * j.impact
      Head.rotation.z -= 0.094 * j.lift
    }
    // Cradle the serving between the open jaws, then pull the bite
    // back towards the tongue before the food disappears.
    muzzle.feedPoint.position.set(0.344 - 0.087 * smooth((u - 0.31) / 0.22), -0.167 - 0.038 * open, 0)
    // Aim the incisors through the final fraction of the reach. Solve
    // in the chest frame so both hillside pitch and braking are included.
    if ((m?.stage === 'hunt' || feeding) && dip > 0.6) {
      const dx = m.x - a.x,
        dz = m.z - a.z,
        c = cos(a.yaw),
        sn = sin(a.yaw)
      goal.set((dx * c + dz * sn) / s, (m.y - a.y) / s, (dz * c - dx * sn) / s)
      for (const node of [model, Spine, Chest]) {
        goal.sub(node.position).applyQuaternion(inverse.copy(node.quaternion).invert())
      }
      tip
        .copy(muzzle.feedPoint.position)
        .applyQuaternion(Head.quaternion)
        .add(Head.position)
        .applyQuaternion(Neck.quaternion)
        .add(Neck.position)
      const correction = smooth((dip - 0.6) / 0.4) * (1 - smooth((u - 0.108) / 0.086))
      Neck.position.addScaledVector(goal.sub(tip).clampLength(0, 0.184), correction)
    }
    Jaw.rotation.z = -0.48 * open
    Tail.rotation.y = 0.17 * walk * sin(step - 0.65) + 0.08 * breathing
    Tail.rotation.z = -0.06 * weight * sin(step * 2 + 0.43)
    for (const ear of [EarL, EarR]) {
      const side = ear === EarL ? -1 : 1
      const flick = max(0, sin(t * 1.4 + side * 0.37)) ** 16
      ear.rotation.x = side * (0.037 * breathing + 0.32 * flick * sin(t * 27))
      ear.rotation.z = 0.095 * weight * cos(step + 0.41 * side) + 0.16 * flick
    }
    const duty = 0.655 - 0.121 * quick - 0.171 * canter
    for (const leg of legs) {
      const { left, fore, stance, contact } = leg
      const lag = (left ? 0.5 - 0.35 * canter : 0) + (fore ? 0.214 + 0.252 * canter : 0)
      leg.plant(
        local,
        dt,
        reset,
        (cycle + 1 - lag) % 1,
        duty,
        rate,
        weight,
        0.104 + 0.036 * quick + 0.066 * canter
      )
      // Terrain shading uses enclosure metres, not native skeleton units.
      contact.x = stance.x * s
      contact.z = stance.z * s
      contact.load = stance.load
    }
    muzzle.pose(t, open)
  }
  return { root, update, feedPoint: muzzle.feedPoint, contacts: legs.map((leg) => leg.contact) }
}
