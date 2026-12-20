import * as T from 'three'

// A right-handed grip. Sculpt in millimetres around the stalks, with the
// thumb on the far side of the bundle and the little finger nearest us.
// All three poses share topology. Sections narrow between the knuckles, widen
// at the pads and roll from the backs of the fingers into the fingertips.
const { sin, cos, PI, abs } = Math
const arc = 2 * PI
const axis = new T.Vector3(0.24, -0.18, 0.954).normalize()
const lateral = new T.Vector3(axis.z, 0, -axis.x).normalize()
const vertical = new T.Vector3().crossVectors(axis, lateral)
const toWorld = new T.Matrix3()
  .set(lateral.x, vertical.x, axis.x, lateral.y, vertical.y, axis.y, lateral.z, vertical.z, axis.z)
  .multiplyScalar(0.001)

const leather = new T.Color(0x98603b)
const palm = new T.Color(0x734628)
const canvas = new T.Color(0x586144)
const edge = new T.Color(0x3a432d)
const strap = new T.Color(0x452d22)
const rivet = new T.Color(0xc69956)
const liner = new T.Color(0x291d16)
// Marks the canvas, digit seams, strap, snap and folded edge for the shader.
const panels = new Map([
  [canvas, 1],
  [leather, 2],
  [strap, 3],
  [rivet, 4],
  [edge, 5],
])

function build(open) {
  const positions = [],
    colors = [],
    indices = [],
    tailor = []
  // The path runs from the arm towards the fingertip. Transport a section
  // along it so each stitched side panel follows the flex of the knuckle.
  function sweep(profile, fabric, folds = [], sides = 28) {
    const line = new T.CatmullRomCurve3(
      profile.map(([x, y, z]) => new T.Vector3(x, y, z)),
      false,
      'catmullrom',
      0.44
    )
    const shape = new T.CatmullRomCurve3(
      profile.map(([, , , w, h]) => new T.Vector3(w, h, 0)),
      false,
      'catmullrom',
      0.4
    )
    const subdivisions = fabric === leather || folds.length ? 4 : 2
    const steps = (profile.length - 1) * subdivisions
    const base = positions.length / 3
    const dir = new T.Vector3(),
      flat = new T.Vector3(),
      up = new T.Vector3()
    const pos = new T.Vector3(),
      place = new T.Vector3(),
      section = new T.Vector3()
    const color = new T.Color()
    const tag = panels.get(fabric) || 0
    const cloth = fabric === canvas
    const digit = fabric === leather
    for (let j = 0; j <= steps; j++) {
      const f = j / steps
      line.getPoint(f, pos)
      line.getTangent(f, dir)
      shape.getPoint(f, section)
      up.set(dir.y, -dir.x, 0).normalize()
      flat.crossVectors(up, dir)
      for (let k = 0; k < sides; k++) {
        const phase = (k * arc) / sides
        const s = sin(phase),
          c = cos(phase)
        const panel = digit ? 1 - Math.pow(abs(c), 6) : 1
        const length = j / subdivisions
        let seam = 1,
          width = 1
        for (const fold of folds) {
          const d = length - fold + 0.084 * sin(phase * 2.1 + fold)
          const crease = Math.exp(-d * d * 32)
          seam -= 0.36 * crease
          width += 0.041 * Math.exp(-d * d * 5) - 0.106 * crease
        }
        if (cloth) {
          const pattern = length * 3.15 + 1.32 * sin(phase * 2 + length) + 0.37 * sin(phase * 3 - length)
          width += 0.068 * sin(pattern) + 0.025 * sin(pattern * 2.6) + 0.024 * sin(phase * 5 + length)
          seam *= 0.87 + 0.13 * sin(pattern)
        }
        if (digit) {
          width += 0.012 * cos(phase * 3 + 2 * length)
          if (c < -0.95 || c > 0.95) width *= 1.018
        }
        place
          .copy(pos)
          .addScaledVector(flat, section.x * c * width)
          .addScaledVector(up, section.y * s * width)
        if (!open) {
          color.copy(fabric)
          if (digit) {
            color.lerp(palm, 0.6 * Math.max(0, s))
            seam *= 0.32 + 0.68 * panel
            seam *= 0.48 + 0.52 * Math.min(1, Math.hypot(place.x, place.y) / 23)
          }
          if (fabric === palm) {
            const ridge = place.x + 0.28 * place.z
            seam *=
              0.88 - 0.26 * Math.exp(-0.014 * (ridge - 40) ** 2) - 0.14 * Math.exp(-0.02 * (ridge - 72) ** 2)
          }
          color.multiplyScalar(seam)
          colors.push(color.r, color.g, color.b)
          tailor.push(c, s, length, tag)
        }
        place.applyMatrix3(toWorld)
        positions.push(place.x, place.y, place.z)
        const a = base + j * sides + k
        const b = base + j * sides + ((k + 1) % sides)
        if (j < steps) indices.push(a, b, a + sides, b, b + sides, a + sides)
        if (k > 0 && k < sides - 1) {
          if (j === 0) indices.push(base, b, a)
          if (j === steps) indices.push(base + steps * sides, a, b)
        }
      }
    }
  }

  // Pleated cotton drill, double folded cuff, turned lip and a leather
  // fastening strap. Every ring uses the same axis so edges do not float
  // above the wrist or cut across each other during the release.
  sweep(
    [
      [462, -190, 754, 91, 88],
      [304, -127, 470, 91, 87],
      [218, -86, 317, 79, 75],
      [175, -66, 236, 71, 61],
      [159, -60, 204, 77, 65],
      [151, -56, 187, 75, 62],
      [143, -53, 173, 74, 59],
      [139, -50, 165, 66, 49],
      [132, -47, 150, 51, 43],
    ],
    canvas,
    [2.46, 3.64, 4.87, 6.18]
  )
  function band(sections, dye) {
    sweep(
      sections.map(([d, w, h]) => [84 + 0.56 * d, -29 - 0.22 * d, 73 + d, w, h]),
      dye,
      [],
      36
    )
  }
  band(
    [
      [93, 55, 44],
      [91, 66, 54],
      [89, 68, 56],
      [86, 66, 55],
      [71, 62, 49],
      [64, 55, 44],
      [54, 41, 32],
    ],
    edge
  )
  band(
    [
      [68, 60, 49],
      [66, 66, 55],
      [63, 65, 54],
      [54, 60, 50],
      [36, 51, 40],
      [23, 48, 37],
      [17, 47, 37],
      [12, 45, 36],
      [9, 43, 35],
      [6, 44, 35],
      [-3, 42, 33],
      [-8, 40, 31],
    ],
    palm
  )
  band(
    [
      [69, 63, 52],
      [68, 67, 56],
      [66, 68, 57],
      [65, 67, 56],
      [63, 64, 52],
    ],
    liner
  )
  band(
    [
      [47, 52, 41],
      [44, 57, 46],
      [40, 56, 44],
      [24, 52, 41],
      [21, 51, 40],
      [19, 46, 35],
    ],
    strap
  )
  band(
    [
      [22, 49, 39],
      [21, 52, 41],
      [20, 52, 41],
      [19, 48, 38],
    ],
    liner
  )
  // Brass press-stud and its washer, set on the inside of the wrist.
  sweep(
    [
      [75, -6, 126, 8.2, 8.2],
      [72, -1, 129, 8.6, 8.6],
      [71, 1, 130, 7.6, 7.6],
    ],
    liner,
    [],
    24
  )
  sweep(
    [
      [72, -1, 129, 7, 7],
      [70, 2, 131, 6.2, 6.2],
      [69, 3, 132, 2, 2],
    ],
    rivet,
    [],
    24
  )

  // The heel tapers to the little finger. This roll also fills the web
  // between the first metacarpal and the base of the index finger.
  sweep(
    [
      [105, -36, 108, 42, 33],
      [91, -30, 84, 44, 33],
      [76, -25, 66, 47, 30],
      [56, -21, 51, 49, 27],
      [38, -20, 40, 50, 22],
      [20, -21, 33, 47, 16],
      [11, -23, 30, 43, 10],
      [5, -23, 29, 34, 2],
    ],
    palm,
    [1.75, 3.2, 4.6]
  )
  sweep(
    [
      [85, -21, 63, 19, 12],
      [65, -11, 41, 28, 17],
      [47, -6, 23, 24, 15],
      [36, -5, 18, 19, 14],
      [28, -5, 17, 6, 4],
    ],
    leather,
    [1.8]
  )

  // Each finger has a separate metacarpal, two hinge creases and fingertip.
  // Vary the reach, splay and residual curl while loosening around the feed.
  for (const [z, r, len, fan] of [
    [-6, 11.3, 1, -10],
    [16, 11.8, 1.08, -3],
    [38, 11.1, 0.98, 3],
    [58, 9.9, 0.81, 11],
  ]) {
    const radial = 1 - len
    const loose = [
      [22, -22, z + 5],
      [9, -25, z + 1],
      [-4, -28, z],
      [-20, -30, z + fan * 0.33],
      [-26, -30, z + fan * 0.41],
      [-33, -29, z + fan * 0.55],
      [-43, -26, z + fan * 0.75],
      [-48, -24, z + fan * 0.85],
      [-55, -19, z + fan * 0.94],
      [-59, -15, z + fan],
      [-61, -13, z + fan],
      [-62, -12, z + fan],
    ]
    const unfolding = [
      [22, -22, z + 5],
      [9, -25, z + 1],
      [-4, -27, z],
      [-19, -26, z + fan * 0.13],
      [-25, -24, z + fan * 0.17],
      [-31, -21, z + fan * 0.22],
      [-37, -14, z + fan * 0.28],
      [-40, -9, z + fan * 0.32],
      [-42, -1, z + fan * 0.34],
      [-41, 5, z + fan * 0.38],
      [-40, 8, z + fan * 0.42],
      [-39, 9, z + fan * 0.44],
    ]
    const shut = [
      [22, -22, z + 5],
      [9, -25, z + 1],
      [-4, -26, z],
      [-16, -19, z],
      [-19, -15, z],
      [-21, -10, z],
      [-21, -1, z],
      [-19, 4, z],
      [-13, 10, z],
      [-7, 12, z],
      [-4, 12.5, z],
      [-3, 12.5, z],
    ]
    const radii = [1.04, 1.07, 0.94, 0.97, 1.03, 0.9, 0.97, 0.89, 0.89, 0.73, 0.45, 0.052]
    const profile = (open === 1 ? loose : open === 0.5 ? unfolding : shut).map(([x, y, w], j) => {
      const size = r * radii[j]
      return [22 + (x - 22) * len, y - 7 * radial, w, size, size * (j < 4 ? 1.14 : 0.92)]
    })
    sweep(profile, leather, [2.55, 4.7, 7.18], 24)
  }
  const thumb =
    open === 0.5
      ? [
          [65, -8, 31],
          [53, 3, 16],
          [44, 13, 7],
          [34, 22, -1],
          [24, 29, -6],
          [12, 34, -9],
          [3, 35, -11],
          [-1, 35, -12],
        ]
      : open
        ? [
            [65, -8, 31],
            [53, 3, 16],
            [44, 13, 1],
            [37, 22, -10],
            [31, 29, -19],
            [24, 33, -28],
            [19, 34, -34],
            [16, 34, -37],
          ]
        : [
            [65, -8, 31],
            [53, 3, 16],
            [44, 9, 6],
            [33, 15, 5],
            [20, 18, 9],
            [8, 18, 13],
            [0, 15, 16],
            [-5, 13, 17],
          ]
  sweep(
    thumb.map(([x, y, z], i) => {
      const r = [17, 18, 15, 14, 12.8, 13, 10, 0.35][i]
      return [x, y, z, r * 1.13, r]
    }),
    leather,
    [1.8, 4.16]
  )

  const g = new T.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  if (!open) {
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.setAttribute('tailor', new T.Float32BufferAttribute(tailor, 4))
  }
  g.computeVertexNormals()
  return g
}

export function glove() {
  const geometry = build(0),
    release = build(1),
    mid = build(0.5)
  // Halfway through release the pads still have to roll around the stems.
  // A direct blend shortens the fingertips. Encode the
  // curved path as a quadratic correction to the player's release control.
  geometry.morphTargetsRelative = true
  for (const key of ['position', 'normal']) {
    const origin = geometry.attributes[key].array
    const end = release.attributes[key],
      bend = mid.attributes[key]
    for (let i = 0; i < origin.length; i++) {
      end.array[i] -= origin[i]
      bend.array[i] -= origin[i] + 0.5 * end.array[i]
    }
    geometry.morphAttributes[key] = [end, bend]
  }
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })
  mat.onBeforeCompile = (shader) => {
    const vars = 'varying vec4 panel;varying vec3 hide;\n'
    shader.vertexShader =
      vars +
      'attribute vec4 tailor;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npanel=tailor;hide=position*1000.;'
      )
    shader.fragmentShader =
      vars +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec3 cell=floor(hide*.84);
      cell=fract(cell*.1031);
      cell+=dot(cell,cell.yzx+33.33);
      float grit=fract((cell.x+cell.y)*cell.z);
      float cloth=1.-step(.4,abs(panel.w-1.));
      float seam=1.-smoothstep(.025,.12,abs(abs(panel.y)-.37));
      float thread=1.-smoothstep(.24,.44,abs(fract(panel.z*2.6)-.5));
      float weave=sin(hide.x*3.3+hide.z)*sin(hide.y*3.3+hide.z*2.2);
      float fade=1.-smoothstep(1.,3.,length(fwidth(hide)));
      float grain=sin(1.82*hide.y + 1.1*sin(hide.x))*sin(hide.x*2.1+hide.z*1.08);
      diffuseColor.rgb*=1.+fade*((grit-.5)*.19+.07*cloth*weave+.063*grain);
      if(abs(panel.w-3.)<.4 || abs(panel.w-5.)<.4){
        float border = panel.w<4. ? min(abs(panel.z-1.9),abs(panel.z-3.2)): abs(panel.z-3.23);
        float seam = 1.-smoothstep(.02,.18,border);
        float dash = smoothstep(-.30,.18,sin(78.*atan(panel.y,panel.x)));
        diffuseColor.rgb+=vec3(.157,.087,.043)*seam*dash;
      }
      if(abs(panel.w-2.)<.4)diffuseColor.rgb*=1.+seam*(mix(.56,thread,fade)*.95-.3);
    `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor = abs(panel.w-4.) < .4 ? .34 : mix(.695,.89,cloth);
    `
        )
  }
  const object = new T.Mesh(geometry, mat)
  object.onBeforeRender = () => {
    const grip = object.morphTargetInfluences
    grip[1] = 4 * grip[0] * (1 - grip[0])
  }
  object.name = 'Keeper glove'
  return object
}
