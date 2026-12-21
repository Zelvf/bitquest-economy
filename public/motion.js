'use strict'
// Reconstruct only fields sent on change. A new connection always starts with a full frame.
const streamState={}
let hasSample=false,networkMs=80,cameraBody,authorityAt=0,localInput={},motionLog=[]
let peerTracks=new Map(),foeTracks=new Map()
function unpack(s){
 for(const k of ['me','roster','species','drops','pool','claims','crops','offers']){
  if(s[k]!==undefined)streamState[k]=s[k]
  else s[k]=streamState[k]
 }
 const [x,y,z,vy,ground,hp,sneak]=s.self
 s.me={...s.me,x,y,z,vy,ground:!!ground,hp,sneak:!!sneak,yaw:s.self[7],pitch:s.self[8]}
 s.peers=s.players.map(([id,x,y,z,yaw,hp,sneak],i)=>({...s.roster[i],id,x:x/1000,y:y/1000,z:z/1000,yaw:yaw/1000,hp,sneak:!!sneak}))
 s.foes=s.mobs.map(([x,y,z,hp,dead,hit],i)=>({i,kind:s.species[i],x:x/1000,y:y/1000,z:z/1000,hp,dead,hit:hit/1000}))
 if(s.echo!==undefined){
  const sample=performance.now()-s.echo-s.wait
  if(sample>=0&&sample<1000){networkMs=hasSample?networkMs+.3*(sample-networkMs):sample;hasSample=true}
 }
 s.kind='state'
}
function rememberInput(at,input){
 motionLog.push({at,input});localInput=input
 if(motionLog.length>32)motionLog.shift()
}
function syncCamera(s){
 const now=performance.now()
 if(!cameraBody||now-authorityAt>500)cameraBody={...p}
 authorityAt=now
 for(const [list,tracks] of [[peers,peerTracks],[foes,foeTracks]]){
  for(const a of list){
   const key=a.id??a.i,prev=tracks.get(key)
   const from=prev?interpolated(prev,now):a
   tracks.set(key,{from:hypot(a.x-from.x,a.y-from.y,a.z-from.z)>2||a.dead!==from.dead?a:from,to:a,at:now,span:s.self?50:100})
  }
  if(tracks.size>list.length)for(const key of tracks.keys())if(!list.some(v=>(v.id??v.i)===key))tracks.delete(key)
 }
}
function interpolated(track,t){
 const {from,to,at,span}=track,f=clamp((t-at)/span,0,1)
 if(f>=1||from===to)return to
 const a={...to,x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f,z:from.z+(to.z-from.z)*f}
 if(to.yaw!==undefined){const d=to.yaw-from.yaw;a.yaw=from.yaw+atan2(sin(d),cos(d))*f}
 return a
}
// Replay recent controls from the server position, bounded so a stalled link cannot drift indefinitely.
function advanceCamera(dt){
 const now=performance.now()
 const goal={...p}
 let cursor=authorityAt-min(250,networkMs),end=min(now,authorityAt+100)
 const simulate=(until,i)=>{
  while(until>cursor){
   const step=min(50,until-cursor)
   goal.yaw=i.yaw??p.yaw
   stepBody(goal,i,step/1000,map)
   if(step<50)break
   cursor+=step
  }
  cursor=until
 }
 let i={}
 for(const event of motionLog){
  if(event.at>end)break
  if(event.at>cursor)simulate(event.at,i)
  i=event.input
 }
 simulate(end,i)
 const b=cameraBody
 b.yaw=p.yaw;b.pitch=p.pitch
 if(connected&&now-authorityAt<300)stepBody(b,localInput,dt,map)
 const snap=hypot(b.x-goal.x,b.y-goal.y,b.z-goal.z)>1.6||now-authorityAt>300
 const f=snap?1:1-Math.exp(-dt*13)
 for(const k of ['x','y','z'])b[k]+=(goal[k]-b[k])*f
 const obstructed=map.collide(b.x,b.y,b.z)
 if(snap||obstructed||(!localInput.jump&&goal.ground&&abs(b.y-goal.y)<.06)){
  if(snap||obstructed){b.x=goal.x;b.z=goal.z}
  b.y=goal.y;b.vy=goal.vy;b.ground=goal.ground
 }
}
