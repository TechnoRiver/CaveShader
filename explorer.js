'use strict';
// A figure constructed from sculpted cross sections and swept, tapered curves.
function rings(B,n,steps,sample,closed=true){
 let s=B.p.length/3;
 for(let j=0;j<=steps;j++){
  for(let i=0;i<n;i++)B.pt(...sample(j/steps,i/(closed?n:n-1)*tau,i,j));
  if(j)B.bridge(s+(j-1)*n,s+j*n,n,closed)
 }
}
function egg(B,m,c,w,h,l,light=1,n=16){
 rings(B,n,Math.ceil(n*.63),(t,a)=>{
  let s=sin(PI*t);
  return [c.x+w*cos(a)*s,c.y-h*cos(PI*t),c.z+l*sin(a)*s,m,light]
 })
}
function sweep(B,m,points,radii,b=1,n=10,res=9,ruffle=0){
 // Sample skin and fabric sweeps more densely than straight accessories.
 if(m===5||m===6){n=Math.ceil(1.45*n);res=Math.ceil(1.6*res)}
 let curve=new T.CatmullRomCurve3(points),ax=V(),ay=V(),tan=V(),p=V(),r;
 rings(B,n,res,(t,a,i)=>{
  if(!i){
   p=curve.getPoint(t);tan=curve.getTangent(t);
   if(t===0)ay=abs(tan.x)<.85?V(1,0,0):V(0,0,1);
   ax.crossVectors(ay,tan).normalize();ay.crossVectors(tan,ax).normalize();
   let u=t*(radii.length-1),k=min(floor(u),radii.length-2);
   let f=u-k,a=radii[k],b=radii[k+1];
   let da=(b-radii[max(k-1,0)])*.5,db=(radii[min(k+2,radii.length-1)]-a)*.5;
   r=max(.00008,mix(a,b,f*f*(3-2*f))+f*(1-f)*((1-f)*da-f*db))
  }
  let width=r*(1+ruffle*(.53*sin(a*8+t*4)+.45*sin(a*5-t*3)+.62*sin(24*t+2*sin(a*3+t*4))));
  if(m===6&&res>45){
   // Folds gather at the cuff, shoulder cap and elbow.
   let seam=bell((t-.07)/.077)+bell((t-.91)/.095);
   let crease=bell((t-.692+.076*cos(a+.44))/.052);
   width+=.0046*seam*sin(16*a+2.7*t)+.0028*sin(a*4+14*t)
         +.0041*crease*sin(81*t+5*cos(a))+.0019*sin(12*a+4.2*sin(t*3.1+a));
  }
  if(m===5&&res>30)width*=1.+.061*sin(2*a+1.2)*sin(PI*t);
  let v=p.clone().addScaledVector(ax,cos(a)*width).addScaledVector(ay,sin(a)*width);
  const foldShade=m===6&&res>45?clamp(.89+2.5*(width/r-1),.58,1):1;
  return [v.x,v.y,v.z,m,b*(1+ruffle*cos(a*8+t*4)),foldShade,m===6?a*12:0]
 })
}
// Smooth cross sections with an interpolating cubic through the landmarks.
function loft(t,table){
 let i=0;while(i<table.length-2&&t>table[i+1][0])i++;
 let a=table[i],b=table[i+1],p=table[max(0,i-1)],q=table[min(table.length-1,i+2)];
 let h=b[0]-a[0],u=clamp((t-a[0])/h),v=1-u;
 return a.map((x,j)=>mix(x,b[j],u*u*(3-2*u))+h*u*v*(v*(b[j]-p[j])/(b[0]-p[0])-u*(q[j]-x)/(q[0]-a[0])))
}
function face(mat){
 const B=new Builder(),r=random(5325);
 // Horizontal sections in millimetres, chin to crown. Sculpt smaller planes
 // analytically so the lids, tear duct, lips and nose share the skin surface.
 const profileMM=[[-108,.9,61,60],[-105,13,75,45],[-99,23,82,21],[-91,32.5,85,-8],
  [-78,42,86,-42],[-65,50,88,-66],[-45,59,89,-89],[-25,66,89,-97],[-12,68,88,-101],
  [4,68.8,88,-102],[21,71,92,-103],[39,73,91,-100],[64,72,84,-92],[85,66,65,-80],
  [103,47,44,-58],[116,18,16,-24],[118,.5,-4,-5]];
 function mask(x,y,R){
  let [,w,f,b]=R||loft(y,profileMM),k=clamp(abs(x)/w),q=sqrt(max(0,1-k*k));
  let z=mix((b+f)*.5,f,q)+14*k*k*q,X=abs(x);
  function g(u,v,s,t){return bell((X-u)/s)*bell((y-v)/t)}
  // Orbital cavity, brow bone, lower orbital rim and malar fat pad.
  z+=2.8*g(27,10,22,10)-5.8*g(29,-3,23,10)+1.1*g(32,-11,18,5)
   +6.8*g(43,-24,24,21)-2.4*g(56,-52,17,19)-2.1*g(61,4,11,19);
  z+=2.4*g(0,5,10,17)+13.5*g(0,-19,8.4,23)+13.9*g(0,-33.5,9.7,8.9)
    +7.8*g(10,-36,5.9,6.8)+4.5*g(0,-41,3.9,5.6)
    -2.1*g(8,-41,4.8,2)+.92*g(3.4,-48,2.4,5)-1.1*g(0,-48,2.6,6);
  z+=6.4*g(0,-57,25,19)-1.6*g(21,-60,5,6)-2.1*g(0,-73,18,5)
   +3.1*g(0,-86,19,12)-1.8*g(46,-71,20,21)-1.2*g(14+.32*(-y-40),-48,4,11);
  return z+.44*sin(x*.071)*bell((y+32)/45)
 }
 const P=(x,y,z)=>V(x*.001,y*.001,z*.001);
 rings(B,272,209,(t,a)=>{
  let y=t*226-108,sec=loft(y,profileMM),[,w,f,b]=sec;
  let x=w*sin(a),X=abs(x),z=cos(a)>=0?mask(x,y,sec):mix((b+f)/2,b,-cos(a));
  let blush=bell((X-40)/24)*bell((y+25)/17);
  let shade=1-.22*bell((X-31)/18)*bell((y+1)/11)-.17*bell((X-9)/6)*bell((y+41)/3)-.19*smooth(47,75,X);
  return [x*.001,(y+6*smooth(70,108,-y))*.001,z*.001,5,.99,shade,blush]
 });
 for(let s of [-1,1]){
  egg(B,5,P(s*67,-18,-3),.012,.025,.014);
  // The visible cornea is part of an ellipsoid receding at the outer canthus.
  function eye(u,v){
   let x=15.2+30*u,q=pow(max(0,sin(u*PI)),.78);
   let y=-5.1+2.8*u+q*mix(-4.23,5.79+.58*cos(u*PI),v)+s*.28;
   let centre=mask(x,-5.1+2.8*u);
   let z=centre+.53+q*(5.8-.066*(y+3.4)**2);
   return P(s*x,y,z)
  }
  rings(B,62,22,(v,a)=>[...eye(a/tau,v).toArray(),11,.96,1,v],false);
  for(let upper of [0,1]){
   let points=[];
   for(let i=0;i<=28;i++)points.push(eye(i/28,upper));
   sweep(B,upper?15:9,points,[.00008,upper?.00043:.00021,upper?.00072:.00022,.00009],upper?1:1.2,9,36);
   rings(B,62,14,(v,a)=>{
    let u=a/tau,p=eye(u,upper),q=sin(u*PI),y=p.y*1000+(upper?8.6:-6.8)*v*q;
    let z=mix(p.z,.001*mask(p.x*1000,y),smooth(.08,1,v))+.00118*sin(PI*v)*q-.00081*bell((v-.68)/.13)*q;
    return [p.x,y*.001,z,5,.94,.78+.2*v-(upper?.21:.05)*bell((v-.68)/.11)*q,.5]
   },false)
  }
  egg(B,9,eye(.041,.46),.00113,.00069,.0007,1.1);
  for(let i=0;i<43;i++){
   let u=.101+.888*(i+r(0,.54))/44,p=eye(u,1),len=r(.55,1.15);
   sweep(B,15,[p,p.clone().add(P(s*u*.9,.5,1.9)),p.clone().add(P(s*u*3.8,len*(1.7+u),len*3.5))],[.000179,.000127,.00002],1,4,4)
  }
  // Individual brow hairs, with sparser tails.
  for(let i=0;i<136;i++){
   let t=r(0,.97),h=r(-1,1),run=r(.058,.141);
   const brow=(v)=>{
    let u=t+v*run,x=12.7+39*u,y=11.1+4.85*sin(PI*(u-.072))-3.15*u+(h*.91+.65*v-.25)*(.8+1.86*(1-u))+.53*s;
    return P(s*x,y,mask(x,y)+.36+.25*sin(v*PI))
   };
   sweep(B,17,[brow(0),brow(.47),brow(1)],[.000115,.000186,.000024],r(.63,1.32),4,4)
  }
  let nose=[];
  for(let i=0;i<10;i++){
   let x=4.2+i*.84,y=-41.5+sin(i*PI/9)*1.38;
   nose.push(P(s*x,y,mask(x,y)+.16))
  }
  sweep(B,18,nose,[.0001,.00101,.0008,.00013],.8,8,12)
 }
 for(let part of [-1,0,1])rings(B,88,15,(v,a)=>{
   let u=a/PI-1,x=u*22.9,h=pow(max(0,1-u*u),.86),line=-58.4+u*u*.57+.4*cos(PI*u*2)+.39*u;
   let y=line+h*(part===0?(v-.5)*1.44:part>0?.54+v*(4.89+2.25*bell((abs(u)-.31)/.24)):-.56-v*7.82);
   let z=mask(x,y)+h*(part===0?3.1:3.17*(1-v)+(part<0?3.31:2.41)*sin(PI*v))+.16;
   return [x*.001,y*.001,z*.001,part?9:18,part===1?.86:1,.81+.18*sin(v*PI),v]
 },false);

 rings(B,100,42,(t,a)=>{
  let angle=t*(2.09-1.02*cos(a)+.06*cos(2*a));
  return [.084*sin(angle)*sin(a),.124*cos(angle)+.002,.103*sin(angle)*cos(a)-.007,8,.54,.93,a*20]
 });
 const directions=[];
 function lock(pts,w,tan,b,steps=20){
  const path=new T.CatmullRomCurve3(pts),phase=r(0,6.28),freq=r(6,13);
  let p,dir,n,axis;
  rings(B,w>.004?7:4,steps,(t,a,i)=>{
   if(!i){
    p=path.getPoint(t);dir=path.getTangent(t);
    n=dir.clone().cross(tan).normalize();axis=n.clone().cross(dir).normalize();
    if(n.dot(V(p.x,p.y+.025,p.z))<0)n.negate();
   }
   let u=a/PI-1;
   let width=w*(.54+.46*smooth(0,.2,t))*(1-.995*smooth(.55,1,t));
   let v=p.clone().addScaledVector(axis,u*width+.0034*sin(phase+t*freq)*t+.002*sin(2*phase+t*21.)*t)
                 .addScaledVector(n,(1-u*u)*width*.245+.0016*sin(phase+t*12.3));
   directions.push(B.p.length,dir.x,dir.y,dir.z);
   return [v.x,v.y,v.z,8,b*(1-.13*u*u),.73+.24*sin(PI*t),phase*44+u*w*896]
  },false)
 }
 rings(B,150,58,(t,a)=>{
   let u=1.10+(tau-2.20)*a/tau,c=cos(u),len=.554+.011*sin(5*u)+.012*cos(8*u)+.018*sin(17*u);
   let x=sin(u)*(.082+.025*smooth(0,.5,t))+.004*t*sin(8*t+4*u);
   let z=.082*c-.008-smooth(.02,.51,t)*(.139+.035*c)-.019*bell((t-.47)/.26)+.002*sin(u*29+4*t);
   return [x,.052-len*t,z,8,.61+.07*sin(41*u),.86,a*110]
 },false);
 for(let i=0;i<510;i++){
  let a=r(.77,tau-.77),side=Math.sign(sin(a)),len=r(.481,.563),w=i<247?r(.0038,.0085):r(.00035,.0021);
  let X=sin(a),Z=cos(a),rad=r(.994,1.11),front=Z>.48&&r()<.34;
  let q=V(Z,0,-X),tone=r(.47,1.27),z=front?.146:-.155+.063*Z;
  let ex=front?side*r(.086,.135):X*.112+r(-.022,.022);
  let flank=side*(front?.086:.091)*rad;
  let pts=[V(-.012+.023*X,.128,.009+.027*Z),V(.066*X,.094,.079*Z-.008),V(.083*X*rad,.039,.099*Z-.008),
   V(.088*X*rad,-.058,.104*Z-.024),V(front?flank:X*.104,-.144,front?.113:Z*.096-.085),
   V(ex,-len*.64,z+.007*sin(a)),V(ex+.008*sin(a*5),-len,z-.02)];
  lock(pts,w,q,tone,36)
 }
 // Long overlying locks follow the back of the head into the shoulder blades.
 for(let i=0;i<172;i++){
  let u=r(-1,1),z=u*u,fall=r(.476,.567)-z*.038,dx=r(-.007,.007);
  const pts=[V(.012*u,.127,-.014),V(.058*u,.102,-.078+.029*z),
    V(.079*u,.046,-.119+.047*z),V(.085*u,-.054,-.142+.044*z),
    V(.093*u,-.167,-.196+.040*z+dx),V(.112*u+dx,-.288,-.229+.038*z+dx),
    V(.112*u+dx,-.417,-.227+.03*z),V(.111*u+dx+.009*sin(u*11),-fall,-.212+.029*z)];
  lock(pts,i<110?r(.0029,.0073):r(.0003,.0022),V(1,0,u*.5),r(.6,1.04),43)
 }
 // Soft temple locks break up the silhouette by the ear and jaw.
 for(let side of [-1,1])for(let i=0;i<64;i++){
  let width=r(.00027,.0021),x=side*r(.057,.076),len=r(.082,.277),f=r(0,.018);
  lock([V(.02*side,.116,.042),V(.049*side,.085,.073),
    V(x,.042,.071+f*.34),V(x+.005*side,-.019,.063+f),
    V(x+.009*side,-len*.67,.067+f),V(x+side*.017,-len,.055+f)],
    width,V(1,0,-.51*side),r(.51,1.1),28)
 }
 for(let i=0;i<200;i++){
  let u=r(-1,1),x=.078*u,y=.014+.007*abs(u)+r(-.004,.007)+.004*sin(7*u),w=i<97?r(.002,.006):r(.0003,.0013);
  let pts=[V(-.016+r(-.006,.006),.13+r(-.002,.002),.011),V(.041*u-.013,.113,.056),V(.074*u-.006,.069+r(-.005,.005),.096-.032*u*u+r(-.002,.002)),
   V(x,.036+.015*u*u,.102-.043*u*u),V(x+.007*sin(u*7)+.003,y,.096-.039*u*u)];
  lock(pts,w,V(1,0,-.71*u),r(.52,1.21),33)
 }
 const mesh=B.mesh(mat),axisData=new Float32Array(B.p.length);
 for(let i=0;i<directions.length;i+=4){
  let j=directions[i];
  axisData[j]=directions[i+1];axisData[j+1]=directions[i+2];axisData[j+2]=directions[i+3]
 }
 mesh.geometry.setAttribute('fiberAxis',new T.BufferAttribute(axisData,3));
 return mesh
}
function explorer(mat){
 let root=new T.Group(),head=face(mat),body=null;root.add(head);
 const torchHand=handSculpt(true),relaxedHand=handSculpt(false);
 const arr=head.geometry.attributes.position,base=arr.array.slice(),tags=head.geometry.attributes.rock;
 const strands=[],lids=[];
 for(let i=0;i<arr.count;i++){
  let y=base[i*3+1],m=tags.getX(i);
  if(m===8&&y<-.08)strands.push(i);
  if((m===10||m===11||m===15||m===5&&tags.getW(i)===.5||m===9)&&y>-.017&&y<.008)lids.push(i)
 }
 function pose(t,d,s,story,angle){
  let B=new Builder(),phase=-d*tau/.98,walk=story?clamp(smooth(6,6.9,t)-smooth(11,12,t)+smooth(13,14,t)):1;
  let bob=.016*walk*abs(sin(phase))+.004*sin(t*2.3),sway=.034*walk*sin(phase);
  let hip=.886-.455*s+bob,lean=.048*s+.036*bell((t-5.9)/.61);
  let turn=story?.66*bell((t-7.2)/2.9)-.18*bell((t-16.8)/2.4):.24*sin(t*.93);
  let scan=story?smooth(.45,2,t)-.8*smooth(18,20,t):.66;
  let raise=story?clamp(.49*smooth(.6,3,t)+.418*smooth(3.2,5,t)-.22*bell((t-13)/2)): .69+.118*sin(t*1.36);
  let yaw=turn*.47+.082*sin(t*1.39)+.28*s+.085,chin=.054-.098*scan+.054*sin(t*1.4);
  head.scale.set(1.035,1.035,1.03);for(let i of strands){
   let a=-base[3*i+1]-.08;
   arr.setX(i,base[3*i]+a*a*(.029*sin(3*t+a*5)+.043*walk*cos(phase-3*a))+smooth(.03,.35,a)*(-yaw*base[3*i+2]+.009*cos(t*1.45)));
   arr.setZ(i,base[3*i+2]+a*a*.026*cos(2*t+a*5)+smooth(.03,.35,a)*(chin*a+yaw*base[3*i]))
  }
  let blink=bell(((t+1.25)%4.2-2.1)/.069);
  for(let i of lids)arr.setY(i,mix(base[3*i+1],-.005,blink));
  arr.needsUpdate=true;head.geometry.computeVertexNormals();
  head.position.set(sway,hip+.646,lean+.034);
  head.rotation.set(chin,yaw,.038*sin(t*1.45),'YXZ');
  const P=(x,y,z)=>V(x+sway,hip+y,z+lean*clamp(y/.37));
  // Gathered bodice and neckline.
  let shape=[[0,.159,.099,0],[.106,.129,.093,0],[.172,.131,.097,0],[.245,.141,.100,.004],[.325,.15,.118,.016],[.36,.153,.12,.016],[.407,.159,.107,.01],[.463,.173,.084,0],[.483,.154,.077,-.004],[.507,.098,.064,0],[.53,.058,.057,0]];
  function fabric(a,t,skin=false){
   let y=t*(.514-.104*pow(max(0,cos(a)),3.15)-.014*max(0,-cos(a)));
   let [,w,l,z]=loft(y,shape);
   let drape=a+.023*sin(t*6+a*4)+.008*sin(12*t+3*a);
   let gather=.38+.6*bell((y-.15)/.08)+.42*bell((t-.98)/.071);
   let ridges=.0061*sin(drape*21+sin(4*a))+.003*sin(drape*34+.4*sin(t*5))+.00187*cos(drape*51);
   let bunch=bell((y-.17+.025*sin(a*2.))/.063);
   let tucks=.0018*bunch*sin(128*y+3.7*sin(5*a+10*y))+.0013*bell((t-.91)/.07)*sin(62*a+5*t);
   let folds=skin?-.0018:tucks+gather*ridges+.0028*sin(13*a+t*4)+.0013*cos(t*49+5*sin(a*3+t*3));
   let xx=(w+folds)*sin(a);
   let seam=bell(xx/.009)*max(0,cos(a));
   let zz=z+(l+folds)*cos(a)+.0025*seam;
   return {point:P(xx,y,zz),shade:clamp(.91+folds*12-.17*seam,.60,1)}
  }
  rings(B,202,84,(t,a)=>{
   let {point,shade}=fabric(a,t);
   return [...point.toArray(),6,1,shade,a*24]
  });
  rings(B,152,38,(t,a)=>{
   let {point}=fabric(a,1,true),q=P(.043*sin(a),.596,.044*cos(a)+.007);
   let y=mix(point.y-.004,q.y,t);
   let x=mix(point.x,q.x,1-pow(1-t,5.1));
   let z=mix(point.z,q.z,1-pow(1-t,4.9));
   // The clavicles rise out of the neckline and soften into the throat.
   z+=.0028*bell((t-.151-.082*abs(sin(a)))/.043)*smooth(0,.38,abs(sin(a)))*max(0,cos(a));
   z-=.003*bell(sin(a)/.18)*bell((t-.22)/.075)*max(cos(a),0);
   z+=.0025*bell((abs(sin(a))-.42-.34*t)/.18)*sin(PI*t)*max(cos(a),0);
   return [x,y,z,5,.91,.82+.04*sin(PI*t)-.46*smooth(.49,.86,t),.11]
  });
  rings(B,256,18,(t,a)=>{
   let {point}=fabric(a,.967+.039*t);
   point.addScaledVector(V(sin(a),.23,cos(a)),.00285+.0023*sin(PI*t)+.00073*cos(t*PI*6)+.0014*cos(56*a)*t);
   return [...point.toArray(),6,1.07,.86+.14*sin(PI*t),a*22]
  });
  // Piped edge and inner facing at the open collar.
  rings(B,256,9,(t,a)=>{
   let {point}=fabric(a,1.003),inset=fabric(a,1,true).point;
   point.addScaledVector(V(sin(a),.27,cos(a)),.0034+.0014*cos(56*a));
   point.lerp(inset,t);point.y+=.0014*sin(PI*t);
   return [...point.toArray(),6,1,.96-.27*t,a*22]
  });
  for(let y of [.69,.78,.87,.96]){
   let pt=fabric(0,y).point;pt.z+=.0034;egg(B,6,pt,.004,.004,.002,1.23,9)
  }
  for(let side of [-1,1]){
   let straps=[V(.084,.127,.086),V(.103,.238,.092),V(.112,.319,.116),V(.118,.372,.113),V(.123,.428,.088),V(.127,.47,.069),V(.12,.502,.023),V(.119,.502,-.027),V(.129,.469,-.071),V(.114,.366,-.093),V(.082,.13,-.088)];
   let path=new T.CatmullRomCurve3(straps);
   rings(B,23,96,(t,a)=>{
    let q=path.getPoint(t),u=a/PI-1;
    let direction=path.getTangent(t);
    let width=.0169,offset=.0042*(1-u*u)+.0012*bell((abs(u)-.83)/.073)-u*.008*abs(direction.y);
    return [...P(side*(q.x+width*u),q.y-direction.z*offset,q.z+direction.y*offset).toArray(),21,1.17,.94,u]
   },false)
  }
  function hem(t,a){
   let rad=.124+.057*smooth(.026,.23,t)+.131*t;
   let w=a+.027*cos(a*3+3*t)+.014*sin(6*t+a*6)+.047*walk*sin(phase-2*t);
   let fold=.021*sin(w*13+sin(w*4))+.012*sin(w*8-.52*t)+.008*sin(w*22+2*t)+.003*sin(31*w+2*t)+.002*sin(45*w+3*sin(3*t+w));
   let f=fold*(.31+.93*t),seatedLift=.45*s*t,front=max(0,cos(a));
   let y=hip+.142-t*(hip+.086)+.012*t*sin(a*7)+s*.21*front*sin(t*PI);
   let step=walk*(.117+.09*cos(phase)*sin(a))*pow(t,2.4)*front-.153*walk*pow(t,2.5)*max(-cos(a),0);
   return [sway*(1-t)+(rad+f+.066*s*t)*sin(a),y,(rad*.82+f)*cos(a)+step+seatedLift+.13*s*front*sin(t*PI),7,.83+fold*5.8,.84+4*f,a*14]
  }
  rings(B,230,77,hem);
  // Folded lower edge with a narrow stitched turn.
  rings(B,230,6,(t,a)=>{
   let row=hem(.985+.015*t,a),lip=.0015+.001*sin(PI*t);
   row[0]+=lip*sin(a);row[2]+=lip*cos(a);row[4]*=1.22;return row
  });
  rings(B,122,12,(t,a)=>{
   let lip=.0014*sin(t*PI)+.0013*cos(t*PI*6);
   return [sway+(.146+lip)*sin(a),hip+.098+.057*t-.004*cos(a),(.113+lip)*cos(a),7,1.16]
  });
  for(let side of [-1,1]){
   // Stance cancels forward travel over half a gait cycle.
   let cycle=((-d/.98+(side<0?.5:0))%1+1)%1;
   let stride=.98*(.25-cycle+smooth(.5,1,cycle))*walk;
   let lift=(cycle<.5?0:.08*sin(tau*(cycle-.5)))*walk;
   lift+=grade(d-stride*cos(angle))-grade(d);
   let foot=V(side*.091,lift+.061,.5*s+.84*stride);
   let knee=V(side*.119,.46+.053*s,.075+.36*s+stride*.52);
   sweep(B,7,[foot,knee,P(.087*side,0,0)],[.047,.077,.085]);
   egg(B,12,foot.clone().add(V(0,0,.052)),.052,.05,.107);
   egg(B,12,foot.clone().add(V(0,-.03,.053)),.054,.016,.113,.36);
   sweep(B,12,[foot,foot.clone().add(V(0,.18,0))],[.051,.045,.061]);
  }
  if(s>.01){
   rock(B,random(408),0,-.09,-.13,.59,.54*s,.38,.87,1,13)
  }
  let hand=P(-.296+.225*turn+.031*sin(1.7*t)+.082*bell((t-7.72)/1.51),.329+.404*raise+.02*sin(2*t)+.052*bell((t-7.1)/1.6),.276-.053*raise+.152*bell((t-7.6)/1.72));
  let free=P(.309+.021*sin(t*1.64)-.06*bell((t-17)/1.15),-.126+.054*bell((t-17)/1.35)+.021*sin(t*1.08),.041+.143*cos(phase)*walk);
  if(story)free.lerp(P(.25,-.018,.048),s);
  let axis=V(-.273+.18*raise+.047*sin(1.55*t)+.22*turn,1,.08+.09*sin(t)).normalize();
  for(let side of [-1,1]){
   let torch=side<0,sh=P(side*.154,.445,0),grip=torch?hand:free;
   const rotation=torch?new T.Quaternion().setFromUnitVectors(V(0,1,0),axis):
     new T.Quaternion().setFromEuler(new T.Euler(.05+.15*walk*cos(phase),-.28,.14));
   const wrist=grip.clone().add((torch?V(-.030,-.054,-.011):V(-.006,.043,-.006)).applyQuaternion(rotation));
   const dir=wrist.clone().sub(sh),dist=dir.length();dir.normalize();
   const pole=V(side*(torch?.62:.33),-.96,torch?-.39:-.97);
   pole.addScaledVector(dir,-pole.dot(dir)).normalize();
   const elbow=sh.clone().lerp(wrist,.536).addScaledVector(pole,sqrt(max(.003,.279**2-(dist*.5)**2)));
   let cuff=elbow.clone().lerp(wrist,torch?.37:.68);
   let p0=sh.clone().lerp(P(side*.081,.478,0),.55),p1=sh.clone().lerp(elbow,.41);
   sweep(B,6,[p0,sh,p1,elbow,cuff],[.044,.061,.069,.073,.074,.078,.069,.042],.94,64,48,.105);
   let tangent=wrist.clone().sub(elbow).normalize();
   let band=t=>cuff.clone().addScaledVector(tangent,t);
   sweep(B,6,[band(-.014),band(0),band(.014)],[.049,.046,.045,.044],1.01,48,9,.034);
   for(let offset of [-.009,.009])sweep(B,6,[band(offset),band(offset+.0026)],[.049-offset*.17,.048-offset*.17],.76,42,3,.027);
   const join=grip.clone().add((torch?V(-.030,-.038,-.007):V(-.002,.027,-.003)).applyQuaternion(rotation));
   sweep(B,5,[band(-.023),band(.005),cuff.clone().lerp(wrist,.55),wrist,join],[.040,.039,.034,.029,.024,.0218,.018],1,30,30);
   (torch?torchHand:relaxedHand)(B,grip,rotation)
  }
  const point=t=>hand.clone().addScaledVector(axis,t);
  sweep(B,13,[point(-.167),hand,point(.33)],[.013,.016,.018],1,24,22,.032);
  for(let i=0;i<13;i++){
   let y=.261+i*.0082,rad=.026+.014*smooth(0,11,i);
   sweep(B,i>=10?14:13,[point(y),point(y+.011)],[rad,rad+.0018,rad],.94,24,3,.053)
  }
  for(let i=0;i<3;i++){
   let t=.257+.043*i;
   sweep(B,16,[point(t),point(t+.006)],[.028+.006*i,.028+.006*i],.95,22,2)
  }
  if(body){root.remove(body);body.geometry.dispose()}body=B.mesh(mat);root.add(body);
  return point(.354).add(V(0,.063,0))
 }
 return {pose,root}
}
function sqJS(v){return v*v}
