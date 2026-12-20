import * as T from 'three'
import { compact, lite } from './resources.js'
import { smooth } from './simulation.js'

// Extend the same skinned surface, so a coat adds neither an extra draw
// nor a second skeleton. Each taper inherits its root's skin weights,
// normal and colour. Lean hairs down the flanks and back from the face.
function guardHairs(geometry, black) {
  const source = geometry.attributes
  const count = compact ? 4600 : 24000
  const base = source.position.count
  const index = geometry.index.array
  const faces = new Uint32Array(index.length + count * 3)
  const dst = {}
  faces.set(index)
  for (const [name, attr] of Object.entries(source)) {
    const { itemSize, array, normalized } = attr
    const packed = new array.constructor((base + 3 * count) * itemSize)
    if (attr.isInterleavedBufferAttribute) {
      let j = 0
      for (let n = 0; n < base; n++)
        for (let k = 0; k < itemSize; k++) packed[j++] = array[n * attr.data.stride + attr.offset + k]
    } else packed.set(array)
    dst[name] = new T.BufferAttribute(packed, itemSize, normalized)
  }
  const p = new T.Vector3(),
    n = p.clone(),
    tangent = p.clone(),
    across = p.clone(),
    tip = p.clone()
  let seed = 6477
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  let j = 0
  for (let trial = 0; j < 3 * count && trial < 3 * count; trial++) {
    const i = Math.floor(random() * base)
    p.fromBufferAttribute(source.position, i)
    const { x, y } = p
    if (y < 0.15 || x > 0.94 || (x > 0.85 && Math.abs(p.z) < 0.125)) continue
    n.fromBufferAttribute(source.normal, i).normalize()
    const crown = smooth((y - 0.76) / 0.5)
    const ruff = smooth((x + 0.04) / 0.58) * smooth((0.97 - x) / 0.25)
    const head = smooth((x - 0.68) / 0.27)
    tangent.set(-0.23 - 0.94 * crown - 0.54 * ruff, -1 + 0.61 * crown, (random() - 0.5) * 0.47)
    tangent.addScaledVector(n, -tangent.dot(n)).normalize()
    across.crossVectors(tangent, n).normalize()
    const length =
      (black ? 0.024 : 0.032) * smooth(y / 0.52) * (0.68 + random() * 0.56) * (1 + 0.29 * ruff - 0.96 * head)
    const width = 0.00067 + 0.00106 * random()
    const lift = 0.23 + 0.39 * random()
    const splay = (random() - 0.5) * 0.55
    for (let k = 0; k < 3; k++) {
      const slot = base + j
      tip.copy(p)
      if (k === 2)
        tip
          .addScaledVector(n, length * lift)
          .addScaledVector(tangent, length)
          .addScaledVector(across, length * splay)
      else tip.addScaledVector(across, k ? width : -width).addScaledVector(n, -0.0008)
      dst.position.setXYZ(slot, tip.x, tip.y, tip.z)
      dst.normal.setXYZ(slot, n.x, n.y, n.z)
      for (const key of ['uv', 'skinIndex', 'skinWeight']) {
        const { array, itemSize } = dst[key]
        array.copyWithin(slot * itemSize, i * itemSize, (i + 1) * itemSize)
      }
      faces[index.length + j++] = slot
    }
  }
  for (const key in dst) geometry.setAttribute(key, dst[key])
  geometry.setIndex(new T.BufferAttribute(faces.subarray(0, index.length + j), 1))
}

// The old eye spheres sat below the eyes in the atlas. Work in the
// original skull coordinates, before skinning, so the lids, pupil and
// nose follow the same surface through a bite, head turn or blink.
export function bearCoat(mesh, h, blink) {
  if (!lite) guardHairs(mesh.geometry, h.id === 'blackBear')
  const mat = (mesh.material = mesh.material.clone())
  mat.map.anisotropy = 4
  mat.normalScale.set(0.64, -0.64)
  mat.metalness = 0
  mat.roughness = 0.92
  mat.roughnessMap = null
  mat.metalnessMap = null
  if (lite) mat.normalMap = null
  mat.customProgramCacheKey = () => 'bear-coat'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.blink = blink
    shader.uniforms.bearColor = {
      value: new T.Vector2(Number(h.id === 'blackBear'), Number(h.id === 'grizzly')),
    }
    shader.vertexShader =
      'varying vec3 furPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      furPoint=position;
      `
      )
    shader.fragmentShader =
      'varying vec3 furPoint; uniform vec2 bearColor; uniform float blink;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 pelt=vec3(furPoint.xy,abs(furPoint.z));
        vec3 brown=diffuseColor.rgb;
        float value=dot(brown,vec3(.299,.587,.114));
        float cheek=smoothstep(.52,.86,pelt.x);
        float top=smoothstep(.46,1.31,pelt.y);
        float muzzle=smoothstep(.964,1.066,pelt.x)*smoothstep(.8,.91,pelt.y)*(1.-smoothstep(1.065,1.139,pelt.y));
        float nose=1.-smoothstep(.79,1.12,length((pelt-vec3(1.184,.99,.001))/vec3(.051,.048,.062)));
        float lightEnd=smoothstep(.063,.37,value);
        float silver=lightEnd*top*(1.-smoothstep(.51,.79,pelt.x));
        vec3 tips=mix(brown*vec3(.64,.74,.89),vec3(value)*vec3(1.75,1.52,1.24),.74*silver);
        tips*=.45+.55*smoothstep(.29,.93,pelt.y);
        vec3 umber=brown*vec3(.47,.52,.64)*(.54+.59*top);
        umber=mix(umber,brown*vec3(.74,.86,.89),max(.61*cheek,muzzle));
        vec3 charcoal=value*vec3(.127,.155,.181)+brown*.021;
        charcoal+=vec3(.022,.021,.02)*silver;
        charcoal=mix(charcoal,brown*vec3(.631,.729,.814),muzzle);
        vec3 coat=mix(mix(umber,tips,bearColor.y),charcoal,bearColor.x);
        // Narrow dark nose leather under the whisker pads.
        coat=mix(coat,brown*.27+vec3(.004,.005,.006),nose);
        vec3 socket=(pelt-vec3(1.009,1.121,.091))/vec3(.017,.0119,.0172);
        vec2 iris=vec2(socket.z*.94-socket.x*.34,socket.y+.16*blink);
        float radial=length(iris);
        float aperture=abs(iris.y)/max(.05,1.-blink*.95)+.65*iris.x*iris.x;
        float eye=(1.-smoothstep(.77,1.04,max(aperture,radial)))*(1.-smoothstep(.91,1.32,abs(socket.x)));
        float lower=smoothstep(-.5,1.,-iris.y);
        vec3 glass=mix(vec3(.002,.001,.001),vec3(.061,.028,.01)*(.45+.82*lower),smoothstep(.44,.77,radial));
        glass+=vec3(.008,.014,.021)*smoothstep(.02,.88,iris.y);
        float lid=smoothstep(0.,.32,blink)*(1.-smoothstep(.7,1.53,length(socket)));
        diffuseColor.rgb=mix(mix(coat,vec3(.037,.022,.014),lid),glass,eye);
        `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.48,nose);
      roughnessFactor=mix(roughnessFactor,.21,eye);
      `
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float glint=1.-smoothstep(.064,.245,length(iris-vec2(-.21,.256)));
      float rim=pow(1.-abs(clamp(dot(normal,normalize(vViewPosition)),-1.,1.)),3.);
      outgoingLight+=min(1.,length(irradiance))*(vec3(.49,.55,.64)*eye*glint+rim*diffuseColor.rgb*.19);
      #include <opaque_fragment>
      `
        )
  }
}
