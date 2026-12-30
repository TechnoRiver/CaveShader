'use strict';
// Metres. Distance d runs along -Z. Random streams are indexed by sector.
const T=THREE,{sin,cos,PI,abs,pow,sqrt,floor,min,max,exp,hypot}=Math,tau=2*PI;
const V=(...a)=>new T.Vector3(...a),mix=(a,b,t)=>a+(b-a)*t,clamp=(x,l=0,h=1)=>max(l,min(h,x)),smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)},bell=x=>exp(-x*x);
function hash(n){n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967296}
function random(n){return(a=0,b=1)=>mix(a,b,hash(n+=1013904223))}
function noise(x,y,z=0){
 let i=floor(x),j=floor(y),k=floor(z),a=i+j*19171+k*794831,u=smooth(0,1,x-i),v=smooth(0,1,y-j);
 function plane(q){return mix(mix(hash(q),hash(q+1),u),mix(hash(q+19171),hash(q+19172),u),v)}
 return mix(plane(a),plane(a+794831),smooth(0,1,z-k))-.5
}
class Builder {
 constructor(){this.p=[];this.c=[];this.f=[]}
 // rock attribute stores material, albedo modulation, cavity shade and local coordinate.
 pt(x,y,z,m=0,b=1,a=1,h=0){let i=this.p.length/3;this.p.push(x,y,z);this.c.push(m,b,a,h);return i}
 bridge(i,j,n,closed=true){
  for(let k=0;k<(closed?n:n-1);k++){let l=(k+1)%n;this.f.push(i+k,j+k,i+l,i+l,j+k,j+l)}
 }
 cap(n){let i=this.p.length/3-n;for(let j=2;j<n;j++)this.f.push(i,i+j-1,i+j)}
 mesh(mat){
  let g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('rock',new T.Float32BufferAttribute(this.c,4));g.setIndex(this.f);
  g.computeVertexNormals();g.computeBoundingSphere();return new T.Mesh(g,mat)
 }
}
let opt={seed:43,width:1,height:1,detail:1,bump:1,density:1,wet:1,glints:.93,back:.87,light:1.06,cold:.79,mist:.88,occlusion:1,skinScatter:1,mineralScatter:1,exposure:1};
const L=16,section=d=>floor((d+6)/L);
function family(k){return k===0?0:floor(hash(k*673+opt.seed*521)*5)}
function path(d){return (.62+.38*smooth(9,18,abs(d)))*(1.36*sin(d*.157)+.7*sin(d*.291)+1.75*sin(d*.069)+.44*sin(d*.344)*sin(d*.113))}
function grade(d){return .14*sin(d*.167)+.26*sin(d*.059)+.10*sin(d*.49)*smooth(1,6,abs(d))}
function span(d){
 let k=section(d),f=family(k),q=d-L*k;
 let w=[3.10,4.5,2.95,6.7,3.8][f],h=[3.25,4.6,3.42,7.25,3.7][f];
 let open=smooth(-6,-2.3,q)*(1-smooth(1.6,6.65,q)),throat=1-bell((q-6.8)/1.9);
 let width=(1.42+.45*throat+open*(w-1.8)+.22*sin(d*1.1)+.14*sin(d*.74))*opt.width;
 let height=(2.37+.42*throat+open*(h-2.79)+.16*cos(d*1.32))*opt.height;
 return {w:width,h:height,f,q,open}
}
function vault(d,u,s=span(d)){
 let ang=u*1.76,a=sin(ang),b=cos(ang),off=.22*sin(d*.68+u*2)+.13*sin(d*1.79-u*5);
 let x=s.w*a,y=.42+(s.h-.42)*b,t=y+x*.29+sin(.49*d+x)*.26;
 let n=.43*noise(x*.84,d*.76,t*1.3)+.26*noise(x*1.72,d*1.32,t*3.8)+.13*noise(x*4,d*3,t*9);
 let ledge=.13*Math.tanh(3*sin(t*8+noise(x,d)*3));
 let disp=off+opt.detail*(n+ledge+.066*sin(u*55+sin(2*d+u*6)*2.4));
 // Keep an arched clearance above the moving hand through low passages.
 let X=x+a*disp+.26*b*sin(.63*d),Y=y+b*disp-.72*pow(abs(u),6);
 let limit=2.64-.13*X*X+.046*sin(3.41*d+u*8);
 let gap=limit-Y;
 if(b>0)Y+=.5*(gap+sqrt(gap*gap+.013))*smooth(.31,.70,b);
 return [path(d)+X,grade(d)+Y,-d,1+n*.68+ledge]
}
function rock(B,r,x,y,z,w,h,l,stone=1,m=1,n=8){
 let ang=r(0,tau),tilt=r(-.35,.35),sx=r(-.34,.34),start=B.p.length/3;
 let verts=Array.from({length:n},(_,i)=>{let a=ang+tau*(i+r(-.21,.21))/n,t=r(.77,1.18);return [cos(a)*t,sin(a)*t]});
 if(m===1){
  // Advance the old per-rock stream so nearby placements remain independent of tessellation.
  for(let i=0;i<11*n;i++)r();
  return worn(B,x,y,z,w,h,l,stone,n,verts,tilt,sx)
 }
 for(let j=0;j<4;j++){
  for(let [u,v] of verts){
   let k=[.82,1,.74,.19][j]*r(.88,1.11),t=[-.64,.23,.77,1][j]+(j===3?0:r(-.17,.19));
   B.pt(x+w*(u*k+t*sx),y+h*(t+tilt*v*k),z+l*v*k,m,stone*r(.89,1.07),[.14,.66,.93,1][j]);
  }
  if(j)B.bridge(start+(j-1)*n,start+j*n,n)
 }
 B.cap(n)
}

function basin(x,d){
 let k=section(d);
 if(family(k)!==4)return 0;
 let z=d-k*16;
 return .78*(1-smooth(.6,1.05,hypot((x-path(d)-2.04)/1.46,z/2.36)))
}
// Continuous, weathered bed. A warped pair of distance fields places fine
// joints in the limestone without building separate geometric paving stones.
function bedSample(x,d,mid=path(d)){
 const seed=opt.seed,dx=x-mid;
 const u=(x+.16*noise(2*x,d*2)+.031*noise(9*x,8*d)) *1.43;
 const v=(d+.17*noise(x*1.9,d*2.3,6)+.026*noise(x*7,d*11))*1.76+.29*u;
 let first=9,second=9;
 for(let j=floor(v)-1;j<=floor(v)+1;j++)for(let i=floor(u)-1;i<=floor(u)+1;i++){
  let h=seed+i*671+j*7733,X=u-i-.08-.84*hash(h),Y=v-j-.08-.84*hash(h+791);
  let a=X*X+Y*Y;
  if(a<first){second=first;first=a}else if(a<second)second=a
 }
 let gap=sqrt(second)-sqrt(first);
 let sand=smooth(-.22,.36,noise(.86*x,.73*d,seed)+.16*sin(d*.78)+.12*abs(dx));
 let fissure=bell(gap/.085)*(1-.84*sand);
 let ridge=.055*noise(x*1.61,d*1.26,seed)+.016*noise(x*5.48,d*4.5)+.009*noise(x*11,d*13);
 let stream=bell((dx-.36*sin(d*1.22)-.14*sin(d*3.1))/.43);
 let rise=.016+.024*smooth(.54,1.72,abs(dx))-.011*stream;
 return [grade(d)+rise+ridge-.032*fissure-basin(x,d),fissure,sand]
}
function bedrock(B,d0,near){
 const N=near?106:56,rows=near?268:84,start=B.p.length/3;
 for(let j=0;j<=rows;j++){
  let d=d0+16*j/rows,mid=path(d),spanX=span(d).w+.52;
  for(let i=0;i<=N;i++){
   let a=2*i/N-1,x=mid+a*mix(min(spanX,2.07),spanX,a*a);
   let [y,crack,sand]=bedSample(x,d,mid);
   B.pt(x,y,-d,2,(.9+.32*noise(x*3,d*2))*(1-.49*crack),.98-.28*crack,sand)
  }
  if(j)B.bridge(start+(j-1)*(N+1),start+j*(N+1),N+1,false)
 }
}
// Round coarse boulders with a periodic cubic section. Preserve granular relief.
function worn(B,x,y,z,w,h,l,stone,n,verts,tilt,sx){
 let rows=w>.12?9:5,N=w>.12?n*2:n,base=B.p.length/3;
 for(let j=0;j<=rows;j++){
  let t=j/rows,b=(t-.38)*2.52,H=sin(b);
  for(let i=0;i<N;i++){
   let a=i*n/N,k=floor(a),f=a-k,g=1-f;
   let X=0,Z=0;
   let weights=[g**3,4-6*f*f+3*f**3,4-6*g*g+3*g**3,f**3];
   for(let m=0;m<4;m++){
    let p=verts[(k+m+n-1)%n];
    X+=p[0]*weights[m]/6;Z+=p[1]*weights[m]/6
   }
   let rib=cos(b)**.73*(1+.08*sin(6*b+3*X+2*Z));
   let r=H+.38*tilt*Z*rib+.07*sin(3*X+4*Z)*rib;
   B.pt(x+w*(X*rib+sx*H*.54),y+h*r,z+l*Z*rib,1,stone*(.98+.075*X),.24+.76*smooth(.26,.82,t))
  }
  if(j)B.bridge(base+(j-1)*N,base+j*N,N)
 }
 B.cap(N)
}
function spire(B,r,x,y,z,len,rad,tower=false,light=1,rich=true){
 let n=rich?(tower?20:13):6,rows=rich?(tower?31:14):5,s=B.p.length/3;
 let phase=r(0,6),wob=r(-.19,.19),bands=r(4,8),flutes=floor(r(4,9)),bend=r(-.25,.25);
 for(let j=0;j<=rows;j++){
  let t=j/rows,rib=tower?1+.083*sin(t*bands*tau+phase)+.042*sin(t*bands*11+phase):1+.047*sin(t*17+phase);
  let R=rad*(tower?pow(1-t,.75)*(.88+.52*exp(-t*13)):(1-pow(t,.49))*.95+.38*exp(-t*16)+.055*(1-t))*rib+.0018;
  for(let i=0;i<n;i++){
   let a=tau*i/n,flute=sin(a*flutes+phase+t*.85),rr=R*(1+.125*flute+.08*cos(a*3+phase+t*4)+r(-.026,.026));
   let y0=t+(tower?.007:.012)*sin(a*3+phase+t*6)*sin(PI*t);
   B.pt(x+rr*cos(a)+rad*(wob*t+.055*sin(5*t)),y+len*y0,z+rr*sin(a)+rad*bend*t,3,
    light*(.93+.13*flute+.07*sin(t*23+phase)),mix(.47,1,smooth(0,.28,t)),t)
  }
  if(j)B.bridge(s+(j-1)*n,s+j*n,n)
 }
}
function sector(k,near,mat){
 let B=new Builder(),d0=k*L-6,d1=d0+L,kind=family(k),r=random(k*61937+opt.seed*2741),n=near?97:49,rows=near?129:65;
 for(let j=0;j<rows;j++){
  let d=d0+L*j/(rows-1),p=span(d);
  for(let i=0;i<n;i++){
   let u=i/(n-1)*2-1,[x,y,z,col]=vault(d,u,p);
   B.pt(x,y,z,0,col*mix(.79,1.16,noise(x,d,y)+.5),mix(.28,1,smooth(0,.69,y-grade(d))))
  }
  if(j)B.bridge((j-1)*n,j*n,n,false)
 }
 bedrock(B,d0,near);
 for(let side of [-1,1])sculptBank(B,k,near,side);
 // Preserve the seeded cavern layout.
 for(let j=0;j<18;j++)r();
 for(let side of [-1,1]){
  for(let j=0;j<55;j++){
   let d=r(d0,d1),u=side*r(.44,.91),[x,y,z]=vault(d,u),w=r(.18,.65);
   if(abs(x-path(d))>1.15){
    let X=path(d)+side*max(abs(x-path(d))+.17,1.09+w*1.5);
    rock(B,r,X,y,z,w,r(.28,1.08),r(.3,.87),r(.52,.87),0,9)
   }
  }
  for(let j=0;j<(near?560:135);j++){
   let d=r(d0,d1),p=span(d),w=j<50?r(.15,.49):j<145?r(.05,.23):r(.012,.076);
   let edge=min(p.w*.74,1.02+.21*sin(d*1.2+side)),u=mix(edge,p.w+.12,pow(r(),1.5));
   if(j>150&&r()<.16)u*=r(.36,1);
   rock(B,r,path(d)+side*u,bedSample(path(d)+side*u,d)[0]-.16*w,-d,w,w*r(.46,1.27),w*r(.76,1.46),r(.54,1.24),1,j<90?8:5)
  }
 }
 // Pleated flowstone along the flanks, with a ragged mineral fringe.
 let curtain=random(1871*k+136*opt.seed);
 for(let j=0;j<Math.floor(11*opt.density);j++){
  let side=j%2?1:-1,d=curtain(d0,d1),u=curtain(.26,.59),len=curtain(.39,1.43),fraction=curtain(.07,.155);
  let start=B.p.length/3,steps=near?38:18;
  for(let row=0;row<=8;row++){
   let t=row/8;
   for(let i=0;i<=steps;i++){
    let a=i/steps,v=side*(u+a*fraction),D=d+.53*a+.057*sin(a*38),[x,y,z]=vault(D,v);
    let flute=sin(43*a+.42*t),drop=min(len*pow(sin(PI*a),.42)*(.78+.2*flute),y-grade(D)-(abs(x-path(D))<1.15?2.43:1.08));
    B.pt(x+.06*flute+.09*side*t,y+.1-t*max(.14,drop+.1),z+.036*cos(43*a+t),3,.98+.22*flute,.52+.45*t,t)
   }
   if(row)B.bridge(start+(row-1)*(steps+1),start+row*(steps+1),steps+1,false)
  }
 }
 let drops=[];
 let deposits=random(opt.seed*1113+k*44431);
 for(let j=0;j<floor(101*opt.density);j++){
  let d=deposits(d0,d1),u=deposits(-.66,.66),count=floor(deposits(3,10)),size=deposits(.42,1.28);
  let a=random(opt.seed*1231+k*65521+931*j);
  for(let i=0;i<count;i++){
   let v=u+(i?a(-.088,.088):0),D=d+(i?a(-.31,.31):0);
   let [x,y,z]=vault(D,v),width=i?a(.026,.117):a(.115,.228);
   let h=min(y-grade(D)-(abs(x-path(D))<1.12?2.45:.48),size*(i?a(.25,.91):1.23));
   if(i===0&&h>.29&&j%4===0)drops.push([x,y-h,z,grade(D)]);
   if(h>.09)spire(B,a,x,y+.19,z,-h-.19,width,false,a(.72,1.21),near)
  }
 }
 r=random(opt.seed*1111+k*5121);
 for(let side of [-1,1]){
  for(let j=0;j<12;j++){
   let d=r(d0,d1),w=span(d).w;
   let x=path(d)+side*max(1.27,w*r(.53,.84)),y=grade(d),h=r(.32,1.91),rad=r(.09,.285);
   if(k===0&&j===0){x=side*1.47;d=side===-1?1.44:2.3;y=grade(d);h=side===-1?1.36:.75;rad=.24}
   if(j>0&&abs(x-path(d))<1.37||w<1.9&&j!==0)continue;
   y-=basin(x,d);spire(B,r,x,y-.07,-d,h,rad,true,r(.77,1.19),near);
   for(let i=0;i<5;i++){let a=r(0,tau),s=r(.25,1.52);spire(B,r,x+cos(a)*s*rad,y-.05,-d+sin(a)*rad*s,h*r(.17,.83),rad*r(.21,.55),true,.91,near&&i<2)}
  }
 }
 if(kind===3||kind===1||k===0){
  let d=k*L+.62,w=span(d).w,x=path(d)-w*.56,y=grade(d),h=span(d).h;
  for(let i=0;i<6;i++)rock(B,r,x+r(-.18,.18),y+i*h/5,-d,w*.134,h*.37,.86,r(.57,.87),0,10);
  for(let i=0;i<9;i++)spire(B,r,x+r(-.4,.4),y-.08,-d+r(.5,.94),h*r(.34,1.18),r(.11,.26),true,r(.68,1.09),near)
 }
 // Small flakes, scree and satellite flutes under larger calcite shelves.
 let gravel=random(k*52217+opt.seed);
 for(let side of [-1,1]){
  for(let j=0;j<(near?340:52);j++){
   let d=gravel(d0,d1),x=path(d)+side*gravel(.59,min(1.98,span(d).w)),w=gravel(.009,.069);
   rock(B,gravel,x,bedSample(x,d)[0]-.23*w,-d,w,w*gravel(.35,.94),w*1.17,gravel(.68,1.38),1,5)
  }
  if(k===0){
   let x=side*1.47,d=side===-1?1.44:2.30,H=side===-1?1.36:.75;
   for(let i=0;i<14;i++){
    let a=i*tau/14,u=gravel(.14,.245);
    spire(B,gravel,x+u*sin(a),grade(d)-.05,-d+u*cos(a),gravel(.34,.74)*H,gravel(.032,.072),false,1.43,true)
   }
  }
 }
 // Landmarks away from the opening shot. Keep the camera path open.
 let mid=k*L,R=random(5173*k+opt.seed*617);
 if(kind===4){
  let Y=grade(mid)-.22;
  // A level pool intersects the eroded, sloping bank.
  let base=B.p.length/3;
  for(let i=0;i<=36;i++){
   let d=mid+(i/36-.5)*5.2;
   B.pt(path(d)+.65,Y,-d,4);B.pt(path(d)+3.52,Y,-d,4);
   if(i)B.bridge(base+i*2-2,base+i*2,2,false)
  }
  for(let i=0;i<26;i++){
   let a=R(0,tau),d=mid+2.2*sin(a),x=path(d)+2.05+1.36*cos(a);
   rock(B,R,x,grade(d)-.075,-d,R(.11,.33),R(.14,.55),R(.13,.49),.8)
  }
 }
 if(kind===3){
  // An elevated rib of rock spans the hall. Satellite deposits hang below it.
  let base=B.p.length/3;
  for(let i=0;i<=46;i++){
   let u=i/23-1,x=path(mid)+u*span(mid).w,d=mid+.72*sin(4*u),y=grade(mid)+4.63-1.9*u*u;
   for(let j=0;j<14;j++){
    let a=tau*j/14,r=R(.83,1.13)*(.5+.64*u*u);
    B.pt(x,y+r*cos(a),-d+1.21*r*sin(a),0,R(.68,1.3),.91)
   }
   if(i)B.bridge(base+14*(i-1),base+14*i,14)
   if(i%2)spire(B,R,x,y-.31,-d,R(-1.42,-.65),R(.072,.22),false,1.12,near)
  }
 }
 if(kind===2){
  for(let i=0;i<56;i++){
   let side=R()<.42?-1:1,d=mid+R(-2.7,2.7),x=path(d)+side*R(1.58,2.53);
   let w=R(.33,.82);
   rock(B,R,x,grade(d)+R(0,1.33)*bell((d-mid)/2),-d,w,w*R(.62,1.76),w*R(.55,1.33),R(.56,1.09),0,9)
  }
 }
 // A shallow sheet of running water intersects the broken paving.
 let rr=random(11977*k+opt.seed*449);
 let base=B.p.length/3;
 for(let i=0;i<=88;i++){
  let d=d0+i*16/88;
  for(let j=0;j<17;j++){
   let x=path(d)+(j-8)*.186;
   B.pt(x,grade(d)-.015+.009*noise(x*.72,d*.79)-.54*basin(x,d),-d,4,.72,1,.78)
  }
  if(i)B.bridge(base+17*(i-1),base+17*i,17,false)
 }
 if(near){
  for(let i=0;i<1540;i++){
   let d=rr(d0,d1),x=path(d)+(i%2?1:-1)*rr(.22,1.45),sz=rr(.004,.023);
   rock(B,rr,x,bedSample(x,d)[0]-.21*sz,-d,sz,sz*rr(.46,1.2),sz*rr(.7,1.5),rr(.47,1.17),1,5)
  }
 }
 // Silt fans collect smaller stones in hollows beside the stream.
 if(near){
  const drift=random(9331*k+opt.seed*1447);
  for(let i=0;i<78;i++){
   let d=drift(d0,d1),x=path(d)+drift(-1.16,1.16);
   let density=bedSample(x,d)[2];
   for(let j=0;j<floor(32*density*density);j++){
    let X=x+drift(-.24,.24),D=d+drift(-.32,.32),w=drift(.005,.024);
    rock(B,drift,X,bedSample(X,D)[0]-.17*w,-D,w,w*drift(.44,.88),w*drift(.71,1.36),drift(.65,1.24),1,6)
   }
  }
 }
 // Eroded beds at the edges of chambers collect groups of slender dripstones.
 if(k===0||kind===1||kind===3){
  let side=k===0?1:(rr()<.5?-1:1);
  for(let layer=0;layer<4;layer++){
   let x0=side*2.13,high=2.46+.354*layer,base=B.p.length/3;
   for(let j=0;j<=36;j++){
    let D=mid-.68+j*.113,xx=path(D)+x0+.14*sin(D*3+layer);
    for(let i=0;i<24;i++){
     let a=i*tau/24,r=(1.05+.095*layer)*(.96+.14*noise(j*.2,i*.18,layer)+rr(-.048,.048));
     B.pt(xx+r*cos(a),grade(D)+high+.295*r*sin(a)+.12*r*cos(a)+.09*sin(D*1.64)+rr(-.024,.024),-D,0,rr(.94,1.35),.86+.14*sin(a))
    }
    if(j)B.bridge(base+24*(j-1),base+24*j,24)
   }
  }
  for(let j=0;j<floor(opt.density*20);j++){
   let D=mid+rr(-.43,2.8),x=path(D)+side*rr(1.12,1.75),y=grade(D)+2.43+.09*sin(D*1.64);
   spire(B,rr,x,y,-D,-rr(.51,1.51),rr(.064,.20),false,1.34,near)
  }
  for(let pos of [[-.89,.88,.71],[1.19,.51,.67]]){
   let [x,d,h]=pos;d+=mid;x+=path(mid);
   for(let i=0;i<14;i++){
    let a=i*2.4,R=i?rr(.026,.113):0;
    spire(B,rr,x+R*sin(a),grade(d)-.065,-d+R*cos(a),i?h*rr(.31,.87):h,rr(.038,.084),false,1.26,near)
   }
  }
 }
 let mesh=B.mesh(mat),g=mesh.geometry,group=new T.Group();
 // Spatial batches share vertex buffers. Each cube face and camera culls
 // independent blocks without changing normals at their boundaries.
 let bins=new Map(),pos=g.attributes.position.array,ii=g.index.array;
 for(let i=0;i<ii.length;i+=3){
  let a=ii[i]*3,b=ii[i+1]*3,c=ii[i+2]*3;
  let x=floor((pos[a]+pos[b]+pos[c])/7.5),y=floor((pos[a+1]+pos[b+1]+pos[c+1]-1.5)/6),z=floor((pos[a+2]+pos[b+2]+pos[c+2])/7.5);
  let key=x+y*101+z*13131;
  if(!bins.has(key))bins.set(key,[]);
  bins.get(key).push(ii[i],ii[i+1],ii[i+2])
 }
 let P=V();
 for(let indices of bins.values()){
  let part=new T.BufferGeometry(),box=new T.Box3();
  for(let name in g.attributes)part.setAttribute(name,g.attributes[name]);
  part.setIndex(indices);
  for(let i of indices)box.expandByPoint(P.fromArray(pos,i*3));
  part.boundingSphere=box.getBoundingSphere(new T.Sphere());
  group.add(new T.Mesh(part,mat))
 }
 group.geometry={dispose(){for(let p of group.children)p.geometry.dispose()}};
 group.userData={k,near,drops};return group
}
