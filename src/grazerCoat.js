import * as T from 'three'
import { compact, lite } from './resources.js'
import { clamp, smooth, damp } from './simulation.js'

// Landmarks on the two (asymmetric) sides of the head in bind-space metres.
// Eye centres, half-width, muzzle, muzzle radius, coat tint, guard hair length.
const features = {
  zebra: [
    [1.112, 1.389, 0.105],
    [1.16, 1.386, -0.116],
    0.019,
    [1.308, 1.133, 0.012],
    0.13,
    [0.92, 0.955, 1],
    0.011,
  ],
  giraffe: [
    [1.815, 4.787, 0.22],
    [1.816, 4.784, -0.22],
    0.037,
    [2.073, 4.5, 0.002],
    0.19,
    [0.82, 0.863, 0.906],
    0.018,
  ],
  stag: [
    [0.691, 1.24, 0.116],
    [0.671, 1.243, -0.14],
    0.017,
    [0.938, 1.138, 0.022],
    0.069,
    [0.83, 0.879, 0.93],
    0.016,
  ],
  panda: [
    [0.861, 0.674, 0.071],
    [0.865, 0.669, -0.071],
    0.016,
    [0.95, 0.582, 0.0],
    0.067,
    [0.95, 0.996, 1.08],
    0.029,
  ],
  kangaroo: [
    [0.514, 1.337, 0.06],
    [0.511, 1.344, -0.07],
    0.014,
    [0.64, 1.249, -0.015],
    0.039,
    [0.435, 0.704, 0.92],
    0.021,
  ],
  camel: [
    [1.505, 1.979, 0.112],
    [1.517, 1.976, -0.117],
    0.019,
    [1.76, 1.94, 0],
    0.123,
    [0.711, 0.82, 1.01],
    0.033,
  ],
}

// One shared geometry per family. Roots inherit all four skin weights, so
// these fine guard hairs stay attached even at a fold in the shoulder.
const tufts = new WeakMap()
function groom(mesh, id, rest) {
  const source = mesh.geometry
  if (tufts.has(source)) return tufts.get(source)
  const g = new T.BufferGeometry()
  const src = source.attributes
  const panda = id === 'panda'
  const count = panda ? (compact ? 7400 : 43800) : compact ? 3700 : 12200
  const vertices = count * 3
  const dst = {
    position: new T.BufferAttribute(new Float32Array(vertices * 3), 3),
    normal: new T.BufferAttribute(new Int8Array(vertices * 3), 3, true),
    uv: new T.BufferAttribute(new Float32Array(vertices * 2), 2),
    skinIndex: new T.BufferAttribute(new Uint8Array(vertices * 4), 4),
    skinWeight: new T.BufferAttribute(new Uint8Array(vertices * 4), 4, true),
  }
  for (const k in dst) g.setAttribute(k, dst[k])
  const v = new T.Vector3(),
    p = v.clone(),
    n = v.clone(),
    flow = v.clone(),
    side = v.clone(),
    q = v.clone()
  const [, , , nose, radius, , length] = features[id]
  const muzzle = new T.Vector3(...nose)
  const unit = 1 / rest.elements[0]
  let index = 0,
    seed = 1283
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  // Sample across the entire mesh, not one contiguous strip of the index buffer.
  for (let j = 0; j < count * 2 && index < vertices; j++) {
    const i = Math.floor(random() * src.position.count)
    v.fromBufferAttribute(src.position, i)
    p.copy(v).applyMatrix4(rest)
    if (p.y < 0.12 || p.distanceToSquared(muzzle) < radius * radius * 1.32) continue
    if (id === 'stag' && p.y > 1.312) continue
    if (panda && (p.x > 0.825 || (p.y > 0.55 && p.x > 0.768 && Math.abs(p.z) < 0.12))) continue
    const onHead = p.y > features[id][0][1] * 0.83 && p.x > features[id][0][0] * 0.73
    const crest = id === 'zebra' && p.y > 1.22 && p.x < 1 && Math.abs(p.z) < 0.052
    n.fromBufferAttribute(src.normal, i).normalize()
    flow.set(crest ? -0.38 : -0.73, crest ? 1 : -0.76, random() * 0.35 - 0.175)
    if (panda) {
      // The hair fans from the snout over the cheeks, then falls
      // down the flanks. Let the outer hairs stand up on each pinna.
      const ear = p.y > 0.828 && Math.abs(p.z) > 0.097 && p.x > 0.54
      flow.set(-0.47 - 0.36 * Math.sin(5 * p.x), ear ? 0.8 : p.y > 0.79 ? -0.36 : -0.98, onHead ? 3 * p.z : 0)
    }
    flow.addScaledVector(n, -flow.dot(n)).normalize()
    side.crossVectors(flow, n).normalize()
    const len = length * unit * (0.49 + random() * 0.49) * (crest ? 2.3 : onHead ? 0.4 : 1)
    const width = (0.00042 + random() * 0.00064) * unit * (panda ? 1.36 : 1)
    const curl = random() * 0.43 + (panda ? 0.26 : 0.118)
    const scatter = (random() - 0.5) * 0.58
    for (let k = 0; k < 3; k++) {
      q.copy(v)
      // Scatter the roots along the tangent to avoid bunching on
      // densely tessellated whiskers and the tips of small tufts.
      if (panda) q.addScaledVector(side, scatter * 0.012 * unit)
      if (k < 2) q.addScaledVector(side, k ? width : -width).addScaledVector(n, -0.00033 * unit)
      else
        q.addScaledVector(flow, len)
          .addScaledVector(n, curl * len)
          .addScaledVector(side, len * scatter)
      dst.position.setXYZ(index, q.x, q.y, q.z)
      dst.normal.setXYZ(index, n.x, n.y, n.z)
      dst.uv.setXY(index, src.uv.getX(i), src.uv.getY(i))
      for (let c = 0; c < 4; c++) {
        dst.skinWeight.setComponent(index, c, src.skinWeight.getComponent(i, c))
        dst.skinIndex.setComponent(index, c, src.skinIndex.getComponent(i, c))
      }
      index++
    }
  }
  g.setDrawRange(0, index)
  tufts.set(source, g)
  return g
}

// Keep the strand direction and eyelids attached to the skin through jaw,
// spine and ear rotations. Use the same program for all six species.
function surface(material, uniforms, panda, strand = false) {
  material.customProgramCacheKey = () => 'grazerCoat-v2' + panda + strand
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    const vars = `
 uniform vec4 eyeR,eyeL,nose;
 uniform vec3 coatTint;
 uniform float closing, grizzle;
 varying vec3 coatPoint;
 `
    shader.vertexShader =
      vars +
      'uniform mat4 toBody;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
 #include <begin_vertex>
 coatPoint=(toBody*vec4(position,1.)).xyz;
 vec4 socket=coatPoint.z>0.?eyeR:eyeL;
 vec3 eyeDelta=(coatPoint-socket.xyz)/socket.w;
 float lid=1.-smoothstep(.82,1.98,length(eyeDelta));
 transformed.y-=lid*closing*(eyeDelta.y+.18)*socket.w*.89/toBody[0].x;
 `
      )
    shader.fragmentShader =
      vars +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          strand
            ? '#include <normal_fragment_begin>\n normal = normalize(vNormal);'
            : '#include <normal_fragment_begin>'
        )
        .replace(
          '#include <map_fragment>',
          `
 #include <map_fragment>
 vec4 socket=coatPoint.z>0.?eyeR:eyeL;
 vec3 off=(coatPoint-socket.xyz)/socket.w;
 float wet=1.-smoothstep(.61,1.,length((coatPoint-nose.xyz)/nose.w));
 float eye=1.-smoothstep(.66,1.12,length(off*vec3(1.,1.41,1.)));
 vec3 hair=diffuseColor.rgb;
 // Desaturate sunlit ochre and russet fur while keeping the pale markings.
 vec3 tint=mix(vec3(.92,.965,1.),coatTint,smoothstep(.035,.28,hair.r-hair.b));
 vec3 fur=hair*tint;
 // A muted grey-brown coat on the doe and young. Keep the pale chest,
 // facial stripe and black tips of the fur visible through the warmer red.
 float lightness=dot(fur,vec3(.299,.587,.114));
 fur=mix(fur,vec3(1.06,1.,.93)*lightness,grizzle);
 vec3 coatD=coatPoint*vec3(114.,229.,193.);
 float pixel=max(length(dFdx(coatD)),length(dFdy(coatD)));
 vec3 grain=fract(floor(coatD*vec3(1.24,3.1,2.75))*.1087);
 grain+=dot(grain,grain.yzx+33.33);
 float fibre=fract((grain.x+grain.y)*grain.z)-.5;
 fur*=1.+fibre*.267*(1.-smoothstep(.32,1.28,pixel));
 ${
   panda
     ? `
 // Give the black guard hairs a cool sheen, keeping eyes and nose dark.
 // Both pads run diagonally from the brow to the edge of the cheek.
 vec3 p=coatPoint;
 float d=abs(p.z);
 float streak=sin(103.*p.y+49.*p.x+35.*d);
 float jitter=streak*.002+.006*fibre;
 vec2 eyePatch=mat2(.737,.676,-.676,.737)*vec2(d-.094,p.y-.648);
 float mask=(1.-smoothstep(.86,1.12,length((eyePatch+jitter)/vec2(.082,.046))))*smoothstep(.712,.785,p.x);
 float face=smoothstep(.698,.76,p.x)*smoothstep(.518,.56,p.y)*(1.-smoothstep(.773,.837,p.y));
 float cheek=face*(1.-wet);
 // Retain the material's variation in the guard hairs, soften the
 // sculpted ridges, and leave the naturally stained lower coat warm.
 vec3 down=mix(vec3(.532,.453,.343),vec3(.775,.750,.682),smoothstep(.26,.73,p.y));
 vec3 guard=vec3(.013,.012,.013)+.20*hair;
 float pale=smoothstep(.024,.235,hair.r);
 vec3 lightCoat=mix(down,fur,.57);
 fur=mix(guard,lightCoat,pale);
 fur=mix(fur,mix(lightCoat,vec3(.006,.005,.005)+.35*min(hair,vec3(.028)),mask),cheek);
 fur=mix(fur,hair,wet);
 float strandGlow=fract(142.*p.x-95.*p.y+41.*d+.34*streak);
 fur*=1.+(.18*fibre+.047*(strandGlow-.5))*(1.-smoothstep(.82,2.2,pixel));
 `
     : ''
 }
 vec3 iris=mix(vec3(.006,.004,.003),vec3(.064,.033,.016),smoothstep(.33,.88,length(off)));
 diffuseColor.rgb=mix(fur,iris,eye*(1.-closing));
 `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
 #include <roughnessmap_fragment>
 roughnessFactor=mix(roughnessFactor,.52,wet);
 roughnessFactor=mix(roughnessFactor,.16,eye*(1.-closing));
 `
        )
        .replace(
          '#include <opaque_fragment>',
          `
 // Sky reflection on the cornea and soft scattering on the rim of the coat.
 float rim=pow(1.-abs(clamp(dot(normal,normalize(vViewPosition)),-1.,1.)),3.);
 outgoingLight+=rim*diffuseColor.rgb*.118*(1.-wet);
 ${
   panda
     ? `
 vec3 nap=vec3(.021,.023,.025)*(.24+rim)*min(1.,length(irradiance));
 outgoingLight+=nap*(1.-smoothstep(.02,.19,diffuseColor.r))*(1.-max(eye,wet));
 `
     : ''
 }
 float gleam=1.-smoothstep(.034,.219,length(vec2(off.x-.061+.65*off.z,off.y-.226)));
 outgoingLight+=vec3(.252,.307,.364)*eye*(1.-closing)*gleam*min(1.,length(irradiance));
 #include <opaque_fragment>
 `
        )
  }
}

export function coatAndEars(mesh, b, id, member) {
  const [right, left, radius, nose, r, tone] = features[id]
  const rest = mesh.skeleton.boneInverses[0].clone()
  rest.elements[13] += b.Torso.position.y
  const tint = new T.Vector3(...tone)
  if (member >= 0) {
    if (id === 'kangaroo') tint.set(member === 0 ? 0.316 : 0.38, 0.71, 1.05)
    else tint.multiplyScalar(member === 0 ? 0.91 : 1.12)
  }
  const uniforms = {
    toBody: { value: rest },
    eyeR: { value: new T.Vector4(...right, radius) },
    eyeL: { value: new T.Vector4(...left, radius) },
    nose: { value: new T.Vector4(...nose, r) },
    coatTint: { value: tint },
    closing: { value: 0 },
    grizzle: { value: id === 'kangaroo' ? (member === 0 ? 0.74 : member > 0 ? 0.54 : 0.15) : 0 },
  }
  // SkeletonUtils shares the material with the original animal. Each member
  // needs its own expression and time, but can share the same GPU textures.
  const skin = (mesh.material = mesh.material.clone())
  skin.metalness = 0
  skin.roughness = 0.879
  skin.normalScale.set(0.61, -0.61)
  if (lite) skin.normalMap = null
  const panda = id === 'panda'
  if (panda) skin.normalScale.set(0.21, -0.21)
  surface(skin, uniforms, panda)
  if (!lite) {
    const hair = skin.clone()
    hair.normalMap = null
    hair.roughness = 0.98
    hair.side = T.DoubleSide
    if (panda || id === 'kangaroo') surface(hair, uniforms, panda, true)
    const fluff = new T.SkinnedMesh(groom(mesh, id, rest), hair)
    fluff.name = 'Guard hairs'
    fluff.bind(mesh.skeleton, mesh.bindMatrix)
    fluff.frustumCulled = false
    fluff.receiveShadow = true
    mesh.parent.add(fluff)
  }
  let alert = 0
  const offset = (member + 1) * 3.79 + right[0] * 3.16
  const amount = id === 'panda' ? 0.35 : id === 'stag' ? 0.5 : 1
  return (dt, a) => {
    const t = a.time + offset
    const blink = t + 0.39 * Math.sin(t * 0.92) + 0.53 * Math.sin(t * 0.43)
    const pulse = blink % 5.01
    uniforms.closing.value = smooth(pulse / 0.071) * smooth((0.215 - pulse) / 0.134)
    alert = damp(alert, clamp((a.offer || 0) + Math.abs(a.turn) * 0.35), 6, dt)
    for (const side of [-1, 1]) {
      const ear = side > 0 ? b.EarR : b.EarL
      if (!ear) continue
      const phase = t * (1.32 + 0.19 * side) + side * 2.04
      const flick = Math.max(0, Math.sin(phase + 0.83 * Math.sin(t * 0.72))) ** 26
      const listen = clamp(side * a.gaze, -0.75, 0.75)
      ear.rotation.set(
        side * amount * (-0.08 + 0.13 * flick - 0.073 * alert),
        -side * amount * (0.07 * Math.cos(phase) + 0.375 * flick - 0.195 * listen),
        amount * (0.22 * flick + 0.052 * Math.sin(phase) - 0.134 * alert)
      )
    }
  }
}
