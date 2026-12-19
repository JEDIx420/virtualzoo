const T=THREE,$=id=>document.getElementById(id),V=(...a)=>new T.Vector3(...a),{sin,cos,abs,pow,sqrt,PI,atan2,max,min}=Math,tw=PI*2,cl=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>cl(t)**2*(3-2*cl(t))
let seed=432,r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296),rand=(a,b)=>mix(a,b,r())
const gpu=$('view').getContext('webgl2',{antialias:true})||$('view').getContext('webgl',{antialias:true}),renderer=gpu?new T.WebGLRenderer({canvas:$('view'),context:gpu,antialias:true}):software($('view')),scene=new T.Scene,cam=new T.PerspectiveCamera(43,1,.035,100)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
scene.background=new T.Color(0xd7eced);scene.fog=new T.FogExp2(0xc4ded9,.031)
let sun=new T.DirectionalLight(0xffebcc,2.45);sun.position.set(7,14,-7);scene.add(sun,new T.HemisphereLight(0xdff5ff,0xa39678,1.65));sun.castShadow=true;Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.1,far:50});sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.012;sun.shadow.bias=-.00018
function group(p=scene,x=0,y=0,z=0){let g=new T.Group;p.add(g);g.position.set(x,y,z);return g}
function mesh(p,geo,mat,x=0,y=0,z=0){let m=new T.Mesh(geo,mat.isMaterial?mat:new T.MeshStandardMaterial({color:mat}));m.position.set(x,y,z);p.add(m);m.castShadow=m.receiveShadow=true;return m}
const orb=new T.SphereGeometry(1,gpu?28:14,gpu?18:9),cube=new T.BoxGeometry(1,1,1)
function ball(p,c,x,y,z,a,b,d){let m=mesh(p,orb,c,x,y,z);m.scale.set(a,b,d);return m}
function box(p,c,x,y,z,a,b,d){let m=mesh(p,cube,c,x,y,z);m.scale.set(a,b,d);return m}
function rod(p,c,a,b,w,v=w,n=12){let A=V(...a),B=V(...b),m=mesh(p,new T.CylinderGeometry(v,w,A.distanceTo(B),n),c,...A.clone().lerp(B,.5).toArray());m.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize());return m}
function geometry(pos,col,idx,uv){let g=new T.BufferGeometry;for(let [key,arr,size] of [['position',pos,3],['color',col,3],['uv',uv,2]])if(arr)g.setAttribute(key,new T.Float32BufferAttribute(arr,size));if(idx)g.setIndex(idx);g.computeVertexNormals();return g}
function tex(size,paint,rep=1){let c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);let t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=4;return t}
function noise(n){return tex(n,(c,s)=>{let d=c.createImageData(s,s);for(let i=0;i<d.data.length;i+=4){let u=rand(92,255);d.data.set([u,u,u,255],i)}c.putImageData(d,0,0);for(let i=0;i<n*4;i++){c.fillStyle=r()<.5?'#fff2':'#20140022';c.beginPath();c.ellipse(r()*s,r()*s,rand(1,10),rand(1,4),r()*PI,0,tw);c.fill()}})}
let grit=noise(512);grit.repeat.set(9,9)
const height=(x,z)=>.31-.99*smooth((x+.68*sin(z*.77)+.31*cos(z*1.4)+.62)/3.8)+.028*sin(x*2+z)*cos(z*1.6)+.015*sin(z*4-x)
let geo=new T.PlaneGeometry(48,48,gpu?300:104,gpu?300:104).rotateX(-PI/2),P=geo.attributes.position,colors=[]
for(let i=0;i<P.count;i++){let x=P.getX(i),z=P.getZ(i),y=height(x,z);P.setY(i,y);colors.push(...new T.Color(0xe8c899).lerp(new T.Color(0x537e72),smooth((.3-y)*2.8)).multiplyScalar((.91+r()*.14+.08*sin(x*5+z*3)*sin(z*4))*(1-.71*smooth((Math.hypot(x,z)-8)/3))).toArray())}
geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
mesh(scene,geo,new T.MeshStandardMaterial({map:grit,bumpMap:grit,bumpScale:.065,vertexColors:true})).castShadow=false
// Pool surface with projected reflections
let mirror=new T.WebGLRenderTarget(640,384),mc=cam.clone(),proj=new T.Matrix4
let water=mesh(scene,new T.PlaneGeometry(32,32).rotateX(-PI/2),new T.ShaderMaterial({transparent:true,uniforms:{ref:{value:mirror.texture},proj:{value:proj},time:{value:0},origin:{value:V()}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',fragmentShader:`
uniform sampler2D ref; uniform mat4 proj; uniform float time;uniform vec3 origin; varying vec3 p;
void main(){vec2 a=p.xz;float t=time,d=length(a-origin.xz);vec2 b=a*5.+sin(a.yx*4.+t)*.43;vec2 w=sin(b*2.+t)+.44*cos(b*5.-t*2.)+.23*sin(b.yx*12.+t);w+=sin(d*19.-t*5.)*exp(-abs(d-1.)*1.5)*1.3;
vec4 q=proj*vec4(p,1.);vec3 refl=texture2D(ref,vec2(-1.,1.)*q.xy/q.w*.5+.5+w*.005).rgb;
vec3 v=normalize(cameraPosition-p);float f=pow(1.-abs(v.y),3.);float glint=pow(max(dot(reflect(-v,normalize(vec3(w.x*.09,1.,w.y*.09))),normalize(vec3(.5,1.,-.5))),0.),130.);
gl_FragColor=vec4(mix(vec3(.014,.19,.165)+.012*w.x,refl,.25+.66*f)+glint,.61+.37*f);
#include <colorspace_fragment>
}`}))
water.castShadow=false
function reflection(){mc.position.copy(cam.position);mc.position.y*=-1;let d=cam.getWorldDirection(V());d.y*=-1;mc.lookAt(d.add(mc.position));mc.projectionMatrix.copy(cam.projectionMatrix);mc.updateMatrixWorld();proj.multiplyMatrices(mc.projectionMatrix,mc.matrixWorldInverse);water.visible=false;renderer.shadowMap.autoUpdate=false;renderer.setRenderTarget(mirror);renderer.render(scene,mc);renderer.setRenderTarget(null);renderer.shadowMap.autoUpdate=true;water.visible=true}
// Bake static props into a single draw call
function bake(root,material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})){
let pos=[],co=[],ix=[],uv=[],pt=V();root.updateWorldMatrix(true,true);let inv=root.matrixWorld.clone().invert()
root.traverse(m=>{if(!m.isMesh)return;let g=m.geometry,A=g.attributes.position,U=g.attributes.uv,C=g.attributes.color,M=inv.clone().multiply(m.matrixWorld),base=pos.length/3,c=m.material.color
for(let i=0;i<A.count;i++){pt.fromBufferAttribute(A,i).applyMatrix4(M);pos.push(pt.x,pt.y,pt.z);co.push(c.r*(C?C.getX(i):1),c.g*(C?C.getY(i):1),c.b*(C?C.getZ(i):1));uv.push(U?U.getX(i):0,U?U.getY(i):0)}
for(let i=0;i<(g.index?.count||A.count);i++)ix.push(base+(g.index?g.index.getX(i):i))})
root.clear();return mesh(root,geometry(pos,co,ix,uv),material)}
let garden=group(),rocks=group(),rocktex=noise(256)
function rock(x,y,z,w,h,d){let g=new T.IcosahedronGeometry(1,w>.4?(gpu?3:1):0),a=g.attributes.position,co=[],c=new T.Color().setHSL(rand(.06,.12),rand(.07,.21),rand(.31,.57));for(let i=0;i<a.count;i++){let u=a.getX(i),v=a.getY(i),q=a.getZ(i),s=1+.095*sin(5*u+3*q)*cos(6*v-q)+.026*cos(q*17-u*11);a.setXYZ(i,u*s,(v*.8+.17*Math.tanh(v*6))*s,q*s);co.push(...c.clone().multiplyScalar(.68+.38*v+.1*r()).toArray())}g.computeVertexNormals();g.setAttribute('color',new T.Float32BufferAttribute(co,3));let m=mesh(rocks,g,0xffffff,x,y,z);m.scale.set(w,h,d);m.rotation.y=r()*tw}
let leaves=[],lc=[],li=[]
function blade(x,y,z,ang,len,h,drop,width,hue,steps=7){let j=leaves.length/3,dx=cos(ang),dz=sin(ang),c=new T.Color().setHSL(hue,rand(.31,.68),rand(.2,.44))
for(let i=0;i<=steps;i++){let t=i/steps,w=width*pow(sin(t*PI),.7),X=x+dx*len*t,Z=z+dz*len*t,Y=y+h*t-drop*t*t
for(let s=-1;s<=1;s++){leaves.push(X+s*w*dz,Y+(1-abs(s))*.36*w,Z-s*w*dx);lc.push(...c.clone().multiplyScalar((.29+t*.88)*(s===1?.63:1)).toArray())}
if(i){let k=j+i*3;for(let l=k;l<k+2;l++)li.push(l-3,l,l+1,l-3,l+1,l-2)}}}
function palm(x,z,h){let u=rand(-1,1),v=rand(-1,1)
for(let i=0;i<24;i++){let t=i/24;rod(garden,i%2?0x695842:0x79644a,[x+u*t*t,h*t-.05,z+v*t*t],[x+u*(t+1/24)**2,h*(t+1/24),z+v*(t+1/24)**2],.22-.07*t,.19-.07*t)}
x+=u;z+=v;for(let i=0;i<14;i++){let a=i*2.4,L=rand(2.2,3.7),H=rand(1,4),D=rand(2,3.8);blade(x,h,z,a,L,H,D,.07,.23)
for(let k=1;k<19;k+=gpu?1:2){let t=k/19;for(let s of [-1,1])blade(x+cos(a)*L*t,h+H*t-D*t*t,z+sin(a)*L*t,a+s*1.07,1.06*(1-t*.72),.24,.64*(1-t*.4),.115,rand(.19,.29),4)}}}
for(let i=0;i<100;i++){
let a=i*tw/100,X=cos(a),Z=sin(a),d=rand(11.5,12.6)
if(abs(X)>.28||Z>0)rock(X*d,.05,Z*d,rand(.9,2),rand(.7,2.2),rand(.8,1.6))
if(i%4===0)palm(X*rand(13,17),Z*rand(13,17),rand(4,10))
for(let j=0;j<4;j++){let l=rand(10.5,15),x=X*l,z=Z*l;if(abs(x)<3&&z<0)continue;let h=rand(.6,2.8);for(let k=0;k<(gpu?13:7);k++)blade(x,.1,z,r()*tw,rand(.4,1.5),h*rand(1,1.9),h*.8,rand(.075,.29),rand(.18,.31))}
for(let j=0;j<3;j++){let l=rand(9.1,11.3),x=X*l,z=Z*l;for(let k=0;k<(gpu?12:5);k++)blade(x,height(x,z),z,r()*tw,rand(.06,.52),rand(.4,1.3),.33,.033,rand(.16,.27),4)}
let coord=(a,y)=>[13*cos(a),y,13*sin(a)]
if(i%2===0){rod(garden,0x42382e,coord(a,0),coord(a,2.6),.098);for(let h of [1.2,2.35])rod(garden,0x574831,coord(a,h),coord(a+tw/50,h),.075)}}
for(let i=0;i<(gpu?1300:460);i++){let x=rand(-10,2),z=rand(-10,10),w=rand(.008,.062);rock(x,height(x,z),z,w,w*.46,w*.8)}
bake(rocks,new T.MeshStandardMaterial({map:rocktex,bumpMap:rocktex,bumpScale:.16,vertexColors:true}))
let plant=mesh(scene,geometry(leaves,lc,li),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.83}))
// timber viewing deck
for(let i=0;i<35;i++)box(garden,i%2?0x946a47:0x805f40,(i-17)*.2,1.25,-11.3,.193,.2,4)
for(let x of [-3.3,-1.7,0,1.7,3.3]){box(garden,0x44382c,x,1,-9.45,.15,2.9,.15);if(abs(x)>3)box(garden,0x44382c,x,2.1,-12,.18,4.8,.18)}
for(let y of [1.55,1.83,2.12,2.4])box(garden,0x503f2f,0,y,-9.45,6.95,y===2.4?.11:.045,.1)
box(garden,0x245349,0,4.5,-11.6,7.7,.19,4.4).rotation.x=-.09
bake(garden)
let keeper=group(scene,0,1.35,-9.97),shirt=0xc6aa72,skin=0x9d6042
for(let s of [-1,1]){rod(keeper,0x494737,[.14*s,.1,0],[.1*s,.92,0],.085,.12);ball(keeper,0x29221d,.14*s,.085,.052,.106,.09,.18);rod(keeper,shirt,[.18*s,1.4,0],[s*.28,1.13,.04],.1,.09)}
rod(keeper,shirt,[0,.86,0],[0,1.47,0],.2,.24);rod(keeper,0x39291b,[0,.93,0],[0,1,0],.212)
ball(keeper,skin,0,1.63,0,.14,.195,.15);ball(keeper,0xc09b61,0,1.76,0,.29,.032,.29);ball(keeper,0xb58f56,0,1.8,0,.16,.105,.16)
for(let s of [-1,1])ball(keeper,0x181812,s*.057,1.66,.132,.048,.032,.016)
rod(keeper,skin,[-.28,1.16,0],[-.24,.87,.14],.08,.053)
rod(keeper,0x41666a,[-.26,.44,.13],[-.26,.85,.13],.16,.205)
let arm=group(keeper,.27,1.17,0);rod(arm,skin,[0,0,0],[0,-.38,.1],.084,.06);ball(arm,skin,0,-.4,.11,.076,.1,.074)
