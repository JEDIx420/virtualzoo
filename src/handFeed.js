import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { smooth } from './simulation.js'

const vec = (...p) => new T.Vector3(...p)
const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, side: T.DoubleSide })
// Fine, matte leather and the cotton weave respond to the same sunlight
// as the animal. Use local coordinates to keep the grain fixed to the cuff.
const cloth = skin.clone()
cloth.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 fabric;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfabric=position;')
  shader.fragmentShader =
    'varying vec3 fabric;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    vec3 tex=floor(fabric*660.);
    float grain=fract(sin(dot(tex,vec3(12.95,78.23,34.45)))*43758.545);
    float crease=sin(203.*fabric.z+91.*fabric.x+3.*sin(47.*fabric.y));
    diffuseColor.rgb*=.78+.23*grain+.09*crease;
  `
    )
}
// Combine the glove seams, articulated fingers and cuff into a single draw.
function builder() {
  const pieces = []
  function add(g, tint) {
    const c = new T.Color(tint),
      colors = []
    for (let i = 0; i < g.attributes.position.count; i++) colors.push(c.r, c.g, c.b)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    pieces.push(g)
  }
  function tube(points, r, tint) {
    const line = new T.CatmullRomCurve3(points.map((p) => vec(...p)))
    add(new T.TubeGeometry(line, 16, r, 9), tint)
  }
  function oval(x, y, z, w, h, d, tint, angle = 0) {
    add(new T.SphereGeometry(1, 16, 12).scale(w, h, d).rotateY(angle).translate(x, y, z), tint)
  }
  const count = () => pieces.reduce((n, g) => n + g.attributes.position.count, 0)
  return { add, tube, oval, count, mesh: () => new T.Mesh(mergeGeometries(pieces), skin) }
}

function glove() {
  const { tube, oval, count, mesh } = builder()
  const hide = 0x965828,
    suede = 0xc78948
  tube(
    [
      [0.57, -0.32, 0.74],
      [0.27, -0.14, 0.32],
      [0.098, -0.034, 0.141],
    ],
    0.071,
    0x495638
  )
  tube(
    [
      [0.235, -0.124, 0.263],
      [0.157, -0.072, 0.18],
      [0.105, -0.047, 0.134],
    ],
    0.074,
    0x323d2b
  )
  tube(
    [
      [0.185, -0.094, 0.218],
      [0.174, -0.082, 0.199],
    ],
    0.077,
    0x756c42
  )
  tube(
    [
      [0.17, -0.078, 0.194],
      [0.146, -0.073, 0.169],
    ],
    0.076,
    0x56603f
  )
  oval(0.129, -0.053, 0.148, 0.069, 0.063, 0.069, hide, 0.62)
  tube(
    [
      [0.14, -0.064, 0.172],
      [0.1, -0.04, 0.132],
      [0.074, -0.027, 0.104],
    ],
    0.059,
    hide
  )
  tube(
    [
      [0.107, -0.044, 0.129],
      [0.086, -0.034, 0.11],
    ],
    0.063,
    0x663d1e
  )
  tube(
    [
      [0.1, -0.041, 0.122],
      [0.098, -0.04, 0.12],
    ],
    0.064,
    0xc8ad7c
  )
  oval(0.061, -0.024, 0.068, 0.049, 0.045, 0.083, hide, 0.61)
  oval(0.042, -0.008, 0.052, 0.047, 0.036, 0.071, suede, 0.58)
  const digits = []
  for (let i = 0; i < 4; i++) {
    digits.push(count())
    const z = 0.004 + i * 0.023,
      x = i * 0.012,
      y = 0.007 - i * 0.005
    const points = [
      [x + 0.043, y - 0.026, z + 0.043],
      [x + 0.001, y - 0.035, z + 0.013],
      [x - 0.019, y - 0.014, z],
      [x - 0.014, y + 0.013, z - 0.002],
      [x + 0.002, y + 0.018, z + 0.003],
    ]
    tube(points, 0.013 - i * 0.00076, i % 2 ? 0xdba567 : suede)
    oval(...points[4], 0.012, 0.011, 0.012, 0xc7945e)
    tube(
      [
        [x - 0.031, y - 0.011, z],
        [x - 0.028, y + 0.002, z],
        [x - 0.021, y + 0.014, z],
      ],
      0.0009,
      0x865731
    )
  }
  digits.push(count())
  tube(
    [
      [0.085, 0.001, 0.09],
      [0.064, 0.022, 0.064],
      [0.038, 0.033, 0.031],
      [0.016, 0.03, 0.004],
    ],
    0.021,
    suede
  )
  oval(0.013, 0.03, 0.001, 0.019, 0.018, 0.026, 0xd7a467, 0.56)
  const object = mesh()
  // Uncurl the four fingers from the stalks as the thumb lifts. All
  // knuckles and their stitched seams share the same release pose.
  const open = object.geometry.attributes.position.clone()
  for (let i = 0; i < digits.length; i++) {
    const thumb = i === 4
    const px = thumb ? 0.081 : 0.016 + i * 0.012
    const py = thumb ? 0.012 : -0.024 - i * 0.005
    for (let j = digits[i]; j < (digits[i + 1] ?? open.count); j++) {
      const x = open.getX(j) - px,
        y = open.getY(j) - py
      const flex = thumb ? -0.48 : (1.12 - i * 0.058) * (0.52 + 0.48 * smooth((y + 0.009) / 0.04))
      const c = Math.cos(flex),
        s = Math.sin(flex)
      const w = smooth((-x + y + 0.015) / 0.045)
      open.setXYZ(
        j,
        px + x + w * (x * (c - 1) - y * s),
        py + y + w * (x * s + y * (c - 1)),
        open.getZ(j) + w * (thumb ? 0.015 : (i - 1.5) * 0.007)
      )
    }
  }
  object.geometry.morphAttributes.position = [open]
  object.updateMorphTargets()
  object.material = cloth
  return object
}

// A bundle runs along local -Z from the palm to the lips. The alternating
// leaflets and grass blades have a raised midrib and a drooping tip.
function bundle(grass, hay, bamboo = false) {
  const { add, tube, mesh } = builder()
  let seed = 373
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const colors = hay
    ? [0xd29739, 0xf0c865, 0xc08837]
    : grass
      ? [0x98b831, 0x5e921c, 0xbbcb58]
      : [0x508c21, 0x367127, 0x91ba38]
  const total = grass ? 46 : bamboo ? 2 : 4
  for (let n = 0; n < total; n++) {
    const x = (rnd() - 0.5) * (grass ? 0.15 : 0.084),
      y = (rnd() - 0.5) * (grass ? 0.17 : 0.096)
    const length = n === 0 ? 0.48 : 0.3 + rnd() * 0.18
    const start = vec(0, 0, 0)
    function leaf(a, b, width, color) {
      const g = new T.PlaneGeometry(1, 1, 2, 9)
      const p = g.attributes.position
      for (let i = 0; i < p.count; i++) {
        const t = Math.floor(i / 3) / 9,
          side = (i % 3) - 1
        const v = a.clone().lerp(b, t)
        const arch = Math.sin(Math.PI * t)
        p.setXYZ(
          i,
          v.x + side * width * arch,
          v.y + arch * (0.03 + width * 0.29 * (1 - Math.abs(side))),
          v.z + side * width * arch * 0.53
        )
      }
      g.computeVertexNormals()
      add(g, color)
    }
    if (grass) leaf(vec(-0.4 * x, -0.4 * y, 0.124), vec(x, y, -length), 0.006, colors[n % 3])
    else {
      const end = vec(x, y, -length)
      tube(
        [
          [-x * 0.2, -y * 0.2, 0.14],
          [0, 0, 0],
          [x * 0.4, y * 0.4, -0.22],
          [x, y, -length],
        ],
        bamboo ? 0.009 : 0.0034,
        bamboo ? 0x9bb137 : 0x807639
      )
      for (let j = 0; j < 7; j++) {
        const base = start.clone().lerp(end, 0.26 + j * 0.087)
        const tip = base
          .clone()
          .add(vec((j % 2 ? -1 : 1) * (0.068 + rnd() * 0.043), rnd() * 0.087 - 0.031, -0.086))
        if (bamboo) tip.z -= 0.073
        leaf(base, tip, bamboo ? 0.012 : 0.023, colors[(j + n) % 3])
      }
    }
  }
  const object = mesh()
  object.material = cloth
  return object
}

export function handFeeding(scene) {
  const palm = glove(),
    twigs = bundle(false, false),
    grass = bundle(true, false),
    hay = bundle(true, true)
  const hand = new T.Group()
  const bamboo = bundle(false, false, true)
  hand.add(palm, twigs, grass, hay, bamboo)
  hand.visible = false
  scene.add(hand)
  const lip = vec(),
    grip = vec(),
    eye = vec(),
    aim = vec(),
    direction = vec()
  const forward = vec(0, 0, -1),
    from = vec(),
    rotation = new T.Quaternion()
  return function draw(a, rig, camera) {
    const m = a.meal
    hand.visible = !!m?.hand && !m.watch
    if (!hand.visible) return
    const b = m.recipient || a
    const x = a.h.x
    const distance = Math.hypot(b.x - m.x, b.z - m.z)
    const near = smooth((5 - distance) / 4.6)
    const enter = smooth(m.elapsed / 0.74) * smooth((3.49 - m.age) / 0.62)
    const extend = smooth((m.elapsed - 0.33) / 0.94) * smooth((2.57 - m.age) / 1.21)
    // The grip stays within arm's reach while the animal crosses the paddock.
    const contact = smooth((m.age + 0.13) / 0.55) * smooth((0.63 - distance) / 0.41) * smooth(b.offer || 0)
    // The first bite takes tension, then the second draws in the base.
    const release = smooth((m.age - 0.54) / 0.52)
    const taken = 0.42 * smooth((m.age - 0.65) / 0.51) + 0.58 * smooth((m.age - 1.12) / 0.81)
    palm.morphTargetInfluences[0] = release * smooth((2.5 - m.age) / 1.05)
    palm.rotation.z = 0.04 * Math.sin(a.time * 2.2) - 0.13 * release
    palm.rotation.y = 0.06 * (1 - extend) + 0.14 * release
    ;(b.rig || rig).feedPoint.getWorldPosition(lip)
    // Keep looking at the muzzle as the head rises at the end of the
    // hand-off, without lowering the camera on every chewing stroke.
    const portrait = camera.aspect < 0.85
    const focus = portrait ? near * 0.84 + 0.12 * contact : near * 0.57 + 0.32 * contact
    eye.set(x - 0.55, m.y + 0.34, 0.051)
    aim.set(x + b.x, b.y + a.h.height * (b.scale || 1), b.z)
    aim.lerp(lip, focus)
    aim.x += (portrait ? 0.21 : 0.071) * focus
    aim.y += (portrait ? 0.015 : 0.111) * focus
    if (a.h.id === 'giraffe') aim.y += (portrait ? 0.056 : 0.098) * focus
    // Frame the approach, then hold the animal’s nose in the centre. Blend
    // both endpoints with the player's live camera so it can resume unchanged.
    from.copy(camera.position)
    rotation.copy(camera.quaternion)
    camera.position.copy(eye)
    camera.lookAt(aim)
    camera.position.lerp(from, 1 - enter)
    camera.quaternion.slerp(rotation, 1 - enter)
    camera.fov += enter * ((portrait ? 73 : 56) - camera.fov)
    camera.updateProjectionMatrix()
    const food = m.food === 'Grass' ? grass : m.food === 'Hay' ? hay : m.food === 'Bamboo' ? bamboo : twigs
    for (const group of [grass, twigs, hay, bamboo]) group.visible = group === food && taken < 0.998
    const drop = portrait ? 0.086 : 0.096
    grip.set(x + 0.073, m.y - drop + 0.009 * Math.sin(a.time * 3.28), -0.71)
    // Loosen the grasp after the first bite. The empty hand falls away
    // independently while the animal pulls the stems free.
    grip.lerp(direction.set(lip.x + 0.118, lip.y - drop, lip.z + 0.417), contact * (1 - taken))
    grip.x += 0.13 * (1 - extend) + 0.066 * release
    grip.y -= 0.51 * (1 - extend)
    grip.z += 0.21 * (1 - extend)
    hand.position.copy(grip)
    direction.set(x, m.y, -1.14).lerp(lip, contact).sub(grip)
    // Keep the tip at the muzzle. The base slides out of the fingers
    // and follows the jaw while the keeper withdraws their hand.
    const length = direction.length()
    // Once released, preserve length independently of the retreating wrist.
    const remaining = (1 - taken) * (length + release * (0.46 - length))
    food.position.copy(direction).multiplyScalar(1 - remaining / Math.max(length, 0.001))
    const width = 1 - 0.34 * contact - 0.62 * taken
    food.scale.set(width, width, remaining / 0.46)
    food.quaternion.setFromUnitVectors(forward, direction.normalize())
    hand.visible = extend > 0.012
  }
}
