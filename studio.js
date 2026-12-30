'use strict';
const $=id=>document.getElementById(id), next=()=>new Promise(r=>requestAnimationFrame(r));
const defaultState={...state},defaultOpt={...opt};
let paused=true,busy=false,cancelled=false,dirty=true,last=0,timer,toastTimer;
const testMode=new URLSearchParams(location.search).has('test');
function toast(message){
 $('notice').textContent=message;$('notice').hidden=false;clearTimeout(toastTimer);
 toastTimer=setTimeout(()=>$('notice').hidden=true,6700)
}
function formatTime(t){return String(floor(t/60)).padStart(2,'0')+':'+(t%60).toFixed(2).padStart(5,'0')}
function timeline(){
 $('clock').value=formatTime(state.time);
 $('time').max=max(30,Math.ceil((state.time+1)/30)*30);
 $('time').value=state.time;
 $('speed').textContent=(state.mode==='story'&&state.time<=20?'':travel(state.time).toFixed(1)+' m')
}
function setPause(x){paused=x;$('play').textContent=paused?'▶':'Ⅱ';$('play').ariaLabel=paused?'Play':'Pause';last=0;dirty=true}
function seek(t){state.time=max(0,t);timeline();dirty=true}
function dimensions(s){
 let h=Number(s),w=2*Math.round(h*8/9);
 switch($('ratio').value){
  case 'stills':return [h,2*Math.round(h*59/65)];
  case 'ref':return [h,2*Math.round(h*632/720)];
  case 'portrait':return [h,w];
  case 'square':return [h,h];
  default:return [w,h]
 }
}
function fit(){
 let a=$('stage'),scale=min(a.clientWidth/canvas.width,a.clientHeight/canvas.height);
 canvas.style.width=canvas.width*scale+'px';canvas.style.height=canvas.height*scale+'px';
 $('dims').textContent=canvas.width+' × '+canvas.height
}
new ResizeObserver(fit).observe($('stage'));
function updateOutput(){
 for(let o of $('size').options){o.value=o.value;let [w,h]=dimensions(o.value);o.textContent=w+' × '+h}
 $('info').textContent=Math.round(clamp(+$('duration').value,.1,120)*Number($('fps').value))+' frames · Native render · MP4 or WebM. Higher sample counts take longer.'
}
let refinement=0,limit=1,settleTime=0,geoPending=false;
$('refine').onchange=()=>dirty=true;
function sampleLabel(){
 $('dims').textContent=canvas.width+' × '+canvas.height+(paused&&limit>1?' · '+refinement+'/'+limit+' spp':'')
}
function preview(){
 let q=paused?state.quality:min(2,state.quality);
 resize(...dimensions([360,540,720,1080][q]));fit();
 limit=paused&&$('refine').checked?[1,4,8,12][q]:1;
 draw(state.time,q,limit,0,0);
 refinement=1;settleTime=performance.now()+330;sampleLabel();timeline();dirty=false;$('loading').hidden=true;
}
function loop(ts){
 if(!busy){
  if(!paused&&last)state.time+=min(.15,(ts-last)/1000);
  if(dirty||!paused)preview();
  else if(refinement<limit&&ts>=settleTime){
   draw(state.time,state.quality,limit,0,refinement++);sampleLabel()
  }
 }
 last=ts;requestAnimationFrame(loop)
}
const sliders=[];
function control(group,obj,key,label,lo,hi,step,unit=''){
 let el=document.createElement('label');el.className='slider';
 el.innerHTML=label+'<output></output><input type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" aria-label="'+label+'">';
 $(group).append(el);let input=el.querySelector('input'),val=el.querySelector('output');
 let sync=()=>{input.value=obj[key];val.value=key==='focus'&&!obj[key]?'Auto':Number(obj[key]).toFixed(step<.01?3:step<.1?2:step<1?1:0)+unit};
 sliders.push(sync);sync();
 input.oninput=()=>{obj[key]=Number(input.value);sync();
  if(group==='rocks'&&key!=='bump'){geoPending=true;clearTimeout(timer);timer=setTimeout(()=>{geoPending=false;clearWorld();dirty=true},240)}
  else dirty=true
 }
}
control('path',state,'speed','Travel speed',.15,2.5,.05,' m/s');
control('path',state,'dist','Route offset',-128,320,1,' m');
for(let [k,n] of [['light','Torch power'],['cold','Cold light'],['mist','Mist density'],['exposure','Exposure']])
 control('lights',opt,k,n,k==='exposure'?.35:0,2.5,.05);
control('lights',opt,'wet','Wetness',0,1.3,.01);
control('lights',opt,'glints','Reflections',0,2,.05);
control('lights',opt,'back','Rim light',0,2,.05);
control('lights',opt,'occlusion','Ambient occlusion',0,2,.05);
control('lights',opt,'skinScatter','Skin scattering',0,2,.05);
control('lights',opt,'mineralScatter','Rock scattering',0,2,.05);
control('rocks',opt,'bump','Fine bump',0,2,.05);
for(let [k,n,l,h] of [['width','Width',.88,1.5],['height','Height',.92,1.6],['density','Formations',.1,1.85],['detail','Rock relief',.35,1.7]])
 control('rocks',opt,k,n,l,h,.01);
control('lens',state,'zoom','Zoom',.6,2.4,.01);
control('lens',state,'focus','Focus distance',0,18,.1,' m');
control('lens',state,'aperture','Aperture radius',0,.036,.001,' m');
function resetCamera(){state.yaw=state.pitch=0;state.zoom=1;sliders.forEach(f=>f());dirty=true}
function mode(name){
 state.mode=name;state.camera=name==='cave'?'film':'back';$('camera').value=state.camera;$('camera').disabled=name==='cave';
 document.querySelectorAll('[data-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.mode===name);b.setAttribute('aria-pressed',b.dataset.mode===name)});
 resetCamera();seek(name==='story'?14:0)
}
$('modes').onclick=e=>{if(e.target.dataset.mode&&!busy)mode(e.target.dataset.mode)};
$('reset').onclick=()=>{
 Object.assign(state,defaultState);Object.assign(opt,defaultOpt);
 $('seed').value=opt.seed;$('preview').value=state.quality;$('ratio').value='square';$('refine').checked=true;
 $('size').value='720';$('samples').value='8';$('from').value='now';$('duration').value='10';clearWorld();mode('story');setPause(true);updateOutput()
};
$('jump').onchange=e=>{
 if(e.target.value==='')return;
 const kind=Number(e.target.value);let k=0;
 if(kind)for(let n=1;n<=20;n++){
  if(family(n)===kind){k=n;break}
  if(n<=7&&family(-n)===kind){k=-n;break}
 }
 e.target.value='';
 if(!k&&kind){toast('No nearby match for this seed. Try another world seed.');return}
 state.dist=k*L-(k&&state.mode==='cave'?(kind===3?4:3):0);
 state.camera='film';$('camera').value='film';resetCamera();
 if(state.mode==='cave'&&kind===3)state.pitch=.63;
 if(state.mode==='cave'&&kind===4){state.pitch=-.45;state.yaw=.55}
 seek(state.mode==='story'?14:0);setPause(true)
};
$('camera').onchange=e=>{state.camera=e.target.value;resetCamera()};
$('preview').onchange=e=>{state.quality=+e.target.value;dirty=true};
$('ratio').onchange=()=>{dirty=true;updateOutput()};
$('seed').onchange=e=>{e.target.value=opt.seed=clamp(floor(+e.target.value),0,99999);clearWorld();dirty=true};
$('play').onclick=()=>setPause(!paused);
$('home').onclick=()=>seek(0);$('mark').onclick=()=>{seek(14);setPause(true)};
$('time').oninput=e=>{setPause(true);seek(+e.target.value)};
function hide(){document.body.classList.toggle('clean')}
$('restore').onclick=$('hide').onclick=hide;
$('fullscreen').onclick=async()=>{
 try{if(!document.fullscreenElement){await document.documentElement.requestFullscreen();document.body.classList.add('clean')}
 else await document.exitFullscreen()}catch(e){hide()}
};
document.onfullscreenchange=()=>{if(!document.fullscreenElement)document.body.classList.remove('clean')};
let down=null;
canvas.onpointerdown=e=>{if(!busy){down=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}};
canvas.onpointermove=e=>{
 if(!down||busy)return;
 state.yaw-=(e.clientX-down[0])*.005;state.pitch=clamp(state.pitch+(e.clientY-down[1])*.004,-.63,.66);
 down=[e.clientX,e.clientY];dirty=true
};
canvas.onlostpointercapture=canvas.onpointerup=()=>down=null;
canvas.ondblclick=()=>{if(!busy)resetCamera()};
canvas.onwheel=e=>{e.preventDefault();if(!busy){state.zoom=clamp(state.zoom*exp(-e.deltaY*.001),.6,2.4);sliders.forEach(f=>f());dirty=true}};
document.onkeydown=e=>{
 if(busy){if(e.key==='Escape')cancelled=true;return}
 if(e.target.matches('input,select'))return;
 if(e.key===' '){e.preventDefault();setPause(!paused)}
 if(e.key.toLowerCase()==='h')hide();
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){setPause(true);seek(state.time+(e.key==='ArrowLeft'?-1:1)/+$('fps').value)}
};
for(let key of ['size','duration','fps'])$(key).oninput=updateOutput;
updateOutput();timeline();
// WebCodecs timestamps are computed independently for each frame, avoiding drift.
async function videoFormat(w,h,fps){
 if(!window.VideoEncoder||!window.VideoFrame)return null;
 let bitrate=clamp(Math.round(w*h*fps*.46),2500000,88000000);
 for(let [codec,type] of [['avc1.640034','avc'],['avc1.64002a','avc'],['avc1.42001f','avc'],['vp09.00.10.08','V_VP9'],['vp8','V_VP8']]){
  let cfg={codec,width:w,height:h,bitrate,framerate:fps};
  try{if((await VideoEncoder.isConfigSupported(cfg)).supported)return {cfg,type,mp4:type==='avc'}}catch{}
 }
 return null
}
function save(blob,name){
 if(!blob?.size)throw Error('Empty output. Try a smaller frame size.');
 let url=URL.createObjectURL(blob),link=document.createElement('a');link.download=name;link.href=url;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
function check(){if(cancelled)throw Error('Render cancelled');if(gl.isContextLost())throw Error('WebGL context lost. Reload and reduce the output size.')}
$('cancel').onclick=()=>cancelled=true;
async function render(movie){
 if(busy)return;busy=true;cancelled=false;down=null;
 if(geoPending){clearTimeout(timer);clearWorld();geoPending=false}
 let wasPaused=paused;setPause(true);
 let [w,h]=dimensions($('size').value),fps=+$('fps').value,count=+$('samples').value;
 let total=movie?Math.round(fps*clamp(+$('duration').value,.1,120)):1;
 let q=count>=16?3:count>=4?2:1;
 let start=movie&&$('from').value==='zero'?0:state.time;
 let encoder,muxer,fmt,failure;
 for(let el of document.querySelectorAll('aside,header,#transport'))el.inert=true;
 $('progress').hidden=false;$('bar').value=0;$('status').textContent='Preparing render…';
 try{
  await next();check();
  if(movie){
   fmt=await videoFormat(w,h,fps);
   if(!fmt)throw Error('No supported video encoder. Open in a recent Chrome or Edge browser. PNG rendering is available.');
   const lib=fmt.mp4?Mp4Muxer:WebMMuxer;
   muxer=new lib.Muxer({target:new lib.ArrayBufferTarget(),video:{codec:fmt.type,width:w,height:h,frameRate:fps},...(fmt.mp4?{fastStart:'in-memory'}:{})});
   encoder=new VideoEncoder({output:(chunk,meta)=>{try{muxer.addVideoChunk(chunk,meta)}catch(e){failure=e}},error:e=>failure=e});
   encoder.configure(fmt.cfg)
  }
  resize(w,h);fit();
  for(let i=0;i<total;i++){
   let t=start+i/fps;
   for(let j=0;j<count;j++){
    $('status').textContent=(movie?'Frame '+(i+1)+' / '+total+' · ':'')+'Sample '+(j+1)+' / '+count;
    $('bar').value=(i*count+j)/(total*count);await next();check();
    if(failure)throw failure;
    draw(t,q,count,movie&&$('blur').checked?.5/fps:0,j);
   }
   check();
   if(movie){
    let stamp=f=>Math.round(f*1e6/fps);
    let frame=new VideoFrame(canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)});
    try{encoder.encode(frame,{keyFrame:i%(2*fps)===0})}finally{frame.close()}
    if(encoder.encodeQueueSize>3)await encoder.flush()
   }
  }
  $('bar').value=1;$('status').textContent='Finishing…';
  let blob,ext;
  if(movie){
   await encoder.flush();if(failure)throw failure;muxer.finalize();
   ext=fmt.mp4?'mp4':'webm';blob=new Blob([muxer.target.buffer],{type:'video/'+ext})
  }else{ext='png';blob=await new Promise(r=>canvas.toBlob(r,'image/png'))}
  check();save(blob,'Cave-Explorer-V6-'+state.mode+'-'+state.camera+'-'+w+'x'+h+'.'+ext);toast('Rendered '+w+' × '+h+' · '+ext.toUpperCase())
 }catch(e){toast(e.message)}
 finally{
  if(encoder&&encoder.state!=='closed')encoder.close();
  for(let el of document.querySelectorAll('aside,header,#transport'))el.inert=false;
  busy=false;$('progress').hidden=true;setPause(wasPaused)
 }
}
$('still').onclick=()=>render(false);$('movie').onclick=()=>render(true);
window.__CAVE_APP__={setPaused:setPause,setTime:seek,setMode:mode,setCameraPreset(name){$('camera').value=name;$('camera').onchange({target:$('camera')})},canvasPng:()=>canvas.toDataURL(),render};
if(!testMode)requestAnimationFrame(loop);
