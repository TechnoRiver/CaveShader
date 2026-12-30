'use strict';
// All sample fields are generated at startup. No image or asset requests.
function noiseVolume(){
 let s=64,a=new Uint8Array(s*s*s);
 for(let i=0;i<a.length;i++)a[i]=hash(i)*256;
 let tex=new T.Data3DTexture(a,s,s,s);tex.format=T.RedFormat;
 tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping;tex.magFilter=tex.minFilter=T.LinearFilter;
 tex.needsUpdate=true;return tex
}
const commonGL=`
precision highp sampler3D;
uniform sampler3D grains;
uniform samplerCube shadows;
uniform vec3 flame,moon[4],frontCold,rearCold,center;uniform float glints,backlight,occlusion,skinScatter,mineralScatter;
uniform float time,wet,heat,fill,haze,exposure,showFire,flicker,seed,detail;
uniform int quality;
float sat(float f){return clamp(f,0.,1.);}
float ns(vec3 p){return texture(grains,p/64.).r;}
float field(vec3 p){return .51*ns(p)+.28*ns(p.yzx*2.13+3.)+.14*ns(p.zxy*4.43)+.07*ns(p*9.16);}
// Integer avalanche avoids diagonal bands in fire and volumetric jitter.
float rand(vec2 p){
 uvec2 q=floatBitsToUint(p);
 uint h=q.x*0x9e3779b9u+q.y*0x85ebca6bu;
 h=(h^(h>>16u))*0x7feb352du;
 h=(h^(h>>15u))*0x846ca68bu;
 return float(h^(h>>16u))*(1./4294967296.);
}
vec3 warm=vec3(1.,.495,.205);
vec3 blue=vec3(.29,.63,.88);
float sq(float t){return t*t;}
float shadow(vec3 d, float bias, bool figure){
 float l=length(d);
 if(l>9.8)return 0.;
 float v=0.;vec3 w=d/l;
 vec3 a=normalize(cross(w,vec3(.323,.87,-.23))),b=cross(w,a);
 float radius=.003+.011*min(l,2.);
 if(figure)radius+=.105/(1.+l*l*1.65);
 int taps=quality==0?4:(figure?20:10);
 float phase=rand(gl_FragCoord.xy+seed)*6.283;
 for(int i=0;i<20;i++){
  if(i>=taps)break;
  float fi=float(i),ang=phase+fi*2.4;
  vec3 dir=w+(cos(ang)*a+sin(ang)*b)*radius*sqrt((fi+.5)/float(taps));
  vec2 sm=textureCube(shadows,dir).rg;
  float depth=10.*dot(sm,vec2(1.,1./255.));
  v+=smoothstep(-.014,.008,depth-l+bias+(figure?.46*l*radius*(1.-sat(bias*16.)):0.));
 }
 return v/float(taps);
}
`;
const vertexGL=`
attribute vec4 rock;
attribute vec3 fiberAxis;
varying vec3 pos,norm,local,hairAxis;
varying vec4 data;
void main(){
 local=position;data=rock;pos=(modelMatrix*vec4(position,1.)).xyz;
 norm=mat3(modelMatrix)*normal;hairAxis=mat3(modelMatrix)*fiberAxis;
 gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
}`;
const shadowGL=`
varying vec3 pos;
void main(){
 float d=min(.9999,length(pos-cameraPosition)*.1);
 gl_FragColor=vec4(floor(d*255.)/255.,fract(d*255.),0.,1.);
}`;
const mirrorGL=commonGL+`
varying vec4 data;
varying vec3 pos,norm;
uniform vec4 plane;
void main(){
 int m=int(.5+data.x);
 if(m==4||m==2||dot(plane,vec4(pos,1.))<.032)discard;
 vec3 v=normalize(cameraPosition-pos),n=normalize(norm);
 if(dot(n,v)<0.)n=-n;
 vec3 f=flame-pos,a=frontCold-pos,b=rearCold-pos;
 float d=length(f);
 vec3 hue=m==3?vec3(.54,.46,.33):m==6?vec3(.63,.52,.41):m==7?vec3(.016):m==5?vec3(.48,.24,.17):m==8?vec3(.071,.03,.016):vec3(.16,.133,.11);
 vec3 l=warm*heat*(.09+sat(dot(n,normalize(f))))/(.37+d*d);
 l+=blue*backlight*fill*((.12+sat(dot(n,normalize(a))))*3./(1.+dot(a,a))+(.12+sat(dot(n,normalize(b))))*3./(1.+dot(b,b)));
 vec3 c=hue*data.y*data.z*(l+.044);
 if(m==14)c=warm*4.;
 gl_FragColor=vec4(c+blue*.022*fill*smoothstep(2.,10.,length(cameraPosition-pos)),1.);
}`;
const surfaceGL=commonGL+`
varying vec3 pos,norm,local,hairAxis;
varying vec4 data;
uniform sampler3D reliefMap,chips;
uniform float bump;
uniform sampler2D mirrorColor;
uniform mat4 mirrorVP;
vec3 microNormal(vec3 n,vec3 tilt,float gain){
 return normalize(n+gain*(tilt-n*dot(tilt,n)));
}
float roughSpec(vec3 n,vec3 v,vec3 l,float r){
 vec3 h=normalize(v+l);
 float nl=sat(dot(n,l)),nv=max(.025,dot(n,v));
 float alpha=r*r,k=.5*alpha,ggx=sq(alpha)/(3.14159*sq(1.+sq(sat(dot(n,h)))*(alpha*alpha-1.)));
 return ggx*(.027+.973*pow(1.-sat(dot(h,v)),5.))*.25*nl/(mix(nv,1.,k)*mix(nl,1.,k));
}
float capLight(vec3 R,vec3 dir,float sharp){return pow(sat(dot(R,normalize(dir))),sharp);}
vec3 illuminate(vec3 n,vec3 v,vec3 l,vec3 pigment,float rough,float wrap,float gloss){
 float diff=sat((dot(n,l)+wrap)/(1.+wrap));
 return pigment*diff+min(5.,roughSpec(n,v,l,rough))*gloss;
}
// Integrate single scattering from the torch through a shallow layer.
// Cube depth gives the distance from the light to the first interface.
// This is a thickness estimate for convex parts, with occluded samples
// rapidly extinguished. Wavelength-dependent coefficients are in 1/metre.
vec3 subsurface(vec3 P,vec3 N,vec3 V,vec3 albedo,bool skin,bool calc,float tip){
 float strength=skin?skinScatter:mineralScatter;
 if(strength<.001||heat<.001||distance(flame,P)>6.8)return vec3(0.);
 vec3 sigma=skin?vec3(185.,365.,590.):calc?vec3(14.,18.,24.):vec3(69.,99.,141.);
 float reach=skin?.014:calc?mix(.131,.018,tip*tip):.035;
 int count=quality==0?2:quality==1?4:quality==2?7:11;
 float dt=reach/float(count),j=.25+.5*rand(gl_FragCoord.xy+seed);
 vec3 T=vec3(1.),radiance=vec3(0.);
 vec3 viewIn=refract(-V,N,skin?.73:.67);
 for(int i=0;i<11;i++){
  if(i>=count)break;
  float s=(float(i)+j)*dt;
  vec3 Q=P+viewIn*s;
  vec3 beam=Q-flame;
  float radius=length(beam);
  vec2 sm=textureCube(shadows,beam).rg;
  float chord=max(0.,radius-10.*dot(sm,vec2(1.,1./255.))-.00085);
  float density=skin?1.:.69+.64*ns(Q*41.);
  vec3 absorb=sigma*density;
  vec3 through=exp(-absorb*chord);
  vec3 trans=exp(-absorb*dt);
  float scatterAngle=dot(beam/radius,V);
  float phase=.64+.65*sq(max(0.,scatterAngle));
  radiance+=T*(1.-trans)*through*phase/(.29+radius*radius);
  T*=trans;
 }
 return strength*radiance*heat*flicker*sqrt(albedo)*(skin?vec3(.068,.043,.029):calc?vec3(.38,.28,.18):vec3(.126,.096,.072));
}

void main(){
 vec3 V=normalize(cameraPosition-pos),N=normalize(norm);
 if(dot(N,V)<0.)N=-N;
 vec3 edgeNormal=normalize(cross(dFdx(pos),dFdy(pos)));
 int m=int(data.x+.5);
 vec3 toFire=flame-pos;float d=length(toFire);vec3 L=toFire/max(d,.0001);
 float visibility=shadow(-toFire-N*.003,.003+min(.03,.009*d)*(1.-sat(dot(N,L))),m>=5);
 float power=heat*flicker/(.29+d*d);
 float ao=data.z;
 vec3 c=vec3(0.);
 vec3 blueL=frontCold-pos,blueB=rearCold-pos;
 float k1=dot(blueL,blueL),k2=dot(blueB,blueB);
 vec3 key=vec3(1.,.56,.287),sky=vec3(.361,.622,.856);
 vec3 A=normalize(blueL),B=normalize(blueB);
 float coolA=backlight*fill*4.2/(1.25+k1),coolB=backlight*fill*3.4/(1.45+k2);
 if(m<5){
  bool water=m==4,calc=m==3;
  vec3 q=pos;
  if(calc)q*=vec3(2.1,.68,2.1);
  q.y+=.19*q.x+.12*q.z;
  vec4 sheet=texture(reliefMap,q*.49);
  vec4 grain=texture(reliefMap,q.zxy*2.76+.18*sheet.a);
  vec4 sand=texture(reliefMap,q.yzx*9.24);
  float broad=field(q*1.24+sheet.a);
  float granules=grain.a*2.-1.;
  float ridges=abs(sheet.a-.438+granules*.051+.016*(sand.a-.5));
  float fissure=smoothstep(.0005,.016,ridges);
  float seep=field(pos*vec3(1.62,.35,1.62)+vec3(3.,2.,4.));
  float moist=sat(wet*(.3+.83*smoothstep(.325,.658,seep+.14*granules)));
  float bed=pos.y+.14*sin(.167*pos.z)+.26*sin(.059*pos.z);
  if(m==2||m==1){
   float channel=field(pos*vec3(1.7,.87,.83)+2.4);
   moist=sat(wet*(.31+.96*smoothstep(.36,.63,channel-.25*bed+.075*granules)));
  }
  if(calc)moist=sat(wet*(.81+.31*grain.a));
  if(water)moist=1.;
  vec3 normalBase=normalize(mix(N,edgeNormal,calc?.035:(m==2?.017:m==1?.056:.15)));
  float pixelSize=max(length(dFdx(pos)),length(dFdy(pos)));
  float filterFine=1.-smoothstep(.002,.014,pixelSize);
  vec3 slope=(sheet.rgb-.5)*.80+(grain.gbr-.5)*.76+(sand.brg-.5)*(.39+.41*filterFine);
  // World-space chips follow the tilted bedding. Mipmaps suppress
  // sub-pixel seams at oblique angles, especially on the wet path.
  vec3 strata=(m==2?vec3(1.1,.95,1.3):vec3(.86,2.12,.93));
  vec3 warped=q*strata+vec3(grain.a,sheet.a,sand.a)*vec3(.058,.165,.052);
  vec4 chipsA=texture(chips,warped*(m==2?1.76:.94));
  vec4 chipsB=texture(chips,(warped.zxy+.061*sheet.rgb)*4.32);
  float relief=bump*(calc?.23:m==1?.69:m==2?.68+.35*data.w:1.);
  float trough=sat(1.82*(.52-chipsA.a)+.81*(.48-chipsB.a));
  vec3 bedding=(chipsA.rgb-.5)*strata+vec3(.19,0.,.12)*(chipsA.g-.5);
  slope+=relief*((.19+.74*trough)*bedding+.61*(chipsB.gbr-.5)*(.35+.65*filterFine));
  float mGain=calc?.45:m==2?.47+.29*data.w:m==1?.73:1.03;
  N=microNormal(normalBase,-slope,detail*mGain);
  vec3 coat=microNormal(normalBase,-slope,detail*(calc?.27:m==2?.24:m==1?.39:.61));
  if(water){
   vec3 wav=texture(reliefMap,pos*1.26+vec3(.69,0.,.32)*time*.072).rgb-.5;
   wav+=.73*(texture(reliefMap,pos*5.16-vec3(.18,0.,.65)*time*.15).rgb-.5);
   wav+=.58*(texture(reliefMap,pos*10.4+vec3(.18,0.,.51)*time*.11).rgb-.5);
   N=coat=normalize(vec3(wav.x*.155,1.,wav.z*.219));
  }
  float rough=mix(.74,.229,moist)+.07*(1.-filterFine);
  vec3 stone=mix(vec3(.096,.091,.082),vec3(.34,.266,.185),smoothstep(.21,.78,broad));
  if(calc)stone=mix(vec3(.225,.178,.13),vec3(.57,.48,.36),sat(broad+.34*data.w));
  if(m==2){
   stone=mix(vec3(.112,.096,.081),vec3(.27,.216,.163),sheet.a);
   float gravel=field(pos*vec3(58.,9.,58.));
   stone*=mix(1.,.49+1.05*gravel,data.w);
  }
  stone*=data.y*mix(.58,1.,fissure)*(.41+sheet.a*1.02)*(.75+.70*granules)*(.45+sand.a);
  float veins=smoothstep(.67,.73,chipsA.a)*smoothstep(.44,.61,grain.a);
  stone*=max(.32,1.+relief*(.21*veins-.58*trough+.46*(chipsB.a-.53)));
  stone=max(stone*(1.-.36*moist),vec3(.003));
  if(water)stone=vec3(.015,.022,.026);
  float gloss=.31+.48*moist;
  c=illuminate(N,V,L,stone,rough,calc?.16:.053,gloss)*key*power*(.025+.975*visibility);
  c+=stone*vec3(.92,.62,.41)*heat*(.051+.05*sat(-N.y))/(.83+.36*d*d);
  c+=stone*vec3(.046,.055,.071)*(.48+.52*N.y);
  c+=sky*(coolA*illuminate(N,V,A,stone,rough,.10,gloss)+coolB*illuminate(N,V,B,stone,rough,.10,gloss))*.73;
  for(int i=0;i<4;i++){
   vec3 u=moon[i]-pos;
   float rr=dot(u,u);
   c+=sky*fill*exp(-.079*rr)*2.8/(1.+rr)*illuminate(N,V,normalize(u),stone,rough,.11,gloss);
  }
  // A wet film follows a smoother normal than the porous stone below.
  vec3 R=reflect(-V,coat);
  float fres=.036+.79*pow(1.-sat(dot(coat,V)),4.);
  vec3 env=sky*(coolA*capLight(R,A,14.)+coolB*capLight(R,B,14.))*3.6;
  env+=key*power*(.15+.85*visibility)*(capLight(R,L,22.)*2.65+capLight(R,L,110.)*9.);
  env+=key*power*.29*capLight(R,L+vec3(0.,-.65,0.),7.);
  if(water||m==2||m==1){
   vec2 horiz=normalize(R.xz);
   float line=pow(sat(dot(horiz,normalize(toFire.xz))),56.);
   float swatch=pow(max(0.,dot(horiz,normalize(blueL.xz))),12.)+pow(max(0.,dot(horiz,normalize(blueB.xz))),12.);
   env+=(.37)*(.23+.77*sat(coat.y))*(key*min(1.,power)*line+sky*fill*.73*swatch)*sat(R.y*4.);
  }
  float salt=ns(pos*269.+grain.a*1.44);
  float flake=mix(.24,1.,filterFine)*pow(sat((sand.a-.435)*3.9),3.)*pow(sat(grain.a*1.94),2.);
  flake*=.25+1.5*smoothstep(.42,.81,salt);
  vec3 reflected=key*max(.02,visibility)*power*sat(dot(N,L))+(coolA*sat(dot(N,A))+coolB*sat(dot(N,B)))*sky;
  c+=glints*moist*moist*(fres*env*1.52+reflected*flake*(calc?2.21:1.17)*(.20+fres*1.96));
  if(calc){
   float thin=.09+.91*pow(data.w,1.6);
   c+=thin*(vec3(.95,.61,.37)*power*.041*(.37+.63*sat(dot(-N,L)))+sky*.097*(coolA+coolB));
   c+=glints*moist*sky*.085*fill*pow(1.-sat(dot(N,V)),2.)*thin;
  }
  if((water||m==2)&&quality>0){
   vec4 proj=mirrorVP*vec4(pos,1.);
   vec2 uv=.5+proj.xy/proj.w*.5+coat.xz*(water?.29:.063);
   vec3 reflectedScene=texture2D(mirrorColor,uv).rgb;
   float film=water?(1.-.18*data.w):.198*moist*moist;
   vec3 u=normalize(toFire+vec3(0.,.14,0.));
   vec3 lightInWater=vec3(1.,.675,.318)*heat*pow(sat(dot(u,R)),420.);
   vec3 refl=reflectedScene+lightInWater+sky*(.004+.023*sat(R.y))*fill;
   c=mix(c,refl,(.27+.68*sqrt(fres))*film*sat(glints)*smoothstep(.08,.6,coat.y));
  }
  float lift=exp(-.108*dot(pos-center,pos-center));
  c+=stone*key*heat*lift*.057*sat(dot(N,normalize(L+vec3(-.45,.08,.24)))+.41);
  c+=stone*sky*fill*.084*lift;
  if(calc)c+=moist*lift*vec3(.036,.029,.021)+.042*sky*fill*sat(dot(N,A)+.36);
  float gleam=smoothstep(.64,.87,salt+.21*granules)*mix(.18,.94,filterFine)*(.48+.52*smoothstep(.36,.61,grain.a));
  float edge=pow(1.-sat(dot(V,N)),2.);
  float lobe=sat(dot(coat,A)+.68)+.55*sat(dot(coat,B)+.32);
  vec3 shine=sky*fill*lobe+key*heat*(.35+.65*sat(dot(coat,L)));
  c+=shine*glints*lift*gleam*gleam*moist*moist*(.09+.51*edge+.21*flake)*(calc?3.19:(m==0?.82:m==2||m==1?1.84:.03));
  c+=glints*moist*flake*(.11+fres)*(.83*sky*fill+key*heat*.56)*lift;
  c*=calc?mix(.39,.78,smoothstep(.095,.33,data.w)):.49;
  c*=.94+.15*granules;
  vec3 amber=normalize(flame+vec3(.38,.57,.31)-pos);
  float graze=pow(1.-sat(dot(coat,V)),2.);
  float splash=sat(dot(amber,N)+.27);
  c+=key*heat*lift*(stone*(.066+.147*splash)*(.42+.58*sat(N.y+.72))+glints*moist*moist*(.022+.09*graze)*splash*flake);
  if(m<3)c+=glints*moist*moist*(sky*fill*.35+key*heat*.127)*flake*(.18+.48*graze)*(.29+.71*lift);
  if(water){
   float strip=pow(sat(dot(normalize(R.xz),normalize(blueB.xz))),65.)+pow(sat(dot(normalize(R.xz),normalize(blueL.xz))),65.);
   float ribbon=pow(sat(dot(normalize(R.xz),normalize(toFire.xz))),148.);
   float glimmer=smoothstep(.02,.19,length(coat.xz))+.18*smoothstep(.39,.85,salt);
   c*=.58;
   c+=glints*glimmer*glimmer*lift*(sky*fill*strip*1.4+key*heat*ribbon*.29);
  }
  if(m==2||m==1){
   float contact=smoothstep(.09,.46,length((pos-center).xz));
   c*=mix(.28,.69,contact);
   c+=sky*fill*lift*fres*moist*moist*.135;
  }
  if(showFire>.5&&bed<.18){
   float baseShade=smoothstep(.22,.58,length((pos-center).xz));
   c*=mix(.17,1.,baseShade);
  }
  if(calc)c*=mix(.36,1.,smoothstep(.025,.23,bed));
  if(!water){
   float glint=smoothstep(.43,.86,grain.a+.24*(chipsB.a-.5));
   float flakes=smoothstep(.56,.86,sand.a+.22*(salt-.5));
   float lightBand=(.25+.75*sat(dot(N,L)+.21))*visibility;
   vec3 mica=key*power*lightBand*.44+sky*fill*sat(dot(N,A)+.54)*(.16+.23*coolA);
   c+=mica*glints*moist*moist*glint*(.07+flakes*2.7)*(.34+1.73*graze)*relief;
   if(m==2||m==1){
    vec2 rv=normalize(R.xz+1.e-6);
    float blueStripe=pow(sat(dot(rv,normalize(blueL.xz))),17.)+pow(sat(dot(rv,normalize(blueB.xz))),17.);
    float goldStripe=pow(sat(dot(rv,normalize(toFire.xz))),32.);
    float sparkle=smoothstep(.39,.701,grain.a+.25*chipsA.a+.24*(salt-.5));
    vec3 wetKey=key*goldStripe*heat*.041+sky*blueStripe*fill*.38;
    c+=wetKey*glints*moist*moist*sat(coat.y)*(.12+1.94*graze)*(.17+sparkle*1.77);
   }
  }
  if(!water){
   c+=subsurface(pos,normalBase,V,stone,false,calc,data.w)*(calc?.64:.47);
   if(m==2||m==1)c*=vec3(.90,.916,.95);
  }
  // Encode material family and wet film in the spare channel.
  gl_FragColor=vec4(c*ao,water?.31:calc?.78:.411+moist*moist*.14);
  return;
 }
 bool skin=m==5||m==9||m==20,cloth=m==6||m==7,hair=m==8;
 bool facial=local.y<.138&&(skin||m==11||m==15||m==17||m==18);
 vec3 pigment=vec3(.008,.004,.002);float wrap=.045,rough=.59,gloss=.26;
 if(m==5){pigment=vec3(.50,.282,.199);rough=.49;wrap=.37;gloss=.31;}
 if(m==6){pigment=vec3(.63,.535,.427);rough=.89;wrap=.18;gloss=.16;}
 if(m==7){pigment=vec3(.025,.019,.017);rough=.73;gloss=.15;}
 if(m==8){pigment=vec3(.063,.024,.011);rough=.56;gloss=.16;}
 if(m==20){pigment=vec3(.54,.305,.232);gloss=.49;rough=.35;}
 if(m==21){
  float seam=exp(-sq((abs(data.w)-.79)/.067));
  float thread=smoothstep(.04,.22,fract(local.y*238.))*(1.-smoothstep(.61,.86,fract(local.y*238.)));
  pigment=vec3(.025,.014,.009)*(1.+.46*ns(local*240.))+seam*thread*vec3(.071,.04,.021);
  rough=.49;gloss=.25;
 }
 if(m==18){pigment=vec3(.067,.014,.008);gloss=.01;}
 if(m==9){pigment=vec3(.335,.094,.078);rough=.413;wrap=.18;gloss=.37;}
 if(m==11){
   vec2 uv=vec2(abs(local.x)-.03005+.00065*sign(local.x),local.y+.0028)*1000.;
   float radius=length(uv);
   float az=atan(uv.y,uv.x);
   vec3 iris=vec3(.112,.058,.024)*(.54+.32*sin(az*36.+.34*radius)+.34*ns(vec3(az*14.,radius*.57,.1)));
   iris=mix(vec3(.005,.002,.001),iris,smoothstep(2.77,3.04,radius)*(1.-smoothstep(5.14,6.06,radius)));
   pigment=mix(iris,vec3(.325,.302,.289),smoothstep(5.86,6.38,radius))*(1.-.60*smoothstep(.56,1.,data.w));
   rough=.184;gloss=.47;
 }
 if(m==12){pigment=vec3(.069,.035,.018);rough=.43;gloss=.35;}
 if(m==13){pigment=vec3(.089,.043,.021)*(.47+ns(local*vec3(395.,16.,395.)));rough=.51;gloss=.36;}
 if(m==15)gloss=.012;
 if(m==16){pigment=vec3(.27,.142,.05);gloss=.94;rough=.37;}
 if(m==17){pigment=vec3(.069,.036,.022);gloss=.09;}
 pigment*=data.y;
 vec3 tuft=texture(reliefMap,local*8.3).rgb-.5;
 if(cloth){
  float weave=ns(local*vec3(388.,256.,388.));
  pigment*=(.855+.26*weave)*(.88+.22*ns(local*34.));
  // Filter warp and weft independently as the fabric recedes.
  float warp=(local.x+local.z)*3060.+weave*.71;
  float weft=local.y*3980.+.6*cos(warp*.16);
  float threadX=cos(warp)*(1.-smoothstep(1.1,4.9,fwidth(warp)));
  float threadY=cos(weft)*(1.-smoothstep(1.1,4.9,fwidth(weft)));
  float nap=ns(local*vec3(117.,17.,117.));
  N=microNormal(N,tuft*.254+vec3(threadX,threadY,threadX)*.047,1.);
  pigment*=(.873+.25*nap)*(1.+.089*threadX+.079*threadY);
  if(m==6)ao*=.935+.065*pow(sat(dot(N,V)),2.);
 }
 if(skin){
  vec3 micro=texture(reliefMap,local*38.).rgb-.5;
  N=microNormal(N,tuft*.038+micro*.058,1.);
  if(m==5)pigment*=vec3(1.,1.-data.w*.134,1.-data.w*.117);
  if(facial){
   vec2 xy=local.xy*1000.;
   float x=abs(xy.x),y=xy.y;
   float capillary=field(local*334.);
   float pores=ns(local*690.);
   pigment*=.802+.235*capillary+.151*pores;
   if(m==5){
    float tint=exp(-sq((x-39.)/17.)-sq((y+24.)/12.))+.45*exp(-sq(x/12.)-sq((y+34.)/8.));
    float shadowLid=exp(-sq((x-31.)/18.)-sq((y-3.6)/6.));
    float freckles=smoothstep(.72,.89,ns(local*617.))*smoothstep(.36,.61,capillary)*exp(-sq((y+23.)/12.));
    pigment*=mix(vec3(1.),vec3(1.03,.876,.81),tint);
    pigment*=mix(vec3(1.),vec3(.58,.46,.47),shadowLid);
    pigment*=1.-.34*freckles;
    float eyebrow=exp(-sq((y-12.-3.7*sin((x-17.)*.084))/2.25))*smoothstep(10.,18.,x)*(1.-smoothstep(43.,54.,x));
    pigment*=1.-.38*eyebrow;
    ao*=.8+.2*smoothstep(-106.,-81.,y);
    ao*=1.-.32*smoothstep(43.,67.,x)-.38*smoothstep(1.,19.,y);
    ao*=1.-.205*exp(-sq((y+5.)/6.)-sq((x-27.)/17.));
    float lipCrease=exp(-sq((x-22.)/3.4)-sq((y+58.)/3.));
    ao*=1.-.26*lipCrease-.31*exp(-sq((y+69.)/3.41)-sq(x/16.));
    ao*=1.-.27*exp(-sq((y+43.)/3.4)-sq(x/12.));
   }else{
    pigment=mix(pigment,vec3(.443,.23,.159),smoothstep(.69,1.,data.w)*.61);
    pigment*=.914+.086*ns(local*vec3(1260.,111.,9.));
   }
  }
 }
 if(skin||hair||m==11)visibility=mix(.15,.91,visibility);
 if(facial)visibility=mix(.28,.72,visibility);
 vec3 faceLight=normalize(L+vec3(0.,.1,.015));
 float direct=power*(skin?.132:hair?.184:m==13||m==16?.084:.235);
 vec3 flameTint=vec3(1.,.672,.429);
 c=illuminate(N,V,faceLight,pigment,rough,wrap,gloss)*direct*flameTint*(.045+.955*visibility);
 c+=pigment*vec3(.79,.597,.486)*heat*.048*(.57+.43*sat(N.y+.32));
 c+=pigment*sky*.109*fill*(.4+.6*sat(N.y+.3));
 c+=sky*(coolA*illuminate(N,V,A,pigment,rough,.035,gloss)+coolB*illuminate(N,V,B,pigment,rough,.035,gloss))*.50;
 float grazing=pow(1.-sat(dot(N,V)),3.);
 c+=backlight*fill*grazing*(.006+.022*sat(dot(N,A)))*sky;
 c+=key*heat*grazing*.041*sat(dot(N,L)+.24)*visibility;
 if(skin)c+=vec3(1.,.385,.206)*pigment*direct*.113*(1.-visibility)*sat(dot(N,L)+.41);
 if(cloth)c+=grazing*.24*pow(sat(dot(N,L)+.35),2.)*flameTint*direct*sqrt(pigment);
 if(hair){
  vec3 dd=dot(hairAxis,hairAxis)>.1?hairAxis:vec3(0.,-1.,0.);
  vec3 strand=normalize(dd+vec3(0.,1.e-12,0.));
  if(strand.y<0.)strand=-strand;
  float strandWidth=fwidth(data.w);
  c*=.91+.16*cos(data.w*2.1)*(1.-smoothstep(.52,2.,strandWidth))+.096*cos(data.w*9.8)*(1.-smoothstep(.13,.65,strandWidth));
  vec3 smoothAxis=normalize(vec3(-N.x*N.y,1.00001-N.y*N.y,-N.z*N.y));
  float H=dot(normalize(mix(strand,smoothAxis,.24)),normalize(V+L));
  float fiber=ns(vec3(data.w*.78,local.y*9.,.1));
  c*=.59+.69*fiber;
  float coldSheen=dot(strand,normalize(V+A));
  c+=vec3(.031,.026,.024)*backlight*fill*exp(-45.*sq(coldSheen-.19))*(.38+.62*fiber);
  float s=(exp(-53.*sq(H-.116))*.039+exp(-137.*sq(H+.057))*.033)*(.18+1.35*fiber);
  c+=direct*flameTint*visibility*(.13+.87*sat(dot(N,L)))*s;
  c+=grazing*vec3(1.,.53,.22)*sat(dot(N,L)+.2)*.15*direct;
  c+=key*sat(dot(N,L)+.15)*.015*visibility*direct*fiber;
  c+=vec3(.084,.044,.022)*power*visibility*sat(N.y)*.057;
  // A grazing reflection on guard hairs stays aligned with the comb direction.
  float sheen=dot(strand,normalize(V+normalize(L+vec3(.12,.19,.26))));
  c+=direct*vec3(.094,.052,.027)*exp(-61.*sq(sheen-.19))*fiber*sat(dot(N,L)+.24);
  c*=.64+.45*ns(vec3(data.w*2.4,local.y*15.,0.));
 }
 if(m==6){
  c*=vec3(1.049,.991,.971);
  c+=pigment*heat*.035*vec3(1.,.77,.55)*sat(dot(N,normalize(L+vec3(0.,-.41,.48))))*ao;
 }
 if(m==7)c+=vec3(.013,.0095,.008)*heat*.28*pow(sat(dot(N,L)+.18),2.)*(.28+.72*visibility);
 if(m==8||m==5||m==6){
  vec3 bounceDir=normalize(flame+vec3(.12,.14,-.8)-pos);
  c+=pigment*flameTint*power*(m==8?.086:.027)*sat(dot(N,bounceDir)+.25);
 }
 if(m==5){
   c+=pigment*vec3(.045,.036,.028)*heat*.146;
   if(!facial){
    c*=.865+.255*ns(local*198.);
    c+=pigment*heat*.041*vec3(1.,.66,.43)*sat(dot(N,normalize(L+vec3(.0,-.5,.62))));
   }
 }
 if(m==5||m==6||m==8)c+=heat*vec3(.91,.60,.38)*pigment*.042*sat(dot(N,normalize(vec3(-.6,.3,-.9)))+.36);
 if(m==14)c=vec3(1.,.36,.044)*(.12+pow(ns(local*83.+time),3.)*4.);
 if(m==11){
   vec2 uv=vec2(abs(local.x)-.03005+.00065*sign(local.x),local.y+.0028)*1000.;
   c+=vec3(1.,.814,.53)*1.55*exp(-sq(length(uv-vec2(-sign(local.x)*2.,1.2))/.93));
 }
 if(skin)c+=subsurface(pos,N,V,pigment,true,false,0.)*(facial?.29:.76);
 if(facial){
  // Soft bounce from the ceiling near the flame, evaluated in world space.
  vec3 secondary=normalize(L+vec3(.12,-.39,.51));
  float fillKey=sat(dot(N,secondary)*.93+.07);
  c=c*.605+pigment*vec3(1.,.671,.47)*heat*.096*fillKey;
  if(m==5||m==9){
   float sheen=pow(sat(dot(N,normalize(V+secondary))),52.);
   float cheek=exp(-sq((abs(local.x)-.037)/.029)-sq((local.y+.024)/.016));
   c+=vec3(1.,.738,.536)*heat*(.007+.008*cheek)*sheen;
   c+=vec3(.35,.56,.75)*fill*pow(sat(dot(N,A)),3.)*.014;
  }
  if(m==11)c+=vec3(.92,.78,.61)*pow(sat(dot(N,normalize(secondary+V))),210.)*.52;
 }
 gl_FragColor=vec4(c*ao,skin?1.:0.);
}`;
const quadGL=`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const postGL=commonGL+`
varying vec2 v;
uniform sampler2D frame,zBuf;
uniform mat4 inverseVP,vp;
uniform vec3 eye;uniform float meanWeight;
uniform vec2 pixel;
vec3 unproject(vec2 uv){
 vec4 p=inverseVP*vec4(uv*2.-1.,texture2D(zBuf,uv).r*2.-1.,1.);
 return p.xyz/p.w;
}
vec3 project(vec3 p){
 vec4 q=vp*vec4(p,1.);return q.xyz/q.w*.5+.5;
}
// Estimate a local horizon in several azimuths at increasing radii.
// Reject depth discontinuities in the normal and restrict diffusion to
// pixels on the same material and the same side of the silhouette.
vec3 indirect(vec3 p,vec3 rd,float depth,vec4 surface,float jitter){
 if(depth>24.)return surface.rgb;
 vec3 left=p-unproject(v-vec2(pixel.x,0.)),right=unproject(v+vec2(pixel.x,0.))-p;
 vec3 down=p-unproject(v-vec2(0.,pixel.y)),up=unproject(v+vec2(0.,pixel.y))-p;
 vec3 dx=dot(left,left)<dot(right,right)?left:right;
 vec3 dy=dot(down,down)<dot(up,up)?down:up;
 vec3 N=normalize(cross(dx,dy)+1.e-12);
 if(dot(N,rd)>0.)N=-N;
 bool skin=surface.a>.95,calc=surface.a>.69&&!skin,stone=surface.a>.39&&!calc&&!skin;
 float radius=skin?.072:calc?.24:.52;
 float px=max(.00016,min(length(dx),length(dy)));
 float rPixels=clamp(radius/px,3.,.138/pixel.y);
 int rays=quality==0?3:quality==1?5:quality==2?7:10;
 int steps=quality==0?3:quality==1?4:5;
 float occ=0.;vec3 bounce=vec3(0.);
 for(int i=0;i<10;i++){
  if(i>=rays)break;
  float angle=(float(i)+jitter)*6.283185/float(rays);
  vec2 dir=pixel*vec2(cos(angle),sin(angle));
  float horizon=0.;
  for(int k=0;k<5;k++){
   if(k>=steps)break;
   float u=(float(k)+.25+.55*fract(jitter+float(i)*.618))/float(steps);
   vec2 uv=v+dir*(1.25+rPixels*u*u);
   if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))break;
   vec3 delta=unproject(uv)-p;float len=max(.00001,length(delta));
   float h=max(0.,dot(delta,N)/len-.103)*(1.-smoothstep(radius*.12,radius,len));
   float area=max(0.,h-horizon);
   if(area>.012)bounce+=min(texture2D(frame,uv).rgb,vec3(.33))*area;
   horizon=max(horizon,h);
  }
  occ+=horizon;
 }
 float access=exp(-occlusion*(skin?1.52:2.13)*occ/float(rays));
 vec3 col=surface.rgb;
 float amount=skin?skinScatter:mineralScatter;
 if((skin||calc||stone)&&amount>.001&&quality>0){
  vec3 sum=col,weights=vec3(1.);
  float scale=skin?.00325:calc?.024:.006;
  int taps=quality==1?4:8;
  for(int j=0;j<8;j++){
   if(j>=taps)break;
   float a=float(j)*2.39996+jitter*6.283;
   float r=(float(j)+.55)/float(taps);
   vec2 uv=v+pixel*vec2(cos(a),sin(a))*max(1.1,1.6*r*scale/px);
   vec4 q=texture2D(frame,uv);
   if(abs(q.a-surface.a)>.12)continue;
   vec3 D=unproject(uv)-p;
   vec3 weight=exp(-dot(D,D)/(scale*scale)*(skin?vec3(.57,1.7,3.2):vec3(1.,1.32,1.6)));
   sum+=min(q.rgb,col*2.5+.08)*weight;weights+=weight;
  }
  col=mix(col,sum/weights,min(.9,amount*(skin?.462:calc?.28:.16)));
 }
 col=col*access+bounce*.089*occlusion/float(rays);
 float gloss=skin?0.:calc?.159:stone?max(0.,(surface.a-.411)*1.68):surface.a;
 if(gloss>.09&&quality>0){
  vec3 ray=reflect(rd,N);
  for(int i=0;i<32;i++){
   vec3 point=p+ray*(.045+(float(i)+jitter)*(.022+float(i)*.006));
   vec3 q=project(point);
   if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.))))break;
   float dz=length(point-eye)-length(unproject(q.xy)-eye);
   if(dz>0.&&dz<.145){
    col+=min(texture2D(frame,q.xy).rgb,vec3(2.))*gloss*glints*(.08+.76*pow(1.-sat(abs(dot(N,rd))),3.));
    break;
   }
  }
 }
 return col;
}

vec3 atmosphere(vec3 rd,float depth,float jitter,vec3 color){
 float stop=min(depth,42.);int steps=quality==0?14:quality==1?32:quality==2?64:96;
 float dt=stop/float(steps),trans=1.;
 vec3 sum=vec3(0.);
 for(int i=0;i<96;i++){
  if(i>=steps)break;
  float d=(float(i)+jitter)*dt;
  vec3 p=eye+rd*d;
  float y=p.y+.14*sin(p.z*.167)+.26*sin(p.z*.059);
  float cloud=ns(p*1.72+vec3(time*.11,0.,time*.06));
  float vapor=smoothstep(.24,.81,cloud*.7+.3*ns(p*5.1-time*.065));
  float fog=(.023+.136*exp(-max(0.,y)*5.)*vapor)*haze;
  vec3 glow=vec3(.0018,.002,.003);
  for(int j=0;j<4;j++){
   vec3 u=p-moon[j];
   u.x+=u.y*.28;u.y*=.73;
   float a=dot(u,u);
   float shaft=exp(-1.9*dot(u.xz,u.xz))*(.34+.66*cloud);
   float intensity=(1.7*exp(-.44*a)+shaft*1.6*exp(-.12*a));
   glow+=blue*fill*intensity*(.52+.89*vapor)*(j==3?.54:1.);
  }
  // Keep volumetric shafts behind the subject when reversing the camera.
  vec3 e=frontCold-p,g=rearCold-p;
  e.y*=.63;g.y*=.63;
  float portal=exp(-.27*dot(e,e))+exp(-.23*dot(g,g));
  vec3 fwd=normalize(vec3((frontCold-rearCold).x,0.,(frontCold-rearCold).z));
  float u=dot(p-center,fwd),x=dot(p-center,vec3(-fwd.z,0.,fwd.x));
  float pocket=exp(-.52*sq(u-2.69)-.51*sq(x+.44)-.55*sq(y-1.14))*smoothstep(.52,1.9,u);
  float gallery=exp(-.19*sq(u+3.9)-.32*sq(x-.14)-.45*sq(y-1.66))*smoothstep(1.,2.6,-u);
  glow+=vec3(.153,.339,.554)*fill*backlight*(pocket*1.51+gallery*.82+.49*portal)*(.42+vapor);
  glow*=mix(.072,1.,smoothstep(2.65,5.45,d));
  vec3 torch=p-flame;
  float power=1./(.16+dot(torch,torch));
  if(quality>0&&power>.17){
   vec2 sm=textureCube(shadows,torch).rg;
   power*=.15+.85*step(length(torch),10.*dot(sm,vec2(1.,1./255.)));
  }
  float cosPhase=dot(-rd,normalize(torch));
  float anisotropy=.36;
  float phase=(1.-sq(anisotropy))/pow(1.+sq(anisotropy)-2.*anisotropy*cosPhase,1.5);
  glow+=warm*power*.016*heat*flicker*phase;
  float alpha=1.-exp(-dt*fog);sum+=trans*alpha*glow;trans*=1.-alpha;
 }
 return color*trans+sum;
}
vec3 fire(vec3 rd,float depth,float jitter){
 vec3 base=flame-vec3(0.,.068,0.),delta=base-eye;
 float z=dot(delta,rd);
 vec3 mid=eye+rd*z-base;
 if(showFire<.5||z<0.||length(mid)>.83||z>depth+.46)return vec3(0.);
 vec3 c=vec3(0.);
 float glow=length(mid-vec3(0.,.114,0.)+rd*rd.y*.114);
 if(depth>z-.09)c+=warm*(.181*exp(-glow*8.)+.54*exp(-glow*30.))*flicker;
 if(length(mid)<.57){
  int steps=quality==0?36:quality==1?64:96;float dt=.62/float(steps);
  for(int i=0;i<96;i++){
   if(i>=steps)break;
   float t=(float(i)+jitter)*dt-.31+.119*rd.y;
   if(t+z>depth)break;
   vec3 q=mid+rd*t;
   float y=q.y;if(y<-.035||y>.54)continue;
   float f=sat(y/.332);
   vec3 w=q*vec3(14.,7.,14.)-vec3(0.,time*5.8,0.);
   q.x+=.065*sin(13.*y-4.*time)*f+.102*f*(ns(w)-.5);
   q.z+=.07*f*(ns(w+3.)-.5);
   q.xz+=(vec2(field(w*2.35),field(w.zxy*2.7+4.))-.5)*(.037+.139*f);
   float n=.68*field(w*2.56)+.32*ns(w*6.8),r=length(q.xz);
   r+=.022*(ns(w*8.9)-.5)*(.32+f);
   float body=.037*(1.-f)+.018*sin(f*3.)+.006+(n-.50)*.124;
   float mask=smoothstep(-.003,.004,body-r)*smoothstep(-.006,.015,y)*(1.-smoothstep(.19,.361+(n-.5)*.35,y));
   vec3 col=mix(vec3(1.,.136,.007),vec3(1.,.87,.52),sat((body-r)*32.)*(1.-f));
   col=mix(vec3(.51,.156,.024),col,smoothstep(-.019,.027,y));
   c+=mask*col*dt*109.;
   float smoke=smoothstep(.2,.5,y)*(1.-smoothstep(.43,.54,y))*exp(-r*r*144.)*n;
   c+=vec3(.34,.29,.25)*dt*smoke;
  }
 }
 for(int i=0;i<16;i++){
  float f=float(i),u=fract(time*.67+f*.735);
  vec3 spark=vec3(.17*u*sin(f*31.+time*3.),.13+.62*u,.11*u*cos(f*2.+time));
  float r=length(mid-rd*dot(mid-spark,rd)-spark);
  if(z+dot(spark,rd)<depth)c+=vec3(1.,.35,.04)*exp(-r*370.)*sin(3.14*u)*.67;
 }
 return c;
}
void main(){
 vec3 p=unproject(v),dir=normalize(p-eye);float d=length(p-eye),j=rand(gl_FragCoord.xy+seed);
 vec4 surface=texture2D(frame,v);
 vec3 c=indirect(p,dir,d,surface,j);
 c=atmosphere(dir,d,j,c);
 c+=fire(dir,d,j);
 c*=exposure*(1.-.64*dot(v-.5,v-.5));
 gl_FragColor=vec4(max(c,vec3(0.)),meanWeight);
}`;
const finishGL=`
uniform sampler2D result;
varying vec2 v;
void main(){
 vec3 c=texture2D(result,v).rgb;
 vec3 shoulder=(c*(2.31*c+.063))/(c*(2.22*c+.66)+.166);
 float peak=max(c.r,max(c.g,c.b));
 c=mix(shoulder,vec3(max(shoulder.r,max(shoulder.g,shoulder.b))),.23*smoothstep(1.,5.,peak));
 c=pow(clamp(c,0.,1.),vec3(.465));
 c+=.004*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
 gl_FragColor=vec4(c,1.);
}`;
