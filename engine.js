'use strict';
const canvas=document.getElementById('scene');
const gl=canvas.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true,alpha:false});
if(!gl)throw Error('WebGL 2 is required. Enable hardware acceleration and reopen this page.');
const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:false,preserveDrawingBuffer:true});
const world=new T.Scene(),cam=new T.PerspectiveCamera(44,1,.036,78);
const cube=new T.WebGLCubeRenderTarget(384,{minFilter:T.NearestFilter,magFilter:T.NearestFilter});
const shadowCam=new T.CubeCamera(.018,10,cube);
const U={};function set(k,x){if(U[k])U[k].value=x;else U[k]={value:x}}
for(let key of ['time','seed','quality','heat','wet','fill','haze','flicker','exposure','showFire','detail'])set(key,1);
set('chips',fractureField());set('bump',1);
set('reliefMap',mineralField());set('grains',noiseVolume());set('shadows',cube.texture);set('flame',V());set('moon',[V(),V(),V(),V()]);set('eye',cam.position);
set('vp',new T.Matrix4());set('inverseVP',new T.Matrix4());set('pixel',new T.Vector2());
const surface=new T.ShaderMaterial({uniforms:U,vertexShader:vertexGL,fragmentShader:surfaceGL,side:T.DoubleSide});
surface.defaultAttributeValues.fiberAxis=[0,0,0];
const prepass=new T.ShaderMaterial({vertexShader:vertexGL,fragmentShader:'void main(){gl_FragColor=vec4(0.);}',colorWrite:false,side:T.DoubleSide});
const depthMat=new T.ShaderMaterial({vertexShader:vertexGL,fragmentShader:shadowGL,side:T.DoubleSide});
const hdr=!!gl.getExtension('EXT_color_buffer_float');
function target(depth){return new T.WebGLRenderTarget(2,2,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:depth,depthTexture:depth?new T.DepthTexture(2,2):null})}
// Ground reflection, clipped to the local slope of the path.
const mirrorCam=new T.PerspectiveCamera(),mirrorTarget=target(false);
mirrorTarget.depthBuffer=true;
const mirrorMat=new T.ShaderMaterial({uniforms:U,vertexShader:vertexGL,fragmentShader:mirrorGL,side:T.DoubleSide});
set('plane',new T.Vector4());set('mirrorVP',new T.Matrix4());set('mirrorColor',mirrorTarget.texture);
function reflectGround(q){
 if(q===0)return;
 let d=-U.center.value.z,dz=grade(d+.5)-grade(d-.5),Y=grade(d)-.016;
 let n=V(0,1,dz).normalize(),off=(dz*d-Y)*n.y;
 U.plane.value.set(n.x,n.y,n.z,off);
 let eye=cam.position.clone(),dir=cam.getWorldDirection(V());
 eye.addScaledVector(n,-2*(eye.dot(n)+off));
 mirrorCam.position.copy(eye);mirrorCam.up.copy(cam.up).reflect(n);
 mirrorCam.lookAt(eye.clone().add(dir.reflect(n)));
 mirrorCam.projectionMatrix.copy(cam.projectionMatrix);mirrorCam.updateMatrixWorld();
 U.mirrorVP.value.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse);
 let factor=q===1?.36:.58;
 mirrorTarget.setSize(Math.ceil(canvas.width*factor),Math.ceil(canvas.height*factor));
 renderer.setRenderTarget(mirrorTarget);world.overrideMaterial=mirrorMat;
 renderer.render(world,mirrorCam);world.overrideMaterial=null
}
const raw=target(true),sum=target(false);
set('frame',raw.texture);set('zBuf',raw.depthTexture);set('result',sum.texture);
const quad=new T.Mesh(new T.PlaneGeometry(2,2)),flatCam=new T.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;
const combine=new T.ShaderMaterial({uniforms:U,vertexShader:quadGL,fragmentShader:postGL,depthTest:false,depthWrite:false});
const finish=new T.ShaderMaterial({uniforms:U,vertexShader:quadGL,fragmentShader:finishGL,depthTest:false,depthWrite:false});
let state={mode:'story',camera:'back',time:14,dist:0,speed:.85,yaw:0,pitch:0,zoom:1,quality:2,focus:0,aperture:.006};
const chunks=new Map();
function clearWorld(){for(let m of chunks.values()){world.remove(m);m.geometry.dispose()}chunks.clear()}
function stream(d){
 const s=section(d);
 // Keep the three sectors ahead of the camera in the direction of the walk.
 const reverse=state.mode!=='cave'&&state.camera==='back';
 const start=s-(reverse?3:1),end=start+4;
 for(let [k,m] of chunks)if(k<start||k>end||m.userData.near!==(abs(s-k)<=1)){
  world.remove(m);m.geometry.dispose();chunks.delete(k)
 }
 for(let k=start;k<=end;k++)if(!chunks.has(k)){
  let m=sector(k,abs(s-k)<=1,surface);world.add(m);chunks.set(k,m)
 }
}
function resize(w,h){
 if(canvas.width===w&&canvas.height===h&&raw.width===w)return;
 renderer.setSize(w,h,false);raw.setSize(w,h);sum.setSize(w,h);
 cam.aspect=w/h;set('pixel',new T.Vector2(1/w,1/h))
}
function travel(t){
 if(state.mode==='cave')return state.dist+t*state.speed;
 if(state.mode==='walk')return state.dist-t*state.speed;
 // Ease into continuous forward travel after the opening.
 const delta=max(0,t-14);
 const advance=delta<.6?delta*delta/1.2:delta-.3;
 return state.dist+1.16-1.14*smooth(6,12,t)-.36*smooth(13,19,t)-advance*state.speed
}
let actor=null;
const mistPoints=new T.BufferGeometry(),airBuffer=new Float32Array(900*3);
mistPoints.setAttribute('position',new T.BufferAttribute(airBuffer,3));
const air=new T.Points(mistPoints,new T.ShaderMaterial({
 uniforms:U,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`uniform vec3 flame;uniform vec2 pixel;uniform float heat;
 varying float energy,drop;
 void main(){
  drop=gl_VertexID<160?1.:0.;
  vec4 p=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*p;
  float d=distance(flame,position);
  energy=(.004+.38*heat/(.33+d*d))*mix(.14,1.,drop);
  gl_PointSize=clamp((.0025+.008*drop)/max(.0001,-p.z*pixel.y),1.3,14.);
 }`,
 fragmentShader:`varying float energy,drop;
 void main(){vec2 q=(gl_PointCoord-.5)*vec2(1.+drop*2.3,1.);
 float a=exp(-18.*dot(q,q));gl_FragColor=vec4(mix(vec3(1.,.78,.53),vec3(.7,.86,1.),drop)*energy*a,0.);}`
}));
air.frustumCulled=false;world.add(air);
function particles(d,t){
 let j=0;
 for(let m of chunks.values())for(let [x,y,z,h] of m.userData.drops){
  if(j>=480)break;
  let age=(t+abs(x*4+z))%(1.82+hash(floor(z*72))*1.6);
  airBuffer[j++]=x;airBuffer[j++]=age*age*4.91<y-h?y-age*age*4.91:y;airBuffer[j++]=z
 }
 while(j<480)airBuffer[j++]=999;
 let start=floor(d)-5;
 for(let i=0;i<740;i++){
  let id=i+start*37,z=hash(id*31)+floor(id/37);
  airBuffer[j++]=path(z)+hash(id*57)*4-2+.136*sin(t*.49+id);
  airBuffer[j++]=grade(z)+hash(id*371)*3+.084*sin(t*.83+id);
  airBuffer[j++]=-z+.045*tanhWind(t,id)
 }
 mistPoints.attributes.position.needsUpdate=true;
}
function tanhWind(t,id){return sin(.66*t+id*2.761)}
function prepare(t,q){
 let d=travel(t),x=path(d),y=grade(d),solo=state.mode==='cave',story=state.mode==='story';
 let seated=story?1-smooth(4.5,7.25,t):0;
 let pivot=V(x,y,-d),head=V(x,y+1.56-.49*seated,-d),target=pivot.clone(),eye=V();
 let angle=Math.atan((path(d+.1)-path(d-.1))*5);
 let light=V(x-.42,y+1.93,-d+.29);
 if(typeof explorer==='function'&&!solo){
  if(!actor)actor=explorer(surface);
  if(!actor.root.parent)world.add(actor.root);
  actor.root.position.copy(pivot);actor.root.rotation.y=-angle+(story?.68*bell((t-7.45)/3.1)-.10*bell((t-17.3)/2.4)-.14*seated:0);
  light=actor.pose(t,d,seated,story,angle);actor.root.updateMatrixWorld(true);
  light=actor.root.localToWorld(light)
 }else if(actor)world.remove(actor.root);
 let wide=cam.aspect>1,framing=story&&state.camera==='film',open=framing?smooth(.25,9.3,t):1;
 let range=mix(1.84,3.89,open)-.19*(framing?smooth(14,20,t):0);
 let yaw=-angle+(framing?mix(.225,.176,open)+.075*sin(t*.5):.05);
 let tilt=mix(.058,.025,open);
 target.y+=mix(1.084,1.175,open)+.03*seated+.033*sin(t*.64);
 target.x-=.19*(1-open);target.z-=.054*(1-open);
 let fov=45;
 if(state.camera==='hero'||state.camera==='back'){
  let rear=state.camera==='back';
  // Timed dolly on the two reference shots. Keep endless mode at follow distance.
  const move=story?smooth(16.7,24.3,t)*(1-smooth(25.7,31.6,t)):0;
  range=rear?4.00-1.88*move:3.88-1.59*move;
  tilt=rear?-.044+.061*move:-.069+.083*move;
  yaw=-angle+(rear?PI+.078-.108*move:-.485+1.26*move)+.044*sin(.4*t);
  fov=rear?46:42.8;
  target.y=y+(rear?1.212+.137*move:1.093+.253*move)-seated*.26;
  target.x=x+(rear?0:-.052);target.z=-d;
  if(actor&&!solo){
   const grip=light.clone().sub(pivot);
   target.x+=grip.x*move*(rear?.22:.39);
   target.z+=grip.z*move*(rear?.22:.39)
  }
 }
 if(state.camera==='portrait'){range=1.04;target.copy(head);target.x-=.124/state.zoom**3;target.y-=.058/state.zoom;fov=45;yaw-=.063;tilt=.122}
 if(state.camera==='wide'){range=4.26;target.y+=.08;fov=56}
 if(state.camera==='side'){range=2.13;target.y+=.15;fov=54;yaw+=.91}
 if(solo){
  eye.set(x+.11*sin(.7*d),y+1.38+.045*sin(d*1.8),-d);
  target.set(path(d+4),grade(d+4)+1.51,-d-4);
  let v=target.clone().sub(eye).applyAxisAngle(V(0,1,0),-state.yaw);
  v.y+=4*state.pitch;target.copy(eye).add(v);
  light.copy(eye).add(V(-.36,.23,-.29));fov=wide?62:72
 }else{
  yaw+=state.yaw;tilt+=state.pitch;
  eye.copy(target).add(V(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt)).multiplyScalar(range));
  let D=-eye.z,w=max(.3,span(D).w*.62-.31);
  eye.x=path(D)+clamp(eye.x-path(D),-w,w);
  eye.y=clamp(eye.y,grade(D)+.26,grade(D)+span(D).h-.53)
 }
 cam.position.copy(eye);cam.lookAt(target);cam.fov=clamp(fov/state.zoom,19,96);
 cam.updateProjectionMatrix();cam.updateMatrixWorld();
 stream(d);particles(d,t);
 for(let i=0;i<3;i++){
  let D=16*(section(d)+i-1)+7.65;U.moon.value[i].set(path(D),grade(D)+2.45,-D)
 }
 U.moon.value[3].set(path(3.55)-.53,grade(3.55)+2.94+7*(story?smooth(1,8,t):1),-3.55);
 if(abs(d)>10){
  let mid=16*section(d),kind=family(section(d));
  let fade=1-smooth(4.4,5.95,abs(d-mid));
  let skylight=kind===3?4.05:kind===4?1.53:3.75;
  U.moon.value[3].set(path(mid)+(kind===4?2.4:-1.2),grade(mid)+skylight+12*(1-fade),-mid-(kind===3?1.86:1.13))
 }
 let perp=V(cos(angle),0,sin(angle)),forward=V(-sin(angle),0,cos(angle));
 let portal=pivot.clone().addScaledVector(forward,-3.15).addScaledVector(perp,-.68);
 portal.y+=2.34;
 let reverse=pivot.clone().addScaledVector(forward,3.45).addScaledVector(perp,.55);reverse.y+=2.63;
 set('rearCold',reverse);set('frontCold',portal);set('center',pivot);
 set('occlusion',opt.occlusion);set('skinScatter',opt.skinScatter);set('mineralScatter',opt.mineralScatter);
 set('glints',opt.glints);set('backlight',opt.back);
 set('time',t);set('flame',light);set('showFire',solo?0:1);set('flicker',.96+.055*sin(t*14)+.12*noise(t*9,3));
 set('heat',opt.light*(solo?5.75:5.3));set('fill',opt.cold);set('detail',opt.detail);set('bump',opt.bump);set('wet',opt.wet);set('exposure',opt.exposure);
 set('haze',opt.mist);set('quality',q);
 let size=[256,448,768,1024][q];if(cube.width!==size)cube.setSize(size,size);
 shadowCam.position.copy(light);
 world.overrideMaterial=depthMat;renderer.setClearColor(0xffffff,1);
 for(let [k,m] of chunks){
  m.visible=abs(k*16+2+light.z)<19;
  for(let o of m.children)o.visible=o.geometry.boundingSphere.distanceToPoint(light)<6.25
 }
 air.visible=false;shadowCam.update(renderer,world);
 for(let m of chunks.values()){m.visible=true;for(let o of m.children)o.visible=true}
 world.overrideMaterial=null;renderer.setClearColor(0,0);
 return state.focus|| (solo?4:head.distanceTo(eye))
}
function halton(n,b){let v=0,p=1;while(n>0){p/=b;v+=p*(n%b);n=floor(n/b)}return v}
let lastFocus=4;
function draw(t,q=1,count=1,shutter=0,sample=-1){
 let focus=lastFocus;
 for(let i=sample<0?0:sample;i<(sample<0?count:sample+1);i++){
  if(!i||shutter)lastFocus=focus=prepare(max(0,t+shutter*((i+.5)/count-.5)),q);
  let original=cam.position.clone();cam.updateProjectionMatrix();
  if(count>1){
   let angle=halton(i+1,5)*tau,r=sqrt((i+.5)/count)*state.aperture;
   let x=r*cos(angle),y=r*sin(angle),e=cam.projectionMatrix.elements;
   cam.translateX(x);cam.translateY(y);
   e[8]+=(halton(i+1,2)-.5)*2/canvas.width-e[0]*x/focus;
   e[9]+=(halton(i+1,3)-.5)*2/canvas.height-e[5]*y/focus
  }
  cam.updateMatrixWorld();U.vp.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  U.inverseVP.value.copy(U.vp.value).invert();set('seed',i*13.715);
  if(!i||shutter)reflectGround(q);
  renderer.setRenderTarget(raw);world.overrideMaterial=prepass;renderer.render(world,cam);
  world.overrideMaterial=null;air.visible=true;renderer.autoClear=false;renderer.render(world,cam);air.visible=false;renderer.autoClear=true;
  quad.material=combine;renderer.setRenderTarget(sum);
  // Running linear mean. Source alpha = 1/(i+1) in this blend.
  renderer.autoClear=i===0;
  combine.transparent=true;combine.blending=T.CustomBlending;combine.blendSrc=T.SrcAlphaFactor;combine.blendDst=T.OneMinusSrcAlphaFactor;
  set('meanWeight',1/(i+1));renderer.render(quad,flatCam);renderer.autoClear=true;
  cam.position.copy(original);
 }
 renderer.setRenderTarget(null);quad.material=finish;renderer.render(quad,flatCam)
}
set('meanWeight',1);
