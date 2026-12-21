// Compact snapshots use ordered, reliable WebSockets. Never advance a cache on a skipped send.
const mm=n=>Math.round(n*1000)
export function motionFrame({peers,foes,time}){
 return {kind:'motion',time,
  players:peers.map(a=>[a.id,mm(a.x),mm(a.y),mm(a.z),mm(a.yaw),a.hp,+!!a.sneak]),
  mobs:foes.map(a=>[mm(a.x),mm(a.y),mm(a.z),a.hp,+!!a.dead,mm(a.hit)])}
}
export function patch(c,base,shared,now){
 const {x,y,z,vy,ground,yaw,pitch,hp,sneak,...personal}=c.p
 const frame={...base,self:[x,y,z,vy,+!!ground,hp,+!!sneak,yaw,pitch]}
 if(c.echo!==undefined){
  frame.echo=c.echo;frame.wait=now-c.lastInput
  delete c.echo
 }
 c.sent??={}
 const fields={...shared,me:JSON.stringify(personal)}
 for(const [k,json] of Object.entries(fields)){
  if(c.sent[k]===json)continue
  frame[k]=JSON.parse(json)
  c.sent[k]=json
 }
 return frame
}
