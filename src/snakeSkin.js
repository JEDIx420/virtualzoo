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
  const w = 768,
    h = 384,
    data = new Uint8Array(w * h)
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const u = i / w,
        v = j / h
      const transverse = abs(u - 0.5)
      const rows = plates ? 12 : 16
      const y = v * rows + 0.064 * sin(tau * u * 4)
      const x = u * (plates ? 20 : 38)
      let scale = 0
      for (let k = Math.floor(y) - 1; k <= Math.floor(y) + 1; k++) {
        const dx = x + 0.5 * (k % 2) - Math.round(x + 0.5 * (k % 2))
        const dy = y - k
        const d = plates
          ? pow(1.91 * abs(dx), 2.7) + pow(1.77 * abs(dy), 2.4)
          : pow(abs(dx) * (1.96 + 0.31 * dy), 1.65) + pow(abs(dy + 0.052) * 1.43, 1.65)
        const f = (1 - smooth(d, 0.78, 1.1)) * (0.73 + 0.17 * dy + 0.21 * (1 - d))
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
    // Staggered dorsal saddles and smaller, rust-centred flank ocelli.
    float rowY=t*.47+.46*smoothstep(.49,.53,p.x);
    float variance=hashSnake(vec2(floor(rowY),floor(2.*p.x)))-.5;
    vec2 oval=vec2((fract(rowY)-.5)*(2.12+.45*variance),(side-.39-.24*variance)*1.71);
    float dorsalSpot=1.-smoothstep(.61,.67,length(oval)+fleck*.56);
    float ringT=t*.536+.46;
    float ringSize=hashSnake(vec2(floor(ringT),1.5));
    vec2 flank=vec2((fract(ringT)-.5)*(3.58+.6*ringSize),(side-1.45+.18*ringSize)*2.19);
    float ring=length(flank)+.76*fleck;
    vec3 c=mix(vec3(.029,.046,.021),vec3(.112,.119,.046),smoothstep(.06,1.77,side));
    c=mix(c,vec3(.004,.006,.003),max(dorsalSpot,1.-smoothstep(.66,.76,ring)));
    c=mix(c,vec3(.202,.114,.027),1.-smoothstep(.29,.42,ring+.17*ringSize));
    float speckle=abs(fract(t*1.44+.2*drift)-.5)+abs(side-1.92)*1.4;
    c*=.21+.79*smoothstep(.10,.19,speckle);
  `,
  reticulated: `
    // Broken interlocking diamonds. The dorsal chain meanders separately
    // from the pale lateral windows.
    float net=abs(fract(t*.423+.048*drift)-.5)*2.;
    float edge=abs(net+side*.802-.96+.081*sin(9.*side+2.8*t)+fleck*.68);
    vec3 c=mix(vec3(.105,.088,.065),vec3(.273,.139,.036),smoothstep(.04,.68,side));
    c=mix(c,vec3(.389,.217,.077),1.-smoothstep(.205,.308,edge));
    c=mix(c,vec3(.009,.006,.005),1.-smoothstep(.119,.183,edge));
    float sideLace=abs(net-.12)*1.66+abs(side-1.39)+fleck*.79;
    c=mix(c,vec3(.014,.009,.007),1.-smoothstep(.55,.604,sideLace));
    c=mix(c,vec3(.126,.108,.081),1.-smoothstep(.27,.36,sideLace));
    float ivory=abs(net-.86)*1.07+abs(side-1.57)+fleck*.76;
    c=mix(c,vec3(.019,.011,.007),1.-smoothstep(.53,.618,ivory));
    c=mix(c,vec3(.615,.525,.354),1.-smoothstep(.28,.36,ivory));
    float chain=abs(fract(t*.86+.036*sin(t))-.5)+abs(side-2.03);
    c*=.19+.81*smoothstep(.07,.143,chain);
    c*=.79+.21*smoothstep(.058,.154,abs(net-.71*side+.042*moss));
  `,
  rockpython: `
    float axis=abs(fract(.43*t+.04*sin(side*4.))-.5)*2.;
    float tile=hashSnake(vec2(floor(.43*t),.63));
    float saddle=pow(axis*(1.26+tile*.17),3.5)+pow(side*1.19,3.7)+fleck*1.74;
    float lower=pow(abs(axis-.963)*1.74,2.3)+pow(abs(side-1.39)*2.13,2.24)+fleck;
    float lip=min(saddle,lower);
    vec3 c=mix(vec3(.265,.163,.082),vec3(.326,.247,.158),smoothstep(.16,2.,side));
    c=mix(c,vec3(.412,.334,.211),1.-smoothstep(1.06,1.57,lip));
    c=mix(c,vec3(.037,.019,.008),1.-smoothstep(.89,1.16,lip));
    c=mix(c,mix(vec3(.081,.046,.023),vec3(.189,.092,.043),tile),1.-smoothstep(.53,.72,lip));
    float dash=abs(fract(t*1.26+.1*side)-.5);
    c*=1.-.84*smoothstep(1.54,1.84,side)*(1.-smoothstep(.16,.25,dash+fleck));
  `,
  cobra: `
    // Melanistic adult. The dark hood catches a blue graphite sheen;
    // smoky ventral shields remain visible under the chin.
    float chevron=abs(fract(t*.82-.243*side+.047*weather)-.5);
    float remnant=smoothstep(1.58,2.54,p.y)*(1.-smoothstep(.006,.049,chevron));
    vec3 c=mix(vec3(.003,.004,.006),vec3(.012,.016,.018),smoothstep(.06,1.94,side));
    c+=vec3(.011,.014,.017)*remnant;
    float throat=smoothstep(1.54,2.23,side)*(1.-smoothstep(.68,1.48,p.y));
    float throatEdge=1.-smoothstep(.22,.31,abs(fract(p.y*3.86+weather*.04)-.5));
    c=mix(c,mix(vec3(.021,.023,.022),vec3(.067,.06,.047),throatEdge),throat);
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
    bumpScale: id === 'cobra' ? 0.00143 : 0.00171,
    roughness: id === 'cobra' ? 0.425 : id === 'anaconda' ? 0.37 : 0.48,
  })
  const frequency = id === 'prey' ? 8 : id === 'cobra' ? 3.1 : id === 'reticulated' ? 4.6 : 4.12
  const length = id === 'cobra' ? 0.288 : id === 'prey' ? 0.169 : 0.384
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
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 p=serpent;
      float grain=mottleSnake(p*vec2(95.,119.))-.5;
      float moss=mottleSnake(p*vec2(18.,22.))-.5;
      float weather=mottleSnake(p*vec2(5.,6.))-.5;
      float fleck=.094*grain+.135*moss+.24*weather;
      float drift=mottleSnake(p*vec2(2.75,2.48))-.5;
      float side=abs(abs(p.x-.5)*6.283185+.081*moss+.15*weather+.247*drift);
      float t = p.y*${frequency.toFixed(2)}+.33*weather+.11*moss+.04*grain+.46*drift+.029*sin(21.*p.y)+.083*sin(4.*p.y+p.x);
      ${marking[id]}
      vec3 belly= ${id === 'cobra' ? 'c' : 'vec3(.47,.369,.213)'};
      c=mix(c,belly,smoothstep(2.06,2.32,side+fleck));
      float relief=texture2D(bumpMap,vBumpMapUv).r;
      vec2 row=vec2(38.,16.)*vBumpMapUv;
      row.x+=.5*mod(floor(row.y+.5),2.);
      row+=.5;
      float randomScale=hashSnake(floor(row))-.5;
      float highlights=hashSnake(floor(row)+9.24);
      float sharp=1.-smoothstep(.44,1.34,length(fwidth(row)));
      c*=.37+.71*relief+.21*randomScale*sharp+.18*grain+.18*moss+.29*weather+.2*drift;
      c+=vec3(.016,.014,.011)*smoothstep(.924,1.,highlights)*relief*sharp;
      c*=1.-.29*(1.-smoothstep(.016,.092,highlights))*sharp;
      diffuseColor.rgb *= max(c,0.);
    `
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor+=.13*(.78-relief)+.054*randomScale*sharp;
      `
        )
  }
  materials.set(id, mat)
  return mat
}

// Sweep an elliptical section along a chain of equidistant vertebrae.
// Project the last right vector onto the next tangent plane. This avoids
// flips where the cobra rises vertically or constrictors cross the coil.
export function spine(root, id, length, segments = 256, columns = 40) {
  const path = Array.from({ length: segments + 1 }, V)
  const stride = columns + 1,
    count = (segments + 1) * stride
  const geometry = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const normals = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  const uv = new T.BufferAttribute(new Float32Array(count * 2), 2).setUsage(T.DynamicDrawUsage)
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
      const { w, h, grip = 0, flare = 0 } = radius(s)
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
        // Flatten the scutes on the ground side. A broader lower
        // section prevents a round tube balancing on a single point.
        const ventral = dorsal < 0 ? 1 : 0
        if (id !== 'prey') uv.setY(k, s + grip * ventral * dorsal * dorsal)
        const widthFactor = 1 - 0.159 * dorsal * ventral
        const lateral = side * w * widthFactor,
          height = dorsal * h * (1 + 0.273 * ventral * (1 + dorsal)) - 0.026 * flare * side * side
        const nx = ((side * h) / w) * (1 + ventral * (0.273 + 0.546 * dorsal)),
          ny = dorsal * widthFactor + 0.159 * ventral * side * side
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
    if (id !== 'prey') uv.needsUpdate = true
    positions.needsUpdate = normals.needsUpdate = true
  }
  return { deform, path, mesh }
}
