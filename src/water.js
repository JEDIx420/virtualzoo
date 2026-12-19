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
        float ripple=noise(p*vec2(3.,14.)+vec2(t,-t))*.65+noise(p*vec2(9.,31.)+t)*.24+noise(2.*p-t)*.6-.73+a*.5;
        vec3 ray=normalize(cameraPosition-world);
        vec2 st=mirror.xy/mirror.w;
        st+=vec2(ripple*.019,ripple*.052);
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
  const water = new Reflector(new T.PlaneGeometry(24, 20), {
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
    water.position.set(a.h.x, 0, -10)
    u.time.value = time
    u.body.value.set(a.x + a.h.x, a.z)
    u.wake.value = a.swim * (0.23 + Math.abs(a.speed) * 0.25 + (a.roll ? 1.6 : 0))
    const m = a.meal
    if (m?.stage === 'hunt') u.impact.value.set(a.h.x + m.x, m.z, m.age)
    else u.impact.value.z = 20
  }
  return water
}

// The tank has its own water column, rippled ceiling, light shafts and small shoals.
export function ocean(parent, stone, finish) {
  const { sin, cos, PI } = Math
  const waves = new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 v; varying vec3 pt;
      void main(){v=position.xy;pt=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time; varying vec2 v; varying vec3 pt;
      void main(){
        vec2 p=v*vec2(1.48,2.3);float t=time*.22;
        for(int i=1;i<=5;i++){float f=float(i);p+=sin(p.yx*1.7+vec2(.8,-.6)*t*f+f)/f;}
        float q=pow(.5+.5*sin(p.x*2.+p.y+t)*cos(p.x+p.y*.72-t),4.);
        float fog=smoothstep(12.,31.,distance(pt,cameraPosition));
        vec3 water=mix(vec3(.009,.19,.27),vec3(.42,.97,1.),q);
        gl_FragColor=vec4(water,1.-fog);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const top = new T.Mesh(new T.PlaneGeometry(72, 70, 1, 1), waves)
  top.rotation.x = PI / 2
  top.position.set(0, 11, -30)
  parent.add(top)
  const beam = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { time: waves.uniforms.time },
    vertexShader: `varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float time; varying vec2 v;
      void main(){
        float x=v.x*102.+v.y*.8+sin(v.y+time*.3);
        float ray=pow(.5+.5*sin(x+sin(x*1.76+time*.26)),4.)+.14*sin(7.*x+time);
        gl_FragColor=vec4(.21,.77,.88,max(0.,ray)*.1*v.y*sin(v.x*3.14159));
      }`,
  })
  for (let i = 0; i < 4; i++) {
    let shaft = new T.Mesh(new T.PlaneGeometry(47, 24), beam)
    shaft.rotation.z = -0.28
    shaft.position.set(0, 1, -8 - i * 8)
    parent.add(shaft)
  }
  const particles = new T.BufferGeometry(),
    p = []
  for (let i = 0; i < 2700; i++)
    p.push(Math.random() * 46 - 23, Math.random() * 19 - 9, -Math.random() * 37 - 1)
  particles.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  const motes = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.025,
      color: 0xcbfbff,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    })
  )
  parent.add(motes)
  for (let i = 0; i < 145; i++) {
    const x = Math.random() * 46 - 23,
      z = -Math.random() * 40
    stone(
      'crag',
      x,
      -8.9,
      z,
      1 + Math.random() * 3,
      (Math.abs(x) > 14 || z < -26 ? 7 : 2) * Math.random() + 0.6,
      Math.random() * 4 + 1
    )
  }
  finish()
  const fish = new T.SphereGeometry(1, 12, 8),
    pos = fish.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    pos.setXYZ(
      i,
      x * 0.29,
      pos.getY(i) * 0.074 * (x < -0.74 ? Math.abs(x + 0.74) * 13 : 1),
      pos.getZ(i) * 0.045
    )
  }
  const school = new T.InstancedMesh(
    fish,
    new T.MeshStandardMaterial({ color: 0x93c3cf, roughness: 0.34, metalness: 0.32 }),
    154
  )
  school.frustumCulled = false
  parent.add(school)
  const dummy = new T.Object3D()
  return (t) => {
    waves.uniforms.time.value = t
    motes.position.y = 0.65 * sin(t * 0.21)
    motes.position.x = sin(t * 0.16)
    for (let i = 0; i < school.count; i++) {
      const a = i % 3,
        phase = t * (0.12 + a * 0.02) + (i % 7) * 0.073 + sin(i * 7.8) * 0.23 + a * 2
      dummy.position.set(
        sin(phase) * 17.4 + cos(i * 4.2) * 1.9,
        -2 + a * 3.1 + sin(i * 0.67) * 1.07 + cos(t + i) * 0.37,
        -17 + cos(phase) * 9 + sin(i * 1.91) * 2
      )
      dummy.rotation.y = Math.atan2(sin(phase) * 9, cos(phase) * 17.4) + 0.18 * sin(i + t * 11)
      dummy.scale.setScalar(0.74 + 0.29 * cos(i * 1.2))
      dummy.updateMatrix()
      school.setMatrixAt(i, dummy.matrix)
    }
    school.instanceMatrix.needsUpdate = true
  }
}
