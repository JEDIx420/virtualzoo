let fs=require('fs'),vm=require('vm'),T=require(process.cwd()+'/dist/three.js'),els={},mock={getContext:s=>s==='2d'?{createImageData:()=>({data:new Uint8Array(0)})}:null,style:{}},context={THREE:T,document:{getElementById:id=>els[id]??={...mock},createElement:()=>({getContext:()=>new Proxy({},{get:(_,key)=>()=>key.endsWith('ImageData')?{data:new Uint8Array(0)}:{addColorStop(){}}})})},innerWidth:900,innerHeight:500,devicePixelRatio:1,performance,requestAnimationFrame(){},console}
vm.runInNewContext(['cpu','world','animal','play'].map(f=>fs.readFileSync('dist/'+f+'.js','utf8')).join('\n')+`
dt=.05;keys.KeyW=true;for(let i=0;i<67;i++)update();console.log($('state').textContent,x,z);keys.KeyW=false;
for(let j=0;j<10;j++){feed();let i=0;while(hunt&&i++<500)update();console.log(j,i,hunt,x,z,$('hint').textContent);if(hunt)throw Error('stuck')}
`,context)
