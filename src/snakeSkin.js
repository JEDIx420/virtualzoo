import * as T from 'three'

const { abs, PI, sin, cos, min, max, pow } = Math
const tau = 2 * PI
const smooth = (x, a, b) => T.MathUtils.smoothstep(x, a, b)
const V = () => new T.Vector3()

// Engrave overlapping scales into a repeating relief. A single height field
// supplies normals for the back, smoother shields under the belly and lips.
const reliefs = new Map()
export function scales(plates = false) {
  if (reliefs.has(plates)) return reliefs.get(plates)
  const w = 512,
    h = 256,
    data = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h
      const transverse = abs(u - 0.5)
      const rows = plates ? 12 : 16
      const y = v * rows + 0.023 * sin(tau * u * 8)
      const x = u * (plates ? 20 : 38)
      let scale = 0
      for (let k = Math.floor(y) - 1; k <= Math.floor(y) + 1; k++) {
        const dx = x + 0.5 * (k % 2) - Math.round(x + 0.5 * (k % 2))
        const dy = y - k
        const d = plates
          ? pow(1.91 * abs(dx), 3) + pow(1.82 * abs(dy), 3)
          : pow(abs(dx) * 1.88, 1.67) + pow(abs(dy) * 1.34, 1.84)
        const f = (1 - smooth(d, 0.68, 1.09)) * (0.79 + 0.16 * dy + 0.17 * (1 - d))
        scale = max(scale, f)
      }
      const shield = (1 - smooth(y % 1, 0.74, 1)) * smooth(y % 1, 0, 0.104)
      const flat = plates ? 0 : smooth(transverse, 0.356, 0.375)
      data[j * w + i] = Math.floor(
        246 * (0.08 + 0.91 * ((1 - flat) * scale + flat * shield)) + (6 * ((i * 357 + j * 211) % 71)) / 71
      )
    }
  const map = new T.DataTexture(data, w, h, T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  reliefs.set(plates, map)
  return map
}

// Pigment in material coordinates, independent of camera, time and pose.
// The dorsal midline is u = .5, with the seam hidden on the belly.
const marking = {
  anaconda: `
    float d=length(vec2((fract(t*.49+.28+.41*smoothstep(.44,.59,p.x))-.5)*2.35, (side-.32)*1.56));
    float oval=1.-smoothstep(.5,.699,d+fleck);
    float outer=length(vec2((fract(t*.51+.64)-.5)*3.72,(side-1.49)*2.59));
    float ocellus=1.-smoothstep(.73,.79,outer+fleck);
    vec3 c = mix(vec3(.056,.077,.029),vec3(.147,.142,.055),smoothstep(.02,1.73,side));
    c = mix(c,vec3(.008,.008,.004),max(oval,ocellus));
    c = mix(c,vec3(.234,.152,.047),1.-smoothstep(.41,.49,outer+fleck));
    float spatter=1.-smoothstep(.16,.26,length(vec2((fract(1.47*t)-.5)*2., (side-1.98)*2.38)));
    c *= 1.-.85*spatter;
  `,
  reticulated: `
    float net=abs(fract(t*.43)-.5)*2.;
    float edge=abs(net+side*.738-1.+.08*sin(9.*side+3.*t)+fleck);
    vec3 c=mix(vec3(.135,.124,.106),vec3(.27,.15,.064),smoothstep(.04,.5,side));
    c=mix(c,vec3(.36,.211,.094),1.-smoothstep(.18,.31,edge));
    c=mix(c,vec3(.013,.008,.005),1.-smoothstep(.104,.163,edge));
    float diamond=abs(net-.05)*1.88+abs(side-1.53)+fleck;
    c=mix(c,vec3(.014,.009,.007),1.-smoothstep(.51,.57,diamond));
    c=mix(c,vec3(.179,.142,.106),1.-smoothstep(.28,.36,diamond));
    float ivory=abs(net-.84)*1.19+abs(side-1.51)+fleck;
    c=mix(c,vec3(.035,.013,.007),1.-smoothstep(.5,.58,ivory));
    c=mix(c,vec3(.58,.482,.313),1.-smoothstep(.24,.34,ivory));
    c*=1.-.8*(1.-smoothstep(.078,.144,abs(fract(1.29*t)-.5)+abs(side-2.02)));
  `,
  rockpython: `
    float axis=abs(fract(.37*t)-.5)*2.;
    float saddle=pow(axis*1.41,3.)+pow(side*1.126,3.)+fleck;
    float lower=pow(abs(axis-.98)*1.98,2.)+pow(abs(side-1.438)*2.114,2.)+fleck;
    float lip=min(saddle,lower);
    vec3 c=mix(vec3(.268,.197,.108),vec3(.277,.23,.149),smoothstep(.16,2.,side));
    c=mix(c,vec3(.361,.272,.151),1.-smoothstep(1.12,1.52,lip));
    c=mix(c,vec3(.055,.024,.012),1.-smoothstep(.9,1.17,lip));
    c=mix(c,vec3(.207,.097,.034),1.-smoothstep(.57,.74,lip));
    c*=1.-.53*smoothstep(1.5,1.9,side)*(1.-smoothstep(.16,.22,abs(fract(t*1.11)-.5)));
  `,
  cobra: `
    float vbar=abs(fract(t*.89-.24*side+.018*sin(side*11.))-.5);
    float barred=smoothstep(.79,1.72,p.y);
    vec3 c=mix(vec3(.038,.042,.027),vec3(.164,.129,.053),smoothstep(.02,1.87,side));
    c=mix(c,vec3(.337,.287,.123),barred*(1.-smoothstep(.032,.077,vbar+fleck*.23)));
    float throat=smoothstep(1.388,1.704,side)*(1.-smoothstep(1.14,1.91,p.y));
    c=mix(c,vec3(.4,.306,.145),throat);
    c=mix(c,vec3(.068,.049,.026),throat*(1.-smoothstep(.071,.138,abs(fract(2.36*p.y+.072*weather)-.5))));
  `,
  prey: `
    vec3 c=mix(vec3(.141,.087,.036),vec3(.38,.239,.103),smoothstep(.36,2.03,side));
    c*=1.-.87*(1.-smoothstep(.07,.16,abs(fract(t*1.31+side*.25)-.5)+.053*weather));
  `,
}
const materials = new Map()
function skin(id) {
  if (materials.has(id)) return materials.get(id)
  const mat = new T.MeshStandardMaterial({
    bumpMap: scales(),
    bumpScale: 0.00136,
    roughness: id === 'anaconda' ? 0.41 : 0.5,
  })
  const frequency = id === 'prey' ? 8 : id === 'cobra' ? 3.1 : id === 'reticulated' ? 4.6 : 4.12
  const length = id === 'cobra' ? 0.369 : id === 'prey' ? 0.169 : 0.517
  mat.customProgramCacheKey = () => 'serpent-' + id
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 serpent;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      serpent=uv;
      vBumpMapUv.y*=${(1 / length).toFixed(6)};
    `
      )
    shader.fragmentShader =
      `
      varying vec2 serpent;
      float hashSnake(vec2 p){
        vec3 q=fract(vec3(p.xyx)*vec3(.1011,.1283,.1391));
        q+=dot(q,q.yzx+45.7);
        return fract((q.x+q.y)*q.z);
      }
      float mottleSnake(vec2 p){
        vec2 a=floor(p),u=smoothstep(0.,1.,fract(p));
        return mix(mix(hashSnake(a),hashSnake(a+vec2(1.,0.)),u.x),mix(hashSnake(a+vec2(0.,1.)),hashSnake(a+1.),u.x),u.y);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=serpent;
      float grain=mottleSnake(p*vec2(95.,119.))-.5;
      float moss=mottleSnake(p*vec2(18.,22.))-.5;
      float weather=mottleSnake(p*vec2(5.,6.))-.5;
      float fleck=.15*grain+.195*moss+.227*weather;
      float drift=mottleSnake(p*vec2(2.75,2.48))-.5;
      float side=abs(abs(p.x-.5)*6.283185+.081*moss+.15*weather+.247*drift);
      float t = p.y*${frequency.toFixed(2)}+.33*weather+.11*moss+.04*grain+.46*drift+.029*sin(21.*p.y)+.083*sin(4.*p.y+p.x);
      ${marking[id]}
      vec3 belly= ${id === 'cobra' ? 'c' : 'vec3(.47,.369,.213)'};
      c=mix(c,belly,smoothstep(2.06,2.32,side+fleck));
      float relief=texture2D(bumpMap,vBumpMapUv).r;
      vec2 row=vec2(38.,16.)*vBumpMapUv;
      float randomScale=hashSnake(floor(row))-.5;
      float highlights=hashSnake(floor(row+vec2(.39,.24)));
      c*=.43+.547*relief+.154*randomScale+.29*grain+.26*moss+.37*weather+.17*drift;
      c+=vec3(.028,.018,.012)*smoothstep(.834,1.,highlights)*relief;
      c=mix(c,vec3(.046,.028,.016),.24*(1.-smoothstep(.016,.092,highlights)));
      diffuseColor.rgb *= max(c,0.);
    `
      )
  }
  materials.set(id, mat)
  return mat
}

// Sweep an elliptical section along a chain of equidistant vertebrae.
// Project the last right vector onto the next tangent plane. This avoids
// flips where the cobra rises vertically or constrictors cross the coil.
export function spine(root, id, length, segments = 202, columns = 32) {
  const path = Array.from({ length: segments + 1 }, V)
  const stride = columns + 1,
    count = (segments + 1) * stride
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2)
  const index = []
  const cz = [],
    sy = []
  for (let j = 0; j <= columns; j++) {
    const theta = (j / columns - 0.5) * tau
    cz.push(sin(theta))
    sy.push(cos(theta))
    for (let i = 0; i <= segments; i++) {
      const n = i * stride + j
      uv.setXY(n, j / columns, (length * i) / segments)
      if (i < segments && j < columns) index.push(n, n + stride, n + 1, n + stride, n + stride + 1, n + 1)
    }
  }
  geometry.setAttribute('position', positions)
  geometry.setAttribute('normal', normals)
  geometry.setAttribute('uv', uv)
  geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, skin(id))
  mesh.name = id === 'prey' ? 'Rat snake' : 'Spine'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  root.add(mesh)
  const cross = V(),
    up = V(),
    right = V(),
    tangent = V()
  function deform(yaw, radius, cobra = false) {
    right.set(-sin(yaw), 0, cos(yaw))
    let prior = radius(0).w
    for (let i = 0; i <= segments; i++) {
      const p = path[i],
        s = (i * length) / segments
      const { w, h } = radius(s)
      tangent.subVectors(path[min(i + 1, segments)], path[max(i - 1, 0)]).normalize()
      if (tangent.lengthSq() < 0.01) tangent.set(id === 'prey' ? 1 : -1, 0, 0)
      right.addScaledVector(tangent, -right.dot(tangent))
      if (Math.abs(tangent.y) < 0.96 && (!cobra || s > 0.88)) {
        cross.set(tangent.z, 0, -tangent.x).normalize()
        if (right.lengthSq() < 0.05) right.copy(cross)
        right.lerp(cross, 0.27)
      }
      right.normalize()
      up.crossVectors(tangent, right).normalize()
      const slope = ((w - prior) * segments) / length
      prior = w
      for (let j = 0; j < stride; j++) {
        const side = cz[j],
          dorsal = sy[j],
          k = i * stride + j
        const lateral = side * w,
          height = dorsal * h
        const nx = (side * h) / w,
          ny = dorsal
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + slope * slope)
        positions.setXYZ(
          k,
          p.x + right.x * lateral + up.x * height,
          p.y + right.y * lateral + up.y * height,
          p.z + right.z * lateral + up.z * height
        )
        normals.setXYZ(
          k,
          (right.x * nx + up.x * ny - tangent.x * slope) * inv,
          (right.y * nx + up.y * ny - tangent.y * slope) * inv,
          (right.z * nx + up.z * ny - tangent.z * slope) * inv
        )
      }
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
  return { deform, path, mesh }
}
