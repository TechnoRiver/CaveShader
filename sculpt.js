'use strict';
// Sparse primitive evaluation on a bounded distance grid. Surface nets produce
// indexed, shared vertices without a triangle table or imported geometry.
class Sculpt {
 constructor(origin,shape,cell){
  this.o=origin;this.n=shape;this.h=cell;
  this.a=new Float32Array(shape[0]*shape[1]*shape[2]).fill(1e3)
 }
 // Restrict each union to its bounding box, padded by the blend radius.
 union(c,b,k,fn,cut=false){
  const [nx,ny,nz]=this.n,h=this.h,a=this.a;
  const start=c.map((u,i)=>max(0,floor((u-b[i]-k-this.o[i])/h)-2));
  const end=c.map((u,i)=>min(this.n[i]-1,Math.ceil((u+b[i]+k-this.o[i])/h)+2));
  for(let z=start[2];z<=end[2];z++)for(let y=start[1];y<=end[1];y++){
   let i=(z*ny+y)*nx+start[0],Y=this.o[1]+y*h-c[1],Z=this.o[2]+z*h-c[2];
   for(let x=start[0];x<=end[0];x++,i++){
    let d=fn(this.o[0]+x*h-c[0],Y,Z);
    let old=cut?-a[i]:a[i],g=max(0,k-abs(old-d));
    let distance=min(d,old)-.25*g*g/k;
    a[i]=cut?-distance:distance
   }
  }
 }
 capsule(p,q,r,s,k){
  const d=q.map((v,i)=>v-p[i]),len=d[0]**2+d[1]**2+d[2]**2;
  this.union(p,d.map(t=>abs(t)+max(r,s)),k,(x,y,z)=>{
   let t=clamp((x*d[0]+y*d[1]+z*d[2])/max(len,1e-9));
   return sqrt((x-d[0]*t)**2+(y-d[1]*t)**2+(z-d[2]*t)**2)-mix(r,s,t)
  })
 }
 ellipsoid(c,b,k){
  let scale=min(...b);
  this.union(c,b,k,(x,y,z)=>(sqrt((x/b[0])**2+(y/b[1])**2+(z/b[2])**2)-1)*scale)
 }
 extract(B,emit){
  const [nx,ny,nz]=this.n,H=this.h,o=this.o,a=this.a;
  const stride=[1,nx,nx*ny],offsets=[0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1];
  const ids=new Int32Array(a.length).fill(-1);
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
   let i=x+nx*(y+ny*z),mask=0;
   for(let c=0;c<8;c++)if(a[i+offsets[c]]<0)mask|=1<<c;
   if(!mask||mask===255)continue;
   let u=0,v=0,w=0,n=0;
   for(let corner=0;corner<7;corner++)for(let axis=0;axis<3;axis++){
    let bit=1<<axis;if(corner&bit)continue;
    let p=i+offsets[corner],r=a[p],s=a[p+stride[axis]];
    if((r<0)===(s<0))continue;
    let t=r/(r-s);
    u+=(corner&1)+(axis===0?t:0);
    v+=((corner>>1)&1)+(axis===1?t:0);
    w+=(corner>>2)+(axis===2?t:0);n++
   }
   ids[i]=emit(B,o[0]+H*(x+u/n),o[1]+H*(y+v/n),o[2]+H*(z+w/n));
   for(let j=0;j<3;j++){
    if((a[i]<0)===(a[i+stride[j]]<0))continue;
    let l=stride[(j+1)%3],r=stride[(j+2)%3];
    if(a[i]>0)[l,r]=[r,l];
    let A=ids[i],B1=ids[i-l],C=ids[i-l-r],D=ids[i-r];
    if(B1>=0&&C>=0&&D>=0)B.f.push(A,B1,C,A,C,D)
   }
  }
 }
}
// Anatomical units are millimetres. Each joint has a distinct radius.
// The two sculpts are built once, then rotated with the wrist or handle.
function handSculpt(grasp){
 const f=new Sculpt([-64,-122,-58],[82,101,68],1.75),B=new Builder();
 const chain=(points,sizes,k)=>{
  for(let j=1;j<points.length;j++)f.capsule(points[j-1],points[j],sizes[j-1],sizes[j],k)
 };
 const nails=[];
 if(grasp){
  f.ellipsoid([-29,-4,-2],[14,40,25],4);
  f.ellipsoid([-29,-23,-7],[17,25,21],6);
  f.ellipsoid([-26,10,-18],[12,23,16],5);
  chain([[-30,-60,-11],[-30,-38,-7],[-28,-17,1]],[21,19,16],8);
  for(let j=0;j<4;j++){
   let y=26-16.7*j,x=[22,24.5,23,20][j],s=[.96,1,.913,.784][j];
   let p=[[-33,y-5,-1],[-29,y,14-j],[-19,y+1.2,22-j*.62],
     [-4,y-1-j,23.4-j*.55],[9,y-3.6-2*j,22.7-j*.46],[x-1,y-5-j*2,14.5],[x+1,y-7-j*1.6,3],[x-1,y-8-j*1.7,-6+j*2]];
   chain(p,[11,10.6,9.8,8.45,8.9,8.1,7.53,6.82].map(a=>a*s),2.8);
   nails.push([p[7],[1,0,-.12],[.12,.2,1],4.8*s,5.4,6.78*s]);
  }
  chain([[-24,-4,-20],[-13,9,-25],[6,19,-24],[19,24,-16],[24,26,-6],[22,25,5]],
    [13.5,12.2,11,10.1,9.5,8.5],4);
  nails.push([[23,25,0],[1,.22,.03],[0,0,1],6,7,8.85])
 }else{
  f.ellipsoid([1,-1,0],[16,43,31],7);
  f.ellipsoid([-6,1,15],[12,26,19],4);
  chain([[-6,49,-6],[-2,27,-3],[2,10,1]],[19,18,15],8);
  for(let j=0;j<4;j++){
   let z=23-j*15,L=[61,69,64,49][j],s=[1,1,.91,.81][j];
   let p=[[5,-9,z*.87],[7,-28,z],[4,-28-.41*L,z+.5],[1-j*1.9,-28-.69*L,z+1],
      [-8-j*3,-28-L*.855+j*1.4,z+2],[-17-j*3.3,-28-L*.9+j*2.3,z+2]];
   chain(p,[10.2,9.6,8.4,7.8,7.25,6.3].map(a=>a*s),3);
   nails.push([p[5],[.22,-1,0],[1,.22,0],4.37*s,5.3,6.26*s]);
  }
  chain([[-8,6,16],[-12,-5,26],[-19,-23,33],[-22,-38,31],[-21,-46,25]],[12,11,10,9,8],4);
  nails.push([[-21,-42,28],[0,-.55,.83],[0,.83,.55],5.5,6,8])
 }
 f.extract(B,(buf,x,y,z)=>{
  const fold=grasp?(bell((x+15-.051*y)/1.2)+.78*bell((x-7-.061*y)/1.37))*smooth(17,23,z):bell((y+55)/2.4)*smooth(3,9,x);
  return buf.pt(x,y,z-.53*fold,5,.978-.22*fold,.972,.1+.36*fold)
 });
 for(let [p,n,t,w,h,r] of nails){
  let N=V(...n).normalize(),U=V(...t).normalize(),W=V().crossVectors(N,U).normalize();
  rings(B,18,10,(a,b)=>{
   let v=(a-.5)*2,u=(b/PI-1)*sqrt(max(0,1-v*v));
   let point=V(...p).addScaledVector(N,r+.37-1.72*u*u-1.56*v*v).addScaledVector(W,u*w).addScaledVector(U,v*h+1.8);
   return [...point.toArray(),20,1,.93,v]
  },false)
 }
 return function place(buf,origin,rotation){
  let base=buf.p.length/3,v=V();
  for(let i=0,k=0;i<B.p.length;i+=3,k+=4){
   v.fromArray(B.p,i).multiplyScalar(.001).applyQuaternion(rotation).add(origin);
   buf.pt(v.x,v.y,v.z,B.c[k],B.c[k+1],B.c[k+2],B.c[k+3])
  }
  for(let i of B.f)buf.f.push(i+base)
 }
}

// SDF buttresses are evaluated in unbent passage space. One seed stream per
// bank means crossing a sector or changing tessellation preserves its strata.
function sculptBank(B,k,near,side){
 const d0=k*L-6,h=near?.073:.129,r=random(3472*k+opt.seed*757+side*571);
 const rock=new Sculpt([-1.68,-.84,-1.04],[3.1,3.74,18.1].map(t=>Math.ceil(t/h)+1),h);
 for(let j=0;j<12;j++){
  const z=.71+j*1.317+r(-.21,.21),x=r(-.25,.22),a=r(-.37,.18),tilt=r(-.22,.22);
  const H=r(.72,2.12),layers=2+floor(H/.4),half=H/layers*.58;
  const base=r(.49,.84);
  for(let n=0;n<layers;n++){
   let y=H*(n+.5)/layers-.165,w=base*r(.83,1.08)*(1-.4*n/layers),l=r(.53,1.16);
   let edge=min(half*.91,r(.11,.24));
   rock.union([x+.22*n/layers,y,z],[w,half+.57,l],.093,(u,v,t)=>{
    let X=abs(u)-w+edge,Y=abs(v+a*u+tilt*t)-half+edge,Z=abs(t)-l+edge;
    return min(0,max(X,Y,Z))+sqrt(max(X,0)**2+max(Y,0)**2+max(Z,0)**2)-edge
   })
  }
  // Merge low, water-worn toes and scoop out hollows under ledges.
  rock.ellipsoid([x-.32,.04,z],[base+.11,r(.26,.62),r(.57,1.32)],.18);
  for(let i=0;i<3;i++){
   rock.ellipsoid([r(-1.09,-.58),.018,z+r(-.54,.54)],[r(.21,.46),r(.148,.39),r(.18,.69)],.085)
  }
  let rad=r(.255,.49);
  rock.union([x-base-.055,r(.31,.69)*H,z+r(-.31,.31)],[rad,rad,rad*1.72],.12,
    (u,v,t)=>sqrt(u*u+v*v+t*t*.34)-rad,true)
 }
 rock.extract(B,(buf,u,y,v)=>{
  const d=d0+v,w=span(d).w,z=grade(d);
  let n=noise(u*2.24,y*4.36,d*2.13),fine=noise(6*u,11*y,d*5);
  let line=sin(y*22+u*5+d*1.8+n*3.);
  let warp=opt.detail*(.128*n+.053*fine+.021*line);
  const offset=min(1,max(.06,(w-.79)/1.78));
  const X=path(d)+side*(w+offset*(u+warp));
  return buf.pt(X,z+y+warp*.57,-d,0,.94+.19*n+.13*fine+.06*line,.56+.42*smooth(-.01,.37,y),0)
 })
}
