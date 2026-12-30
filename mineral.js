'use strict';
// Periodic relief volume. RGB encodes its signed slope, alpha the elevation.
function mineralField(){
 const size=64,count=size**3,high=new Float32Array(count),buf=new Uint8Array(4*count);
 function id(x,y,z){return (x&63)+((y&63)<<6)+((z&63)<<12)}
 function lattice(x,y,z,period){
  let m=period-1;
  let i=floor(x),j=floor(y),k=floor(z),u=smooth(0,1,x-i),v=smooth(0,1,y-j),w=smooth(0,1,z-k);
  const sample=(a,b,c)=>hash((a&m)+((b&m)<<6)+((c&m)<<12)+period*19193);
  function layer(c){
   return mix(mix(sample(i,j,c),sample(i+1,j,c),u),mix(sample(i,j+1,c),sample(i+1,j+1,c),u),v)
  }
  return mix(layer(k),layer(k+1),w)-.5
 }
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let low=lattice(x/16,y/16,z/16,4),c=low*.38;
  let mid=lattice(x/8+c,y/8+2*c,z/8-c,8);
  let fine=lattice(x/4+mid,y/4+c,z/4-mid,16);
  let pore=lattice(x/2,y/2,z/2,32);
  high[id(x,y,z)]=.44+.37*low+.26*mid+.21*abs(fine)+.085*pore-.09*exp(-abs(mid+.24*fine)*41)
 }
 for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let i=id(x,y,z);
  for(let j=0;j<3;j++){
   let u=+(j===0),v=+(j===1),w=+(j===2);
   buf[i*4+j]=clamp(.5+2.66*(high[id(x+u,y+v,z+w)]-high[id(x-u,y-v,z-w)]))*255
  }
  buf[i*4+3]=255*clamp(high[i])
 }
 let a=new T.Data3DTexture(buf,size,size,size);
 a.wrapS=a.wrapT=a.wrapR=T.RepeatWrapping;a.magFilter=a.minFilter=T.LinearFilter;a.needsUpdate=true;return a
}

// Tiled 3D Worley field. Closest and second-closest sites give fractured
// edges, and the distance within each chip gives a worn convex crown.
// Store central differences and elevation together for filtered lookups.
function fractureField(){
 const n=64,heights=new Float32Array(n**3),rgba=new Uint8Array(4*n**3);
 const idx=(x,y,z)=>(x&63)+((y&63)<<6)+((z&63)<<12);
 const sites=new Float32Array(512*3);
 for(let i=0;i<sites.length;i++)sites[i]=.11+.78*hash(9273+i);
 for(let z=0;z<64;z++)for(let y=0;y<64;y++)for(let x=0;x<64;x++){
  const X=x/8,Y=y/8,Z=z/8;
  let d1=8,d2=8;
  for(let k=(z>>3)-1;k<=(z>>3)+1;k++)
   for(let j=(y>>3)-1;j<=(y>>3)+1;j++)for(let i=(x>>3)-1;i<=(x>>3)+1;i++){
    const s=((i&7)+8*(j&7)+64*(k&7))*3;
    let d=(X-i-sites[s])**2+(Y-j-sites[s+1])**2+(Z-k-sites[s+2])**2;
    if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d
   }
  let edge=sqrt(d2)-sqrt(d1);
  heights[idx(x,y,z)]=.734-.39*d1-.338*bell(edge/.102)
 }
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=idx(x,y,z);
  for(let j=0;j<3;j++){
   let a=+(j===0),b=+(j===1),c=+(j===2);
   rgba[4*i+j]=255*clamp(.5+1.26*(heights[idx(x+a,y+b,z+c)]-heights[idx(x-a,y-b,z-c)]))
  }
  rgba[4*i+3]=clamp(heights[i])*255
 }
 const m=new T.Data3DTexture(rgba,n,n,n);
 m.wrapS=m.wrapT=m.wrapR=T.RepeatWrapping;
 m.magFilter=T.LinearFilter;m.minFilter=T.LinearMipmapLinearFilter;
 m.generateMipmaps=true;m.needsUpdate=true;
 return m
}
