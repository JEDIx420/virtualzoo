import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'

export function estuary() {
  const shader = {
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      time: { value: 0 },
      body: { value: new T.Vector2() },
      wake: { value: 0 },
      impact: { value: new T.Vector3() },
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 mirror;
      varying vec3 world;
      void main(){
        mirror=textureMatrix*vec4(position,1.);
        world=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform float time,wake;
      uniform vec2 body;
      uniform vec3 impact;
      uniform sampler2D tDiffuse;
      varying vec4 mirror;
      varying vec3 world;
      float rand(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
      float noise(vec2 p){
        vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(rand(i),rand(i+vec2(1,0)),f.x),mix(rand(i+vec2(0,1)),rand(i+1.),f.x),f.y);
      }
      void main(){
        vec2 p=world.xz;
        float t=time*.42;
        float d=length(p-body);
        float ring=length(p-impact.xy)-impact.z*2.;
        float a=sin(d*15.-time*6.+noise(p*3.)*2.8)*exp(-d*.93)*wake + sin(ring*26.)*exp(-abs(ring)*5.-impact.z);
        float ripple=noise(p*vec2(2.4,10.)+vec2(t,-t))*.65+noise(p*vec2(9.,31.)+t)*.24+noise(2.*p-t)*.6-.73+a*.5;
        vec3 ray=normalize(cameraPosition-world);
        vec2 st=mirror.xy/mirror.w;
        st+=vec2(ripple*.019,ripple*.029);
        vec3 refl=texture2D(tDiffuse,clamp(st,.004,.996)).rgb;
        float fresnel=pow(1.-max(0.,ray.y),3.);
        vec3 deep=mix(vec3(.012,.091,.078),vec3(.036,.265,.24),noise(p*.46+t*.1)+ripple*.19);
        vec3 c=mix(deep,refl,.21+.67*fresnel);
        c+=vec3(1.,.94,.74)*pow(clamp(ripple*1.6,0.,1.),10.)*.93;
        c+=max(0.,a)*.066;
        gl_FragColor=vec4(c,.71+.28*fresnel);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }
  const water = new Reflector(new T.PlaneGeometry(48, 44), {
    shader,
    textureWidth: 768,
    textureHeight: 432,
    multisample: 0,
    clipBias: 0.002,
  })
  water.rotation.x = -Math.PI / 2
  water.material.transparent = true
  water.material.depthWrite = false
  const u = water.material.uniforms
  const draw = water.onBeforeRender
  let f = 0
  water.onBeforeRender = function (...args) {
    if (f++ % 2 === 0) draw.apply(this, args)
  }
  water.tick = (a, time) => {
    water.position.set(a.h.x, 0, -22)
    u.time.value = time
    u.body.value.set(a.x + a.h.x, a.z)
    u.wake.value = a.swim * (0.23 + Math.abs(a.speed) * 0.25 + (a.roll ? 1.6 : 0))
    const m = a.meal
    if (m?.stage === 'hunt') u.impact.value.set(a.h.x + m.x, m.z, m.age)
    else u.impact.value.z = 20
  }
  return water
}
