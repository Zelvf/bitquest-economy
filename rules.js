import './public/mining.js'
import './public/movement.js'
import './public/pack.js'
import {setup,record} from './economy.js'
'use strict'
import {createMap} from './server-map.js'
const {floor,abs,min,max,hypot,sin,cos}=Math
const slots=[0,-1,10,3,2,1,5,7,14,null,18,19,15]
const species={
 Gloomling:{hp:3,speed:1.55,power:9,reward:6},
 Bramble:{hp:5,speed:2.15,power:12,reward:9},
 Sentinel:{hp:8,speed:1.22,power:19,reward:14}
}
const tile=(x,z)=>floor(x/8)+','+floor(z/8)
const town=k=>['-1,0','-2,0'].includes(k)
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const nearShop=p=>hypot(p.x+5.5,p.z-2.5)<4.6&&abs(p.y-5)<2
function profile(id){
 return {id,x:.5,y:5,z:14.5,hp:100,yaw:0,pitch:-.075,vy:0,ground:false,coins:0,
 inv:{1:0,2:0,3:4,5:0,7:0,10:8,14:0,15:0,17:0,seeds:4,grain:0,meal:0},
 stats:{slain:0,dug:0,sold:0,placed:0,harvest:0},entries:[],gear:{},slot:0,upgrade:false,
 cool:0,hurt:-10,redeemed:0}
}
function makeWorld(variant=0,previous){
 const map=createMap(variant),{world,put,solid,collide,aim,idx,pond,columnTop,protectedAt,R,H}=map
 const spawns=[[.3,6],[5,3],[-5,-5],[4,21,'Bramble'],[-11,11,'Bramble'],[11,14],[-9,22],[2,-9],[6,-20,'Sentinel',1],[-11,-25,'Sentinel',1],[-1,-23,'Bramble',1]]
 const state=previous||{time:0,pool:1000,next:1,players:{},edits:{},claims:{},crops:{},revision:0,
 foes:spawns.map(([x,z,kind='Gloomling',y=columnTop(x|0,z|0)],i)=>({i,kind,x,y,z,hx:x,hy:y,hz:z,hp:species[kind].hp,dead:0,hit:-10,wind:0}))}
 setup(state)
 state.drops??=[]
 // Keep remaining block count unchanged in saved worlds.
 state.minePool??=50000
 if(state.blockReward!==Mining.block){
  state.minePool=Math.floor(state.minePool/(state.blockReward??50))*Mining.block
  state.blockReward=Mining.block
 }
 for(const [k,v] of Object.entries(state.edits))world[k]=v
 const active=new Map(),{foes,claims,crops}=state
 function join(id){
 const p=state.players[id]??=profile(id)
 p.mined??=0;p.blocksMined??=0
 Pack.sync(p)
 if(collide(p.x,p.y,p.z))home(p)
 active.set(id,{p,input:{},next:0});return p
 }
 function home(p){Object.assign(p,{x:.5,z:14.5,y:5,vy:0,yaw:0,pitch:-.075})}
 // Recent edits stay in memory. Reconnects and lagging clients get the complete saved map.
 const changed=[]
 function change(x,y,z,t){
  put(x,y,z,t)
  const key=idx(x,y,z)
  state.edits[key]=t;state.revision++
  changed.push(key)
  if(changed.length>128)changed.shift()
 }
 function editsSince(rev){
  const count=state.revision-rev
  if(!Number.isInteger(rev)||count>changed.length||count<0)return state.edits
  const edits={}
  for(let i=changed.length-count;i<changed.length;i++)edits[changed[i]]=state.edits[changed[i]]
  return edits
 }
 function money(p,n,note){
 if(p.coins+n<0||state.pool<n)return false
 p.coins+=n;state.pool-=n;record(state,p,n,note);return true
 }
 function allowed(p,x,z){let owner=claims[tile(x,z)];return !owner||owner===p.id}
 function site(p){
 const k=tile(p.x,p.z)
 if(town(k)||k==='0,1')return 'Public market or camp'
 if(Object.values(claims).filter(v=>v===p.id).length>=4)return 'Four plots per player'
 if(claims[k])return 'Already owned'
 if(Object.values(crops).some(c=>tile(c.x,c.z)===k&&c.owner!==p.id))return 'Another farmer has crops here'
 return ''
 }
 function apply(p,what){
 Pack.sync(p)
 const text=action(p,what)
 Pack.sync(p,what==='use'&&!(slots[p.bar[p.slot]]>0)?36:p.slot)
 return text
 }
 function action(p,what){
 if(!active.has(p.id)||active.get(p.id).p!==p||typeof what!=='string')return 'Invalid player'
 const inv=p.inv
 if(what==='home'){home(p);return 'Back at camp'}
 if(what==='claim'){
 const error=site(p);if(error)return error
 if(!money(p,-10,'Land charter'))return 'Need 10 test sats'
 claims[tile(p.x,p.z)]=p.id;return 'Plot protected'
 }
 if(what==='eat'){
 if(!inv.meal||p.hp>=100)return 'No meal needed or available'
 inv.meal--;p.hp=min(100,p.hp+40);return 'Restored health'
 }
 if(['sell','buy','upgrade','heal','grain','seed'].includes(what)){
 if(!nearShop(p))return 'Visit the striped stall'
 if(what==='sell'||what==='grain'){
 let type=what==='sell'?7:'grain'
 if(!inv[type]||!money(p,type===7?5:3,type===7?'Amber sale':'Grain sale'))return 'Cannot sell'
 inv[type]--;p.stats.sold++;return 'Sold'
 }
 if(what==='upgrade'&&p.upgrade||what==='heal'&&p.hp===100)return 'Already full'
 if(!money(p,-({buy:3,upgrade:12,heal:2,seed:1})[what],what))return 'Need more test sats'
 if(what==='upgrade')p.upgrade=true
 if(what==='heal')p.hp=100
 if(what==='buy')inv[10]+=8
 if(what==='seed')inv.seeds+=3
 return 'Purchased'
 }
 const hand=p.bar[p.slot],main=slots[hand],off=slots[p.bar[9]]
 if(what==='swap'){
  Pack.operate(p,{op:'swap',i:p.slot,j:36,rev:p.packRev},false)
  return 'Hands swapped'
 }
 if(what==='drop'||what==='stack'){
  if(!main||main<0||!inv[main])return 'Select a block stack to drop'
  if(state.drops.length>=64)return 'Ground item limit reached'
  const count=what==='stack'?p.pack[p.slot][1]:1
  let x=p.x+sin(p.yaw)*1.6,z=p.z-cos(p.yaw)*1.6
  if(collide(x,p.y,z)){x=p.x;z=p.z}
  inv[main]-=count
  state.drops.push({x,y:p.y,z,type:main,count,owner:p.id,time:state.time})
  return 'Dropped '+count
 }
 if(what==='use'&&p.pack[p.slot]?.[0]==='meal')return action(p,'eat')
 if(!['act','use','farm'].includes(what))return 'Unknown action'
 if(state.time<p.cool)return ''
 p.cool=state.time+.24
 const t=aim(p,foes)
 if(!t)return 'Aim at a nearby target'
 if(t.type===18&&what==='use'&&!p.sneak)return 'Open the workbench with right-click'
 if(t.mob){
 if(what!=='act')return 'Left-click to attack'
 const a=t.mob;a.hp-=hand===1?(p.gear.edge?4:2):1;a.hit=state.time
 if(a.hp<=0){
 a.dead=38;p.stats.slain++;let reward=species[a.kind].reward
 if(a.kind==='Sentinel')inv[15]++
 if(a.kind==='Bramble')inv.seeds+=2
 return money(p,reward,a.kind+' bounty')?a.kind+' defeated · +'+reward+' test sats':'Defeated · Pool empty'
 }
 return a.kind+' · '+a.hp+' HP'
 }
 let {x,y,z,type,last}=t
 const id=main>0&&inv[main]?main:off
 if(what==='use'&&(type===16||(!id||!inv[id])&&p.gear.hoe&&[1,2].includes(type)))what='farm'
 const placing=what==='use'
 if(placing&&!(id>0&&inv[id]))return 'Select a block to place'
 if(placing){if(!last)return 'Too close';({x,y,z}=last)}
 if(state.revision>35000&&state.edits[idx(x,y,z)]===undefined&&Object.keys(state.edits).length>=35000)return 'World edit capacity reached'
 if(!allowed(p,x,z))return 'Protected by another player'
 if(y<1||y>=H-1||abs(x)>=R-1||abs(z)>=R-1||protectedAt(x+.5,z+.5)||abs(x)<=1&&abs(z-14)<=1)return 'Protected ground'
 let k=x+','+z,c=crops[k]
 if(what==='farm'){
 if(c){
 if(c.owner!==p.id)return 'This crop belongs to another farmer'
 if(c.y!==y||solid(x,y,z)!==16)return 'Aim at the seedbed'
 if(state.time<c.ripe)return 'Ready in '+ceilSeconds(c.ripe-state.time)+'s'
 delete crops[k];change(x,y,z,1);inv.grain+=3;inv.seeds+=2;p.stats.harvest++;return 'Harvest · +3 grain +2 seeds'
 }
 if(!p.gear.hoe)return 'Craft a hoe in your pack'
 if(Object.keys(crops).length>=250||Object.values(crops).filter(c=>c.owner===p.id).length>=24)return 'Crop limit reached'
 if(!inv.seeds)return 'Buy seeds at the market'
 if(![1,2].includes(type)||columnTop(x,z)!==y+1||pond(x,z)<1)return 'Choose open turf or soil'
 inv.seeds--;change(x,y,z,16);crops[k]={x,y,z,owner:p.id,ripe:state.time+30};return 'Planted · 30 seconds to harvest'
 }
 if(c&&y>=c.y)return 'Harvest before building'
 if(placing){
 if(!inv[id])return 'Out of blocks'
 if([...active.values()].some(({p:b})=>abs(b.x-x-.5)<.8&&abs(b.z-z-.5)<.8&&b.y<y+1&&b.y+1.78>y)||foes.some(m=>!m.dead&&abs(m.x-x-.5)<1&&abs(m.z-z-.5)<1&&m.y<y+1&&m.y+1>y))return 'Occupied'
 inv[id]--;p.stats.placed++;change(x,y,z,id);return 'Placed'
 }
 p.cool=state.time+(hand===0?(p.upgrade?.18:.36):.68)
 if(type===20){
  if(hand!==0)return 'Use the sunpick for Bitcoin ore'
  if(state.minePool<Mining.block)return 'Mining pool empty'
  change(x,y,z,0)
  state.minePool-=Mining.block;p.mined+=Mining.block;p.blocksMined++
  record(state,p,Mining.block,'Bitcoin ore',{mining:true})
  return 'Bitcoin ore · +'+Mining.block+' mined test sats'
 }
 if(![6,11,12,13].includes(type))inv[type]=(inv[type]||0)+1
 if(type===7)p.stats.dug++
 change(x,y,z,0)
 return ({7:'Amber +1',14:'Copper ore +1',15:'Frost crystal +1',5:'Cedar log +1',3:'Stone +1'})[type]||'Mined'
 }
 function move(p,i,dt){
 stepBody(p,i,dt,map)
 if(state.time-p.hurt>6)p.hp=min(100,p.hp+dt*(claims[tile(p.x,p.z)]===p.id?6:2.5))
 }
 function tick(){
 if(!active.size)return
 const dt=.05;state.time+=dt
 for(let {p,input} of active.values())move(p,input,dt)
 for(let j=state.drops.length-1;j>=0;j--){
  const d=state.drops[j],age=state.time-d.time
  if(age>=300){state.drops.splice(j,1);continue}
  if(!solid(floor(d.x),floor(d.y-.01),floor(d.z))&&d.y>1)d.y=max(1,d.y-.25)
  for(const {p} of active.values()){
   if((d.owner!==p.id||age>=2)&&distance(p,d)<1.15&&abs(p.y-d.y)<1.4){
    p.inv[d.type]=(p.inv[d.type]||0)+d.count;Pack.sync(p);state.drops.splice(j,1);break
   }
  }
 }
 for(let a of foes){
 let spec=species[a.kind]
 if(a.dead){a.dead=max(0,a.dead-dt);if(!a.dead)Object.assign(a,{hp:spec.hp,x:a.hx,z:a.hz,y:a.hy});continue}
 let p=null,d=6
 for(let {p:b} of active.values()){let r=distance(a,b);if(r<d&&abs(a.y-b.y)<2&&!nearShop(b)&&hypot(b.x-.5,b.z-14.5)>2){p=b;d=r}}
 a.wind-=dt
 let dx=(p?p.x:a.hx+sin(state.time*.6+a.i)*1.3)-a.x,dz=(p?p.z:a.hz+cos(state.time*.5+a.i)*1.4)-a.z
 let v=dt*(p?spec.speed:.62)/max(.1,hypot(dx,dz))
 let x=a.x+dx*v,z=a.z+dz*v
 if(d>1.1&&!protectedAt(x,z)&&pond(x,z)>1){
 for(let y of [a.y,a.y+1,a.y-1])if(solid(floor(x),y-1,floor(z))&&!collide(x,y,z)){Object.assign(a,{x,y,z});break}
 }
 if(p&&d<1.4&&a.wind<=0&&abs(p.y-a.y)<1.4&&!solid(floor((a.x+p.x)/2),floor((a.y+p.y)/2+.72),floor((a.z+p.z)/2))){
 p.hp-=damage(p,spec.power);a.wind=1.5;p.hurt=state.time
 if(p.hp<=0){home(p);p.hp=100}
 }
 }
 }
 return {state,map,join,active,apply,tick,site,editsSince}
}
function damage(p,n){return Math.ceil(n*(1-(p.gear.helm?.2:0)-(p.gear.vest?.35:0)))}
const ceilSeconds=Math.ceil
export {makeWorld,damage,tile,species}
