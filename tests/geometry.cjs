const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path')
const locationDir=path.resolve(__dirname,'..');const T=require(locationDir+'/vendor/three.min.js')
vm.compileFunction(['geology.js','sculpt.js','explorer.js'].map(n=>fs.readFileSync(locationDir+'/'+n,'utf8')).join('\n')+`
function checkBanks(){
 for(let side of [-1,1]){
 const ledge=new Builder();
 sculptBank(ledge,0,true,side);
 assert(ledge.f.length>3000);
 for(let i=0;i<ledge.p.length;i+=3)assert(side*(ledge.p[i]-path(-ledge.p[i+2]))>.74)
 verify(ledge.mesh(null))
 }
}
let model=explorer(null),checks=0
function verify(mesh){
 for(let a of Object.values(mesh.geometry.attributes)){
  for(let v of a.array)if(!Number.isFinite(v))throw Error("Non-finite vertex")
 }
 let cap=mesh.geometry.attributes.position.count;
 for(let v of mesh.geometry.index.array)if(v<0||v>=cap)throw Error("Invalid index")
 checks++
}
checkBanks();
for(let t of [0,2.1,4,5.9,6.8,7.5,9,10,13.95,14,16,18,19.8,33,86.05]){
 let P=model.pose(t,2-.83*t,1-smooth(4.5,7.25,t),true,.17)
 assert(Number.isFinite(P.length()))
 model.root.children.forEach(verify)
 const materials=model.root.children[1].geometry.attributes.rock;
 let nails=0;
 for(let i=0;i<materials.count;i++){
  const m=materials.getX(i);
  if(m===5)assert(Math.abs(materials.getW(i))<=1,"bad skin pigment");
  if(m===20)nails++
 }
 assert(nails===10*18*11)

}
console.log("checked",checks-2,"character parts and two SDF banks")
console.log("head and body vertices",model.root.children.map(a=>a.geometry.attributes.position.count))
// Evaluate adjoining sector edges on both sides of a boundary.
for(let d of [-38,-22,-6,10,26,42]){
 for(let j=-10;j<=10;j++){
  let x=path(d)+j*.128
  let a=bedSample(x,d-.0001),b=bedSample(x,d+.0001)
  assert(a.every(Number.isFinite)&&b.every(Number.isFinite))
  assert(Math.abs(a[0]-b[0])<.004)
 }
}
console.log('bed boundary checks passed')
let styles=new Set()
for(let k=-50;k<50;k++){
 styles.add(family(k))
 for(let i=0;i<80;i++){
  let d=k*16-6+i*.2
  let x=span(d);assert(x.w>1&&x.h>1.8)
  let p=vault(d,.1)
  assert(p.every(Number.isFinite))
 }
}
console.log('profile families',styles.size);assert(styles.size===5)
function scan(k,near){
 let a=sector(k,near,null),total=0
 let attr=a.children[0].geometry.attributes.position;
 let sum=0
 for(let x of attr.array){if(!Number.isFinite(x))throw Error('bad geometry');sum+=x}
 for(let m of a.children){
  let g=m.geometry;total+=g.index.count;assert(Number.isFinite(g.boundingSphere.radius));
  for(let idx of g.index.array)if(idx<0||idx>=attr.count)throw Error('bad index')
 }
 console.log(k,near,attr.count,total/3,sum.toFixed(4));a.geometry.dispose();return [sum,total]
}
assert.deepEqual(scan(0,true),scan(0,true))
scan(-7,false);scan(4,true);scan(-4,false);opt.seed=355;scan(4,true);
console.log("passed")
`,["THREE","assert"])(T,assert)
