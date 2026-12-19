import * as T from 'three'
import { smooth } from './simulation.js'

const { sin, cos, abs, exp, PI } = Math
const tau = PI * 2

// Mouth locations measured forward of the neck in the unscaled skeleton.
// This keeps food between the teeth even when the head lifts after a catch.
export const crocodilians = {
  gharial: { mouth: 1.24, skin: 0x99ac98, belly: 0xe7dfbd },
  mugger: { mouth: 0.83, skin: 0xb1ada1, belly: 0xf4dcc3 },
  alligator: { mouth: 0.8, skin: 0x546981, belly: 0xe3ded9 },
}

// The scan has a single interleaved, quantized bind space. Lengthening the
// snout exceeds its original int16 range. Retain the skin indices, weights,
// UVs and joint axes and give only the new positions full precision.
function sculpt(mesh, variant) {
  const { skeleton } = mesh
  const bind = skeleton.bones[0].matrixWorld
    .clone()
    .multiply(skeleton.boneInverses[0])
    .multiply(mesh.bindMatrix)
  const inv = bind.clone().invert()
  const source = mesh.geometry
  const geo = new T.BufferGeometry()
  geo.setIndex(source.index)
  for (const [name, attr] of Object.entries(source.attributes)) geo.setAttribute(name, attr)
  const { position, skinIndex, color } = source.attributes
  const newPos = new T.BufferAttribute(new Float32Array(position.count * 3), 3)
  const skin = mesh.material.map
  const pigment = skin && new T.BufferAttribute(new Uint8Array(position.count * 3), 3, true)
  const back = new T.Color(crocodilians[variant].skin)
  const belly = new T.Color(crocodilians[variant].belly)
  const tint = new T.Color()
  const gharial = variant === 'gharial',
    gator = variant === 'alligator'
  const v = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    const { x, y, z } = v.fromBufferAttribute(position, i).applyMatrix4(bind)
    const bone = skeleton.bones[skinIndex.getX(i)].name
    if (skin) {
      // Leave the throat and underside pale. Break up the transition around
      // the flanks, retaining the normal and albedo maps of individual scales.
      const throat = smooth((x - 1.17) / 0.58)
      const edge = 0.115 + 0.023 * throat + 0.015 * sin(13 * x + 10 * z) + 0.01 * cos(47 * z - 8 * x)
      const shadow =
        smooth((y - edge + 0.065) / 0.125) + 0.62 * smooth((abs(z) - 0.26) / 0.18) * (1 - smooth(y / 0.21))
      const bars = 0.5 + 0.5 * sin(17 * x + 3 * sin(6 * y + 5 * z) + 0.7 * sin(28 * z))
      tint
        .copy(belly)
        .lerp(back, shadow)
        .multiplyScalar(1 - shadow * (gharial ? 0.33 : 0.15) * bars)
      pigment.setXYZ(i, tint.r, tint.g, tint.b)
    }
    const core = 1 - smooth((x - 1.32) / 0.3)
    // Slim, laterally compressed swimming tail and trunk for the gharial.
    // Squarer shoulders, heavier midsection and deeper caudal keel on land.
    if (core && abs(z) < 0.5) {
      const mid = 1 - smooth((abs(z) - 0.32) / 0.18)
      const tail = smooth((0.26 - x) / 0.55)
      v.z *= 1 + mid * core * (gharial ? -0.17 : gator ? 0.095 : 0.13)
      v.y += mid * core * (tail * (gharial ? 0.14 : 0.075) + (1 - tail) * (gharial ? -0.05 : 0.029)) * y
    }
    if (x > 1.692) {
      const lower = bone === 'Jaw'
      const along = x - 1.692
      const snout = smooth(along / 0.155)
      if (gharial) {
        const tip = smooth((x - 2.125) / 0.095)
        v.x += 0.83 * along * smooth(along / 0.14)
        v.z *= 1 + snout * (-0.73 + 0.295 * along + 0.33 * tip)
        v.y += snout * ((0.164 - y) * (0.53 - 0.1 * tip) + 0.009 * tip)
      } else {
        // Fill the two notches in the source muzzle, then round off
        // the very front to form a continuous U on the alligator.
        const notch = exp(-(((x - 1.895) / 0.044) ** 2)) + 1.48 * exp(-(((x - 2.112) / 0.044) ** 2))
        const flare = smooth((x - 1.78) / 0.4)
        v.x -= (gator ? 0.28 : 0.185) * along * snout
        v.z *=
          1 +
          snout * (gator ? 0.11 : 0.09) +
          (gator ? 0.39 : 0.27) * flare +
          (gator ? 0.134 : 0.04) * notch -
          (gator ? 0.41 : 0.11) * smooth((x - 2.15) / 0.11)
        // The alligator's upper jaw overhangs the lower one. Seat lower
        // teeth inside the lip so they are exposed only when gaping.
        if (gator) {
          if (lower) {
            v.x -= 0.022 * snout
            v.z *= 1 - 0.17 * snout
          }
          v.y += ((lower ? 0.172 : 0.132) - y) * 0.26 * snout
          v.y -= snout * (0.008 * notch - 0.006)
        } else {
          v.y += 0.039 * snout * (y - 0.14)
        }
      }
    }
    v.applyMatrix4(inv)
    newPos.setXYZ(i, v.x, v.y, v.z)
  }
  geo.setAttribute('position', newPos)
  if (skin) {
    geo.setAttribute('color', pigment)
    mesh.material.vertexColors = true
    mesh.material.roughness = gator ? 0.42 : 0.5
  } else if (gharial) {
    // The tooth tips carry the original rig's ivory colour. Remove those
    // separate islands from the gum mesh before adding the denser dentition.
    const tooth = new Uint8Array(position.count)
    const indices = source.index.array
    for (let i = 0; i < tooth.length; i++) if (color.getZ(i) > 0.465) tooth[i] = 1
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i],
        b = indices[i + 1],
        c = indices[i + 2]
      if (tooth[a] || tooth[b] || tooth[c]) tooth[a] = tooth[b] = tooth[c] = 1
    }
    const kept = []
    for (let i = 0; i < indices.length; i += 3) {
      if (!tooth[indices[i]] && !tooth[indices[i + 1]] && !tooth[indices[i + 2]])
        kept.push(indices[i], indices[i + 1], indices[i + 2])
    }
    geo.setIndex(kept)
  }
  geo.deleteAttribute('normal')
  geo.computeVertexNormals()
  mesh.geometry = geo
}

// Narrow, slightly recurved teeth alternate on the two jaws. The teeth
// share a draw call per hinge and stay attached when snapping sideways.
function needles(jaw, upper) {
  const points = [],
    colors = [],
    faces = []
  const N = 8
  for (const side of [-1, 1])
    for (let i = 0; i < 27; i++) {
      const u = (i + (upper ? 0 : 0.5)) / 27
      const x = 1.841 + 0.396 * u
      const px = x + 0.83 * (x - 1.692)
      const tip = smooth((x - 2.125) / 0.095)
      const wrap = smooth((x - 2.195) / 0.045)
      const width = (0.04 - 0.009 * u + 0.021 * tip) * (1 - 0.77 * wrap)
      const py = 0.166 + 0.008 * tip + 0.005 * cos(8 * u) + (upper ? 0.011 : -0.011)
      const size = 0.03 + 0.017 * sin(1.7 * i) ** 2 + 0.015 * tip
      const sign = upper ? -1 : 1
      const start = points.length / 3
      for (let k = 0; k <= 4; k++) {
        const v = k / 4
        const radius = (1 - v ** 1.55) * 0.0058
        for (let j = 0; j < N; j++) {
          const a = (tau * j) / N
          const dx = radius * cos(a)
          const dz = radius * sin(a)
          points.push(
            px + dx - 0.009 * v * v - 1.55,
            py + sign * v * size - 0.207,
            side * (width - 0.009 + 0.016 * sin(v * 2.55)) + dz
          )
          colors.push(0.16 + 0.68 * v, 0.08 + 0.66 * v, 0.02 + 0.43 * v)
          if (!k) continue
          const p = start + k * N + j,
            q = start + k * N + ((j + 1) % N)
          if (upper) faces.push(p - N, q - N, p, q - N, q, p)
          else faces.push(p - N, p, q - N, q - N, p, q)
        }
      }
    }
  const g = new T.BufferGeometry()
  g.setIndex(faces)
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 }))
  mesh.name = upper ? 'Upper teeth' : 'Lower teeth'
  mesh.castShadow = mesh.receiveShadow = true
  jaw.add(mesh)
}

// A male's ghara sits over the paired nostrils. Sculpt the raised, folded
// rim and inset the dark nasal openings directly into the surface.
function ghara(skull) {
  const g = new T.SphereGeometry(1, 72, 44)
  const a = g.attributes.position
  const tint = new T.BufferAttribute(new Uint8Array(a.count * 3), 3, true)
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      y = a.getY(i),
      z = a.getZ(i)
    const d = Math.hypot((abs(z) - 0.39) * 1.31, y - 0.38)
    const hole = (1 - smooth((d - 0.16) / 0.14)) * smooth(x * 2)
    const lip = (1 - smooth(abs(d - 0.34) / 0.105)) * smooth(x * 2)
    const wrinkle =
      0.016 * sin(24 * y + 2.8 * z * x) + 0.025 * cos(9 * z + 1.5 * y) + 0.008 * sin(26 * x + 15 * y)
    const r = 1 - 0.56 * hole + 0.115 * lip + wrinkle + 0.075 * cos(z * 7 + y * 3) + 0.09 * cos(y * 6)
    const c = (1 + 7 * wrinkle + 0.19 * lip + 0.19 * sin(y * 157 + cos(51 * z * x) * 7)) * (1 - 0.99 * hole)
    tint.setXYZ(i, 0.054 * c, 0.046 * c, 0.031 * c)
    a.setXYZ(i, 1.105 + 0.082 * x * r - 0.006 * y, 0.026 + 0.068 * y * r + 0.013 * x, 0.071 * z * r)
  }
  g.setAttribute('color', tint)
  g.computeVertexNormals()
  const mesh = new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.47 }))
  mesh.name = 'Ghara'
  mesh.castShadow = mesh.receiveShadow = true
  skull.add(mesh)
}

export function sculptCrocodilian(scene, variant) {
  scene.updateMatrixWorld(true)
  scene.traverse((node) => {
    if (node.isSkinnedMesh && node.material.name !== 'Corneas') sculpt(node, variant)
  })
  if (variant === 'gharial') {
    needles(scene.getObjectByName('Skull'), true)
    needles(scene.getObjectByName('Jaw'), false)
  }
}

export function maleFeatures(scene, variant) {
  if (variant === 'gharial') ghara(scene.getObjectByName('Skull'))
}
