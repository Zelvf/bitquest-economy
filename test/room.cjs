const WS=require('ws'),assert=require('node:assert/strict')
const origin='http://127.0.0.1:18771',url=origin.replace('http','ws')+'/play'
const wait=n=>new Promise(r=>setTimeout(r,n))
const sockets=[]
async function run(){
 try{
 for(let i=0;i<8;i++){
  const s=new WS(url,{origin})
  sockets.push(s)
  s.on('error',e=>{s.failure=e})
  s.on('open',()=>s.send(JSON.stringify({kind:'join',action:'register',password:crypto.randomUUID(),stream:1,world:'Ridge',username:'Room'+crypto.randomUUID().slice(0,8)})))
  s.on('message',raw=>{
   const m=JSON.parse(raw)
   if(m.kind==='name')s.failure=Error(m.error)
   if(m.kind==='welcome')s.id=m.id
   if(m.kind!=='motion')return
   if(m.me)assert.equal(m.me.id,s.id)
   if(m.roster)for(const row of m.roster)assert.deepEqual(Object.keys(row).sort(),['gear','id','username'])
   s.players=m.players;s.frames++;s.bytes+=raw.length
  })
  await wait(100)
 }
 // Start measuring frames only after all eight registrations have completed.
 const deadline=Date.now()+15000
 while(sockets.some(s=>s.players?.length!==8)&&Date.now()<deadline){
  const failed=sockets.find(s=>s.failure)
  if(failed)throw failed.failure
  await wait(50)
 }
 for(const [i,s] of sockets.entries()){
  assert.equal(s.players.length,8)
  s.frames=s.bytes=0
  s.send(JSON.stringify({kind:'input',yaw:i*.1,pitch:0,slot:0,w:true}))
 }
 await wait(4000)
 for(const s of sockets){
  assert.equal(s.players.length,8)
  assert.ok(s.frames>=60)
 }
 console.log('Eight clients · updates/s',sockets.map(s=>s.frames/4),'· bytes/s each',sockets[0].bytes/4)
 }finally{for(const s of sockets)s.close()}
}
run()
