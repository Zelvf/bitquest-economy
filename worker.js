import {Payouts,payoutConfig} from './payouts.js'
import {motionFrame,patch} from './stream.js'
import {bitcoinHeight,bitcoinStatus,testReceipt} from './bitcoin.js'
import {mode,challenge,authorize,demoAddress,mainnetRead,inspectMainnetMint} from './rewards.js'
import {HOURLY_SATS,allowance} from './limits.js'
import {hold,decide} from './review.js'
import {Accounts} from './accounts.js'
import {chat,inventory} from './messages.js'
import {execute} from './economy.js'
import {DurableObject} from 'cloudflare:workers'
import {makeWorld} from './rules.js'

export default {
 async fetch(req,env){
  const url=new URL(req.url)
  if(url.pathname!=='/play')return new Response('Not found',{status:404})
  if(req.method!=='GET'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response('WebSocket required',{status:426})
  if(req.headers.get('Origin')!==url.origin)return new Response('Origin rejected',{status:403})
  return env.GAME.get(env.GAME.idFromName('bitquest-economy-v1')).fetch(req)
 }
}

function send(ws,msg){
 try{if(ws.readyState===1)ws.send(JSON.stringify(msg))}catch{try{ws.close(1011,'Reconnect')}catch{}}
}
export class BitQuest extends DurableObject {
 constructor(ctx,env){
  super(ctx,env)
  this.sql=ctx.storage.sql
  this.accounts=new Accounts(this.sql)
  this.sql.exec('CREATE TABLE IF NOT EXISTS token_config (id INTEGER PRIMARY KEY CHECK(id=1), mint TEXT NOT NULL)')
  const saved=this.sql.exec('SELECT mint FROM token_config WHERE id=1').toArray()[0]
  this.settings={...env,BITQUEST_MAINNET_MINT:saved?.mint||env.BITQUEST_MAINNET_MINT}
  this.payouts=new Payouts(this)
  this.sql.exec('CREATE TABLE IF NOT EXISTS worlds (name TEXT PRIMARY KEY, body TEXT NOT NULL)')
  this.sql.exec('CREATE TABLE IF NOT EXISTS controls (id INTEGER PRIMARY KEY, paused INTEGER, revision INTEGER)')
  const control=this.sql.exec('SELECT * FROM controls WHERE id=1').toArray()[0]
  this.paused=!!control?.paused
  this.revision=control?.revision||0
  this.readOnly=env.REWARD_MODE==='mainnet-read-only'
  this.worlds=new Map()
  this.sockets=new Map()
  this.timer=null
  this.frame=0
 }
 room(name){
  if(!this.worlds.has(name)){
   const row=this.sql.exec('SELECT body FROM worlds WHERE name=?',name).toArray()[0]
   const w=makeWorld(name==='Ridge'?1:0,row?JSON.parse(row.body):undefined)
   w.name=name;w.state.visitors??={};w.clients=new Map()
   this.worlds.set(name,w)
  }
  return this.worlds.get(name)
 }
 save(w){
  if(!w.dirty)return
  this.sql.exec('INSERT INTO worlds(name,body) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET body=excluded.body',w.name,JSON.stringify(w.state))
  w.dirty=false
 }
 setPaused(value,revision){
  if(typeof value!=='boolean'||revision!==this.revision||value===this.paused)return false
  if(value)for(const w of this.worlds.values())this.save(w)
  this.sql.exec('INSERT OR REPLACE INTO controls VALUES(1,?,?)',Number(value),++this.revision)
  this.paused=value
  if(value)for(const c of [...this.sockets.values()])this.drop(c,'Game paused by admin')
  return true
 }
 fetch(req){
  if(this.paused){
   const [client,ws]=Object.values(new WebSocketPair())
   ws.accept();ws.close(1000,'Game paused by admin')
   return new Response(null,{status:101,webSocket:client})
  }
  if(this.sockets.size>=24)return new Response('Full',{status:503})
  const [client,ws]=Object.values(new WebSocketPair())
  ws.accept()
  const now=Date.now()
  const c={ws,ip:req.headers.get("CF-Connecting-IP")||"unknown",last:now,window:now,remaining:48}
  this.sockets.set(ws,c)
  ws.addEventListener('message',e=>{try{this.message(c,e.data)}catch(err){console.error('protocol',err.message);this.drop(c,'Please reconnect')}})
  ws.addEventListener('close',()=>this.drop(c))
  ws.addEventListener('error',()=>this.drop(c))
  if(!this.timer)this.timer=setInterval(()=>this.tick(),50)
  return new Response(null,{status:101,webSocket:client})
 }
 drop(c,reason=''){
  if(!this.sockets.delete(c.ws))return
  try{c.ws.close(reason?1008:1000,reason)}catch{}
  if(c.w){
   const w=c.w
   w.active.delete(c.p.id);w.clients.delete(c.p.id)
   if(!w.clients.size)this.save(w)
   else this.snapshot(w)
  }
  if(!this.sockets.size){clearInterval(this.timer);this.timer=null}
 }
 join(c,m){
  if(m.kind!=='join'||!['Vale','Ridge'].includes(m.world))return this.drop(c,'Choose Vale or Ridge')
  if(c.authenticating)return
  c.authenticating=true
  const worlds=[this.room('Vale'),this.room('Ridge')]
  const live=()=>!this.paused&&this.sockets.has(c.ws)&&c.ws.readyState===1
  this.accounts.authorize(m,worlds,c.ip,live,account=>this.enter(c,m,account))
   .then(result=>{if(result?.error&&live())send(c.ws,{kind:'name',error:result.error})})
   .catch(()=>this.drop(c,'Sign-in unavailable. Please retry.'))
   .finally(()=>{c.authenticating=false})
 }
 enter(c,m,{username,token,expires,id}){
  const w=this.room(m.world),s=w.state
  for(const peer of this.sockets.values()){
   if(peer.p?.username===username&&(peer.token!==token||peer.w===w))
    this.drop(peer,'Signed in elsewhere')
  }
  const isNew=id===undefined
  if(isNew)id=s.next++
  const p=w.join(id)
  p.username=username
  c.token=token;c.expires=expires
  if(isNew&&w.clients.size){
   const offset=[-1,1,-2,2,-3,3,-4].find(x=>!w.map.collide(x+.5,5,14.5)&&w.map.solid(x,4,14)&&![...w.active.values()].some(({p:b})=>Math.hypot(x+.5-b.x,14.5-b.z)<.85))
   if(offset!==undefined)p.x+=offset
  }
  Object.assign(c,{w,p,compact:m.stream===1,slot:w.active.get(id),lastInput:Date.now()})
  w.clients.set(id,c);w.dirty=true
  this.save(w)
  send(c.ws,{kind:'welcome',payouts:payoutConfig(this.settings).active,mint:this.settings.BITQUEST_MAINNET_MINT,rewardMode:this.readOnly?"mainnet-read-only":mode(this.settings),balanceCheck:!!(this.settings.BITQUEST_MAINNET_MINT&&this.settings.HELIUS_MAINNET_RPC_URL),demoAddress,username:p.username,id,token,world:m.world})
  this.snapshot(w)
 }
 async checkHoldings(c,m){
  const {ws,p}=c
  const reply=text=>send(ws,{kind:'holdings',text})
  if(!this.settings.BITQUEST_MAINNET_MINT||!this.settings.HELIUS_MAINNET_RPC_URL||typeof m.owner!=='string')return reply('Mainnet balance check unavailable.')
  const now=Date.now()
  if(now<(p.readNext||0)||now<(this.readNext||0))return reply('Please wait before checking again.')
  p.readNext=now+60000;this.readNext=now+5000
  try{
   await mainnetRead(this.settings,m.owner)
   reply('At least 1,000,000 tokens found. Balance only. No payout authorized.')
  }catch(e){
   reply(e.message==='At least 1,000,000 BitQuest tokens required'?'You do not hold enough BitQuest. At least 1,000,000 tokens are required.':'Cannot verify this wallet. Check the address and retry later.')
  }
 }
 // Only available to Workers with a binding to this Durable Object.
 async payoutAction(action,m){
  if(!['fund','approve','submit','confirm','reject'].includes(action))return false
  try{await this.payouts.run(action,m);return true}catch{return false}
 }
 async inspectMint(mint){
  if(this.settings.BITQUEST_MAINNET_MINT||!payoutConfig({...this.settings,BITQUEST_MAINNET_MINT:mint}).active)return null
  try{return await inspectMainnetMint(this.settings,mint)}catch{return null}
 }
 async activateMint(candidate){
  const checked=await this.inspectMint(candidate.mint)
  if(!checked||checked.program!==candidate.program||checked.decimals!==candidate.decimals||this.settings.BITQUEST_MAINNET_MINT)return false
  this.sql.exec('INSERT INTO token_config(id,mint) VALUES(1,?)',checked.mint)
  this.settings.BITQUEST_MAINNET_MINT=checked.mint
  for(const c of [...this.sockets.values()])this.drop(c,'BitQuest mint activated. Refresh to reconnect.')
  return true
 }
 reviewBudget(){
  return {payouts:payoutConfig(this.settings),payments:this.payouts.list(),paused:this.paused,revision:this.revision,readOnly:this.readOnly,mint:this.settings.BITQUEST_MAINNET_MINT||"",limit:HOURLY_SATS}
 }
 listReviews(){
  const rows=[],worlds=[this.room('Vale').state,this.room('Ridge').state]
  for(const world of ['Vale','Ridge']){
   const s=this.room(world).state
   for(const p of Object.values(s.players))if(p.pendingReward)rows.push({...p.pendingReward,world,remaining:allowance(worlds,p.username)})
   for(const row of s.reviewHistory||[])rows.push({...row,world})
  }
  return rows.sort((a,b)=>Number(b.state==='Pending')-Number(a.state==='Pending')||(b.closed||b.at)-(a.closed||a.at))
 }
 async decideReview(id,action){
  if(this.paused)return 'paused'
  if(this.readOnly&&action==='approve')return 'locked'
  const revision=this.revision
  if(!['approve','reject'].includes(action)||typeof id!=='string')return 'invalid'
  for(const world of ['Vale','Ridge']){
   const w=this.room(world),p=Object.values(w.state.players).find(p=>p.pendingReward?.id===id)
   if(!p)continue
   const order=p.pendingReward
   const worlds=[this.room('Vale').state,this.room('Ridge').state]
   let receipt
   if(action==='approve'){
    if(order.amount>allowance(worlds,p.username))return 'limit'
    try{receipt=await testReceipt(this.settings,order)}catch{return 'unavailable'}
   }
   // Recheck after the signer call. One synchronous save covers both balance and decision.
   if(this.paused||this.revision!==revision)return "paused"
   const result=decide(w.state,p,id,action,receipt,worlds)
   if(result!==true)return result==='limit'?'limit':'stale'
   w.dirty=true;this.save(w)
   const c=w.clients.get(p.id)
   if(c){
    this.snapshot(w,c)
    send(c.ws,{kind:'rewardDone',text:action==='approve'?'Test withdrawal approved. No BTC sent.':'Withdrawal rejected. Test sats returned.'})
   }
   return 'ok'
  }
  return 'stale'
 }
 async reward(c,m){
  const {w,p,slot,ws}=c
  if(slot.checking||Date.now()<(slot.rewardNext||0))return send(ws,{kind:'rewardError',text:'Please wait before retrying.'})
  slot.checking=true;slot.rewardNext=Date.now()+200
  try{
   if(p.pendingReward)throw Error("A withdrawal is already pending review.")
   if(m.kind==='requestReward'&&m.amount>HOURLY_SATS)throw Error('Maximum 20,000 test sats per request.')
   if(m.kind==='requestReward')return send(ws,await challenge(slot,m,this.settings,false))
   const order=await authorize(slot,m,this.settings)
   if(w.clients.get(p.id)!==c)return
   hold(w.state,p,order)
   w.dirty=true;this.save(w);this.snapshot(w,c)
   send(ws,{kind:'rewardDone',text:'Pending admin review. Test sats reserved.'})
  }catch(error){send(ws,{kind:'rewardError',text:error.message})}
  finally{slot.checking=false}
 }
 message(c,data){
  if(this.paused||!this.sockets.has(c.ws))return
  if(typeof data!=='string'||data.length>(c.w?2048:4096))return this.drop(c,'Message rejected')
  const now=Date.now()
  if(now-c.window>=1000){c.remaining=48;c.window=now}
  if(--c.remaining<0)return this.drop(c,'Slow down')
  const m=JSON.parse(data)
  if(!m||typeof m!=='object')return this.drop(c,'Invalid request')
  if(!c.w)return this.join(c,m)
  if(m.kind==='logout'){
   this.accounts.logout(c.token)
   for(const peer of this.sockets.values())if(peer.token===c.token)this.drop(peer,'Signed out')
   return
  }
  if(now>=c.expires)return this.drop(c,'Session expired')
  const {p,w,slot}=c
  if(this.readOnly&&(['requestReward','checkReward'].includes(m.kind)||(m.kind==='economy'&&['deposit','withdraw'].includes(m.action))))
   return send(c.ws,{kind:m.kind==='economy'?'result':'rewardError',text:'Mainnet transfers locked. No payment required.'})
  if(m.kind==='payment'){
   if(c.busy||now<(c.payNext||0))return send(c.ws,{kind:'payment',text:'Please wait before retrying.'})
   if(!['open','proof'].includes(m.action))return
   c.busy=true;c.payNext=now+5000
   return void this.payouts.run(m.action,m,c).then(stage=>send(c.ws,{kind:'payment',text:stage}),
    ()=>send(c.ws,{kind:'payment',text:'Unable to verify. Check the request and retry later. Do not send another transfer.'})).finally(()=>{c.busy=false})
  }
  if(m.kind==='bitcoin'){
   if(!this.statusJob||now>=this.refreshAt){
    this.refreshAt=now+60000
    this.statusJob=this.readOnly?bitcoinHeight().then(height=>({kind:'bitcoin',height}),()=>({kind:'bitcoin'})):bitcoinStatus(this.settings)
   }
   return void this.statusJob.then(result=>send(c.ws,result))
  }
  if(m.kind==='holdings')return void this.checkHoldings(c,m)
  if(['requestReward','checkReward'].includes(m.kind)){c.last=now;return void this.reward(c,m)}
  if(m.kind==='chat'){
   const line=chat(slot,m,now)
   if(!line)return send(c.ws,{kind:'chatError'})
   c.last=now
   for(const peer of w.clients.values())send(peer.ws,line)
  }else if(m.kind==='inventory'){
   c.last=now
   const result=inventory(w,p,m)
   w.dirty=true;this.snapshot(w,c);send(c.ws,result)
  }else if(m.kind==='input'){
   if(!Number.isFinite(m.yaw)||!Number.isFinite(m.pitch)||Math.abs(m.yaw)>1e6||!Number.isInteger(m.slot)||m.slot<0||m.slot>=9)return
   const next={}
   for(const k of ['w','a','s','d','jump','run','sneak','held','using'])next[k]=m[k]===true
   if(m.yaw!==p.yaw||m.pitch!==p.pitch||m.slot!==p.slot||Object.values(next).some(Boolean))c.last=now
   p.yaw=m.yaw;p.pitch=Math.max(-1.52,Math.min(1.52,m.pitch));p.slot=m.slot
   slot.input=next;c.lastInput=now
   if(c.compact&&Number.isSafeInteger(m.echo))c.echo=m.echo
  }else if(m.kind==='economy'){
   if(now<(c.tradeAt||0))return send(c.ws,{kind:'result',text:'Wait a moment and retry.'})
   c.tradeAt=now+150;c.last=now
   let text=''
   if(m.action!=='info'){
    try{text=execute(w.state,p,m,true)}catch(e){return send(c.ws,{kind:'result',text:e.message})}
    w.dirty=true;this.save(w);this.snapshot(w)
   }
   send(c.ws,{kind:'result',text,info:{outside:p.outside??100000}})
  }else if(m.kind==='do'&&(['swap','drop','stack'].includes(m.action)||w.state.time>=slot.next)){
   slot.next=w.state.time+.045;c.last=now
   this.act(c,m.action)
  }
 }
 act(c,action){
  const before=c.p.blocksMined
  const text=c.w.apply(c.p,action)
  if(text?.startsWith('Bitcoin ore ·')){
   if(c.p.blocksMined===before+1&&payoutConfig(this.settings).active){
    const mint=this.settings.BITQUEST_MAINNET_MINT
    c.p.payable??={}
    c.p.payable[mint]=(c.p.payable[mint]||0)+Mining.block
   }
   c.w.dirty=true;this.save(c.w)
  }
  if(text){this.snapshot(c.w,c);send(c.ws,{kind:'notice',text})}
 }
 tick(){
  if(this.paused)return
  this.frame++
  const now=Date.now()
  for(const c of this.sockets.values()){
   if(now>=c.expires){this.drop(c,'Session expired');continue}
   if(now-c.last>(c.w?900000:180000)||c.ws.readyState!==1){this.drop(c,'Idle session ended');continue}
   if(c.w&&now-c.lastInput>700)c.slot.input={}
  }
  for(const w of this.worlds.values()){
   if(!w.clients.size)continue
   w.tick();w.dirty=true
   for(const c of w.clients.values())if(c.slot.input.held||c.slot.input.using)this.act(c,c.slot.input.held?'act':'use')
   this.snapshot(w,null,true)
   if(this.frame%200===0)this.save(w)
  }
 }
 snapshot(w,only,tick=false){
  const {time,pool,claims,crops,foes,edits,revision}=w.state
  const peers=Array.from(w.active.values(),({p})=>({id:p.id,username:p.username,x:p.x,y:p.y,z:p.z,hp:p.hp,gear:p.gear,yaw:p.yaw,sneak:p.sneak}))
  let base,shared
  const now=Date.now()
  for(const c of only?[only]:w.clients.values()){
   if(c.ws.bufferedAmount>65536)continue
   if(c.compact){
    if(!base){
     base=motionFrame({peers,foes,time})
     shared={roster:JSON.stringify(peers.map(({id,username,gear})=>({id,username,gear}))),
      species:JSON.stringify(foes.map(a=>a.kind)),drops:JSON.stringify(w.state.drops),pool:JSON.stringify(pool),
      offers:JSON.stringify(Object.values(w.state.offers)),claims:JSON.stringify(claims),crops:JSON.stringify(crops)}
    }
    const frame=patch(c,base,shared,now)
    if(c.rev!==revision){frame.edits=w.editsSince(c.rev);c.rev=revision}
    send(c.ws,frame)
    continue
   }
   if(tick&&this.frame%2)continue
   send(c.ws,{kind:'state',drops:w.state.drops,me:c.p,offers:Object.values(w.state.offers),peers,time,pool,claims,crops,foes,revision,edits:c.rev===revision?undefined:edits})
   c.rev=revision
  }
 }
}
