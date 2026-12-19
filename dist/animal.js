const dotGeo=new T.IcosahedronGeometry(1,0)
const croc=group(),trunk=group(croc),head=group(croc,.93,.04),upper=group(head),jaw=group(head),legs=[],eyes=[]
function hide(n,irregular){return tex(1024,(c,S)=>{
c.fillStyle='#53503f';c.fillRect(0,0,S,S)
let w=S/n,H=w*.82,rows=Math.round(S/H);H=S/rows
for(let i=-1;i<=rows;i++)for(let j=-1;j<=n;j++){
let x=(j+(i%2)*irregular*.5)*w,y=i*H,shade=rand(150,231),a=rand(.04,.14)*w
c.save();c.translate(x+w/2,y+H/2);c.rotate(rand(-.13,.13)*(irregular+.25))
let grad=c.createLinearGradient(0,-H*.5,0,H*.5)
for(let [t,f] of [[0,.6],[.17,1.06],[.58,1],[1,.7]])grad.addColorStop(t,'rgb('+[shade*f,shade*f,shade*f*.98].join(',')+')')
c.fillStyle=grad;c.beginPath();c.roundRect(-w*.487,-H*.485,w*.974,H*.97,a+irregular*H*.18);c.fill();c.restore()}
let im=c.getImageData(0,0,S,S),data=im.data
for(let i=0;i<data.length;i+=4){let x=(i/4)%S,y=i/4096,d=rand(-22,22)+sin(x*.19+sin(y*.16))*10+sin(y*.23+x*.07)*8;for(let j=0;j<3;j++)data[i+j]+=d}c.putImageData(im,0,0)})}
let tile=hide(21,.36),fine=hide(32,1)
function skinMaterial(map){return new T.MeshStandardMaterial({vertexColors:true,map,bumpMap:map,bumpScale:.033,roughness:.48,side:T.DoubleSide})}
let bodySkin=skinMaterial(tile),faceSkin=skinMaterial(fine)
function sample(rows,x){let i=0;while(i<rows.length-2&&x>rows[i+1][0])i++;let a=rows[i],b=rows[i+1],t=cl((x-a[0])/(b[0]-a[0]));return a.map((v,k)=>mix(v,b[k],t))}
let torso=[[-3.4,.002,.005,-.355],[-3,.056,.084,-.305],[-2.4,.103,.145,-.24],[-1.8,.175,.201,-.183],[-1.27,.258,.26,-.111],[-.88,.355,.303,-.056],[-.54,.427,.344,-.017],[-.12,.472,.365,0],[.25,.449,.353,.009],[.55,.371,.31,.009],[.81,.311,.267,.025],[1.07,.28,.22,.027],[1.22,.18,.13,.05]]
let skull=[[-.18,.245,.208,.012],[.03,.314,.235,.025],[.21,.311,.25,.026],[.37,.281,.215,.026],[.52,.241,.154,.012],[.72,.223,.134,.008],[.88,.215,.157,.025],[1.03,.184,.13,.012],[1.14,.18,.108,.01],[1.26,.194,.147,.024],[1.36,.158,.139,.021],[1.415,.082,.103,.01],[1.43,.005,.05,.01]]
function lip(x){return .018*sin(x*16)+.012*cos(x*23)-.046}
function shell(p,rows,kind,N,K){
let pos=[],col=[],uv=[],id=[],exp=(v,e)=>Math.sign(v)*abs(v)**e
for(let i=0;i<=N;i++){
let x=mix(rows[0][0],rows.at(-1)[0],i/N),[,w,h,y]=sample(rows,x)
for(let j=0;j<=K;j++){
let a=(j/K-.5)*tw,u=cos(a),s=sin(a),z=w*exp(s,kind?.76:.9),Y=y+h*exp(u,.91)
if(kind===1)Y=lip(x)+(h+.042)*pow((u+1)/2,1.95)
if(kind===2){Y=lip(x)-.01-(.084+.043*(1-x/1.5))*pow((1-u)/2,1.55);z*=.94}
let mott=sin(19*x+5*s+2*sin(9*x+7*u))*cos(11*u+4*sin(7*s+x*4))+.32*sin(53*x+19*s)*cos(31*u)
let C=new T.Color(kind?0x817a53:0x6c714d).lerp(new T.Color(0xd6bc82),kind===2?.82:kind?smooth((-u+.2)*1.1):smooth((.23-u)*1.68))
C.lerp(new T.Color(0x1b2119),smooth((mott-.19)*1.55)*(kind===2?.43:.84)*smooth((u+1)*2.5))
C.multiplyScalar(rand(.89,1.08)*(1-.34*smooth((.16-abs(s))*8)*max(0,u)))
pos.push(x,Y+.0025*mott,z);col.push(...C.toArray());uv.push((x+4)*(kind?.91:.62),j/K*(kind?.86:1.29))
if(i&&j){let q=i*(K+1)+j;id.push(q-K-2,q-1,q,q-K-2,q,q-K-1)}
}}
let g=geometry(pos,col,id,uv);g.scale(1,1,1);g.index.array.reverse();g.computeVertexNormals();return mesh(p,g,kind?faceSkin:bodySkin)}
shell(trunk,torso,0,180,72);shell(upper,skull,1,136,68);shell(jaw,skull,2,110,56)
// ridged bony plates, alternating bands and paired caudal keels
let plates=group(trunk),plateGeo=(()=>{let p=[],id=[],uv=[],co=[]
for(let i=0;i<=8;i++)for(let j=0;j<=8;j++){let x=i/4-1,z=j/4-1,b=(1-x*x)*(1-z*z),h=(.25+.85*pow(1-abs(z),3))*(1-.58*x)*sqrt(max(0,b)),c=.52+.44*sqrt(b)+h*.29;p.push(x*(1-.18*z*z),h-.13,z*(1-.24*x*x));uv.push(i/72,j/72);co.push(c,c,c);let q=i*9+j;if(i*j)id.push(q-10,q-9,q,q-10,q,q-1)}return geometry(p,co,id,uv)})()
for(let i=0;i<34;i++){let x=1.012-.129*i,[,w,h,y]=sample(torso,x),tail=cl((-x-1)/.9),fade=cl((3.43+x)*1.65)
for(let k of [-5,-4,-3,-2,-1,1,2,3,4,5]){
let n=abs(k);if((x<-1.28&&n>2)||(x<-1.93&&k!==1)||(x< -1.55&&n>1))continue
let a=Math.sign(k)*((n-.5)*.294+tail*.23)*(1-smooth((-x-1.54)/.47)),v=cos(a),z=sin(a)
let m=mesh(plates,plateGeo,new T.Color(n>3?0x9a915e:0x646948).multiplyScalar(rand(.67,1.27)*(sin(14*x)>.6?.61:1)),x,y+h*v,w*Math.sign(z)*abs(z)**.9)
m.geometry=plateGeo;m.rotation.x=a;m.scale.set(.073,(n>3?.018:.047+tail*.082)*fade,(w*.18+.005)*(1+tail*.54))}
}
bake(plates,bodySkin)
let enamel=new T.MeshStandardMaterial({color:0xffedbf,roughness:.35}),iris=new T.MeshStandardMaterial({color:0xd7a638,roughness:.18}),dark=0x14170f
for(let s of [-1,1]){
let brow=ball(upper,0x5f6343,.234,.165,s*.191,.252,.131,.107);brow.rotation.y=s*.18
let eye=group(upper,.31,.209,s*.253);eye.rotation.y=.49*s;eye.scale.setScalar(.76);eyes.push(eye)
ball(eye,0x302e1c,0,0,0,.099,.076,.045);ball(eye,iris,0,.004,.024*s,.059,.052,.033);ball(eye,0x0b0d07,0,.005,s*.056,.012,.045,.006);ball(eye,0xffffff,.014,.028,.059*s,.008,.008,.004)
for(let j=0;j<13;j++){let x=.36+j*.056,[,w,h]=sample(skull,x);ball(upper,0x676844,x,lip(x)+h*.85,s*w*.53,.082,.029,.042)}
ball(upper,0x656545,1.285,.143,.087*s,.094,.038,.061);ball(upper,dark,1.312,.17,.09*s,.043,.018,.033)
for(let i=0;i<21;i++){let x=.23+i*.056,[,w]=sample(skull,x),h=rand(.034,.069)+(i===12||i===18?.056:0)
rod(upper,enamel,[x,lip(x)+.034,s*w*.89],[x+.005,lip(x)-h,s*w*.96],.0175,.001,10)
if(i%2||i===14){x+=.028;rod(jaw,enamel,[x,lip(x)-.038,s*w*.9],[x-.017,lip(x)+(i===14?.098:.036),s*w*1.01],.016,.001,10)}}
for(let j=0;j<185;j++){let x=rand(.33,1.39),[,w,h]=sample(skull,x),a=rand(.32,1.96);ball(upper,0x353b28,x,lip(x)+(h+.042)*((cos(a)+1)/2)**1.95,s*w*sin(a)**.76,.005,.004,.005).geometry=dotGeo}
}
for(let p of [upper,jaw]){ball(p,0x9e6355,.695,-.052,0,.69,.036,.19);ball(p,0x773c38,.28,-.05,0,.34,.055,.249)}
ball(jaw,0xc18a7a,.71,-.033,0,.58,.032,.154)
for(let p of [upper,jaw]){let batch=group(p);for(let m of [...p.children])if(m.isMesh&&m.material!==faceSkin)batch.add(m);let detail=bake(batch);detail.material.bumpMap=fine;detail.material.bumpScale=.021}
for(let s of [-1,1])for(let front of [true,false]){
let joint=group(croc,front?.56:-.72,-.066,s*.297),bend=front?-.21:.245,foot=group(joint,bend,-.134,s*.301)
let limb=group(joint)
function muscle(p,a,b,w,h){
let A=V(...a),B=V(...b),m=ball(p,0x74714a,...A.clone().lerp(B,.5).toArray(),w,A.distanceTo(B)*.66,h)
m.quaternion.setFromUnitVectors(V(0,1,0),B.sub(A).normalize())}
muscle(limb,[0,.018,0],[bend,-.134,s*.3],front?.132:.175,front?.129:.171)
muscle(foot,[0,0,0],[-bend,-.157,.087*s],.098,.103)
for(let i=0;i<12;i++){let f=i/12;ball(limb,0x565837,bend*f,.074-.142*f,s*.3*f,.035,.026,.045)}
rod(limb,0x696940,[0,0,0],[bend,-.134,s*.3],front?.113:.15,.09,24)
ball(limb,0x575d3c,bend,-.134,s*.3,.111,.103,.102)
rod(foot,0x646440,[0,0,0],[-bend,-.157,.087*s],.082,.059,24)
ball(foot,0x53573a,-bend+.052,-.174,.095*s,.143,.054,.085)
for(let i=-2;i<=2;i++){let x=-bend+.223-.017*abs(i),z=.096*s+i*.056;rod(foot,0x68623d,[-bend+.055,-.175,.09*s+i*.022],[x,-.192,z],.03,.017);rod(foot,0x2a2518,[x,-.192,z],[x+.046,-.205,z+i*.01],.019,.001)}
bake(limb,faceSkin);bake(foot,faceSkin);legs.push({joint,foot,s,front})}
let parts=[];trunk.traverse(m=>{if(m.isMesh)parts.push([m.geometry.attributes.position,m.geometry.attributes.position.array.slice()])})
function flex(t,gait,walk,swim,turn){
let amp=.081+walk*.14+swim*.26
for(let [attr,src] of parts){let a=attr.array
for(let i=0;i<a.length;i+=3){let x=src[i],f=max(0,-x-.44),b=f*amp*sin(t*1.32+gait*.61-f*1.84)+turn*f*.29
a[i]=x+.23*b*b/(f+.01);a[i+2]=src[i+2]+b;a[i+1]=src[i+1]+.009*cos(t*1.8)*cl(1-abs(x))+.095*swim*f}
attr.needsUpdate=true}
for(let {joint,foot,s,front} of legs){let phase=gait+(front?0:PI)+(s===1?PI:0)
joint.rotation.y=s*(.44*sin(phase)*walk*(1-swim)-swim*.95);joint.rotation.x=-s*(max(0,cos(phase))*.34*walk+swim*.24);foot.rotation.x=-s*swim*.72}
for(let e of eyes)e.scale.y=.76-.72*pow(max(0,cos(t*1.41)),320)
}
