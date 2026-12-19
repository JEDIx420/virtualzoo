// Software z-buffer for browsers without a WebGL context
function software(canvas){
let ctx=canvas.getContext('2d'),W,H,image,px,depth,projM=new T.Matrix4,mt=new T.Matrix4,light=V(.41,.82,-.41),local=V(),cache=new WeakMap()
function setSize(w,h){let scale=min(1,sqrt(535000/(w*h)));W=canvas.width=Math.floor(w*scale);H=canvas.height=Math.floor(h*scale);image=ctx.createImageData(W,H);px=new Uint32Array(image.data.buffer);depth=new Float32Array(W*H)}
function draw(m){
if(!m.isMesh||m===water||rings.includes(m))return
let g=m.geometry,A=g.attributes.position.array,N=g.attributes.normal.array,C=g.attributes.color?.array,uv=g.attributes.uv?.array,ix=g.index?.array,M=mt.multiplyMatrices(projM,m.matrixWorld).elements,c=m.material.color
let data=cache.get(g)
if(!data){data=new Float32Array(A.length*2);cache.set(g,data)}
local.copy(light).transformDirection(m.matrixWorld.clone().invert())
let lx=local.x,ly=local.y,lz=local.z,terrain=g===geo,hide=m.material===bodySkin||m.material===faceSkin
for(let i=0,j=0;i<A.length;i+=3,j+=6){
let x=A[i],y=A[i+1],z=A[i+2],w=M[3]*x+M[7]*y+M[11]*z+M[15],d=1/w
data[j]=(1+(M[0]*x+M[4]*y+M[8]*z+M[12])*d)*W*.5
data[j+1]=(1-(M[1]*x+M[5]*y+M[9]*z+M[13])*d)*H*.5;data[j+2]=d
if(w<=0)continue
let f=.48+.91*max(0,N[i]*lx+N[i+1]*ly+N[i+2]*lz),fog=min(.74,w*w*.00087)
if(terrain){let dx=x-croc.position.x,dz=z-croc.position.z;f*=.79-.56*cl(1-((dx*cos(yaw)+dz*sin(yaw))**2*.15+(dz*cos(yaw)-dx*sin(yaw))**2*1.34))}
if(hide)f*=.76+.19*sin(uv[i/3*2]*132)*cos(uv[i/3*2+1]*164)
data[j+3]=min(255,255*sqrt(c.r*(C?C[i]:1)*f)*(1-fog)+181*fog)
data[j+4]=min(255,255*sqrt(c.g*(C?C[i+1]:1)*f)*(1-fog)+207*fog)
data[j+5]=min(255,248*sqrt(c.b*(C?C[i+2]:1)*f)*(1-fog)+208*fog)
}
for(let i=0,end=ix?ix.length:A.length/3;i<end;i+=3){
let a=(ix?ix[i]:i)*6,b=(ix?ix[i+1]:i+1)*6,k=(ix?ix[i+2]:i+2)*6
let ax=data[a],ay=data[a+1],az=data[a+2],bx=data[b],by=data[b+1],bz=data[b+2],cx=data[k],cy=data[k+1],cz=data[k+2]
if(az<=0||bz<=0||cz<=0)continue
let left=max(0,Math.ceil(min(ax,bx,cx))),right=min(W-1,max(ax,bx,cx)|0),top=max(0,Math.ceil(min(ay,by,cy))),bottom=min(H-1,max(ay,by,cy)|0)
if(left>right||top>bottom)continue
let u=bx-ax,v=by-ay,s=cx-ax,h=cy-ay,det=u*h-v*s
if(!det)continue
let br=data[b+3]-data[a+3],bg=data[b+4]-data[a+4],bb=data[b+5]-data[a+5],cr=data[k+3]-data[a+3],cg=data[k+4]-data[a+4],cb=data[k+5]-data[a+5]
for(let y=top;y<=bottom;y++)for(let x=left,q=y*W+left;x<=right;x++,q++){
let B=((x-ax)*h-(y-ay)*s)/det,D=((y-ay)*u-(x-ax)*v)/det
if(B<0||D<0||B+D>1)continue
let d=az+(bz-az)*B+(cz-az)*D;if(d<=depth[q])continue
depth[q]=d;let noise=terrain?((Math.imul(q,1597334677)>>>28)-8):0
px[q]=0xff000000|(cl(data[a+3]+B*br+D*cr+noise,0,255)|0)|(cl(data[a+4]+B*bg+D*cg+noise,0,255)<<8)|(cl(data[a+5]+B*bb+D*cb+noise,0,255)<<16)
}}}
function render(scene,cam){
cam.updateMatrixWorld();scene.updateMatrixWorld();projM.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);depth.fill(0);px.fill(0xffedebd1);scene.traverseVisible(draw)
let e=cam.matrixWorld.elements
for(let y=0;y<H;y++){
let d=(e[9]-e[5]*(1-y*2/H)/cam.projectionMatrix.elements[5])/cam.position.y
if(d<=0)continue
for(let x=0,q=y*W;x<W;x++,q++)if(depth[q]<d){
let u=px[q],w=sin(y*.44+x*.08+t+2*sin(x*.056+y*.27))+sin(y*.97+x*.033+t*2),a=cl(.4+depth[q]/d*.35,.35,.76)
px[q]=0xff000000|((u&255)*(1-a)+a*(51+w*12)|0)|(((u>>8&255)*(1-a)+a*(151+w*9))<<8)|(((u>>16&255)*(1-a)+a*(145+w*9))<<16)
}}
ctx.putImageData(image,0,0)}
return {setSize,shadowMap:{},setPixelRatio(){},render}}
