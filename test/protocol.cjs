const WS=require('ws'),assert=require('node:assert/strict')
const origin=new URL(process.argv[2]).origin,url=origin.replace(/^http/,'ws')+'/play'
const wait=n=>new Promise(r=>setTimeout(r,n))
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await wait(60)}throw Error('Timed out')}
async function join(world){
 const socket=new WS(url,{origin})
 socket.on('open',()=>socket.send(JSON.stringify({kind:'join',action:'register',password:crypto.randomUUID(),world,username:'Tester'+crypto.randomUUID().slice(0,7)})))
 socket.on('message',raw=>{const m=JSON.parse(raw);socket[m.kind]=m})
 await until(()=>socket.state);return socket
}
;(async()=>{
 const res=await fetch(origin+'/play')
 assert.equal(res.status,426)
 const bad=new WS(url,{origin:'https://example.invalid'})
 await new Promise((resolve,reject)=>{bad.once('error',()=>resolve());bad.once('open',()=>reject(Error('Origin accepted')))})
 const one=await join('Ridge'),two=await join('Ridge')
 async function order(socket,fields){
  await wait(225);delete socket.result
  socket.send(JSON.stringify({kind:'economy',...fields}))
  await until(()=>socket.result)
  return socket.result.text
 }
 const d={action:'deposit',amount:500,seq:1}
 if(one.welcome.rewardMode==='mainnet-read-only'){
  assert.match(await order(one,d),/locked/)
  assert.match(await order(one,{action:'withdraw',amount:500,seq:1}),/locked/)
  assert.equal(one.state.me.coins,0)
  assert.ok(!two.state.peers.some(x=>x.token||x.entries||x.coins||x.inv))
  for(const s of [one,two])s.close(1000)
  console.log('PASS legacy client, origin, upgrade, locked transfers and peer privacy')
  return
 }
 assert.match(await order(one,d),/confirmed/)
 assert.match(await order(one,d),/processed/)
 assert.match(await order(one,{action:'withdraw',seq:2,amount:501}),/Insufficient/)
 assert.match(await order(one,{action:'pay',seq:2,to:two.state.me.id,amount:200}),/Sent/)
 await until(()=>two.state.me.coins===200)
 assert.equal(one.state.me.coins,300)
 assert.ok(!two.state.peers.some(x=>x.token||x.entries||x.coins||x.inv))
 for(const s of [one,two])s.close(1000)
 console.log('PASS origin, upgrade, duplicate prevention, overspending, payments, peer privacy')
})().catch(e=>{console.error(e);process.exit(1)})
