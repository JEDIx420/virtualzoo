import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

const { PI, sin, cos, abs, min, max } = Math
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const tau = 2 * PI
const { clamp, smoothstep } = T.MathUtils

// Each bird has its own skeleton. Plumage, skin and the individual flight
// feathers share one draw, including the rows that overlap the wrist hinge.
export const flocks = {
  scarlet: ['Scarlet macaw', 0xc7281c, 0xd93221, 0xc61716, 0xffc318, 0x1069a8, 0xeee6d1, 0xddceb3, 1.04],
  blue: ['Blue-and-gold macaw', 0xe7950e, 0x0a84ae, 0x0d8eb8, 0x139ab5, 0x164279, 0xf6f1e3, 0x232123, 1],
  cobalt: ['Hyacinth macaw', 0x294ba6, 0x183f87, 0x224693, 0x244792, 0x183461, 0xefa707, 0x26252c, 1.1],
  palm: [
    'Sulphur-crested cockatoo',
    0xe6e0d6,
    0xe8e2d8,
    0xebe4d8,
    0xe3dfd1,
    0xced2c6,
    0xbdb7b3,
    0x454242,
    0.83,
  ],
  green: ['Military macaw', 0x68954b, 0x4e873c, 0x638c32, 0x2b9473, 0x155a93, 0xffedd1, 0x25282f, 0.94],
  toucan: ['Toco toucan', 0x151820, 0x171a1c, 0x131b21, 0x1b2026, 0x182029, 0xf38b12, 0xf19912, 0.78],
  rainbow: ['Rainbow lorikeet', 0xe97f19, 0x313f94, 0x58a33a, 0x3e8038, 0x225f76, 0xc63b1e, 0xf7591b, 0.52],
  condor: ['Andean condor', 0x232223, 0x1d1c1b, 0x292825, 0xe7e0cf, 0x171719, 0x90594b, 0xc6b18e, 2.16, 3.16],
  griffon: [
    'Eurasian griffon',
    0xb78f66,
    0x86634c,
    0xb4926f,
    0x7a5a3d,
    0x3c3129,
    0xd6c8b1,
    0x987a58,
    1.86,
    2.65,
  ],
  king: ['King vulture', 0xe3d7b9, 0xdad2bd, 0xeee5d1, 0xbcb6ac, 0x202126, 0xdb5724, 0xe47f11, 1.43, 1.94],
  beard: [
    'Bearded vulture',
    0xd99d54,
    0x373637,
    0x393838,
    0x494743,
    0x29282c,
    0xe7b271,
    0x4a4744,
    1.92,
    2.82,
  ],
}

const plumage = new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.75 })
plumage.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'attribute float down; varying vec3 quill;\n' +
    shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  quill=vec3(uv,down);`
    )
  shader.fragmentShader =
    'varying vec3 quill;\n' +
    shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
  vec2 q=quill.xy;
  // Keep the fine barbs anchored in bind-space as wings flex. Fade each
  // scale with its pixel footprint to avoid shimmering during a fly-over.
  vec2 footprint=fwidth(q);
  float detail=1.-smoothstep(.019,.057,max(footprint.x,footprint.y));
  float edge=abs(q.x-.5);
  float density=1.-smoothstep(.004,.022,footprint.y+.235*footprint.x);
  float shaft=1.-smoothstep(.005,.022+footprint.x*.1,edge);
  float vellum=sin(267.*(q.y-.235*edge)+.3*sin(324.*q.x));
  float vane=sin(64.*q.x+8.*q.y)*.028 + .052*sin(139.*q.x+71.*q.y);
  float undercoat=.11*sin(38.*q.x+2.*sin(16.*q.y))+.053*sin(129.*q.x+11.*q.y);
  float row=q.y*17. + .29*sin(31.42*q.x+.28*sin(q.y*28.));
  float fringe=q.x*27.+.5*floor(row)+.34*sin(17.*q.y+75.4*q.x);
  float scallop=smoothstep(.05,.5,abs(fract(fringe)-.5));
  float tip=fract(row-.42*scallop);
  float fibre=sin(583.*q.x+3.*sin(84.*q.y))*.13+sin(812.*q.x-85.*q.y)*.09;
  float seam=.047-.28*smoothstep(.68,.99,tip);
  float grain=quill.z>.9 ? (vellum*.167+.27*shaft)*density + vane*detail
    :quill.z>.1 ? (seam+undercoat+fibre*density)*detail : .48*undercoat*detail;
  diffuseColor.rgb*=1.+grain;`
    )
}

class Skin {
  constructor() {
    this.frames = []
    this.xyz = []
    this.tint = []
    this.uv = []
    this.joints = []
    this.weights = []
    this.down = []
    this.faces = []
    this.fixed('Base', null, 0, 0, 0)
  }
  fixed(name, parent, x, y, z) {
    const joint = new T.Bone()
    joint.name = name
    const point = v(x, y, z)
    joint.position.copy(point)
    if (parent) {
      parent.joint.add(joint)
      joint.position.sub(parent.point)
    }
    const frame = { joint, point, index: this.frames.length }
    this.frames.push(frame)
    return frame
  }
  surface(rows, cols, joint, colour, down, fn) {
    const base = this.down.length
    const tint = new T.Color()
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const u = i / rows,
          w = j / cols,
          [p, shade = 1, c = colour] = fn(u, w)
        const [a, b = a, mix = 0] = typeof joint === 'function' ? joint(p) : [joint]
        this.xyz.push(p.x, p.y, p.z)
        tint.set(c).multiplyScalar(max(0.12, shade))
        this.tint.push(tint.r, tint.g, tint.b)
        this.uv.push(w, u)
        this.down.push(down)
        this.joints.push(a.index, b.index, 0, 0)
        this.weights.push(1 - mix, mix, 0, 0)
        if (i && j) {
          const k = base + i * (cols + 1) + j
          this.faces.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1)
        }
      }
  }
  // Cubic profile of a trunk, neck or bill, with a movable vertical axis.
  loft(frame, c, sections, n = 16, t = 0, shade = () => 1, pointColour = null) {
    const point = (i, k) => sections[clamp(i, 0, sections.length - 1)][k]
    const slices = sections.length - 1
    const sample = (u, k) => {
      const j = min(slices - 1, Math.floor(u * slices)),
        f = u * slices - j
      return cubic(point(j - 1, k), point(j, k), point(j + 1, k), point(j + 2, k), f)
    }
    this.surface(slices * 2, n, frame, c, t, (u, w) => {
      const a = tau * w
      const p = v(
        sample(u, 0),
        sample(u, 1) + cos(a) * max(0.00003, sample(u, 2)),
        sin(a) * max(0.00003, sample(u, 3))
      )
      return [p, shade(u, cos(a), w), pointColour?.(u, cos(a), w) ?? c]
    })
  }
  oval(frame, c, x, y, z, rx, ry, rz, angle = 0, n = 12, t = 0) {
    this.surface(Math.ceil(n * 0.57), n, frame, c, t, (u, w) => {
      const a = PI * u,
        b = tau * w,
        dx = -rx * cos(a),
        dy = ry * sin(a) * cos(b)
      return [
        v(
          x + dx * cos(angle) - dy * sin(angle),
          y + dx * sin(angle) + dy * cos(angle),
          z + rz * sin(a) * sin(b)
        ),
        0.9 + 0.12 * cos(b) + 0.035 * sin(a),
      ]
    })
  }
  cord(frame, c, coords, radii, n = 6, folds = false) {
    const pts = coords.map((a) => v(...a))
    const path = new T.CatmullRomCurve3(pts)
    const steps = (folds ? 6 : 2) * (pts.length - 1)
    const axis = path.computeFrenetFrames(steps, false)
    this.surface(steps, n, frame, c, 0, (u, w) => {
      const r = u * (radii.length - 1),
        j = Math.floor(r),
        k = Math.round(u * steps),
        a = tau * w
      const fold = folds ? sin(74 * u + 0.92 * sin(a * 3) + sin(14 * u)) + 0.44 * sin(39 * u + cos(a * 3)) : 0
      const width = (radii[j] + ((radii[j + 1] ?? radii[j]) - radii[j]) * (r - j)) * (1 + 0.042 * fold)
      return [
        path
          .getPoint(u)
          .addScaledVector(axis.normals[k], width * cos(a))
          .addScaledVector(axis.binormals[k], width * sin(a)),
        0.93 + 0.11 * cos(a) + 0.14 * fold,
      ]
    })
  }
  feather(frame, c, a, b, across, width, arch = 0.006, tip = 1, fingers = false) {
    const p = v(...a),
      d = v(...b).sub(p),
      span = v(...across).normalize()
    const normal = v().crossVectors(span, d).normalize()
    if (normal.y < 0) normal.negate()
    this.surface(fingers ? 6 : 4, 4, frame, c, 1, (u, w) => {
      const s = 2 * w - 1,
        taper = u > 0.73 ? smoothstep(u, 0.73, 1) : 0
      const side = (0.28 + 0.72 * min(u * 4, 1)) * (1 - taper * 0.75)
      const offset = width * s * side
      const position = p
        .clone()
        .addScaledVector(d, u)
        .addScaledVector(span, offset)
        .addScaledVector(normal, arch * (sin(PI * u) + 0.62 * (1 - s * s)))
      return [position, (0.59 + 0.43 * smoothstep(u, 0, 0.72)) * (1 - 0.23 * s * s) * (1 + (tip - 1) * u)]
    })
  }
  build() {
    const geo = new T.BufferGeometry()
    for (const [key, array, count] of [
      ['position', this.xyz, 3],
      ['color', this.tint, 3],
      ['uv', this.uv, 2],
      ['skinWeight', this.weights, 4],
      ['down', this.down, 1],
    ])
      geo.setAttribute(key, new T.Float32BufferAttribute(array, count))
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.joints, 4))
    geo.setIndex(this.faces)
    geo.computeVertexNormals()
    const mesh = new T.SkinnedMesh(geo, plumage)
    mesh.add(this.frames[0].joint)
    mesh.bind(new T.Skeleton(this.frames.map((f) => f.joint)))
    mesh.castShadow = mesh.receiveShadow = true
    return mesh
  }
}
function cubic(a, b, c, d, t) {
  const m = (c - a) / 2,
    n = (d - b) / 2
  return b + t * (m + t * (3 * (c - b) - 2 * m - n + t * (2 * (b - c) + m + n)))
}

// The flight and perching postures have different folds to the mantle,
// individual primaries and alula. They use the same neck and jaw pivots.
const templates = new Map()
function sculpt(id, flight) {
  const [name, breast, back, cover, middle, primary, face, bill, size, span] = flocks[id]
  const vulture = !!span,
    toucan = id === 'toucan',
    cockatoo = id === 'palm'
  const black = 0x171719,
    grey = 0x706962,
    ivory = 0xe3d5b2
  const model = new Skin(),
    base = model.frames[0]
  const body = model.fixed('Breast', base, 0, 0.135, 0)
  const neck = model.fixed('Throat', body, 0.092, 0.285, 0)
  const hx = flight ? (vulture ? 0.29 : 0.226) : vulture ? 0.209 : 0.137
  const hy = flight ? 0.291 : vulture ? (id === 'condor' ? 0.421 : 0.452) : 0.396
  const head = model.fixed('Crown', neck, hx, hy, 0)
  const jaw = model.fixed('Beak', head, hx + 0.051, hy - 0.026, 0)
  const tail = model.fixed('Fan', body, -0.164, flight ? 0.21 : 0.145, 0)
  const wings = [-1, 1].map((s) => {
    const upper = model.fixed('Shoulder' + s, body, 0.063, 0.287, s * 0.077)
    const wrist = model.fixed('Wrist' + s, upper, 0.068, 0.305, s * 0.355)
    return { s, upper, wrist }
  })
  const mantle = (u, y) => 1 + 0.11 * y + 0.04 * sin(28 * u)
  const bodyColour = (u, y) => (y > 0.27 ? back : id === 'rainbow' && u < 0.51 ? 0x3f8e35 : breast)
  const torso = flight
    ? [
        [-0.302, 0.224, 0, 0],
        [-0.173, 0.216, 0.065, 0.064],
        [-0.072, 0.224, 0.097, 0.095],
        [0.064, 0.226, 0.111, 0.105],
        [0.146, 0.234, 0.095, 0.086],
        [0.201, 0.255, 0.065, 0.057],
        [0.244, 0.288, 0, 0],
      ]
    : [
        [-0.23, 0.081, 0, 0],
        [-0.15, 0.143, 0.053, 0.056],
        [-0.048, 0.191, 0.101, 0.088],
        [0.047, 0.23, 0.126, 0.111],
        [0.119, 0.258, 0.104, 0.09],
        [0.167, 0.285, 0.067, 0.058],
        [0.178, 0.303, 0, 0],
      ]
  model.loft(body, breast, torso, 22, 0.5, mantle, bodyColour)
  // The primary layer crosses the rump before fanning. Longer central
  // rectrices distinguish the macaws and the wedge tail of a lammergeier.
  const length = vulture ? (id === 'beard' ? 0.39 : 0.246) : toucan ? 0.279 : cockatoo ? 0.232 : 0.478
  for (let i = -5; i <= 5; i++) {
    const w = i / 5,
      a = abs(w)
    const l = length * (1 - a ** 1.3 * (vulture ? 0.13 : toucan ? 0.07 : 0.38))
    const x = flight ? -0.18 - l : -0.139 - l * (vulture ? 0.92 : 0.63)
    const y = flight ? 0.237 - 0.017 * a : 0.145 - l * (vulture ? 0.34 : 0.794) - 0.01 * a
    const c =
      id === 'scarlet' && a < 0.63 ? breast : cockatoo ? 0xe2dfce : id === 'rainbow' ? 0x387039 : primary
    model.feather(
      tail,
      c,
      [-0.106, flight ? 0.22 : 0.177, w * 0.045],
      [x, y, w * (vulture ? (flight ? 0.119 : 0.093) : 0.069)],
      [0, 0, 1],
      vulture ? 0.019 : 0.015,
      0.005,
      0.79,
      true
    )
  }

  // Layer the greater and lesser coverts over the secondaries. A flying
  // wing has a rigid leading edge and splayed, cambered primary vanes.
  for (const { s, upper, wrist } of wings) {
    if (flight) {
      const half =
        ((span || { scarlet: 1.14, cobalt: 1.29, toucan: 0.87, palm: 0.98, rainbow: 0.92 }[id] || 1.13) /
          size) *
        0.5
      const bind = (p) => [upper, wrist, smoothstep(abs(p.z), 0.274, 0.404)]
      const outline = [
        [0.053, 0.303, 0.056, 0.098, 0.134],
        [0.144, 0.307, 0.041, 0.145, 0.146],
        [0.26, 0.318, 0.039, 0.131, 0.121],
        [0.35, 0.311, 0.032, 0.146, 0.101],
        [half * 0.78, 0.298, 0.023, 0.124, 0.072],
        [half * 0.96, 0.29, 0.004, 0.036, 0.002],
      ]
      model.surface(11, 10, bind, cover, 0.5, (u, w) => {
        const j = min(4, Math.floor(5 * u)),
          f = 5 * u - j
        const [z, y, r, x, width] = outline[j].map((n, k) => n + f * (outline[j + 1][k] - n))
        const a = tau * w
        return [v(x - width * (1 + cos(a)), y + s * r * sin(a), z * s), 1 + 0.25 * s * sin(a)]
      })
      for (let i = 0; i < 18; i++) {
        const f = i / 17,
          outer = smoothstep(f, 0.52, 1)
        const root = 0.065 + f * (half * 0.74 - 0.065)
        const endZ = Math.min(half, root + 0.032 + outer * 0.25) * s
        const endX = 0.102 - 0.435 * (1 - outer * 0.8) + 0.05 * sin(f * PI) + 0.026 * f
        const c = id === 'condor' && i < 10 ? middle : primary
        model.feather(
          bind,
          c,
          [0.076, 0.309 - 0.036 * f, s * root],
          [endX, 0.217 + 0.018 * sin(PI * f) - 0.038 * outer, endZ],
          [outer, 0, s * (1 - outer)],
          0.033 + 0.017 * outer,
          0.012,
          1,
          true
        )
      }
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 15; i++) {
          const f = i / 14,
            outer = smoothstep(f, 0.5, 1)
          const z = 0.064 + f * (half * 0.76 - 0.064)
          const colour = row === 0 ? middle : cover
          model.feather(
            bind,
            colour,
            [0.119, 0.332 - 0.03 * f + row * 0.009, s * z],
            [
              -0.166 + row * 0.088 + 0.154 * outer,
              0.28 + 0.025 * row - 0.025 * f,
              s * min(half * 0.95, z + 0.022 + 0.105 * outer),
            ],
            [outer * 0.56, 0, s],
            0.033,
            0.009,
            1.09
          )
        }
      }
    } else {
      // Resting flight feathers leave a tapered edge above the tail.
      const side = (u, w) => {
        const q = -0.241 + u * 0.36
        const y = 0.19 + 0.13 * u + 0.087 * sin(PI * u) * cos(tau * w)
        return [
          v(q, y, s * (0.055 + 0.029 * u + 0.039 * sin(PI * u) * sin(tau * w))),
          1 + 0.13 * cos(tau * w),
        ]
      }
      model.surface(12, 14, upper, cover, 0.5, side)
      for (let row = 0; row < 4; row++) {
        const pieces = [9, 10, 10, 9][row]
        const c = [primary, middle, cover, cover][row]
        for (let j = 0; j < pieces; j++) {
          const f = j / (pieces - 1)
          const arc = sin(f * PI)
          const x = 0.019 + 0.029 * row - 0.064 * f
          const y = 0.186 + 0.137 * f + 0.002 * row
          const dx = [0.343, 0.224, 0.157, 0.088][row] * (0.91 + 0.12 * arc)
          const dy = [0.171, 0.103, 0.057, 0.033][row]
          const z = 0.077 + arc * 0.036 + 0.005 * row
          model.feather(
            upper,
            c,
            [x, y, s * z],
            [x - dx, y - dy + 0.006 * sin(0.7 * j), s * (z - 0.025 + row * 0.012)],
            [0.51, -1, 0],
            0.024 + 0.002 * arc,
            s * 0.007,
            1.07,
            true
          )
        }
      }
    }
  }

  // S-curved neck with a folded ruff at the base in large scavengers.
  const throat = vulture
    ? face
    : toucan
      ? 0xf2ecda
      : id === 'blue'
        ? 0xeca211
        : id === 'rainbow'
          ? 0x43823c
          : back
  if (vulture) {
    const bend = flight ? [0.197, 0.278, 0] : [0.119, 0.361, 0]
    model.cord(
      neck,
      face,
      [[0.053, 0.258, 0], [0.092, 0.318, 0], bend, [hx - 0.054, hy - 0.026, 0], [hx, hy, 0]],
      [0.074, 0.064, 0.049, 0.046, 0.041],
      16,
      id === 'condor' || id === 'king'
    )
    const collar = id === 'king' ? 0x37343a : id === 'beard' ? back : ivory
    model.oval(body, collar, 0.093, 0.315, 0, 0.099, 0.047, 0.107, -0.34, 16, 0.5)
    for (let i = 0; i < 37; i++) {
      const a = i * 2.4,
        x = 0.094 + 0.072 * cos(a),
        z = 0.084 * sin(a)
      model.feather(
        body,
        collar,
        [x, 0.348 - 0.013 * cos(a), z],
        [x + 0.049 * cos(a), 0.299 - 0.03 * cos(a) + 0.008 * cos(a * 5), z + 0.025 * sin(a)],
        [sin(a), 0.025, -cos(a)],
        0.017,
        0.007
      )
    }
  } else {
    model.oval(
      neck,
      throat,
      (0.082 + hx) / 2,
      (0.247 + hy) / 2,
      0,
      flight ? 0.119 : 0.127,
      0.083,
      0.089,
      flight ? 0.18 : 1.1,
      19,
      0.5
    )
    if (id === 'blue') model.oval(neck, black, hx + 0.035, hy - 0.065, 0, 0.048, 0.02, 0.054, 0.9, 16)
  }

  const radius = vulture ? 0.058 : toucan ? 0.073 : 0.081
  const skull = vulture ? face : back
  model.oval(head, skull, hx, hy, 0, radius * 1.13, radius * 0.94, radius * 0.965, 0.06, 18, 0.5)
  if (id === 'blue' || id === 'green')
    model.oval(
      head,
      id === 'blue' ? 0x288b5a : 0xab1d19,
      hx + 0.04,
      hy + 0.041,
      0,
      0.041,
      0.029,
      0.054,
      -0.5,
      16,
      0.5
    )
  if (vulture) {
    if (id === 'condor') {
      const caruncle = [
        [-0.04, 0.039, 0, 0],
        [-0.018, 0.056, 0.013, 0.009],
        [0.022, 0.053, 0.027, 0.012],
        [0.049, 0.046, 0.03, 0.013],
        [0.068, 0.034, 0.028, 0.011],
        [0.073, 0.013, 0.003, 0.004],
      ]
      model.loft(
        head,
        0x834742,
        caruncle.map(([x, y, h, w]) => [hx + x, hy + y, h, w]),
        14,
        0,
        (u, y) => 0.86 + 0.05 * y + 0.16 * sin(45 * u)
      )
      model.oval(head, 0x905451, hx + 0.001, hy - 0.048, 0, 0.044, 0.027, 0.027, 0.23, 13)
      model.oval(head, 0x794141, hx + 0.024, hy - 0.048, 0, 0.025, 0.034, 0.016, 0.28, 13)
    }
    if (id === 'king') {
      model.oval(head, 0x342c37, hx - 0.013, hy + 0.016, 0, 0.054, 0.051, 0.06, 0, 17)
      model.oval(head, 0xd44919, hx + 0.042, hy + 0.016, 0, 0.036, 0.04, 0.042, 0.18, 12)
      for (let j = 0; j < 4; j++)
        model.oval(
          head,
          0xf1a21a,
          hx + 0.074,
          hy + 0.031,
          0.007 * (j - 1.5),
          0.019,
          0.012 + 0.006 * sin(j),
          0.007,
          0,
          10
        )
    }
    if (id === 'beard') {
      for (let j = -3; j <= 3; j++)
        model.feather(
          head,
          black,
          [hx + 0.08, hy - 0.028, j * 0.004],
          [hx + 0.078, hy - 0.081 + 0.003 * abs(j), j * 0.007],
          [0, 0, 1],
          0.006,
          0.002
        )
    }
  }
  const crest = model.fixed('Crest', head, hx + 0.02, hy + 0.05, 0)
  if (cockatoo) {
    for (let i = 0; i < 11; i++) {
      const n = (i - 5) / 5
      model.feather(
        crest,
        0xffcd13,
        [hx + 0.031, hy + 0.053, n * 0.023],
        [hx - 0.134 + 0.033 * n * n, hy + 0.131 - 0.025 * n * n, n * 0.028],
        [0, 1, 0],
        0.017,
        0.007
      )
    }
  }

  // The lids move with the skull. Scale each eye toward its centre line
  // for a blink, leaving the feathered brow and bare cheek patch intact.
  const eyes = model.fixed('Eyes', head, hx, hy + radius * 0.12, 0)
  for (const side of [-1, 1]) {
    // Each eye is set in a patch of bare skin or a coloured eye ring.
    const eyeY = hy + radius * 0.12,
      eyeX = hx + radius * 0.33,
      eyeZ = radius * (vulture ? 0.872 : cockatoo || id === 'rainbow' || id === 'cobalt' ? 0.886 : 0.93)
    if (['green', 'scarlet', 'blue'].includes(id)) {
      model.oval(head, face, hx + 0.027, hy - 0.008, side * 0.057, 0.054, 0.046, 0.025, 0.28, 18)
      for (let j = 0; j < 4; j++) {
        const l = hy - 0.032 + 0.007 * j
        model.cord(
          head,
          id === 'blue' ? black : back,
          [
            [hx - 0.006, l - 0.004, side * 0.071],
            [hx + 0.015, l, side * (0.077 + 0.0012 * j)],
            [hx + 0.042, l - 0.001, side * (0.079 + 0.0006 * j)],
            [hx + 0.062, l, side * 0.07],
          ],
          [0.0001, 0.001, 0.0013, 0.0001],
          4
        )
      }
    } else if (toucan) {
      model.oval(head, face, hx + 0.035, hy + 0.002, side * 0.06, 0.032, 0.027, 0.015, 0, 16)
    } else if (id === 'beard') {
      model.oval(head, black, hx + 0.019, eyeY, side * 0.053, 0.049, 0.009, 0.007, 0.12, 13)
    }
    if (vulture) {
      const brow = id === 'beard' ? black : id === 'king' ? 0x272330 : face
      model.oval(
        head,
        brow,
        eyeX - 0.004,
        eyeY + 0.012,
        side * (eyeZ - 0.003),
        0.023,
        0.009,
        0.008,
        -0.19,
        14,
        0.5
      )
    }
    const rim = toucan
      ? 0x4a99e7
      : id === 'cobalt'
        ? 0xffbe05
        : id === 'beard'
          ? 0xd62724
          : vulture
            ? black
            : 0x514639
    const sclera = id === 'king' ? ivory : id === 'condor' ? 0x5b372b : !vulture ? ivory : 0xb68540
    model.oval(eyes, rim, eyeX, eyeY, side * (eyeZ + 0.003), 0.0104, 0.009, 0.0042, 0.05, 14)
    model.oval(eyes, sclera, eyeX, eyeY, side * (eyeZ + 0.006), 0.0073, 0.007, 0.005, 0, 12)
    model.oval(eyes, 0x080a0d, eyeX + 0.001, eyeY, side * (eyeZ + 0.009), 0.0049, 0.0049, 0.0035, 0, 12)
    model.oval(
      eyes,
      0xfff8e3,
      eyeX + 0.0032,
      eyeY + 0.0027,
      side * (eyeZ + 0.012),
      0.00118,
      0.00118,
      0.001,
      0,
      7
    )
    if (id === 'cobalt')
      model.oval(head, face, hx + 0.065, hy - 0.04, side * 0.043, 0.014, 0.028, 0.022, -0.6, 14)
  }

  // Separate tomia allow calls and the little bill adjustments after them.
  const upper = toucan
    ? [
        [0.041, 0.002, 0.019, 0.03],
        [0.079, 0.002, 0.055, 0.041],
        [0.16, 0.004, 0.053, 0.034],
        [0.231, -0.011, 0.034, 0.021],
        [0.254, -0.026, 0.017, 0.011],
        [0.263, -0.05, 0.001, 0],
      ]
    : vulture
      ? [
          [0.031, -0.007, 0.014, 0.023],
          [0.065, -0.004, 0.019, 0.022],
          [0.107, -0.008, 0.022, 0.018],
          [0.129, -0.022, 0.015, 0.011],
          [0.133, -0.046, 0.001, 0.001],
        ]
      : [
          [0.051, 0, 0.026, 0.032],
          [0.081, 0.001, 0.039, 0.045],
          [0.117, -0.008, 0.036, 0.033],
          [0.135, -0.036, 0.022, 0.02],
          [0.128, -0.076, 0.001, 0.001],
        ]
  const lower = toucan
    ? [
        [0.055, -0.038, 0.016, 0.027],
        [0.096, -0.055, 0.017, 0.032],
        [0.19, -0.05, 0.011, 0.022],
        [0.253, -0.047, 0.001, 0.001],
      ]
    : vulture
      ? [
          [0.031, -0.024, 0.011, 0.017],
          [0.065, -0.028, 0.009, 0.017],
          [0.116, -0.03, 0.004, 0.008],
          [0.129, -0.034, 0.001, 0],
        ]
      : [
          [0.055, -0.036, 0.014, 0.031],
          [0.081, -0.047, 0.025, 0.033],
          [0.11, -0.047, 0.014, 0.024],
          [0.123, -0.049, 0.001, 0],
        ]
  const origin = ([x, y, ry, rz]) => [x + hx, y + hy, ry, rz]
  model.loft(
    head,
    bill,
    upper.map(origin),
    18,
    0,
    (u, y) => 0.68 + 0.32 * y + 0.12 * sin(PI * u),
    (u) => (toucan && (u < 0.24 || u > 0.624) ? black : bill)
  )
  model.loft(
    jaw,
    toucan ? 0xdb7115 : id === 'scarlet' ? black : bill,
    lower.map(origin),
    12,
    0,
    (u, y) => 0.62 + 0.24 * y
  )
  for (const side of [-1, 1]) {
    if (!toucan)
      model.oval(
        head,
        black,
        hx + (vulture ? 0.079 : 0.089),
        hy + (vulture ? 0.001 : 0.021),
        side * (vulture ? 0.019 : 0.038),
        0.006,
        0.0028,
        0.002,
        0,
        8
      )
    const lateral = side * 0.05
    if (flight) {
      model.cord(
        base,
        grey,
        [
          [0.009, 0.168, lateral],
          [-0.046, 0.12, lateral],
          [-0.153, 0.149, lateral],
        ],
        [0.022, 0.011, 0.006]
      )
    } else {
      model.oval(base, breast, -0.038, 0.119, lateral, 0.038, 0.052, 0.037, -0.42, 13, 0.5)
      model.cord(
        base,
        grey,
        [
          [-0.016, 0.164, lateral],
          [-0.061, 0.089, lateral],
          [-0.018, 0.023, lateral],
          [0.002, 0.008, lateral],
        ],
        [0.022, 0.02, 0.012, 0.011]
      )
      for (let j = 0; j < 4; j++) {
        const s = j < (vulture ? 3 : 2) ? 1 : -1,
          reach = (0.047 + (j % 2) * 0.012) * s
        const z = lateral + side * (j - 1.5) * 0.015
        model.cord(
          base,
          grey,
          [
            [0, 0.011, lateral],
            [reach * 0.42, 0.012, z],
            [reach, -0.013, z],
            [reach * 1.09, -0.032, z],
          ],
          [0.008, 0.0075, 0.006, 0.005]
        )
        model.cord(
          base,
          black,
          [
            [reach * 1.09, -0.032, z],
            [reach, -0.049, z],
            [reach * 0.65, -0.064, z],
          ],
          [0.005, 0.004, 0.0006]
        )
      }
    }
  }
  const rig = model.build()
  rig.name = name
  rig.scale.setScalar(size)
  return rig
}

export function birdRig(id, flight = false) {
  const key = id + (flight ? '-air' : '-roost')
  if (!templates.has(key)) {
    const model = sculpt(id, flight)
    model.boundingSphere = new T.Sphere(v(0, 0.24, 0), flight ? 0.96 : 0.82)
    templates.set(key, model)
  }
  const root = clone(templates.get(key))
  const [, body, neck, head, jaw, tail, left, tipL, right, tipR, crest, eyes] = root.skeleton.bones
  const big = !!flocks[id][9]
  const hz = big ? 1.31 + (2.21 - flocks[id][8]) * 0.61 : 3.39 / flocks[id][8] ** 0.72
  function pose(t, bank = 0, voice = 0, climb = 0, night = 0, flare = 0, fold = 0) {
    const nod = sin(t * 1.63 + 0.16 * sin(t * 3.8))
    if (flight) {
      const stroke = tau * hz * t + 0.47 * sin(t * 1.86)
      // Climbing calls for longer powered bouts. Let descending birds
      // glide, then flare with raised primaries and spread the tail.
      const drive = cos(t * (big ? 0.83 : 1.48) + sin(t * 0.85) + 0.73 * sin(0.357 * t))
      const effort = smoothstep(drive + 2.99 * climb + 0.45 * flare, big ? 0.27 : -0.78, big ? 0.94 : -0.16)
      const amplitude = (big ? 0.035 : 0.15) + (big ? 0.49 : 0.67) * effort
      const beat = amplitude * sin(stroke) * (1 - fold)
      body.rotation.z = 0.038 * sin(stroke - 1.1) * effort - 0.008 + 0.49 * fold
      neck.rotation.z = -body.rotation.z - 0.062 + 0.037 * nod - climb * 0.63
      head.rotation.y = bank * 0.32
      head.rotation.z = -0.11 + 0.028 * sin(0.7 * t)
      tail.rotation.y = 0.36 * bank
      tail.rotation.z = 0.094 + 0.039 * nod - 0.12 * beat + 0.18 * flare
      tail.scale.z = 1 + 0.31 * flare - 0.35 * fold
      for (const [s, arm, tip] of [
        [-1, left, tipL],
        [1, right, tipR],
      ]) {
        arm.rotation.x = -s * (0.118 + beat + 0.083 * s * bank + 0.55 * flare * (1 - fold))
        arm.rotation.y = s * (0.043 * nod - 0.12 * beat - 1.235 * fold)
        arm.rotation.z = -0.13 * amplitude * cos(stroke)
        tip.rotation.x = -s * (0.36 * amplitude * sin(stroke - 1.13) - 0.053)
        tip.rotation.y =
          -s * (0.024 + 0.33 * amplitude * smoothstep(cos(stroke - 0.34), -0.22, 0.84) + 0.35 * fold)
        tip.rotation.z = 0.184 * amplitude * cos(stroke - 0.7)
      }
      return
    }
    // Resting birds tuck the head in the mantle and blink for longer.
    // Offset their waking glances. A call still lifts the speaker's head.
    const doze =
      night *
      (1 - smoothstep(voice, 0, 0.13)) *
      smoothstep(sin(t * 0.317 + 0.5 * sin(t * 0.179)), -0.997, -0.62)
    const awake = 1 - doze
    const blink = Math.cos(1.7 * t + 0.25 * sin(4.34 * t))
    eyes.scale.y = 1 - 0.96 * max(doze, smoothstep(blink, 0.996, 0.99991))
    const preen = doze + 0.947 * awake * smoothstep(sin(t * 0.344 + 0.69 * sin(0.145 * t)), 0.875, 0.997)
    const glance = awake * Math.tanh(4.1 * (0.67 * sin(t * 0.74) + 0.45 * cos(t * 1.1) + 0.16 * nod))
    const stretch = awake * smoothstep(cos(0.42 * t + 0.73 * sin(0.218 * t)), 0.875, 0.997)
    const chirp = Math.max(
      voice,
      awake * 0.45 * smoothstep(sin(t * 1.36), 0.86, 0.99) * (0.55 + 0.45 * sin(t * 22))
    )
    crest.rotation.z = -(0.29 * stretch + 0.18 * chirp + 0.06 * nod)
    body.rotation.x = 0.039 * sin(0.83 * t) + 0.027 * nod
    body.rotation.z = 0.009 * cos(t * 3.37) + 0.021 * nod - 0.07 * preen
    neck.rotation.z = 0.09 * nod + 0.05 * stretch - 0.096 * preen
    neck.rotation.y = 0.16 * glance + 0.36 * preen
    head.rotation.y = glance * 0.53 * (1 - preen) + 1.64 * preen
    head.rotation.z = 0.08 * sin(2.71 * t) + 0.08 * chirp - 0.28 * abs(glance) - 0.36 * preen
    head.rotation.x = 0.17 * glance * cos(t * 0.84) + preen * 0.23
    jaw.rotation.z = -(big ? 0.089 : 0.18) * max(chirp, 0.49 * awake * preen * (sin(14 * t) + 1))
    tail.rotation.z = 0.04 * sin(t * 1.42) + 0.077 * stretch
    tail.rotation.y = 0.06 * cos(t * 0.84) + 0.08 * glance
    left.rotation.y = -0.235 * stretch - 0.083 * preen
    right.rotation.y = 0.12 * stretch + 0.183 * preen
    left.rotation.z = -0.179 * stretch + 0.024 * nod
    right.rotation.z = -0.07 * stretch - 0.02 * nod
  }
  return { root, pose }
}
