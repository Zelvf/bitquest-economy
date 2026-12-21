'use strict';
const $=s=>document.getElementById(s),view=$('view'),hud=$('hud'),ctx=hud.getContext('2d'),gl=view.getContext('webgl2',{alpha:false,antialias:true});
if(!gl){$('fail').textContent='WebGL 2 is unavailable. Open this file in a WebGL 2 capable browser.';throw Error('WebGL 2')}
const {sin,cos,floor,ceil,min,max,abs,sqrt,hypot,PI,atan2}=Math, clamp=(x,a,b)=>min(b,max(a,x));
const room=new URLSearchParams(location.search).get('world')==='Ridge'?'Ridge':'Vale'
const map=createMap(room==='Ridge'?1:0)
const {R,H,S,world,solid,idx,put,palette,columnTop,ground,protectedAt,pond}=map
let seed=28767;function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const colors={},rgb=c=>typeof c==='string'?(colors[c]??=[0,2,4].map(i=>parseInt(c.slice(i,i+2),16)/255)):c;
const tone=(c,f)=>rgb(c).map(n=>n*f);
function shader(k,s){let a=gl.createShader(k);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));return a}
const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,`#version 300 es
layout(location=0) in vec3 pos;layout(location=1) in vec3 col;layout(location=2) in vec3 norm;layout(location=3) in float mat;
uniform vec3 eye; uniform vec4 rot;uniform float aspect;uniform int mode;
out vec3 c,P,N;out float m;
void main(){
 c=col;P=pos;N=norm;m=mat;
 if(mode==1){gl_Position=vec4(pos.xy,1.,1.);return;}
 vec3 d=pos-eye;
 float f=d.x*rot.x-d.z*rot.y;
 vec3 v=vec3(d.x*rot.y+d.z*rot.x,d.y*rot.w-f*rot.z,f*rot.w+d.y*rot.z);
 if(mode==2)v=pos;
 gl_Position=vec4(v.x*1.55/aspect,v.y*1.55,v.z*1.0006-.08,v.z);
}`));
gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,`#version 300 es
precision highp float;precision highp int;
in vec3 c,P,N;in float m;out vec4 pix;
uniform int mode;uniform vec3 eye;uniform float aspect,tm;uniform vec4 rot;
float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
void main(){
 vec3 haze=vec3(.95,.87,.74);
 if(mode==1){
 vec3 ray=normalize(vec3(P.x*aspect,P.y,1.55));float h=ray.y*rot.w+ray.z*rot.z;
 float f=ray.z*rot.w-ray.y*rot.z;
 vec3 dir=vec3(ray.x*rot.y+f*rot.x,h,ray.x*rot.x-f*rot.y);
 vec3 sun=normalize(vec3(.42,.29,-1.));float s=max(0.,dot(dir,sun));
 vec3 sky=mix(haze,vec3(.19,.49,.86),smoothstep(-.09,.43,h));
 sky+=vec3(.46,.32,.13)*(pow(s,26.)*.68+pow(s,190.)*.75);
 vec2 tile=floor((dir.xy-sun.xy)*98.+.5);
 if(max(abs(tile.x),abs(tile.y))<=5.)sky=vec3(1.,.99,.84);
 if(max(abs(tile.x),abs(tile.y))==6.)sky=mix(sky,vec3(1.,.87,.52),.3);
 pix=vec4(sky,1.);return;}
 vec3 base=c;
 if(m>0.5){
 vec3 q=floor((P-N*.002)*16.);
 float n=hash(q);float a=hash(floor(q*.5));
 base*=.845+.19*a+.15*n;
 vec2 uv=fract(abs(N.x)>.5?P.zy:abs(N.z)>.5?P.xy:P.xz);
 vec2 cell=floor(uv*16.);
 if(m==1. && N.y>.5){base*=.88+.23*hash(floor(q/3.));if(n>.96)base+=vec3(.13,.08,.015);}
 if(m==3.||m==4.||m==7.){
   float vein=hash(floor((q+vec3(floor(q.y*.33),0.,0.))/vec3(5.,3.,5.)));
   base*=.78+.4*vein;
   if(mod(cell.y,5.)==0.&&vein<.4)base*=.8;
 }
 if(m==6.||m==11.||m==12.||m==13.){
   float leaf=hash(floor((q+floor(q.zxy/4.))/3.));
   base*=.66+.48*leaf;
   if(n>.8)base+=vec3(.09,.075,.01);
 }
 if(m==20.){
  float u=cell.x,v=cell.y;
  base=vec3(.95,.43,.045)*(.85+.2*n);
  if(min(min(u,v),min(15.-u,15.-v))<1.)base*=.58;
  if(max(abs(u-7.5),abs(v-7.5))==6.5)base=vec3(1.,.78,.27);
  bool bars=(u==6.||u==8.)&&(v==2.||v==3.||v==12.||v==13.);
  bool body=((u==5.||u==6.)&&v>=4.&&v<=11.)||((v==4.||v==8.||v==11.)&&u>=4.&&u<=9.)||((u==10.||u==11.)&&v>4.&&v<11.&&v!=8.);
  if(body||bars)base=vec3(1.,.98,.87);
 }
 if(m==18.){
  if(N.y>.5){if(mod(cell.x,5.)==0.||mod(cell.y,5.)==0.)base=vec3(1.,.81,.44);}
  else if(cell.x<2.||cell.x>13.||cell.y<2.||cell.y>12.)base*=.44;
  else if(cell.y==10.||cell.y==5.)base*=.68;
  else if(cell.x>5.&&cell.x<10.&&mod(cell.y,5.)==3.)base=vec3(.35,.94,.77);
 }
 if(m==19.){if(mod(cell.y,5.)==0.||mod(cell.x+4.*floor(cell.y/5.),8.)==0.)base*=.45;else if(n>.92)base=vec3(.98,.69,.35);}
 if(m==10.){float row=floor(cell.y/4.);
   if(mod(cell.y,4.)==0.||mod(cell.x+row*7.,15.)==0.)base*=.61;
   else base*=.98+.14*hash(vec3(row,cell.y,0.));}
 if(m==5.&&abs(N.y)>.5)base=vec3(.76,.51,.27)*(.79+.18*mod(floor(max(abs(cell.x-7.5),abs(cell.y-7.5))),2.));
 if(n>.92)base*=.87;
 if(m==1. && abs(N.y)<.5 && fract(P.y)<.74-.13*step(.5,hash(floor(q*vec3(.5,0.,.5)))))base=vec3(.51,.32,.21)*(.74+.27*a);
 if(m==5. && abs(N.y)<.5)base*=.78+.31*hash(q*vec3(1.,0.,1.));
 if(m==7. && a>.76)base=mix(vec3(.98,.48,.065),vec3(1.,.96,.56),n);
 if(m==14. && (a>.69||n>.95))base=mix(vec3(.65,.23,.1),vec3(1.,.79,.49),n);
 if(m==15. && (a>.68||n>.92))base=mix(vec3(.1,.82,.96),vec3(.86,1.,1.),n);
 if(m==16. && mod(cell.x,4.)<2.)base*=.53;
 if(P.y<4.7&&m!=9.&&mode==0)base*=clamp(.52+P.y*.09,.55,1.);
 if(m==9.){float w=sin(P.z*4.+tm+floor(P.x*3.));base+=.045*w+step(.94,n)*max(w,0.)*.25;}
 }
 float dist=length(P-eye);
 if(eye.y<5.9&&mode==0){float darkness=smoothstep(0.,3.,5.9-eye.y);base=mix(base,base*vec3(.4,.56,.78)+vec3(.12,.07,.025)*max(0.,1.-dist*.17),darkness);haze=mix(haze,vec3(.06,.12,.19),darkness);}
 float fog=mode==2?0.:smoothstep(eye.y<5.?3.:10.,eye.y<5.?14.:73.,dist)*.83;
 if(m<-.5)fog*=.33;
 pix=vec4(mix(base,haze,fog),1.);
}`));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);
const loc=n=>gl.getUniformLocation(prog,n),u=['eye','rot','aspect','mode','tm'].map(loc);
function buf(){
 const b=gl.createBuffer()
 b.vao=gl.createVertexArray()
 gl.bindVertexArray(b.vao)
 gl.bindBuffer(gl.ARRAY_BUFFER,b)
 for(let i=0;i<4;i++){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,i===3?1:3,gl.FLOAT,false,40,i*12)}
 return b
}
function draw(b,mode){
 gl.uniform1i(u[3],mode);gl.bindVertexArray(b.vao);gl.drawArrays(gl.TRIANGLES,0,b.count)
}
let verts=new Float32Array(65536),used=0
function reserveVertices(){
 const larger=new Float32Array(verts.length*2);larger.set(verts);verts=larger
}
function upload(b){
 gl.bindBuffer(gl.ARRAY_BUFFER,b)
 gl.bufferData(gl.ARRAY_BUFFER,verts, b===live||b===hand?gl.STREAM_DRAW:gl.STATIC_DRAW,0,used||1)
 b.count=used/10;used=0
}
const sky=buf(),land=buf(),props=buf(),live=buf(),hand=buf();
for(let [x,y] of [[-1,-1],[3,-1],[-1,3]]){verts[used]=x;verts[used+1]=y;used+=10}upload(sky);
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],light=[.81,.68,1,.53,.9,.72],quads=[[1,3,7,5],[0,4,6,2],[2,6,7,3],[0,1,5,4],[4,5,7,6],[0,2,3,1]],seq=[0,1,2,0,2,3];
function face(x,y,z,w,h,d,color,i,t=0,f=1){
 const a=rgb(color),s=light[i]*f,r=a[0]*s,g=a[1]*s,b=a[2]*s,n=normals[i],q=quads[i];
 if(used+60>verts.length)reserveVertices()
 for(let j of seq){
  const k=q[j]
  verts[used++]=x+(k&1?w:0);verts[used++]=y+(k&2?h:0);verts[used++]=z+(k&4?d:0)
  verts[used++]=r;verts[used++]=g;verts[used++]=b
  verts[used++]=n[0];verts[used++]=n[1];verts[used++]=n[2];verts[used++]=t
 }
}
function box(x,y,z,w,h,d,c,t=0){for(let i=0;i<6;i++)face(x,y,z,w,h,d,c,i,t)}
const chunks=new Map(),plants=new Map()
const chunkKey=(x,z)=>floor(x/16)*16+','+floor(z/16)*16
function terrain(changes){
 let keys=new Set();
 if(!changes){for(let x=-48;x<48;x+=16)for(let z=-48;z<48;z+=16)keys.add(x+','+z)}
 else for(const [X,Z] of changes)for(let x=X-6;x<=X+1;x++)for(let z=Z-1;z<=Z+6;z++)keys.add(chunkKey(x,z))
 for(let k of keys){
 const [x0,z0]=k.split(',').map(Number);
 if(!chunks.has(k))chunks.set(k,Object.assign(buf(),{cx:x0+8,cz:z0+8}));
 for(let y=0;y<H;y++)for(let z=max(z0,-R);z<min(R,z0+16);z++)for(let x=max(-R,x0);x<min(R,x0+16);x++){
 let t=solid(x,y,z);if(!t)continue;
 let shade=.95+.08*sin(675*x+23*z+93*y);
 if(t===1)shade*=.96+.055*sin(x*.9+z*.64);
 for(let i=0;i<6;i++){const [a,b,c]=normals[i];if(solid(x+a,y+b,z+c))continue;
 let oc=0;if(i===2){if(solid(x+1,y+1,z)||solid(x,y+1,z-1))oc=.15;for(let j=1;j<=10;j++)if(solid(x+ceil(j*.54),y+j,z-floor(j*.53))){oc+=.19;break} if(x>=-10&&x< -3&&z>=1&&z<=5)oc+=.22}
 face(x,y,z,1,1,1,palette[t],i,t,shade-oc)}
 }
 for(let x=x0;x<x0+16;x++)for(let z=z0;z<z0+16;z++)if(pond(x,z)<1)face(x,4.65,z,1,0,1,pond(x,z)>.8?'51dcd2':'29b7c3',2,9);
 for(const {x,z,h,flower,i} of plants.get(k)||[]){
  const y=columnTop(floor(x),floor(z))
  if(solid(floor(x),y-1,floor(z))!==1||protectedAt(x,z))continue
  box(x,y,z,.046,h,.052,'639637')
  if(flower)box(x-.07,y+h,z-.07,.18,.14,.18,['ffb11d','fff0c8','ff7761','b388f6'][i%4])
  else box(x+.086,y,z,.06,h*.68,.05,'b6d946')
 }
 upload(chunks.get(k))}
 land.count=Array.from(chunks.values()).reduce((n,b)=>n+b.count,0)
}
const merchant={x:-5.5,z:2.5};
function tent(){
 const timber='704032';
 box(-8,5,1,5,.16,3,'bc7544',5);
 for(let x of [-7.85,-3.44])for(let z of [1.15,3.6]){box(x,5,z,.27,3,.28,timber,5);box(x-.065,5,z-.065,.4,.5,.4,'715862');box(x-.04,7.2,z-.04,.36,.2,.36,'ffc962')}
 box(-7.9,5.15,3.24,4.8,.92,.74,'c68149',10);box(-8,6,3.18,5,.17,.89,timber);
 for(let i=0;i<9;i++){let col=i%2?'ffdf9a':'e6523c';for(let j=0;j<6;j++)box(-8.5+i*.667,8.35-abs(2-j)*.24,.37+j*.69,.669,.25,.71,col);
 box(-8.5+i*.667,7.36+(i%2)*.07,4.31,.669,.41,.2,col)}
 for(let x of [-7.5,-4.3]){box(x,7,4.12,.07,.57,.07,timber);box(x-.14,6.8,4,.34,.36,.33,'ffb12e');box(x-.1,6.89,3.98,.26,.19,.38,'fff5a5')}
 for(let i=0;i<7;i++)box(-7.4+i*.19,6.17,3.54,.17,.15+rand()*.12,.21,i%2?'ef4c35':'ffd133');
 box(-6,5.2,2.33,.94,1.29,.65,'228d92');box(-5.93,6.46,2.32,.81,.72,.7,'efab71');
 box(-6.02,7,2.2,1,.26,.95,'453857');box(-5.89,7.24,2.29,.75,.17,.72,'ffb631');
 for(let x of [-5.8,-5.39])box(x,6.77,3.02,.11,.14,.03,'352539');
 box(-5.9,6.42,3,.72,.16,.08,'ffdeba');
 for(let [x,y,z] of [[-9,5,4],[-9,6,4],[-8,5,4],[-3,5,3]]){
 box(x,y,z,.97,.98,.98,'cb8146',10);for(let k of [.1,.74])box(x-.01,y+k,z-.01,1,.13,1,timber)}
}
function scenery(){
 seed=935;
 for(let i=0;i<31;i++){let a=i*PI*2/31,x=sin(a)*54,z=cos(a)*54,h=13+rand()*15;
 for(let j=0;j<h;j+=2){let w=ceil((h-j)*.51);box(x-w,j,z-w,w*2,2.1,w*2,j>h-5?'fff3dc':j>h-10?'8396af':'517694',-1)}}
 for(let i=0;i<21;i++){let x=rand()*118-59,z=rand()*118-59,y=17+rand()*16;for(let k=0;k<4;k++)box(x+rand()*9,y+rand()*1.4,z+rand()*4,3+rand()*7,1+rand(),3,'fff9e7',-1)}
 tent();
 for(let [x,z] of [[4.5,-6], [8.5,-6], [-13.5,-11],[-8.5,-11]]){
 const y=columnTop(floor(x),floor(z));box(x-.075,y,z,.15,2.2,.15,'88582b');box(x-.2,y+1.9,z-.15,.4,.45,.42,'ffd75b');box(x-.22,y+2.35,z-.18,.44,.12,.46,'453735')
 }
 if(!plants.size)for(let i=0;i<1700;i++){
  const x=rand()*46-23,z=rand()*44-18,k=chunkKey(x,z)
  if(!plants.has(k))plants.set(k,[])
  plants.get(k).push({x,z,h:rand()*.28+.09,flower:rand()<.29,i})
 }
 for(let [x,z] of [[-14,-12],[-3,-16],[17,-14]]){
 let y=ground(x,z);box(x-1.5,y,z-1.5,3,6,3,'e6c893',3);
 for(let i=0;i<5;i++)box(x-2+i*.4,y+6+i*.66,z-2+i*.4,4-i*.8,.69,4-i*.8,'346075',5);
 for(let j of [-1.3,1.05])box(x+j,y,z+1.4,.25,6,.25,'654439');
 box(x-.55,y+3.8,z+1.5,1.1,1.5,.03,'44375b');box(x-.3,y+4,z+1.54,.6,.88,.05,'ffbe49');
 box(x,y+9,z,.14,2.7,.14,'765341');box(x,y+10.6,z,1.68,.93,.12,'e44e40');box(x+.35,y+10.83,z+.12,.42,.42,.05,'ffcd64')}
 upload(props)
}
function drawFoe(a){
 let {x,y,z}=a,bob=sin(clock*3+a.i)*.045,red=a.hit+.16>clock?'ff6640':a.kind==='Sentinel'?'318ea9':a.kind==='Bramble'?'658538':'673c77';
 if(a.kind==='Sentinel'){
 box(x-.48,y+.16,z-.4,.96,.88,.8,red,3);box(x-.56,y+.3,z-.44,1.12,.18,.88,'31526c');
 for(let i of [-1,1]){box(x+i*.32-.08,y+.96,z-.1,.16,.43,.2,'64f5ff');box(x-.25,y+.67,z+.41*i-.04,.5,.12,.08,'99ffff')}
 return}
 if(a.kind==='Bramble'){for(let i=-1;i<=1;i++)box(x-.11+i*.25,y+.75,z-.28,.21,.45-.09*abs(i),.55,'b9d457')}
 box(x-.48,y+.015,z-.35,.96,.02,.7,'588348');
 y+=bob+.07;
 for(let s of [-1,1])for(let t of [-1,1])box(x+s*.35-.115,y+.04+t*s*bob,z+t*.29-.12,.24,.27,.24,'372748');
 box(x-.52,y+.21,z-.45,1.04,.54,.9,red,3);box(x-.53,y+.29,z-.458,1.06,.075,.916,'44254c');box(x-.10,y+.81,z-.12,.2,.22,.24,'ed6789');box(x-.38,y+.75,z-.33,.76,.15,.66,'9957a3');
 for(let s of [-1,1]){
 box(x+s*.29-.084,y+.75,z-.08,.17,.36,.19,'ffd97f');box(x+s*.32-.05,y+1.09,z-.04,.1,.12,.12,'ff9645');
 let dir=p.z>z?1:-1;box(x+s*.214-.09,y+.45,z+dir*.455-.034,.18,.14,.068,'ffcd39');
 if(abs(p.x-x)>abs(p.z-z))box(x+(p.x>x?.5:-.55),y+.45,z+s*.2-.09,.06,.14,.18,'ffcd39')
 }
}
function dynamic(t){
 for(const track of foeTracks.values()){
  const a=interpolated(track,t)
  if(!a.dead&&visible(a.x,a.y+.8,a.z,1,1,1))drawFoe(a)
 }
 for(const track of peerTracks.values()){
 const peer=track.to.id===p.id?{...p,...cameraBody,gear:p.gear}:interpolated(track,t)
 if(!visible(peer.x,peer.y+1,peer.z,1,1,1))continue
 if(peer.id===p.id?!camera:hypot(peer.x-p.x,peer.z-p.z)<.65)continue
 const {x,z,gear}=peer,y=peer.y-(peer.sneak?.28:0)
 for(let i of [-1,1]){box(x-.11+i*.14,y,z-.115,.22,.69,.23,'27394d');box(x-.09+i*.38,y+.69,z-.14,.18,.64,.28,'e3a168')}
 box(x-.29,y+.64,z-.17,.58,.65,.34,gear.vest?'c87738':peer.id%2?'238982':'974eab')
 box(x-.24,y+1.29,z-.24,.48,.46,.48,'e7aa78')
 box(x-.27,y+1.58,z-.27,.54,.21,.54,gear.helm?'dd8832':'4d382e')
 for(let i of [-1,1])box(x+.24*sin(peer.yaw)+i*.1*cos(peer.yaw)-.04,y+1.45,z-.24*cos(peer.yaw)+i*.1*sin(peer.yaw)-.04,.08,.085,.08,'222333')
 }
 for(const c of Object.values(crops)){
 if(!visible(c.x+.5,c.y+1.5,c.z+.5,1,1,1))continue
 const h=clamp(1-(c.ripe-clock)/30,.1,1)
 for(let i=0;i<3;i++)for(let j=0;j<3;j++){
 let x=c.x+.18+i*.31,z=c.z+.18+j*.31,y=c.y+1
 box(x,y,z,.055,h*.78,.06,h===1?'dfae32':'95cc36')
 box(x-.07,y+h*.36,z,.21,.08,.065,'83ab2c')
 if(h>.55)box(x-.035,y+h*.63,z-.035,.13,h*.3,.13,h===1?'ffe36b':'a8d445')
 }}
 for(let [k,owner] of Object.entries(claims)){let [cx,cz]=k.split(',').map(Number),x=cx*8,z=cz*8;
 for(let [a,b] of [[x,z],[x+7,z],[x,z+7],[x+7,z+7]]){
 let y=columnTop(a,b);box(a+.45,y,b+.45,.1,1.5,.1,'724536');box(a+.46,y+1,b+.46,.5,.45,.09,owner===p.id?'31d4b1':'ff8c63')}}
 for(const d of drops)box(d.x-.15,d.y+.18+.07*sin(clock*3),d.z-.15,.3,.3,.3,palette[d.type],d.type)
 for(let f of particles)box(f.x,f.y,f.z,.095,.095,.095,f.c);
 if(target&&target.block&&active){let {x,y,z}=target;for(let i of [0,1])for(let j of [0,1]){let s=.016;box(x-s,y+i-s,z+j-s,1.03,2*s,2*s,'fff3a5');box(x+i-s,y-s,z+j-s,2*s,1.03,2*s,'fff3a5');box(x+i-s,y+j-s,z-s,2*s,2*s,1.03,'fff3a5')}}
 upload(live);draw(live,0)
}
function tool(){
 const item=p.bar[slot]
 if(item>=slots.length||item===9||item>=2&&!inv[slots[item]])return
 let w=sin(clamp((clock-swing)*6,0,1)*PI),x=min(.715,.405*W/L)-.13*w,y=-.68+sin(clock*2)*.008-.085*w+(active&&(keys.KeyW||keys.KeyS)?.015*sin(clock*12):0);
 if(item<=1){
 for(let j=0;j<11;j++)box(x-.13+j*.022,y+j*.038,.91+j*.012,.079,.064,.081,j%3?'97522c':'edaa52');
 box(x-.1,y+.085,.908,.115,.13,.12,'633d31');
 if(item===0){
 for(let i=-4;i<=4;i++){let h=abs(i);box(x+.107+i*.057,y+.437-h*h*.006,1.024,.061,.1-h*.008,.095,h>2?'ef9a2c':'344257');box(x+.107+i*.057,y+.525-h*h*.006-h*.008,1.02,.061,.03,.103,upgrade?'48ffeb':'ffcf55')}
 box(x+.09,y+.415,1.008,.101,.134,.126,'ad602c');box(x+.11,y+.458,.999,.057,.06,.02,'ffef8c')
 }else{
 box(x-.06,y+.414,1,.4,.05,.13,'ffb342');
 for(let i=0;i<12;i++){let w=i>9?.042:.085;box(x+.09+i*.016,y+.46+i*.04,1.02,w,.045,.055,'d8f2f5');box(x+.09+w+i*.016,y+.46+i*.04,1.02,.035,.045,.055,'6897b7')}
 }}else box(x-.23,y+.033,1,.32,.32,.32,palette[slots[item]],slots[item]);
 upload(hand);gl.clear(gl.DEPTH_BUFFER_BIT);draw(hand,2)
}
const particles=[];
function burst(x,y,z,c){for(let i=0;i<13;i++)particles.push({x,y,z,c,life:.45,vx:rand()*4-2,vy:rand()*3,vz:rand()*4-2})}
// Conservative box tests against the four side planes used by the vertex shader.
let planes=[]
function frustum(x,y,z,yaw,pitch){
 const sy=sin(yaw),cy=cos(yaw),sp=sin(pitch),cp=cos(pitch)
 planes=[]
 function plane(side,up){
  const f=cp-up*sp,a=sy*f+cy*side,b=sp+cp*up,c=-cy*f+sy*side
  planes.push([a,b,c,-(a*x+b*y+c*z)])
 }
 plane(1.55*L/W,0);plane(-1.55*L/W,0);plane(0,1.55);plane(0,-1.55)
}
function visible(x,y,z,w,h,d){
 for(const [a,b,c,k] of planes)if(a*x+b*y+c*z+k+abs(a)*w+abs(b)*h+abs(c)*d<-.01)return false
 return true
}
let W,L,D,scale,quality='Auto',autoScale=1,lastSample=0,sampleFrames=0,fps=0,smoothSeconds=0
const qualities={Auto:0,Low:.68,Medium:1,High:1.4}
try{const q=localStorage.getItem('bitquest-quality');if(Object.hasOwn(qualities,q))quality=q}catch{}
function graphicsMenu(parent){
 const title=document.createElement('p')
 title.textContent='Graphics quality · Auto adjusts resolution to keep play smooth.'
 parent.append(title)
 const bar=document.createElement('div');bar.className='nav';parent.append(bar)
 for(const q of Object.keys(qualities)){
  const el=document.createElement('button')
  el.textContent=q;el.className=q===quality?'selected':'tab'
  el.setAttribute('aria-pressed',String(q===quality))
  el.onclick=()=>{quality=q;autoScale=1;smoothSeconds=0;try{localStorage.setItem('bitquest-quality',q)}catch{}resize();show('pause')}
  bar.append(el)
 }
}
function sampleRate(t){
 if(!lastSample){lastSample=t;return}
 sampleFrames++
 if(t-lastSample<1000)return
 const elapsed=t-lastSample
 fps=Math.round(1000*sampleFrames/elapsed);lastSample=t;sampleFrames=0
 if(quality!=='Auto'||document.hidden||elapsed>1600)return
 smoothSeconds=fps>=56?smoothSeconds+1:0
 const next=clamp(autoScale+(fps<45?-.15:smoothSeconds>=5?.1:0),.65,1.2)
 if(next!==autoScale){autoScale=next;smoothSeconds=0;resize()}
}
function resize(){W=innerWidth;L=innerHeight;D=min(devicePixelRatio,2);scale=clamp(min(W/1120,L/670),.62,1.35);
 hud.width=W*D;hud.height=L*D;const ratio=min(D,qualities[quality]||min(autoScale,sqrt(2600000/(W*L))));view.width=W*ratio;view.height=L*ratio;gl.viewport(0,0,view.width,view.height);ctx.setTransform(D*scale,0,0,D*scale,0,0)}
window.onresize=resize;resize();
const cream='#fff6de',gold='#ffd368',ink='#122139',muted='#c0d4dc',plank='#142338e8';
function rect(x,y,w,h,col,r=0,stroke=''){ctx.beginPath();ctx.roundRect(x,y,w,h,min(r,1));ctx.fillStyle=col;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.4;ctx.stroke()}}
function label(s,x,y,size=14,c=cream,align='left',wt=700){ctx.font=wt+' '+size+'px monospace';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=c;ctx.fillText(s,x,y)}
function poly(c,...a){ctx.fillStyle=c;ctx.beginPath();for(let i=0;i<a.length;i+=2)ctx.lineTo(a[i],a[i+1]);ctx.closePath();ctx.fill()}
function coin(x,y,k=1){ctx.save();ctx.translate(x,y);ctx.scale(k,k);rect(-7,-10,14,21,'#db8126');rect(-10,-7,20,14,'#db8126');rect(-8,-7,16,12,gold);rect(-6,-9,12,16,gold);poly('#bd6c28',0,-6,4,-1,0,5,-4,-1);rect(-6,-7,5,2,'#fff4ac');ctx.restore()}
function icon(x,y,i){
 ctx.save();ctx.translate(x,y);
 if(i<2){
 ctx.rotate(.72);rect(-2,-9,5,27,'#d17d3c');rect(-3,12,7,3,'#f4be63');
 if(i===0){rect(-12,-11,24,5,upgrade?'#5eeed9':'#ffc24b');rect(-8,-13,16,2,'#fff2a2');for(let k of [-1,1]){rect(k*11-2,-8,5,5,'#f9a330');rect(k*13-2,-5,4,5,'#ffdb79')}rect(-3,-12,6,7,'#a4582f')}
 else{rect(-4,-15,8,21,'#a1c8df');rect(-4,-15,3,21,'#e8fbff');rect(-2,-18,4,4,'#e8fbff');rect(-10,4,20,4,'#eba841')}
 }else{
 let col=palette[slots[i]],sh=f=>'rgb('+tone(col,f).map(n=>floor(n*255)).join(',')+')';
 poly(sh(1.23),0,-14,14,-7,0,0,-14,-7);poly(sh(.94),-14,-7,0,0,0,15,-14,8);poly(sh(.66),14,-7,0,0,0,15,14,8);
 if(i===7){rect(-10,-3,5,5,gold);rect(-5,5,3,3,'#ff963c');rect(4,0,5,4,gold);rect(0,-10,4,4,gold)}
 if(i===2){for(let j of [-2,3])poly('#885033',-14,j,0,j+7,14,j,14,j+1.7,0,j+8.7,-14,j+1.7)}
 if(i===5){poly('#885033',-14,-1,0,6,14,-1,14,8,0,15,-14,8)}
 }ctx.restore()
}
function compass(w){
 let a=p.yaw*180/PI,m=w/2;ctx.save();ctx.shadowColor='#253950';ctx.shadowBlur=4;
 for(let j=-8;j<=8;j++){let n=Math.round(a/15)+j,x=m+(n*15-a)*1.58;ctx.globalAlpha=clamp((164-abs(x-m))/55,0,1);
 if(n%6===0)label(['N','E','S','W'][((n/6)%4+4)%4],x,32,15,cream,'center',900);else rect(x,30,2,5,cream)}
 ctx.restore();poly(gold,m-5,46,m+5,46,m,52);
 let caveDir=atan2(6-p.x,p.z+10)-p.yaw,marker=m+clamp(atan2(sin(caveDir),cos(caveDir))*90,-151,151);poly("#60edff",marker,44,marker+5,53,marker-5,53);
 let diff=atan2(merchant.x-p.x,p.z-merchant.z)-p.yaw;diff=atan2(sin(diff),cos(diff));
 let x=m+clamp(diff*90,-151,151);poly(ink,x,41,x+7,48,x,55,x-7,48);poly(gold,x,43,x+5,48,x,53,x-5,48);
}
function ui(){
 let w=W/scale,h=L/scale,m=w/2,n=h/2;
 ctx.clearRect(0,0,w,h);if(hideHUD&&active)return
 if(clock-hurt<.4)rect(0,0,w,h,'rgba(235,58,53,'+(.4-clock+hurt)*.5+')');
 rect(22,22,211,66,plank,9,'#ffffff52');
 poly('#eb8135',40,54,53,34,66,54,53,75);poly('#ffd669',44,54,53,39,61,54,53,62);poly('#fff6bb',53,43,53,58,47,54);
 label('BITQUEST',76,43,20,cream,'left',900);

 for(let j=0;j<10;j++){
 let x=76+j*14;
 poly('#081424',x,62,x+6,57,x+12,62,x+12,67,x+6,73,x,67);
 ctx.save();ctx.beginPath();ctx.rect(x,57,12*clamp((p.hp-j*10)/10,0,1),17);ctx.clip();
 poly('#ed5440',x+1,63,x+6,59,x+11,63,x+11,67,x+6,71,x+1,67);
 rect(x+3,63,4,2,'#ffbf8f');ctx.restore()}
 if(w>720){compass(w);
 rect(m-102,68,204,25,plank,2);label(room.toUpperCase()+'   /   '+peers.length+' ONLINE   /   P'+p.id,m,81,12,cream,'center')}
 rect(22,174,211,30,plank,2);label('ARMOR  '+((p.gear.helm?20:0)+(p.gear.vest?35:0))+'%   SEEDS  '+inv.seeds,36,189,13,'#8de5bf')
 rect(w-172,22,149,65,plank,9,'#ffffff52');label(privateNode?'V  Regtest':mainnetView()?'V  Wallet':'V  Simulator',w-96,71,12,muted,'center');coin(w-148,46);label(coins,w-125,46,coins>999?13:18,gold);label(mainnetView()?'credits':'sats',w-37,47,13,cream,'right');
 rect(w-207,93,184,mainnetView()?48:30,plank)
 label(paymentsActive?Mining.btc(p.payable?.[rewardMint]||0):mainnetView()?Mining.btc(p.mined):'₿ '+p.mined+' mined test sats',w-115,108,14,gold,'center')
 if(mainnetView())label(paymentsActive?'Eligible rewards':'Game balance · No cash value',w-115,129,10,cream,'center')
 let [q,count]=quest();rect(22,101,211,62,'#132339d6',8);rect(22,111,3,42,gold,2);label(privateNode?'REGTEST QUEST':mainnetView()?'QUEST':'SIM QUEST',37,119,11,gold,'left',850);label(q,37,144,14);label(count,218,144,13,gold,'right');
 if(keys.Tab){
  rect(m-115,100,230,30+22*peers.length,plank)
  label('PLAYERS',m,115,13,gold,'center')
  peers.forEach((a,i)=>label(a.username+(a.id===p.id?'  (you)':''),m,138+i*22,13,cream,'center'))
 }
 if(debugView){rect(22,245,235,30,plank);label(fps+' FPS · '+(hasSample?Math.round(networkMs)+' ms':'…')+' · '+quality,32,260,13);rect(22,210,235,30,plank);label('XYZ '+[p.x,p.y,p.z].map(n=>n.toFixed(1)).join('  '),32,225,13)}
 if(p.sneak)label('Sneaking',m,h-117,13,gold,'center')
 let size=50,start=m-4.5*size;
 rect(start-5,h-78,460,60,plank,9,'#ffffff4d');
 for(let i=0;i<10;i++){const item=p.bar[i];if(i===9&&item===9)continue;let x=i===9?start-60:start+size*i;rect(x+2,h-71,46,46,slot===i?'#80592d':'#32445b',5,slot===i?gold:'#526175');if(slot===i)rect(x+12,h-76,26,3,gold,1);
 if(item>=slots.length)label(names[item]?.slice(0,4)||'Item',x+25,h-48,11,cream,'center');else if(item!==9)icon(x+25,h-48,item);label(i===9?'F':i+1,x+6,h-63,10,muted);if(item>=2&&item!==9){let a=p.pack[i===9?36:i]?.[1]||0;label(a,x+43,h-31,12,a?cream:muted,'right',900)}}
 ctx.save();ctx.shadowColor=ink;ctx.shadowBlur=4;label(names[p.bar[slot]],m,h-96,14,cream,'center',850);
 if(w>1100){label('E Pack   T Chat   H Help',24,h-37,14);label(zone()+'  /  '+floor(p.x)+', '+floor(p.z),w-24,h-37,13,cream,'right')}
 ctx.restore();
 for(let i=0;i<4;i++){ctx.save();ctx.translate(m,n);ctx.rotate(i*PI/2);rect(-1.6,3.5,3.2,8,'#14243cb0');rect(-.85,4,1.7,6.6,'white');ctx.restore()}
 if(!active&&!menu){
 rect(m-170,h-206,340,75,plank,10,'#ffffff55');label(connected?(loading?'Click to resume':'Click to explore'):'Connecting…',m,h-180,21,gold,'center',900);label('WASD move  ·  T chat  ·  E pack  ·  H help',m,h-152,11,cream,'center');
 }else if(active){
 let line=hint()
 if(line){ctx.font='700 14px system-ui';let a=ctx.measureText(line).width+32;rect(m-a/2,h-153,a,34,plank,7);label(line,m,h-136,14,cream,'center')}
 }
}
let then=performance.now();
function render(t){
 let dt=min(.05,(t-then)/1000);then=t;if(!ready){requestAnimationFrame(render);return}updateFrame(dt)
 sampleRate(t)
 let x=cameraBody.x,y=cameraBody.y+(cameraBody.sneak?1.28:1.58),z=cameraBody.z,yaw=p.yaw,pitch=p.pitch
 if(camera){
  if(camera===2){yaw+=PI;pitch=-pitch}
  const dx=-sin(yaw)*cos(pitch)*.1,dy=-sin(pitch)*.1,dz=cos(yaw)*cos(pitch)*.1
  for(let i=0;i<40;i++){
   if(solid(floor(x+dx*2),floor(y+dy*2),floor(z+dz*2)))break
   x+=dx;y+=dy;z+=dz
  }
 }
 gl.uniform3f(u[0],x,y,z);gl.uniform4f(u[1],sin(yaw),cos(yaw),sin(pitch),cos(pitch));gl.uniform1f(u[2],W/L);gl.uniform1f(u[4],t*.001);
 gl.disable(gl.DEPTH_TEST);draw(sky,1);gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);frustum(x,y,z,yaw,pitch)
 gl.enable(gl.CULL_FACE)
 for(const b of chunks.values())if(b.count&&visible(b.cx,H/2,b.cz,8.2,H/2+1,8.2))draw(b,0)
 gl.disable(gl.CULL_FACE)
 draw(props,0);dynamic(t);if(!camera&&!hideHUD)tool();ui();requestAnimationFrame(render)
}
