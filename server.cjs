const {mode,challenge,authorize}=require('./rewards.js')
const settings={REWARD_MODE:'practice',...process.env}
const {Accounts}=require('./accounts.js')
const {DatabaseSync}=require('node:sqlite')
const {chat,inventory}=require('./messages.js')
'use strict'
const {WebSocketServer}=require('ws')
const fs=require('node:fs'),path=require('node:path'),http=require('node:http')
const {makeWorld}=require('./rules.js')
const {submit,reconcile}=require('./settlement.cjs')


async function createServer({dir=path.join(__dirname,'data')}={}){
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const lab=await require('./lab.cjs').startLab(dir)
 try{
 const db=new DatabaseSync(path.join(dir,'accounts.sqlite'))
 const accounts=new Accounts({exec(q,...params){
  const rows=db.prepare(q).all(...params)
  return {toArray:()=>rows}
 }},true)
 const worlds=new Map()
 for(const name of ['Vale']){
 const file=path.join(dir,name+'.json')
 const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):undefined
 const w=makeWorld(0,prior)
 w.name=name;w.file=file;w.state.visitors??={};w.clients=new Map();worlds.set(name,w)
 await reconcile(w.state,lab,()=>save(w))
 const expected=require('./economy.js').reserve(w.state)+100000-w.state.fees
 if(await lab.balance('vault')!==expected)throw Error('Regtest vault mismatch. Keep world and private-core data together.')
 }
 function save(w){w.changed=true;persist(w)}
 function persist(w){
 if(!w.file||!w.changed)return
 fs.writeFileSync(w.file+'.tmp',JSON.stringify(w.state),{mode:0o600,flush:true})
 fs.renameSync(w.file+'.tmp',w.file);w.changed=false
 }
 function host(){return '127.0.0.1:'+server.address().port}
 const server=http.createServer((req,res)=>{
 const files={'/cavern.webp':'cavern.webp','/game':'game.html','/frontier.webp':'frontier.webp','/landing.js':'landing.js','/docs':'docs.html','/docs.js':'docs.js','/mining.js':'mining.js','/movement.js':'movement.js','/motion.js':'motion.js','/pack.js':'pack.js','/panels.js':'panels.js','/icon.svg':'icon.svg','/':'index.html','/terrain.js':'terrain.js','/wallet.js':'wallet.js','/client.js':'client.js','/render.js':'render.js'}
 const route=req.url.split('?')[0]
 if(req.headers.host!==host()||req.method!=='GET'||!Object.hasOwn(files,route)){res.writeHead(404);res.end();return}
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://"+host()+"; frame-ancestors 'none'; base-uri 'none'")
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Type',route==='/icon.svg'?'image/svg+xml':route.endsWith('.webp')?'image/webp':(route==='/'||route==='/game'||route==='/docs')?'text/html; charset=utf-8':'text/javascript; charset=utf-8')
 res.end(fs.readFileSync(path.join(__dirname,'public',files[route])))
 })
 const sockets=new WebSocketServer({noServer:true,maxPayload:4096,perMessageDeflate:false})
 server.on('upgrade',(req,sock,head)=>{
 if(req.url!=='/play'||req.headers.host!==host()||req.headers.origin!=='http://'+host()||sockets.clients.size>=20)return sock.destroy()
 sockets.handleUpgrade(req,sock,head,ws=>sockets.emit('connection',ws))
 })
 function send(ws,data){if(ws.readyState===1)ws.send(JSON.stringify(data))}
 function snapshot(w){
 const {time,pool,claims,crops,foes,edits,revision}=w.state
 const peers=Array.from(w.active.values(),({p})=>({id:p.id,username:p.username,x:p.x,y:p.y,z:p.z,hp:p.hp,gear:p.gear,yaw:p.yaw,sneak:p.sneak}))
 for(const [id,ws] of w.clients){
 if(ws.bufferedAmount>262144)continue
 const me=w.active.get(id).p
 send(ws,{kind:'state',drops:w.state.drops,me,offers:Object.values(w.state.offers),peers,time,pool,claims,crops,foes,revision,edits:ws.rev===revision?undefined:edits})
 ws.rev=revision
 }
 }
 async function transact(w,p,ws,m){
 const reply=(text,info)=>send(ws,{kind:'result',text,info})
 if(w.busy)return reply('Test node busy. Try again shortly.')
 if(w.state.pending)return reply('Unresolved transaction. Restart the lab to reconcile.')
 w.busy=true
 try{
  const message=await submit(w.state,p,m,lab,()=>save(w))
  snapshot(w)
  const info=['info','withdraw','deposit'].includes(m.action)?await lab.details(p.id):undefined
  reply(message,info)
 }catch(e){
  if(w.state.pending)reply('Unresolved transaction. Restart the lab to reconcile.')
  else reply(e.code?'Test wallet unavailable':e.message.slice(0,110))
 }finally{w.busy=false}
 }
 async function reward(w,slot,ws,m){
  w.busy=true
  try{
   if(w.state.pending)throw Error('Pending order. Restart to reconcile.')
   if(m.kind==='requestReward')return send(ws,await challenge(slot,m,settings,true))
   const order=await authorize(slot,m,settings)
   if(w.clients.get(slot.p.id)!==ws)return
   w.state.pending={...order,action:'mining'}
   save(w)
   const text=await reconcile(w.state,lab,()=>save(w),false)
   snapshot(w);send(ws,{kind:'rewardDone',text})
  }catch(e){send(ws,{kind:'rewardError',text:w.state.pending?'Pending payment. Restart to reconcile.':e.message})}
  finally{w.busy=false}
 }
 sockets.on('connection',ws=>{
 let w,slot,checking=false,remaining=90,windowStart=Date.now()
 const hello=setTimeout(()=>ws.close(1008),180000)
 ws.on('error',()=>ws.terminate())
 ws.on('close',()=>{
 clearTimeout(hello)
 if(!slot||w.clients.get(slot.p.id)!==ws)return
 w.changed=true
 w.clients.delete(slot.p.id);w.active.delete(slot.p.id);persist(w);snapshot(w)
 })
 ws.on('message',raw=>{
 let m;try{m=JSON.parse(raw)}catch{return ws.close(1008)}
 if(!m||typeof m!=='object')return
 if(Date.now()-windowStart>=1000){windowStart=Date.now();remaining=90}
 if(--remaining<0)return ws.close(1008)
 if(!slot){
 if(m.kind!=='join'||!worlds.has(m.world))return ws.close(1008,'World unavailable')
 w=worlds.get(m.world)
 if(checking)return
 checking=true
 const live=()=>ws.readyState===1&&!slot
 accounts.authorize(m,[w],'local',live,({username,token,expires,id})=>{
 if(id&&w.clients.has(id)){
  const old=w.clients.get(id)
  old.close(1008,'Signed in elsewhere')
  w.clients.delete(id);w.active.delete(id)
 }
 ws.session=token;ws.expires=expires
 if(id===undefined)id=w.state.next++
 clearTimeout(hello);const fresh=!w.state.players[id],p=w.join(id)
 p.username=username
 if(fresh&&w.clients.size){
  const offset=[-1,1,-2,2,-3,3,-4].find(x=>!w.map.collide(x+.5,5,14.5)&&w.map.solid(x,4,14)&&![...w.active.values()].some(({p:b})=>Math.hypot(x+.5-b.x,14.5-b.z)<.85))
  if(offset!==undefined)p.x+=offset
 }
 slot=w.active.get(id);slot.last=Date.now()
 w.clients.set(id,ws);w.changed=true
 send(ws,{kind:'welcome',rewardMode:mode(settings),username:p.username,id,token,world:w.name,lab:true})
 save(w);snapshot(w)
 }).then(result=>{if(result?.error&&live())send(ws,{kind:'name',error:result.error})})
 .catch(()=>ws.close(1011,'Sign-in unavailable')).finally(()=>{checking=false})
 return
 }
 if(ws.readyState!==1||w.clients.get(slot.p.id)!==ws)return
 if(m.kind==='logout'){accounts.logout(ws.session);return ws.close(1008,'Signed out')}
 if(Date.now()>=ws.expires)return ws.close(1008,'Session expired')
 const p=slot.p
 w.changed=true
 if(['requestReward','checkReward'].includes(m.kind)){
 if(w.busy)return send(ws,{kind:'rewardError',text:'Wallet busy. Please retry.'})
 w.job=reward(w,slot,ws,m);return
 }
 if(m.kind==='chat'){
 const line=chat(slot,m)
 if(!line)return send(ws,{kind:'chatError'})
 for(const peer of w.clients.values())send(peer,line)
 }else if(m.kind==='inventory'){
 if(w.busy||w.state.pending)return send(ws,{kind:'inventory',error:'Wallet busy. Try again.'})
 const result=inventory(w,p,m)
 snapshot(w);send(ws,result)
 }else if(m.kind==='input'){
 if(!Number.isFinite(m.yaw)||!Number.isFinite(m.pitch)||absurd(m.yaw)||!Number.isInteger(m.slot)||m.slot<0||m.slot>=9)return
 p.yaw=m.yaw;p.pitch=Math.max(-1.52,Math.min(1.52,m.pitch));p.slot=m.slot
 slot.input={};for(const k of ['w','a','s','d','jump','run','sneak','held','using'])slot.input[k]=m[k]===true
 slot.last=Date.now()
 }else if(m.kind==='do'&&(['swap','drop','stack'].includes(m.action)||w.state.time>=slot.next)&&!w.busy&&!w.state.pending){
 slot.next=w.state.time+.045
 act(w,slot,ws,m.action)
 }else if(m.kind==='economy'){
 if(Date.now()<(slot.labNext||0))return send(ws,{kind:'result',text:'Wait a moment and retry.'})
 if(w.busy)return send(ws,{kind:'result',text:'Test node busy. Try again shortly.'})
 slot.labNext=Date.now()+50;w.job=transact(w,p,ws,m)
 }
 })
 })
 function absurd(n){return Math.abs(n)>1000000}
 function act(w,slot,ws,action){
 const text=w.apply(slot.p,action)
 if(text?.startsWith('Bitcoin ore ·'))save(w)
 if(text){snapshot(w);send(ws,{kind:'notice',text})}
 }
 let ticks=0
 const timer=setInterval(()=>{
 ticks++
 for(const ws of sockets.clients)if(Date.now()>=ws.expires)ws.close(1008,"Session expired")
 for(const w of worlds.values()){
 if(!w.clients.size)continue
 w.changed=true
 for(const s of w.active.values())if(Date.now()-s.last>400)s.input={}
 if(!w.busy&&!w.state.pending){
 w.tick()
 for(const [id,s] of w.active)if(s.input.held||s.input.using)act(w,s,w.clients.get(id),s.input.held?'act':'use')
 }
 snapshot(w);if(ticks%40===0)persist(w)
 }
 },50)
 async function stop(){
 clearInterval(timer)
 for(let w of worlds.values())persist(w)
 const drained=new Promise(r=>sockets.close(r))
 for(let ws of sockets.clients)ws.terminate()
 await drained;db.close()
 await new Promise(r=>server.close(r))
 await Promise.all([...worlds.values()].map(w=>w.job));await lab.close()
 }
 return {worlds,server,stop,lab}
 }catch(e){await lab.close();throw e}
}
module.exports={createServer}
if(require.main===module){
 ;(async()=>{
 const app=await createServer(),port=18762
 app.server.on('error',async e=>{console.error(e.message);await app.stop();process.exitCode=1})
 app.server.listen(port,'127.0.0.1',()=>{
 const url='http://127.0.0.1:'+port+'/'
 console.log('BitQuest private regtest · '+url+' · Ctrl+C to save and stop')
 if(process.argv.includes('--open'))require('node:child_process').spawn('open',[url],{stdio:['ignore','ignore','ignore']})
 })
 for(const sig of ['SIGTERM','SIGINT','SIGHUP'])process.once(sig,()=>app.stop().then(()=>process.exit()))
 })().catch(e=>{console.error(e.message);process.exitCode=1})
}
