import * as T from 'three'

const { sin, cos, max } = Math
// The skin is quantised in the GLBs. Reconstruct bind-space metres so the
// stripe variation, lid closure, and ear deformation follow the skeleton.
function bindTransform(mesh) {
  const transform = mesh.skeleton.boneInverses[0].clone()
  transform.elements[13] += 0.735
  return transform
}

// Fine tapered tufts soften the silhouette. A tuft inherits its source
// vertex's skin, UV and normal, so it cannot swim as a leg flexes.
function guardHairs(mesh, bind, tiger, lioness) {
  const src = mesh.geometry.attributes
  const num = src.position.count,
    capacity = num * 3
  const out = new T.BufferGeometry()
  const attrs = {
    position: new T.BufferAttribute(new Float32Array(capacity * 3), 3),
    normal: new T.BufferAttribute(new Int8Array(capacity * 3), 3, true),
    skinIndex: new T.BufferAttribute(new Uint8Array(capacity * 4), 4),
    skinWeight: new T.BufferAttribute(new Uint8Array(capacity * 4), 4, true),
    uv: new T.BufferAttribute(new Float32Array(capacity * 2), 2),
  }
  for (const key in attrs) out.setAttribute(key, attrs[key])
  let seed = 4021,
    v = 0
  const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const p = new T.Vector3(),
    n = p.clone(),
    tangent = p.clone(),
    perpendicular = p.clone()
  const axis = p.clone(),
    position = p.clone()
  for (let i = 0; i < num; i++) {
    p.fromBufferAttribute(src.position, i)
    position.copy(p).applyMatrix4(bind)
    const { x, y, z } = position
    const mane = x > 0.56 && x < 0.941 && y > 0.55 && Math.abs(z) > 0.092
    if (lioness) {
      if (y < 0.06 || x > 1.12 || (x > 0.982 && y > 0.906)) continue
      if (rng() > (mane ? 0.42 : x > 0.22 ? 0.39 : 0.75)) continue
    } else if (y < 0.06 || x > 0.978 || (!mane && rng() > (tiger ? 0.68 : 0.4))) continue
    n.fromBufferAttribute(src.normal, i).normalize()
    let hairLength = tiger ? 0.0095 : 0.009
    if (mane) hairLength = tiger ? 0.017 : 0.033
    if (lioness) hairLength = x > 0.683 && y < 0.921 ? 0.014 : 0.008
    const length = (0.55 + 0.54 * rng()) * hairLength * (tiger && y > 1.108 ? 0.34 : 1)
    const width = 0.00044 + rng() * (mane ? 0.00083 : 0.00074)
    axis.set(y < 0.5 ? -0.08 : -0.6, y < 0.55 ? -1 : -(mane ? 1 : 0.53), rng() * 0.28 - 0.14)
    tangent.copy(axis).addScaledVector(n, -axis.dot(n)).normalize()
    perpendicular.crossVectors(tangent, n).normalize()
    const scatter = (rng() - 0.5) * 0.47
    const height = 0.16 + rng() * 0.42
    for (let j = 0; j < 3; j++) {
      position.copy(p)
      if (j < 2) position.addScaledVector(perpendicular, j ? -width : width).addScaledVector(n, -0.0002)
      else
        position
          .addScaledVector(tangent, length)
          .addScaledVector(n, length * height)
          .addScaledVector(perpendicular, length * scatter)
      attrs.position.setXYZ(v, position.x, position.y, position.z)
      attrs.normal.setXYZ(v, n.x, n.y, n.z)
      attrs.uv.setXY(v, src.uv.getX(i), src.uv.getY(i))
      for (let k = 0; k < 4; k++) {
        attrs.skinIndex.setComponent(v, k, src.skinIndex.getComponent(i, k))
        attrs.skinWeight.setComponent(v, k, src.skinWeight.getComponent(i, k))
      }
      v++
    }
  }
  out.setDrawRange(0, v)
  const mat = mesh.material.clone()
  mat.normalMap = null
  mat.side = T.DoubleSide
  const fur = new T.SkinnedMesh(out, mat)
  fur.bind(mesh.skeleton, mesh.bindMatrix)
  fur.receiveShadow = true
  fur.boundingSphere = new T.Sphere(new T.Vector3(0, 0.65, 0), 2)
  mesh.parent.add(fur)
  return mat
}

export function coat(root, tiger, lioness = false) {
  let mesh
  root.traverse((m) => {
    if (m.isSkinnedMesh && m.material.map) mesh = m
  })
  const rest = bindTransform(mesh)
  const eyes = tiger
    ? [
        [1.062, 1.043, 0.044],
        [1.027, 1.04, -0.09],
      ]
    : [
        [1.034, 1.094, 0.052],
        [1.01, 1.094, -0.085],
      ]
  const face = new T.Vector3()
  const uniforms = {
    coatBind: { value: rest },
    eyeA: { value: new T.Vector3(...eyes[0]) },
    eyeB: { value: new T.Vector3(...eyes[1]) },
    faceMotion: { value: face },
  }
  const declarations = `
    uniform mat4 coatBind;
    uniform vec3 eyeA,eyeB,faceMotion;
    varying vec3 coatP;
    vec3 eyeOffset(vec3 p) {
      return p-(p.z>-.022?eyeA:eyeB);
    }
  `
  const finish = (material, hair = false) => {
    material.metalness = 0
    material.roughnessMap = null
    material.roughness = 0.94
    material.normalScale?.setScalar(tiger ? 0.73 : lioness ? 0.42 : 0.88)
    material.customProgramCacheKey = () => 'catCoat-' + tiger + '-' + hair + '-' + lioness
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader =
        declarations +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        coatP=(coatBind*vec4(position,1.)).xyz;
        vec3 off=eyeOffset(coatP);
        float lid=(1.-smoothstep(.019,.043,length(off*vec3(1.,1.22,.91))))*faceMotion.x;
        transformed.y-=(off.y+.002)*lid*.91;
        float ear=length((coatP-vec3(${tiger ? '.90' : '0.87'},${tiger ? '1.20' : '1.27'},coatP.z>0.?.135:-.142))*vec3(1.,.83,1.));
        float earWeight=1.-smoothstep(.027,.096,ear);
        float flex=earWeight*(coatP.z>0.?faceMotion.y:faceMotion.z);
        transformed.xyz+=vec3(-.028,-.014,.021*sign(coatP.z))*flex;
        ${
          tiger
            ? `
          float fore=smoothstep(.19,.34,coatP.x)*(1.-smoothstep(.37,.70,coatP.y))*smoothstep(.075,.17,coatP.y);
          transformed.z-=fore*(coatP.z-.12*sign(coatP.z))*.235;
          transformed.x-=fore*(coatP.x-.527)*.195;
        `
            : ''
        }
      `
        )
      if (hair || lioness)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <normal_fragment_begin>',
          hair
            ? '#include <normal_fragment_begin>\n normal *= faceDirection;'
            : `#include <normal_fragment_begin>
          // The relaxed chest has a few in-turned folds. Their normals
          // already face out, so keep the lighting continuous at the seam.
          if (p.x>.29 && p.x<.98 && p.y>.371) normal *= faceDirection;
          `
        )
      shader.fragmentShader =
        declarations +
        `
        float furHash(vec3 p) {
          vec3 q=fract(p*.1031);
          q+=dot(q,q.yzx+33.33);
          return fract((q.x+q.y)*q.z);
        }
        float furNoise(vec3 p){
          vec3 i=floor(p),d=fract(p);
          d=d*d*(3.-2.*d);
          vec4 s=vec4(0.,1.,0.,1.);
          return mix(mix(mix(furHash(i),furHash(i+s.yxx),d.x),mix(furHash(i+s.xyx),furHash(i+s.yyx),d.x),d.y),
                     mix(mix(furHash(i+s.xxy),furHash(i+s.yxy),d.x),mix(furHash(i+s.xyy),furHash(i+1.),d.x),d.y),d.z);
        }
      ` +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
        #include <map_fragment>
        vec3 p=coatP;
        vec3 off=eyeOffset(p);
        float eye=1.-smoothstep(.012,.022,length(off*vec3(1.,1.55,.92)));
        vec3 fur=diffuseColor.rgb;
        float tufts=furNoise(p*vec3(31.,49.,41.));
        float strands=furNoise(vec3(p.x*.42-p.y,p.y*.44+p.x,p.z)*vec3(66.,361.,247.));
        ${
          tiger
            ? `
          // Soft, umber undercoat between the black guard hairs.
          float ochre=smoothstep(.012,.31,fur.r-fur.b);
          vec3 sienna=fur*vec3(.42,.72,.98)+vec3(.015,.025,.031)*fur.r;
          fur=mix(fur*.82,sienna,ochre);
          float fore=smoothstep(.24,.39,p.x)*(1.-smoothstep(.43,.67,p.y))*smoothstep(.16,.31,p.y);
          float wave=p.y+.27*(p.x-.51)+.091*sin(p.x*6.4-p.z*1.75)+.018*(tufts-.5)+.005*strands;
          float stripe=smoothstep(.64,.99,cos(wave*73.+sin(wave*31.)*.84))*fore;
          fur*=1.-stripe*.78*(1.-smoothstep(.54,.65,p.x));
        `
            : `
          fur*=vec3(.81,.84,.89);
        `
        }
        ${
          lioness
            ? `
          // Short coat, a pale throat bib and broken cheek markings. The
          // head in the scan sits slightly off the long axis of the spine.
          float u=p.x-.163*(p.z+.008)*smoothstep(.704,.935,p.x);
          float side=abs(p.z-mix(.011,.154-.163*p.x,smoothstep(.7,.935,p.x)));
          float coarse=furNoise(p*vec3(18.,28.,32.));
          float grain=furNoise(p*vec3(347.,407.,361.));
          float brisket=smoothstep(.404,.566,p.x)*(1.-smoothstep(.143,.232,side));
          float neck=smoothstep(.083,.222,p.x)*smoothstep(.425-.13*brisket,.559-.11*brisket,p.y);

          float forehead=smoothstep(1.125,1.173,p.y);
          float bridge=1.-smoothstep(.874,.993,u-.026*forehead+.017*(tufts-.5));
          float throat=1.-smoothstep(.751,.964,p.y+side*.524-.388*(u-.65));
          float cheek=smoothstep(.633,.797,u)*(1.-smoothstep(.915,1.009,u));
          float bib=max(throat,cheek*(1.-smoothstep(.918,1.028,p.y)));
          float ridge=smoothstep(.943,1.144,p.y);
          float chest=1.-smoothstep(.52,.74,p.y+.42*side);
          float black=1.-smoothstep(.012,.055,fur.r);
          vec3 gold=vec3(.313,.163,.067);
          vec3 sand=vec3(.568,.39,.219);
          vec3 tawny=mix(gold,vec3(.245,.128,.059),ridge*.64);
          tawny=mix(tawny,sand,max(.94*bib,.49*chest));
          float fleck=furNoise(vec3((p.x-p.y*.39)*23.,(p.y+p.x*.39)*86.,p.z*67.));
          float run=furNoise(vec3((p.x+p.y*.44)*39.,(p.y-p.x*.44+.007*coarse)*437.,p.z*338.));
          // Lay the neck fur down and back, towards the shoulder.
          strands=mix(strands,run,neck*bridge);
          tawny*=mix(vec3(1.),diffuse*vec3(1.11,1.298,1.642),.632);
          tawny*=.76+.145*coarse+.145*tufts+.213*fleck;
          // Darker hair along the raised ridge of each shoulder blade.
          float blade=exp(-pow(abs((u-.469-(p.y-.779)*.346)/.076),2.))*smoothstep(.55,.775,p.y);
          float fold=exp(-pow(abs((u-.325+(p.y-.719)*.205)/.042),2.))*smoothstep(.642,.782,p.y);
          tawny*=1.+.107*blade-.112*fold;
          float channel=1.-smoothstep(.005,.067,abs(side-.068-.045*(p.y-.57)));
          tawny*=1.-.146*brisket*channel*(1.-smoothstep(.62,.814,p.y));
          float flank=(1.-smoothstep(.265,.747,p.y))*(1.-smoothstep(.133,.473,abs(p.x)));
          float cream=smoothstep(.421,.555,p.y)*(1.-smoothstep(.561,.718,p.y+side*.351));
          fur*=vec3(.91,1.009,1.237);
          fur=mix(fur,sand,cream*.42);
          fur=mix(fur,tawny,neck*bridge);
          // Short stipple across the forehead and the cheekbones.
          fur*=.762+.334*grain+.142*run;
          fur*=1.+.58*flank;
          float accent=smoothstep(.974,1.05,u)*(1.-smoothstep(1.085,1.14,p.y));
          fur=mix(fur,fur*vec3(.7,.762,.82),accent*black);
        `
            : ''
        }
        // Darkening where the coat turns under the body or meets the soil.
        float belly=(1.-smoothstep(.28,.75,p.y))*(1.-smoothstep(.18,.42,abs(p.x)));
        float soil=(1.-smoothstep(.01,.28,p.y));
        fur*=1.-.29*belly-.24*soil;
        fur*=.76+.22*tufts+.27*strands;
        fur+=vec3(.005,.0037,.0026)*(.5+tufts);
        diffuseColor.rgb=mix(fur,fur*vec3(.41,.34,.28),eye);
      `
          )
          .replace(
            '#include <opaque_fragment>',
            `
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        outgoingLight+=edge*sqrt(diffuseColor.rgb)*vec3(.092,.076,.054);
        // A small corneal catchlight and the closing line of the eyelid.
        float glint=1.-smoothstep(.0004,.0025,length(off.yz-vec2(.004,.0035)));
        outgoingLight=mix(outgoingLight+glint*eye*.82,vec3(.021,.012,.005),eye*faceMotion.x);
        #include <opaque_fragment>
      `
          )
    }
  }
  finish(guardHairs(mesh, rest, tiger, lioness), true)
  finish(mesh.material)
  return (t, turn, motion, reach) => {
    const blinkTime = t * (tiger ? 1.74 : 1.47) + 0.53 * sin(t * 0.71) + (tiger ? 1.85 : 0.29)
    const blink = max(0, cos(blinkTime)) ** 93
    const ear = (d) => max(0, cos(2.06 * t + d + 0.6 * sin(1.49 * t))) ** 18 * (0.84 + 0.15 * sin(25 * t))
    face.set(
      blink,
      ear(1.2) + 0.21 * turn + 0.25 * reach + 0.12 * motion,
      ear(-1.7) - 0.21 * turn + 0.25 * reach + 0.12 * motion
    )
  }
}
