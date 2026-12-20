'use strict'
function createMap(variant=0){
const {sin,cos,floor,ceil,min,max,abs,sqrt,hypot,PI,atan2}=Math, clamp=(x,a,b)=>min(b,max(a,x)),R=46,H=28,S=R*2,idx=(x,y,z)=>(y*S+z+R)*S+x+R,world=new Uint8Array(S*S*H),solid=(x,y,z)=>y<0?4:x< -R||z< -R||x>=R||z>=R||y>=H?0:world[idx(x,y,z)],put=(x,y,z,t)=>world[idx(x,y,z)]=t;
let seed=28767+variant*3323;function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const palette=['','80b947','905738','88848a','494b60','985d37','438652','625669','ddbb7b','36b9cb','bb7542','205c49','cd662a','ffad2d','7e5946','446c88','6c4027','8ca9ad','bc7844','555a80','fb9315'];
function columnTop(x,z){for(let y=H-1;y>=0;y--)if(solid(x,y,z))return y+1;return 0}
function ground(x,z){for(let y=H-1;y>=0;y--){let t=solid(x,y,z);if(t&&t!==6&&t!==11&&t!==5&&t!==12&&t!==13)return y+1}return 0}
const pond=(x,z)=>hypot((x-14)/9,(z-1)/10),path=z=>-2+2*sin(z*.29);
for(let x=-R;x<R;x++)for(let z=-R;z<R;z++){
 let a=clamp((hypot(x,z-6)-12)/16,0,1),v=sin(x*.32+z*.14)+cos(z*.36)+sin(x*.55-z*.17)*.55;
 let h=5+floor(a*(3+v*1.52)+.05);
 if(pond(x,z)<1)h=3;
 if(x>=-10&&x<=-3&&z>=-2&&z<=5)h=5;
 for(let y=0;y<h;y++)put(x,y,z,y===0?4:y===h-1?(pond(x,z)<1.13||abs(x-path(z))<1.3&&z<13?8:1):y<h-2?(rand()<.065?7:3):2)
}
function pine(x,z,h){let y=columnTop(x,z);for(let j=0;j<h+1;j++)put(x,y+j,z,5);
 for(let j=0;j<h;j++){let w=j===h-1?0:j%2===0&&j<h-3?2:1;
 for(let i=-w;i<=w;i++)for(let k=-w;k<=w;k++)if((i||k||j>=h-2)&&abs(i)+abs(k)<=w+1)put(x+i,y+j+2,z+k,j<2?11:6)}}
for(let i=0;i<235;i++){let x=floor(rand()*84)-42,z=floor(rand()*84)-42;if(hypot(x,z-7)<14||pond(x,z)<1.26||abs(x-path(z))<3||columnTop(x,z)>11)continue;pine(x,z,4+floor(rand()*4))}
for(let [x,z,h] of [[-11,6,6],[-10,-3,7],[6,-9,5],[11,11,6],[-7,15,5],[-14,12,6],[2,-15,7]])pine(x,z,h);
for(let [x,z] of [[2,10],[3,10],[3,9],[2,9],[-4,8],[-5,8],[1,-3],[4,-5],[8,12],[-4,19],[4,21],[-8,10]]){
 let y=columnTop(x,z);put(x,y,z,7);if(x===3&&z===9)put(x,y+1,z,3)}
// Ridge and explorable ore seam, with a natural passage into the hillside.
for(let x=-3;x<=17;x++)for(let z=-31;z<=-11;z++){
 if(protectedAt(x+.5,z+.5))continue;
 let height=floor(15-.063*(x-7)**2-.07*(z+21)**2+sin(x*.87+z*.34));
 let ceiling=columnTop(x,z);
 if(height<7)continue;
 for(let y=1;y<max(ceiling,height);y++){
 let cave=abs(x-6-2*sin(z*.38))<2.15&&y>=5&&y<9;
 put(x,y,z,y>=height||cave?0:y===height-1?1:y===height-2?2:(x*59+y*7+z*31)%11===0?7:3)
 }}
function maple(x,z,h){
 let y=ground(x,z);
 for(let j=0;j<h;j++)put(x,y+j,z,5);
 for(let j=-2;j<=1;j++)for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++){
 let k=abs(a)+abs(b);if(k>4-(j===1?2:0)||max(abs(a),abs(b))>2&&j!==-1||(!k&&j<0))continue;
 put(x+a,y+h+j,z+b,j>0||j===0&&((a+b)%3===0)?13:12)
 }}
for(let [x,z,h] of [[-12,1,6],[9,9,5],[4,-6,5],[-7,-7,6],[7,19,5],[-13,18,6],[19,-4,7],[-16,-16,6]])maple(x,z,h);
function protectedAt(x,z){return x>=-9&&x< -2&&z>=0&&z<5||[[-14,-12],[-3,-16],[17,-14]].some(([a,b])=>abs(a-x)<2&&abs(b-z)<2)}
function collide(X,Y,Z){if(abs(X)>R-1||abs(Z)>R-1||X>-9.25&&X< -1.9&&Z>.25&&Z<5.23&&Y<8.7)return true;
 for(let x=floor(X-.29);x<=floor(X+.29);x++)for(let z=floor(Z-.29);z<=floor(Z+.29);z++){
 if([[-14,-12],[-3,-16],[17,-14]].some(([a,b])=>abs(a-X)<1.83&&abs(b-Z)<1.83)&&Y<ground(x,z)+9)return true;
 for(let y=floor(Y+.001);y<=floor(Y+1.77);y++)if(solid(x,y,z))return true}return false}
function axis(p){return [sin(p.yaw)*cos(p.pitch),sin(p.pitch),-cos(p.yaw)*cos(p.pitch)]}

function aim(p,foes){
 let [a,b,c]=axis(p),last;
 for(let t=0;t<5.6;t+=.035){let X=p.x+a*t,Y=p.y+(p.sneak?1.28:1.58)+b*t,Z=p.z+c*t,x=floor(X),y=floor(Y),z=floor(Z);
 if(X>-8.5&&X< -2.5&&Z>.36&&Z<4.6&&Y>=5&&Y<8.5)return;
 let type=solid(x,y,z);if(type)return {block:true,x,y,z,type,last};
 for(let m of foes)if(!m.dead&&t<3.8&&abs(m.x-X)<.55&&abs(m.z-Z)<.53&&Y>m.y&&Y<m.y+1.23)return {mob:m};
 last={x,y,z}}
}

// Two stepped entrances with a gallery, pillars and a deep mineral chamber.
const caves=new Set()
for(let z=-34;z<=-5;z++)for(let x=-19;x<=18;x++){
 const hall=Math.hypot((x-6)/6,(z+21)/6)<1;
 const vault=Math.hypot((x+11)/5,(z+25)/5)<1;
 const tunnel=(z<=-17&&x<6&&x>=-12&&Math.abs(z+23+2*Math.sin(x*.4))<2);
 const entry=(Math.abs(x-6)<=1&&z>=-20)||(Math.abs(x+11)<=1&&z>=-24&&z<=-9);
 if(!(hall||vault||tunnel||entry)||protectedAt(x+.5,z+.5))continue
 const low=x< -5?Math.max(1,Math.min(5,z+17)):Math.max(1,Math.min(5,z+15));
 const roof=low+(hall||vault?5:3)
 const height=Math.max(roof+2,ground(x,z))
 for(let y=1;y<H;y++){
 const ore=Math.abs(x*37+z*59+y*19+variant)%13
 const block=ore<3?14:ore===5?15:3
 const pillar=hall&&Math.abs(x-6)===3&&Math.abs(z+21)===2
 let t=y<low?block:0
 if(pillar||z<(x< -5?-15:-13))t=y>=height?0:y===height-1?1:(pillar||y>=roof||y<low)?block:0
 put(x,y,z,t)
 }
 caves.add(x+','+z)
}
for(let x=-R+1;x<R-1;x++)for(let z=-R+1;z<R-1;z++){
 for(let y=1;y<=4;y++)if(solid(x,y,z)===3){
 let k=Math.abs(x*117+z*69+y*19+variant)%31
 if(k<4)put(x,y,z,k<3?14:15)
 }
}
for(const [x,y,z,id] of [[4,5,9,14],[4,5,10,14],[3,6,9,15],[-3,5,8,14],[5,5,-7,14],[7,5,-8,15],[4,3,-17,15],[3,1,-21,15],[9,1,-19,14],[-14,1,-25,15]])put(x,y,z,id)
// Natural ore only. Edits in an existing save always take priority.
for(let x=-39;x<=39;x++)for(let z=-39;z<=39;z++){
 if(protectedAt(x+.5,z+.5))continue
 const h=columnTop(x,z)
 if((x*x*13+z*z*29+x*z*7+variant*3)%43===0&&solid(x,h-1,z)===1)put(x,h-1,z,20)
 for(let y=1;y<5;y++)if(solid(x,y,z)===3&&Math.abs(x*73+z*53+y*31+variant)%59===0)put(x,y,z,20)
}
for(const [x,z] of [[-2,11],[3,12],[-4,12],[5,11],[7,10],[9,11],[-7,10],[4,7],[6,6],[8,7],[-3,7],[1,9]]){
 if(!solid(x,5,z)&&solid(x,4,z))put(x,5,z,20)
}
return {world,solid,put,idx,ground,columnTop,protectedAt,collide,aim,pond,palette,rand,R,S,H,caves}
}

export {createMap}
