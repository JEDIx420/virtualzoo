import { climate } from './climate.js'
import * as T from 'three'
import { compact, lite } from './resources.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { habitats, ground, clamp } from './simulation.js'

// Store depth below the two waterlines plus two independent noise channels.
// The map is generated once from the same terrain used for walking and IK.
function basinMap(backwater) {
  const W = 384,
    H = 352,
    bytes = new Uint8Array(W * H * 4)
  // Channels have a fixed meaning even in parks with a single wet stop
  // or several copies of the same wet habitat.
  const estuary = habitats.find((h) => h.wet && h.id !== 'hippo')
  const marsh = habitats.find((h) => h.wet && h.id === 'hippo')
  let seed = 381
  const noise = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = (i + 0.5) / 8 - 24,
        z = (j + 0.5) / 8 - 44,
        k = 4 * (i + j * W)
      if (backwater) bytes[k] = clamp((-ground(backwater, x, z) - 0.038) / 1.6) * 255
      else if (estuary) bytes[k] = clamp(-ground(estuary, x, z) / 1.6) * 255
      if (!backwater && marsh) bytes[k + 1] = clamp(-ground(marsh, x, z) / 1.6) * 255
      bytes[k + 2] = noise()
      bytes[k + 3] = noise()
    }
  const map = new T.DataTexture(bytes, W, H)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}
const capacity = 6
// Linear-light scattering at the shallows and in deep water. A still bayou
// has less wind chop than the river, but the animals' wakes are unchanged.
const pools = {
  anaconda: { rim: [0.12, 0.21, 0.117], deep: [0.013, 0.072, 0.05], flow: 0.58 },
  crocodile: { rim: [0.11, 0.27, 0.186], deep: [0.008, 0.097, 0.092], flow: 1, falls: 5.8 },
  hippo: { rim: [0.09, 0.2, 0.112], deep: [0.017, 0.109, 0.092], flow: 1, falls: -3.6 },
  gharial: { rim: [0.21, 0.43, 0.35], deep: [0.014, 0.17, 0.19], flow: 1.27 },
  mugger: { rim: [0.14, 0.29, 0.085], deep: [0.027, 0.138, 0.064], flow: 0.81, falls: 5.76 },
  alligator: { rim: [0.18, 0.128, 0.058], deep: [0.036, 0.048, 0.028], flow: 0.52 },
}
export function estuary(floatTargets = true) {
  const shader = {
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      clock: { value: 0 },
      bed: { value: null },
      pool: { value: 0 },
      wake: { value: Array.from({ length: capacity }, () => new T.Vector4()) },
      motion: { value: Array.from({ length: capacity }, () => new T.Vector4()) },
      count: { value: 0 },
      impact: { value: new T.Vector3() },
      falls: { value: new T.Vector2() },
      rim: { value: new T.Vector3() },
      deep: { value: new T.Vector3() },
      flow: { value: 1 },
      weather: { value: new T.Vector3() },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      uniform float clock;
      varying vec4 mirror;
      varying vec3 world;
      varying vec2 patchUV;
      void main(){
        vec4 p=vec4(position,1.);
        patchUV=vec2(uv.x,1.-uv.y);
        // A few millimetres of actual swell soften the moving shoreline.
        p.z+=.008*sin(position.x*2.83+position.y*3.3-clock*1.63)+.005*sin(position.y*5.4+clock*2.3);
        mirror=textureMatrix*p;
        world=(modelMatrix*p).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform float clock,pool;
      uniform float flow; uniform vec3 weather;
      uniform vec3 rim,deep;
      uniform sampler2D bed,tDiffuse;
      uniform int count;
      uniform vec4 wake[6],motion[6];
      uniform vec2 falls;
      uniform vec3 impact;
      varying vec4 mirror;
      varying vec3 world;
      varying vec2 patchUV;
      vec2 field(vec2 p){return texture2D(bed,p).ba-.5;}
      void main(){
        vec2 p=(patchUV-.5)*vec2(48.,44.)-vec2(0.,22.);
        float t=clock;
        vec2 depths=texture2D(bed,patchUV).rg;
        float depth=1.6*mix(depths.r,depths.g,pool);
        vec3 view=normalize(cameraPosition-world);
        float range=distance(world,cameraPosition);
        float fine=1.-smoothstep(13.,48.,range);
        vec2 wind=vec2(t*.0035,-t*.0065)*flow;
        vec2 broad=field(p*.0035+wind*.13);
        vec2 a=field(p*vec2(.008,.019)+wind*.6+broad*.001);
        vec2 b=field(mat2(.73,-.68,.68,.73)*p*vec2(.029,.054)-wind*1.42+a*.002);
        vec2 tiny=field(p*vec2(.091,.116)+wind*2.6-b*.003);
        vec2 slope=(.044*broad+.092*a+.064*b+.044*tiny*fine)*(.46+.54*smoothstep(0.,.48,depth));
        slope.y+=.018*sin(dot(p,vec2(3.8,5.2))-t*2.5+b.x*1.7);
        slope*=flow;
        if(weather.x>.001){
          vec2 cell=p*2.55;
          float phase=fract(sin(dot(floor(cell),vec2(78.,24.7)))*4378.3);
          float age=fract(clock*1.39+phase);
          vec2 v=fract(cell)-.5+.14*vec2(cos(phase*82.),sin(phase*37.));
          float r=length(v);
          slope+=weather.x*fine*v/max(.03,r)*.22*cos(61.*r-age*21.)*exp(-20.*abs(r-.33*age))*(1.-age);
        }
        float foam=0.;
        // The wake is expressed in each swimmer's longitudinal frame. An
        // outward bow wave becomes two trailing crests and a turbulent core.
        for(int i=0;i<6;i++){
          if(i>=count)break;
          vec4 w=wake[i],m=motion[i];
          vec2 delta=p-w.xy;
          float d=length(delta);
          if(d>8.)continue;
          vec2 across=vec2(-w.w,w.z);
          float along=dot(delta,w.zw), side=dot(delta,across);
          float scale=m.z, speed=m.y;
          float behind=max(0.,.77*scale-along);
          float bow=length(vec2(max(0.,along-.77*scale),side))-.34*scale-.32*behind;
          float quiet=length(vec2(along*.53,side))-.36*scale;
          float pulse=cos(17.*quiet-4.5*t+float(i))*exp(-abs(quiet)*2.78);
          float wash=smoothstep(.06,1.28,speed)*exp(-behind*.53)*(1.-smoothstep(.87*scale,1.65*scale,along));
          float trail=wash*smoothstep(.42,1.88,behind/scale);
          float eddy=side+.27*scale*sin(3.6*behind-3.2*t+float(i))+.17*b.x;
          float crests=cos(bow*18.-t*3.4+.61*a.x)*exp(-abs(bow)*2.32)*wash;
          float swirls=m.w*sin(16.*d-t*8.+b.x)*exp(-.86*d);
          vec2 outward=delta/max(.01,d);
          slope+=(.055*pulse*outward+.19*crests*(tanh(side*5.)*across+.38*w.zw)+swirls*(.25*outward+.47*b))*m.x;
          slope+=m.x*trail*(.065*b+.018*across*sin(13.*eddy+1.1*t))*exp(-abs(eddy)*1.35);
          foam+=m.x*(max(0.,crests)*.29+.21*trail*exp(-abs(eddy)*2.7)+.65*abs(swirls));
        }
        vec2 throwDelta=p-impact.xy;
        float ring=length(throwDelta)-impact.z*1.68;
        slope+=throwDelta/max(.04,length(throwDelta))*cos(23.*ring)*.23*exp(-abs(ring)*3.2-1.07*impact.z);
        vec2 base=p-falls;
        float rapids=length(base*vec2(.5,.93));
        float boil=exp(-.76*rapids);
        slope+=boil*(.7*b+.11*normalize(base+vec2(.0002))*sin(15.*rapids-t*5.7));
        foam+=1.94*boil;
        vec3 normal=normalize(vec3(slope.x,1.,slope.y));
        float incidence=clamp(dot(normal,view),0.,1.);
        float fresnel=.056+.91*pow(1.-incidence,4.4);
        vec2 uv=mirror.xy/mirror.w;
        vec2 offset=vec2(dot(slope,vec2(view.z,-view.x)),dot(slope,view.xz));
        vec3 reflection=texture2D(tDiffuse,clamp(uv+offset*vec2(.089,.19),.002,.998)).rgb;
        // The clear margin lets the real sand, submerged limbs and fish
        // show through. Absorption builds up with the underwater path.
        float path=depth/max(.32,incidence);
        // Looking straight down removes much of the surface glare,
        // revealing the riverbed and swimmers in the deeper channel.
        float absorption=1.-exp(-mix(1.17,.43,smoothstep(.07,.70,view.y))*path);
        vec3 body=mix(rim,deep,smoothstep(.0,1.27,path))*(1.+.24*broad.y+.11*a.x);
        float glimmer=pow(max(0.,1.-abs(a.x+b.x*.68-.07)),13.);
        body+=vec3(.052,.086,.056)*glimmer*exp(-path*.8);
        float opacity=clamp(.08+.77*absorption+fresnel*(.92-.77*absorption),.08,.985);
        // Bright clouds reflected at grazing angles retain detail.
        reflection=reflection/(1.+.52*reflection);
        vec3 colour=mix(body*weather.y,reflection,clamp((fresnel+.095*absorption)/opacity,0.,1.));
        vec3 halfDir=normalize(normalize(vec3(.68,1.,.16))+view);
        float spec=clamp(dot(normal,halfDir),0.,1.);
        colour+=weather.z*vec3(1.,.89,.65)*(3.6*pow(spec,590.)+.19*pow(spec,68.));
        float edge=exp(-depth*20.)*smoothstep(.11,.45,b.y+tiny.x);
        float bubbles=smoothstep(.17,.79,foam*(.67+tiny.x*.85+b.y*.85))+edge*.27;
        gl_FragColor=vec4(mix(colour,vec3(.69,.83,.74),bubbles),max(opacity,bubbles));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }
  const water = new Reflector(new T.PlaneGeometry(48, 44, 138, 128), {
    shader,
    textureWidth: lite ? 320 : compact ? 512 : 864,
    textureHeight: lite ? 192 : compact ? 320 : 512,
    multisample: 0,
    clipBias: 0.002,
  })
  if (!floatTargets || lite) water.getRenderTarget().texture.type = T.UnsignedByteType
  water.rotation.x = -Math.PI / 2
  water.material.transparent = true
  water.material.depthWrite = false
  water.renderOrder = 1
  const u = water.material.uniforms
  const wetlands = basinMap()
  const river = habitats.find((h) => h.id === 'anaconda')
  const cove = river && basinMap(river)
  u.bed.value = wetlands
  const draw = water.onBeforeRender
  const last = new T.Matrix4()
  let skip = false,
    lastPool = -1
  water.onBeforeRender = function (renderer, scene, camera, ...args) {
    // Reproject only while the view is still. Never show a previous
    // enclosure's reflection after switching habitat or camera.
    if (!skip || !last.equals(camera.matrixWorld) || lastPool !== water.position.x) {
      draw.call(this, renderer, scene, camera, ...args)
      last.copy(camera.matrixWorld)
      lastPool = water.position.x
      skip = true
    } else skip = false
  }
  water.tick = (a, time, others = []) => {
    const backwater = a.h.id === 'anaconda'
    water.position.set(a.h.x, backwater ? -0.038 : 0, -22)
    u.bed.value = backwater ? cove : wetlands
    u.clock.value = time
    u.weather.value.set(
      climate.rain,
      (0.14 + 0.86 * climate.day) * (1 - 0.42 * climate.cloud),
      climate.day * (1 - climate.cloud)
    )
    const hippo = a.h.id === 'hippo'
    u.pool.value = hippo ? 1 : 0
    const habitat = pools[a.h.variant] ?? pools[a.h.id]
    u.rim.value.fromArray(habitat.rim)
    u.deep.value.fromArray(habitat.deep)
    u.flow.value = habitat.flow
    u.falls.value.set(habitat.falls ?? 100, -30.2)
    let n = 0
    function add(b, wet, scale, thrash = 0) {
      if (wet < 0.015 || n >= capacity) return
      u.wake.value[n].set(b.x, b.z, Math.cos(b.yaw), Math.sin(b.yaw))
      // Bow waves flatten as the back clears the surface. A brief eddy
      // remains at entry and as the animal rises for its next breath.
      const surface = wet * (1 - 0.96 * (b.submersion || 0))
      const eddy = 0.67 * Math.abs(b.diveRate || 0)
      u.motion.value[n++].set(surface, Math.abs(b.speed || 0), scale * (b.h?.rigSize || 1), thrash + eddy)
    }
    const disturbance = (b) => {
      if (b.roll) return 1.9 * Math.sin(Math.PI * b.roll)
      // The first pulse comes from pushing off. Spread a second ring as
      // the chest comes back down, even if the player has stopped steering.
      const j = b.leap
      if (j) return (j.load * 0.37 + j.lift * 0.51 + j.impact * 1.47) * j.size
      return b.strike || b.meal?.strike || 0
    }
    if (!backwater) add(a, a.swim, hippo ? 1.48 : 1, a.meal?.winner ? 0 : disturbance(a))
    for (const b of others) add(b, b.swim, b.scale * (hippo ? 1.48 : 1), disturbance(b))
    const m = a.meal
    if (m?.zone === 'pool' && m.stage === 'hunt') add(m, 0.74, 0.31)
    u.count.value = n
    if (backwater) {
      // Drops from the canopy occasionally disturb the otherwise still pool.
      const cycle = Math.floor(time / 3.7)
      u.impact.value.set(3.4 * Math.sin(cycle * 17.5), -12.6 + Math.cos(cycle * 4.2), time % 3.7)
    } else if (m?.stage === 'hunt' && !m.live) u.impact.value.set(m.x, m.z, m.age)
    else u.impact.value.z = 20
  }
  return water
}
