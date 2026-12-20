import * as T from 'three'
import { loadAnimal } from './resources.js'
import { angle, clamp, damp, ground, smooth } from './simulation.js'
import { createGoat } from './goat.js'
import { takedown } from './takedown.js'
import { pelagic, immerseShark } from './ocean.js'

const { sin, cos, PI, min, max, abs, hypot } = Math
const tau = PI * 2
const V = () => new T.Vector3()

// Each leg follows a stance trajectory on the ground. Solve in the animal's
// sagittal plane so that the elbow / stifle and hock can flex independently.
function foot(b, deer, front, side) {
  const name = (deer ? (front ? 'Fore' : 'Hind') : 'Leg') + (side < 0 ? 'L' : 'R')
  const [upper, lower, cannon, ankle] = [0, 1, 2, 3].map((i) => b[name + i])
  const toe = deer ? ankle : cannon
  const center = b.Torso.position.clone()
  const shoulder = upper.position.clone().add(center)
  const mid = lower.position.clone().add(center)
  const hock = cannon.position.clone().add(center)
  const pad = toe.position.clone().add(center)
  const heel = pad.y
  const first = mid.clone().sub(shoulder),
    second = hock.clone().sub(mid),
    third = pad.clone().sub(hock)
  const lengths = [first, second, third].map((v) => hypot(v.x, v.y))
  const [l1, l2, l3] = lengths
  const lateral = new Map([upper, lower, cannon, ankle].filter(Boolean).map((j) => [j, j.position.z]))
  const rest = [first, second, third].map((v) => Math.atan2(v.y, v.x))
  const walkOffset = (side < 0 ? 0.5 : 0) + (front ? 0 : 0.22)
  const boundOffset = (side < 0 ? 0.117 : 0) + (front ? 0.397 : 0)
  let phaseOffset = walkOffset
  const set = (joint, x, y, rotation, bodyY) => {
    joint.position.set(x, y - bodyY - center.y, lateral.get(joint))
    joint.rotation.x = 0
    joint.rotation.z = rotation
  }
  return (a, m, motion, dt, scale, bodyY, down, contact) => {
    const { run, walk, cycle, stride } = motion
    phaseOffset = damp(phaseOffset, walkOffset + (boundOffset - walkOffset) * run, deer ? 8 : 0, dt)
    const phase = (cycle + phaseOffset) % 1
    const duty = deer ? 0.61 - 0.29 * run : 0.61 - 0.27 * run
    const f = clamp((phase - duty) / (1 - duty))
    const arc = sin(PI * f) ** 2 * walk
    const fore = front ? 1 : -1
    const c = cos(m.yaw),
      s = sin(m.yaw)
    const x = pad.x + stride * (duty * 0.5 - phase + smooth(f)) * walk
    const z = pad.z
    const bed = ground(a.h, m.x + scale * (x * c - z * s), m.z + scale * (x * s + z * c))
    const terrain = clamp((bed - m.y) / scale, -heel, heel * 1.5)
    const recovery = (motion.goat ? 0.087 + 0.1 * run : deer ? 0.112 + 0.169 * run : 0.063) * arc
    const y = heel + terrain + recovery
    // The metacarpal folds on the way forward, ahead of the hoof.
    const delta = deer ? arc * fore * (0.83 - 0.48 * f) : 0
    const r3 = rest[2] + delta
    const x2 = x - l3 * cos(r3),
      y2 = y - l3 * sin(r3)
    const sx = shoulder.x + walk * (deer ? 0.054 : 0.012) * sin(tau * (phase + 0.12))
    const sy = shoulder.y + bodyY
    const bearing = Math.atan2(y2 - sy, x2 - sx)
    const length = clamp(hypot(x2 - sx, y2 - sy), abs(l1 - l2) + 0.001, l1 + l2 - 0.001)
    const bend = Math.acos(clamp((l1 * l1 + length * length - l2 * l2) / (2 * l1 * length), -1, 1))
    const r1 = bearing - (front ? bend : -bend)
    const x0 = x2 - cos(bearing) * length,
      y0 = y2 - sin(bearing) * length
    const x1 = x0 + cos(r1) * l1,
      y1 = y0 + sin(r1) * l1
    const r2 = Math.atan2(y2 - y1, x2 - x1)
    set(upper, x0, y0, angle(r1 - rest[0]), bodyY)
    set(lower, x1, y1, angle(r2 - rest[1]), bodyY)
    if (deer) set(cannon, x2, y2, delta, bodyY)
    set(toe, x, y, -0.72 * arc * (1 - f), bodyY)
    // The feet fold in after contact. Stagger the limbs instead of
    // continuing to run in the air when the torso comes to rest.
    const tuck = down * (side === 1 ? 0.91 : 0.65)
    if (tuck > 0) {
      // Let the two upper hooves sag towards the bank rather than
      // leaving all four legs suspended in parallel after the fall.
      const upperSide = contact && side !== contact.side
      const sag = upperSide ? -contact.side * 0.34 * down ** 2 : 0
      const r = -(deer ? (upperSide ? 0.58 : 0.33) : 1.1) * tuck * fore
      for (const joint of deer ? [upper, lower, cannon, ankle] : [upper, lower, cannon]) {
        const p = joint.position,
          dx = p.x - x0,
          dy = p.y - y0 + bodyY + center.y
        p.x = x0 + dx * cos(r) - dy * sin(r)
        const drop = dx * sin(r) + dy * cos(r)
        p.y = y0 - bodyY - center.y + drop * cos(sag)
        p.z += drop * sin(sag)
        joint.rotation.x = sag
        joint.rotation.z += r
      }
    }
  }
}

function land(root, deer, goat = false) {
  const bones = {}
  root.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (o.isSkinnedMesh) {
      o.frustumCulled = false
      o.castShadow = o.receiveShadow = true
      o.material.roughness = 0.9
      o.material.metalness = 0
      if (o.material.map) o.material.map.anisotropy = 4
    }
  })
  const legs = []
  for (const s of [-1, 1]) {
    legs.push(foot(bones, deer, true, s))
    if (deer) legs.push(foot(bones, deer, false, s))
  }
  const { Torso, Head, Neck, Tail, Chest, Hip, WingL, WingR } = bones
  const scale = goat ? 1 : deer ? 0.87 : 1.28
  root.scale.setScalar(scale)
  const neck = Neck.position.clone()
  const home = Torso.position.y
  const motion = { goat, cycle: 0, walk: 0, run: 0, stride: 0 }
  let escapeTurn = 0
  function update(a, m, dt, down, turn, contact) {
    const t = a.time
    const braking = deer && m.stage === 'eat' ? smooth(a.eat / 0.091) : down
    const speed = (abs(m.speed) * (1 - braking)) / scale
    const walk = (motion.walk = smooth(speed / (deer ? 0.6 : 0.31)))
    const run = (motion.run = damp(
      motion.run,
      smooth((speed - (deer ? 1.1 : 0.65)) / (deer ? 1.4 : 1.1)),
      9,
      dt
    ))
    const stride = (motion.stride = goat ? 0.816 + 0.726 * run : deer ? 1.19 + 0.93 * run : 0.31 + 0.24 * run)
    motion.cycle = (motion.cycle + (dt * speed) / stride) % 1
    const p = motion.cycle * tau
    const launch = sin(p - 0.49)
    const step = cos(2 * p + 0.17)
    const bodyY = deer
      ? walk * (-0.014 * step * (1 - run) + run * (0.066 * launch + 0.013))
      : walk * (0.009 - 0.017 * step) * (0.5 + 0.5 * run)
    const alert = (sin(t * 1.78) + 0.52 * sin(t * 4.19)) * (1 - down)
    Torso.position.y = home + bodyY
    for (const solve of legs) solve(a, m, motion, dt, scale, bodyY, down, contact)
    const recoil = sin(t * 23) * down * (1 - down)
    if (deer) {
      // A blocked escape prompts the deer to swing its muzzle clear.
      // Keep the antlers outboard as weight transfers onto one shoulder.
      let steer = 0
      const avoid = (cat) => {
        const dx = m.x - cat.x,
          dz = m.z - cat.z
        const yaw = angle(m.yaw - Math.atan2(dz, dx))
        const threat = smooth((abs(yaw) - 1.45) / 1.18) * smooth((3.05 - hypot(dx, dz)) / 1.43)
        if (threat > abs(steer)) steer = (yaw < 0 ? -1 : 1) * threat
      }
      avoid(a)
      if (!contact) a.hunters?.forEach(avoid)
      escapeTurn = dt ? damp(escapeTurn, steer, 13, dt) : steer
      const clear = escapeTurn * (contact ? 1 - smooth(a.eat / 0.142) : 1)
      const lift = contact ? contact.side * down : 0
      Hip.rotation.set(0, 0.051 * turn, 0.073 * walk * sin(p - 1.4))
      Chest.rotation.set(-0.037 * turn, -0.05 * turn + 0.22 * clear, -0.113 * walk * launch * run)
      // The scanned neck leans off centre. Recenter it as the shoulder
      // settles so either cheek can come to rest near the ground.
      Neck.position.z = neck.z - (goat ? 0 : 0.071) * down
      Neck.rotation.set(
        -0.057 * turn - 0.56 * lift,
        -0.14 * turn + 0.95 * clear,
        0.036 * alert - 0.39 * run + 0.1 * walk * launch - 0.85 * down,
        'YXZ'
      )
      Head.rotation.set(
        0.042 * alert - 0.39 * lift,
        -0.15 * turn + 0.105 * alert * (1 - walk) + 0.32 * clear,
        0.19 * run - 0.05 * walk * launch + 0.19 * down + 0.25 * recoil
      )
      Tail.rotation.set(0, 0.18 * sin(t * 4.1) + 0.16 * turn, -0.57 * run - 0.16 * walk * sin(p))
      if (goat) {
        for (const [ear, s] of [
          [bones.EarL, -1],
          [bones.EarR, 1],
        ]) {
          ear.rotation.x = s * (0.13 * walk * sin(p - 0.9) + 0.16 * alert + 0.22 * run) * (1 - down)
          ear.rotation.y = 0.21 * turn - 0.36 * s * run
        }
        Tail.rotation.z = 0.21 * run + 0.14 * sin(t * 7) * (1 - down)
      }
    } else {
      const cock = sin(p * 2 - 0.52)
      Neck.position.x = neck.x + 0.022 * walk * cock
      Neck.position.y = neck.y - bodyY * 0.81
      Neck.rotation.set(0.046 * alert, -0.09 * turn, -0.66 * run + 0.067 * alert - 0.34 * down)
      Head.rotation.set(0, 0.24 * alert * (1 - run), 0.56 * run - 0.14 * walk * cock + 0.31 * recoil)
      Tail.rotation.set(0, 0.18 * turn, 0.15 * run + 0.09 * walk * step)
      const flap = (0.54 + 0.46 * sin(t * 25)) * (0.48 + 0.52 * max(0, sin(t * 6)))
      for (const s of [-1, 1]) {
        const wing = s < 0 ? WingL : WingR
        wing.rotation.set(
          s * (0.13 + 0.82 * flap) * run + s * 0.27 * down,
          s * (0.11 + 0.32 * flap) * run,
          run * 0.091
        )
      }
    }
  }
  return { root, update, grip: goat ? [0.13, 0.5, 0] : deer ? [0.28, 0.79, 0] : [0.025, 0.205, 0], scale }
}

// Resolve lateral flex along each section of the fish. The tail travels
// further and later than the head, and kicks harder while evading a pursuit.
function swimmer(tuna) {
  const g = pelagic(tuna ? 'bonito' : 'yellowtail')
  const mat = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.18,
    roughness: 0.31,
    side: T.DoubleSide,
  })
  const root = new T.Mesh(g, mat)
  const scale = tuna ? 1.33 : 0.88
  root.scale.setScalar(scale)
  const pos = g.attributes.position
  const p = pos.array.slice()
  pos.setUsage(T.DynamicDrawUsage)
  if (tuna) immerseShark(root)
  let cycle = 0
  function update(a, m, dt, down, turn) {
    const run = clamp(abs(m.speed) / 3)
    cycle += dt * (7 + run * 13 + 6 * down)
    for (let i = 0; i < pos.count; i++) {
      const x = p[i * 3],
        y = p[i * 3 + 1],
        z = p[i * 3 + 2]
      const bend = (0.405 - x) ** 2
      const u = cycle + x * 6.2
      const sweep = (1 - 0.91 * down) * (0.082 + 0.152 * run) * sin(u)
      pos.setXYZ(
        i,
        x + 0.032 * bend * (1 - cos(u * 2)),
        y + 0.022 * sin(u) * bend,
        z + bend * (sweep - 0.131 * turn)
      )
    }
    pos.needsUpdate = true
    g.computeVertexNormals()
  }
  return { root, update, grip: [0.035, 0.005, 0], scale }
}

// The bite is evaluated on the deformed surface so it stays in contact with
// the mouth as the neck and victim turn. Keep the shader variant constant
// when changing the visitor preference.
function surface(animal) {
  const wound = { value: new T.Vector4() }
  const size = animal.grip[1] > 0.3 ? 0.257 : 0.136
  const finish = { value: 0 }
  animal.root.traverse((o) => {
    if (!o.isMesh) return
    o.frustumCulled = false
    const mat = o.material
    const previous = mat.onBeforeCompile
    const key = mat.customProgramCacheKey()
    mat.customProgramCacheKey = () => key + '-prey'
    mat.onBeforeCompile = (shader, renderer) => {
      previous.call(mat, shader, renderer)
      shader.uniforms.wound = wound
      shader.uniforms.consumed = finish
      shader.fragmentShader =
        'uniform vec4 wound;uniform float consumed;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        if(consumed>.0){
          float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
          if(threshold<consumed)discard;
        }
        if(wound.w>.0){
          vec3 w=(cameraPosition-vViewPosition*mat3(viewMatrix)-wound.xyz)/wound.w;
          float grain=dot(w,vec3(12.,-6.,31.))+.81*sin(w.x*21.+w.y*14.);
          float seam=sin(grain+cos(w.y*17.))*cos(14.*w.x+3.*sin(14.*w.y+10.*w.z));
          float edge=length(w)+.082*seam+.11*cos(14.*w.y+11.*w.z);
          vec3 cut=mix(vec3(.066,.001,.002),vec3(.37,.016,.012),.44+.47*seam+.11*cos(grain*1.6));
          cut+=smoothstep(.68,.83,seam)*vec3(.26,.113,.074);
          cut*=.53+.51*smoothstep(.08,.7,diffuseColor.r);
          diffuseColor.rgb=mix(diffuseColor.rgb,cut,1.-smoothstep(.7,1.3,edge));
        }
      `
        )
    }
  })
  return (mouth, on, fade) => {
    wound.value.set(mouth.x, mouth.y, mouth.z, on * size)
    finish.value = fade
    animal.root.traverse((o) => {
      if (o.isMesh) o.castShadow = fade < 0.42
    })
  }
}

function contactEffects(parent) {
  const group = new T.Group()
  group.name = 'Bite effects'
  parent.add(group)
  group.visible = false
  // Spray falls under gravity on the bank and develops into a trailing
  // cloud underwater. Keep the damage local to the actual bite point.
  let seed = 834
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const point = V(),
    normal = V(),
    gravity = V()
  const drop = new T.Object3D()
  const blood = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ metalness: 0, roughness: 0.64 }),
    220
  )
  blood.name = 'Droplets and tissue'
  blood.instanceMatrix.setUsage(T.DynamicDrawUsage)
  blood.frustumCulled = false
  const bits = Array.from({ length: blood.count }, (_, i) => {
    const flesh = i % 13 === 0
    blood.setColorAt(i, new T.Color(flesh ? 0x913b28 : 0x780818).multiplyScalar(0.56 + rng() * 0.67))
    return {
      flesh,
      start: 0.14 + (i % 3) * 0.39 + 0.12 * rng(),
      x: (rng() - 0.5) * 2.47,
      z: (rng() - 0.5) * 2.47,
      y: 0.14 + rng() * 1.78,
      r: flesh ? 0.005 + rng() * 0.004 : 0.0018 + rng() * 0.0037,
      home: V(),
    }
  })
  group.add(blood)
  const cloudGeo = new T.BufferGeometry(),
    cloudP = [],
    puffs = []
  for (let i = 0; i < 95; i++) {
    const u = rng(),
      a = tau * rng(),
      d = rng() ** 0.62
    puffs.push({
      start: u * 1.35,
      dx: cos(a) * d,
      dz: sin(a) * d,
      dy: rng() - 0.45,
      r: 0.17 + rng() * 0.44,
      home: V(),
    })
    cloudP.push(0, 0, 0)
  }
  cloudGeo.setAttribute('position', new T.Float32BufferAttribute(cloudP, 3).setUsage(T.DynamicDrawUsage))
  cloudGeo.setAttribute(
    'volume',
    new T.BufferAttribute(new Float32Array(puffs.length * 2), 2).setUsage(T.DynamicDrawUsage)
  )
  const cloud = new T.Points(
    cloudGeo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec2 volume;varying float strength;
    void main(){
      strength=volume.y;
      vec4 v=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*v;
      gl_PointSize=clamp(volume.x*850.*projectionMatrix[1][1]/max(.1,-v.z),1.,320.);
    }`,
      fragmentShader: `varying float strength;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float l=length(p)+.04*cos(p.y*14.+p.x*4.)*cos(p.x*23.);
      float d=1.-smoothstep(.025,.48,l);
      gl_FragColor=vec4(.38,.022,.045,d*d*strength);
    }`,
    })
  )
  cloud.name = 'Dispersing plume'
  cloud.frustumCulled = false
  cloud.renderOrder = 4
  group.add(cloud)
  // A subdivided stain follows the terrain or the water surface. The
  // surface stain is wider and breaks up with currents over its lifetime.
  const patch = new T.PlaneGeometry(2.65, 2.65, 18, 18).rotateX(-PI / 2)
  const params = { age: { value: 0 }, fade: { value: 0 }, wet: { value: 0 } }
  const pool = new T.Mesh(
    patch,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: params,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      vertexShader: `varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform float age,fade,wet;varying vec2 st;
      void main(){
        vec2 d=(st-.5)*2.;
        float t=age*wet;
        vec2 uv=d+vec2(sin(d.y*18.+t),cos(d.x*23.-t))*.039;
        float streak=sin(uv.x*31.+uv.y*16.+t)*sin(uv.y*29.-t);
        float r=length(uv*vec2(1.1,.82))+.053*streak+.042*sin(16.*atan(uv.y,uv.x));
        float edge=mix(.12+.23*smoothstep(.0,1.28,age),.11+.53*smoothstep(.0,2.6,age),wet);
        float mask=1.-smoothstep(.4,1.05,r/edge);
        gl_FragColor=vec4(.29+.048*streak,.02,.024,fade*mask*(.88-.38*wet));
      }`,
    })
  )
  pool.name = 'Contact stain'
  pool.frustumCulled = false
  pool.renderOrder = 3
  group.add(pool)
  let last = -1
  function clear() {
    last = -1
    group.visible = false
  }
  function step(a, mouth, fade) {
    const t = a.meal.age,
      h = a.h,
      z = a.meal.z
    const liquid = !!h.ocean || (!!h.wet && ground(h, a.meal.x, z) < 0)
    const first = last < 0 || last > t
    if (first || (last < 0.4 && t >= 0.4)) {
      pool.position.set(mouth.x, 0, mouth.z)
      const p = patch.attributes.position
      for (let i = 0; i < p.count; i++) {
        p.setY(i, liquid ? 0.026 : ground(h, mouth.x - h.x + p.getX(i), mouth.z + p.getZ(i)) + 0.012)
      }
      p.needsUpdate = true
    }
    group.visible = true
    pool.visible = !h.ocean
    params.wet.value = liquid ? 1 : 0
    params.age.value = t
    params.fade.value = fade * smooth((t - 0.4) / 0.25)
    let n = 0
    for (const bit of bits) {
      const u = t - bit.start
      if (u < 0 || u > (liquid ? 1.46 : 0.89)) continue
      if (first || last < bit.start) bit.home.copy(mouth)
      const f = liquid ? 0.33 * (1 - Math.exp(-u * 2)) : u
      gravity.set(bit.x, bit.y, bit.z)
      point.copy(bit.home).addScaledVector(gravity, f)
      point.y -= (liquid ? 0.85 : 4.905) * u * u
      if (!h.ocean && point.y < (liquid ? -0.03 : ground(h, point.x - h.x, point.z))) continue
      const r = bit.r * fade * (1 - smooth((u - (liquid ? 1 : 0.48)) / 0.42))
      drop.position.copy(point)
      drop.scale.set(r, r * (bit.flesh ? 1.73 : 3.45), r * 0.68)
      normal.set(bit.x, bit.y - 9.81 * f, bit.z).normalize()
      drop.quaternion.setFromUnitVectors(drop.up, normal)
      drop.updateMatrix()
      blood.setMatrixAt(n++, drop.matrix)
    }
    blood.count = n
    blood.instanceMatrix.needsUpdate = true
    cloud.visible = liquid
    if (liquid) {
      const { position, volume } = cloudGeo.attributes
      for (const [i, p] of puffs.entries()) {
        const u = t - p.start
        if (u < 0) {
          volume.setXY(i, 0, 0)
          continue
        }
        if (first || last < p.start) p.home.copy(mouth)
        const spread = 0.22 + Math.sqrt(u) * 0.71
        const lift = p.home.y + p.dy * spread
        position.setXYZ(
          i,
          p.home.x + spread * p.dx + 0.1 * sin(u * 3 + p.dz * 5),
          h.ocean ? lift : min(0.095, lift),
          p.home.z + spread * p.dz
        )
        volume.setXY(
          i,
          p.r * spread * (h.ocean ? 0.92 : 0.54),
          (h.ocean ? 0.235 : 0.13) * fade * (1 - smooth(u / 2.7))
        )
      }
      position.needsUpdate = volume.needsUpdate = true
    }
    last = t
  }
  return { clear, step, group }
}

export async function createPreyDisplay(scene, foods) {
  if (!foods.length) return Object.assign(() => {}, { warm() {} })
  const [chicken, deer] = await Promise.all(
    ['chicken', 'deer'].map(
      (id) =>
        foods.includes(id === 'chicken' ? 'Live chicken' : 'Deer') && loadAnimal(id).then((g) => g.scene)
    )
  )
  return preyDisplay(scene, chicken, deer, foods.includes('Goat'))
}

export function preyDisplay(scene, chicken, deer, goat = true) {
  const assets = new Map(
    [
      ['Deer', deer && land(deer, true)],
      ['Goat', goat && land(createGoat(), true, true)],
      ['Live chicken', chicken && land(chicken, false)],
      ['Live fish', swimmer(false)],
      ['Live tuna', swimmer(true)],
    ].filter(([, asset]) => asset)
  )
  const parent = new T.Group()
  parent.name = 'Live prey'
  scene.add(parent)
  const effects = contactEffects(parent)
  for (const [name, asset] of assets) {
    const pose = (asset.pose = new T.Group())
    pose.name = name
    pose.visible = false
    pose.add(asset.root)
    asset.surface = surface(asset)
    parent.add(pose)
  }
  const mouth = V(),
    grab = V(),
    offset = V(),
    neck = new T.Quaternion(),
    q = new T.Quaternion()
  let previous,
    lastYaw = 0,
    turn = 0,
    stamp = 0,
    current
  let toward = 0
  function display(a, rig, bloodEnabled = true) {
    const m = a.meal
    const animal = m?.live ? assets.get(m.food) : null
    if (current && current !== animal) current.pose.visible = false
    if (previous !== m) {
      effects.clear()
      lastYaw = m?.yaw || 0
      stamp = a.time
      turn = 0
      toward = 0
      previous = m
    }
    current = animal
    if (!animal) {
      effects.clear()
      return
    }
    const dt = clamp(a.time - stamp, 0, 0.18)
    stamp = a.time
    const { pose, grip, scale } = animal
    const goat = m.food === 'Goat',
      deer = m.food === 'Deer' || goat,
      fin = m.food === 'Live fish' || m.food === 'Live tuna'
    const eat = m.stage === 'eat',
      u = eat ? a.eat : 0
    const contact = eat && deer && !a.h.wet ? takedown(a) : null
    const down = contact ? contact.fall : smooth(u / (m.bite ? 0.13 : 0.126))
    turn = damp(turn, clamp(angle(m.yaw - lastYaw) / max(0.001, dt), -2, 2), 6, dt)
    lastYaw = m.yaw
    animal.update(a, m, dt, down, turn, contact)
    const fade = m.bite?.swallow ?? smooth((u - (deer ? 0.76 : 0.47)) / 0.23)
    const chew = 1 - (deer ? 0 : fin ? 0.65 : 0.46) * (m.bite?.swallow ?? smooth((u - 0.17) / 0.44))
    pose.visible = fade < 1
    pose.position.set(a.h.x + m.x, m.y, m.z)
    pose.rotation.set(0, -m.yaw, 0, 'YXZ')
    pose.scale.setScalar(chew)
    if (fin) {
      pose.rotation.x = turn * 0.21 + 0.052 * sin(a.time * 3.7)
      pose.rotation.z = 0.062 * sin(a.time * 3)
    }
    if (eat) {
      if (contact) {
        // Rotate about the torso. The imported origin is at hoof level,
        // well outside the body once it rests on its flank.
        const { cx, cy, cz, roll, yaw, pitch, mx, my, mz } = contact
        pose.rotation.set(roll, -yaw, pitch, 'YZX')
        offset.set(0, goat ? 0.54 : 0.78 * scale, 0).applyQuaternion(pose.quaternion)
        pose.position.set(a.h.x + cx, cy, cz).sub(offset)
        mouth.set(a.h.x + mx, my, mz)
      } else {
        rig.feedPoint.getWorldPosition(mouth)
        const close = smooth(u / (goat ? 0.123 : 0.091))
        if (!toward) toward = sin(a.yaw - m.yaw) > 0 ? 1 : -1
        // Let the legs hang under their own weight as the torso is lifted,
        // then fold them alongside the jaw as it turns over on the bank.
        const tuck = sin(PI * a.roll)
        const roll = fin ? 0.85 : goat ? -toward * (0.56 + 0.97 * tuck) : 1.37
        const align = m.bite && !goat ? m.bite.swallow : 0
        q.setFromEuler(
          new T.Euler(
            roll,
            (m.bite ? 0 : -a.yaw) + toward * (fin ? 0.84 : 1.46) * (1 - align),
            0.08 * sin(a.time * 9),
            'YXZ'
          )
        )
        // Stay in the jaw's frame through the shake and inversion. Rotating
        // around the prey's own spine would slip the body through the teeth.
        if (m.bite) q.premultiply(rig.feedPoint.getWorldQuaternion(neck))
        pose.quaternion.slerp(q, down)
        offset
          .set(...grip)
          .multiplyScalar(chew * scale)
          .applyQuaternion(pose.quaternion)
        pose.position.lerp(grab.copy(mouth).sub(offset), close)
        mouth.copy(pose.position).add(offset)
      }
      if (bloodEnabled) effects.step(a, mouth, smooth(u / 0.042) * (1 - smooth((u - 0.57) / 0.42)))
      else effects.clear()
    } else effects.clear()
    animal.surface(mouth, bloodEnabled ? smooth(u / 0.084) : 0, m.bite ? smooth((fade - 0.53) / 0.47) : fade)
  }
  // A hidden startup pass primes the skin/material variants,
  // the imported textures and the particles ahead of the first hunt.
  display.warm = (enabled, x = 0) => {
    for (const { pose } of assets.values()) {
      pose.visible = enabled
      pose.position.set(x, 0, enabled ? -5 : 0)
    }
    effects.group.visible = enabled
    effects.group.position.set(x, 0, enabled ? -5 : 0)
  }
  return display
}
