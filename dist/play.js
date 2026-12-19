let fish=group(),fin=0x82969a
ball(fish,0xb0c6c8,0,0,0,.293,.112,.069);ball(fish,0x406877,0,.044,0,.265,.077,.062)
for(let s of [-1,1]){ball(fish,0x111111,.194,.025,s*.053,.018,.018,.009);ball(fish,fin,-.31,s*.051,0,.121,.045,.018).rotation.z=-s*.61}
fish.visible=false
let x=-2.18,z=.6,yaw=.22,speed=0,turn=0,gait=0,t=1,camMode=0,angle=1.16,tilt=.285,zoom=1,keys={},stick=[0,0],bite=0,held=false,hunt=0,auto=false,tx,tz,ty,toss=V(),hintUntil=5,frame=0,last=performance.now()
const angleDiff=a=>atan2(sin(a),cos(a)),ease=(a,b,f)=>a+(b-a)*(1-Math.exp(-dt*f))
let dt=.016,focus=V(-2,.81,.6),pointer={},pinch
function message(s,delay=2.2){$('hint').textContent=s;hintUntil=t+delay}
function mode(){camMode=(camMode+1)%3;zoom=1;tilt=[.31,.29,1.29][camMode];message(['Orbit camera','Chase camera','Overhead camera'][camMode])}
$('camera').onclick=mode;$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
$('help').onclick=()=>$('helpbox').hidden=!$('helpbox').hidden
function feed(){
if(hunt)return
hunt=.001;auto=true;$('feed').disabled=true;fish.visible=true
tx=rand(-1.7,1.9);tz=-5.7;ty=max(.04,height(tx,tz)+.09)
if(Math.hypot(x-tx,z-tz)<3.4)tx=x>0?-4:4,ty=max(.04,height(tx,tz)+.09)
message('Keeper called',1.5)}
$('feed').onclick=feed
function openMouth(){held=true;bite=.48}
$('bite').onpointerdown=e=>{e.target.setPointerCapture(e.pointerId);openMouth()}
onpointerup=onpointercancel=()=>held=false
onkeydown=e=>{keys[e.code]=true;if(e.repeat)return;if(e.code==='KeyF')feed();if(e.code==='KeyC')mode();if(e.code==='Space'){e.preventDefault();openMouth()}}
onkeyup=e=>{keys[e.code]=false;if(e.code==='Space')held=false}
onblur=()=>{keys={};held=false;resetStick()}
function joystick(e){let b=$('stick').getBoundingClientRect(),u=e.clientX-b.x-b.width/2,v=e.clientY-b.y-b.height/2,d=max(1,Math.hypot(u,v)/36);stick=[u/d/36,-v/d/36];$('knob').style.transform='translate('+u/d+'px,'+v/d+'px)'}
function resetStick(){stick=[0,0];$('knob').style.transform=''}
$('stick').onpointerdown=e=>{$('stick').setPointerCapture(e.pointerId);joystick(e)}
$('stick').onpointermove=e=>{if($('stick').hasPointerCapture(e.pointerId))joystick(e)}
$('stick').onlostpointercapture=resetStick
let view=$('view')
view.onwheel=e=>zoom=cl(zoom*Math.exp(e.deltaY*.001),.38,2)
view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);pointer[e.pointerId]=[e.clientX,e.clientY];pinch=null;hintUntil=0}
view.onlostpointercapture=e=>delete pointer[e.pointerId]
view.onpointermove=e=>{let prev=pointer[e.pointerId];if(!prev)return;pointer[e.pointerId]=[e.clientX,e.clientY];let a=Object.values(pointer)
if(a.length===2){let d=Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pinch)zoom=cl(zoom*pinch/max(d,1),.38,2);pinch=d}
else{camMode=0;angle+=(e.clientX-prev[0])*.007;tilt=cl(tilt+(e.clientY-prev[1])*.006,.045,1.51)}}
function resize(){cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setPixelRatio(min(devicePixelRatio,1.6,Math.sqrt(2400000/innerWidth/innerHeight)));renderer.setSize(innerWidth,innerHeight,false)}
onresize=resize;resize()
let rings=Array.from({length:12},()=>{let m=mesh(scene,new T.RingGeometry(.97,1,64).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xdcfff4,transparent:true,depthWrite:false}));m.visible=false;m.castShadow=false;return m}),ri=0,nextRing=0
function ripple(X,Z){let m=rings[ri++%rings.length];m.visible=true;m.position.set(X,.012,Z);m.birth=t}
function update(){
t+=dt;let drive=stick[1]+(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0),steer=stick[0]+(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)
if(abs(drive)+abs(steer)>.09)auto=false
let status='',mouth=0,cinema=false
if(hunt){
let prev=hunt;hunt+=dt
if(hunt<2.55){
cinema=true;status='Keeper feeding';arm.rotation.x=-2.4*smooth(hunt/1.25)+2.9*smooth((hunt-1.4)/1.12)
if(prev<1.35){arm.localToWorld(toss.set(0,-.41,.1));fish.position.copy(toss)}
if(hunt>=1.35){let u=cl((hunt-1.35)/1.2);fish.position.copy(toss).lerp(V(tx,ty,tz),u);fish.position.y+=6.2*u*(1-u);fish.rotation.z=u*tw}
}else{
arm.rotation.x=ease(arm.rotation.x,0,5)
if(prev<2.55&&ty===.04)ripple(tx,tz)
let dist=Math.hypot(tx-x,tz-z),err=angleDiff(atan2(tz-z,tx-x)-yaw)
if(hunt<100){
fish.position.set(tx,ty+.018*sin(t*5),tz);status=auto?'Tracking fish':'Fish · '+dist.toFixed(1)+' m'
if(auto){steer=cl(err*2.6,-1,1);drive=abs(err)<.65?cl((dist-1.86)*1.6):0}
if(abs(err)<.26&&dist<2.65)mouth=.53
if(abs(err)<.25&&dist<2.18&&dist>1.18&&(auto||held||bite>0)){hunt=100;drive=0;steer=0}
if(dist<1.19){tx=x+cos(yaw)*1.85;tz=z+sin(yaw)*1.85;ty=max(.04,height(tx,tz)+.09)}
if(!auto&&hunt>20){auto=true;hunt=3}
}else{
let u=hunt-100;status='Feeding';drive=steer=0;mouth=.52*(1-smooth((u-.27)*7))+.22*max(0,sin((u-.53)*12))*smooth((1.55-u)*2)
fish.position.lerp(V(x+1.77*cos(yaw),croc.position.y+.14,z+1.77*sin(yaw)),cl(dt*9));fish.visible=u<.43
if(u>1.8){hunt=0;auto=false;$('feed').disabled=false;message('Fish eaten')}}
}}
let ground=height(x,z),swim=smooth((.16-ground)/.33)
turn=ease(turn,cl(steer,-1,1),7);yaw+=turn*dt*1.73
speed=ease(speed,cl(drive,-.53,1)*(1.74+swim*.88),5)
x+=cos(yaw)*speed*dt;z+=sin(yaw)*speed*dt;let radius=Math.hypot(x,z)
if(radius>7.65){x*=7.65/radius;z*=7.65/radius;if(!hunt)status='At the bank · Turn to move'}
let walk=cl(abs(speed)*.8+abs(turn)*.63);gait+=dt*(speed*5.4+abs(turn)*3.9)
croc.position.set(x,mix(ground+.396,-.105+.018*sin(t*2),swim)+.016*walk*sin(gait*2),z)
croc.rotation.order='YXZ';croc.rotation.y=-yaw;croc.rotation.z=(1-swim)*cl((height(x+cos(yaw),z+sin(yaw))-height(x-cos(yaw),z-sin(yaw)))*.49,-.22,.22)
flex(t,gait,walk,swim,turn)
bite=max(0,bite-dt);mouth=max(mouth,held?.63:.59*smooth(bite*6))
head.rotation.y=.038*sin(t*1.42)+.027*sin(gait)-turn*.13;head.rotation.z=.034+.017*sin(t*1.9)+.084*swim+(hunt>=100?.19*sin((hunt-100)*1.73):0)
upper.rotation.z=ease(upper.rotation.z,mouth*.66,13);jaw.rotation.z=ease(jaw.rotation.z,-mouth*.48,19)
if(swim>.45&&t>nextRing){nextRing=t+.24+(1-walk)*1.3;ripple(x+cos(yaw)*1.38,z+sin(yaw)*1.38)}
for(let m of rings)if(m.visible){let u=(t-m.birth)/2;m.scale.setScalar(.27+u*1.59);m.material.opacity=.39*(1-u);if(u>1)m.visible=false}
water.material.uniforms.time.value=t;water.material.uniforms.origin.value.copy(croc.position)
$('state').textContent=status||(mouth>.1?'Biting':swim>.55?(walk>.1?'Swimming':'Floating'):walk>.1?'Walking':'Basking')
$('hint').style.opacity=t<hintUntil?1:0
if(camMode===1)angle+=angleDiff(yaw+PI-angle)*cl(dt*4)
let target=V(x+cos(yaw)*(.15+(1-zoom)*1.88),croc.position.y+.08,z+sin(yaw)*(.15+(1-zoom)*1.88)),a=angle,b=tilt,D=5.18*zoom*max(1,1.55/cam.aspect)
if(cinema){target.set(0,1.68,-9);a=1.24;b=.12;D=6.2*max(1,.86/cam.aspect)}
else if(auto&&hunt<100){a=yaw+PI-.52;b=.43;D=6.6*max(1,.87/cam.aspect);target.add(V(cos(yaw),0,sin(yaw)))}
focus.lerp(target,cl(dt*7));let eye=V(cos(a)*cos(b),sin(b),sin(a)*cos(b)).multiplyScalar(D).add(focus)
let edge=Math.hypot(eye.x,eye.z)
if(edge>9.35){let fac=9.35/edge;eye.x*=fac;eye.z*=fac;eye.y+=.87*(edge-9.35)}
eye.y=max(eye.y,.46,height(eye.x,eye.z)+.24)
cam.position.lerp(eye,frame?1-Math.exp(-dt*6):1);cam.lookAt(focus)
}
function loop(ms){let elapsed=cl((ms-last)/1000,.001,.32);last=ms;let steps=Math.ceil(elapsed/.06);dt=elapsed/steps;for(let j=0;j<steps;j++)update();if(gpu&&frame%2===0)reflection();renderer.render(scene,cam);if(!frame++)$('load').remove();requestAnimationFrame(loop)}requestAnimationFrame(loop)
