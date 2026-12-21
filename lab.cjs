'use strict'
// Dedicated local, persistent regtest chain. Never load a user's Bitcoin data.
const path=require('node:path'),fs=require('node:fs')
const {spawn}=require('node:child_process')

const QR=require('qrcode')
const assert=require('node:assert/strict')
const bin=process.env.BITQUEST_CORE_BIN||path.resolve(__dirname,'../../work/core32/bitcoin-32.1/bin')
async function freePort(){
 const server=require('node:net').createServer()
 server.listen(0,'127.0.0.1')
 await require('node:events').once(server,'listening')
 const port=String(server.address().port)
 await new Promise(r=>server.close(r))
 return port
}
async function startLab(root){
 const port=await freePort()
 const dir=path.join(root,'private-core');fs.mkdirSync(dir,{recursive:true,mode:0o700})
 fs.chmodSync(dir,0o700)
 const common=['-regtest','-conf=/dev/null','-datadir='+dir,'-rpcport='+port]
 const proc=spawn(path.join(bin,'bitcoind'),[...common,'-rpcbind=127.0.0.1','-rpcallowip=127.0.0.1','-listen=0','-listenonion=0','-networkactive=0','-connect=0','-dnsseed=0','-fixedseeds=0','-natpmp=0','-server=1','-printtoconsole=0','-dbcache=64'],{stdio:['ignore','ignore','pipe']})
 let failed=false
 proc.on('error',()=>{failed=true})
 proc.stderr.on('data',b=>console.error(b.toString().slice(0,240)))
 const stopped=new Promise(resolve=>proc.on('close',resolve))
 async function cli(wallet,method,...params){
 if(failed||proc.exitCode!==null)throw Error('Private node unavailable')
 const auth=fs.readFileSync(path.join(dir,'regtest','.cookie'),'utf8').trim()
 const paramsTyped=params.map(v=>typeof v==='string'&&/^\d+(\.\d+)?$/.test(v)?Number(v):v)
 const args=method==='sendtoaddress'?Object.fromEntries(params.map(v=>v.split('='))):paramsTyped
 if(method==='sendtoaddress'){args.amount=Number(args.amount);args.fee_rate=Number(args.fee_rate)}
 const url='http://127.0.0.1:'+port+(wallet?'/wallet/'+encodeURIComponent(wallet):'/')
 const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(method==='generatetoaddress'?60000:10000),
  headers:{Authorization:'Basic '+Buffer.from(auth).toString('base64'),'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:args})})
 const body=await res.json()
 if(!res.ok||body.error)throw Error('Core '+method+' failed ('+(body.error?.code||res.status)+')')
 return body.result
 }
 async function close(){
 if(proc.exitCode===null&&!failed)proc.kill('SIGTERM')
 await stopped

 }
 try{
 let info
 for(let i=0;i<150&&!failed&&proc.exitCode===null;i++){
 if(fs.existsSync(path.join(dir,'regtest','.cookie'))){try{info=await cli(null,'getblockchaininfo');break}catch{}}
 await new Promise(r=>setTimeout(r,120))
 }
 assert.equal(info?.chain,'regtest','Isolated regtest node did not start')
 const net=await cli(null,'getnetworkinfo')
 assert.equal(net.networkactive,false);assert.equal(net.connections,0)
 const sats=n=>Math.round(n*1e8)
 async function verify(){
  const [chain,network]=await Promise.all([cli(null,'getblockchaininfo'),cli(null,'getnetworkinfo')])
  assert.equal(chain.chain,'regtest');assert.equal(network.networkactive,false);assert.equal(network.connections,0)
 }
 async function wallet(name){
  const names=(await cli(null,'listwalletdir')).wallets.map(x=>x.name)
  if(!names.includes(name))await cli(null,'createwallet',name)
  else if(!(await cli(null,'listwallets')).includes(name))await cli(null,'loadwallet',name)
  const labels=await cli(name,'listlabels')
  const addr=labels.includes('receipt')?Object.keys(await cli(name,'getaddressesbylabel','receipt'))[0]:await cli(name,'getnewaddress','receipt','bech32')
  assert.match(addr,/^bcrt1/);assert.equal((await cli(name,'getaddressinfo',addr)).ismine,true)
  return addr
 }
 const miner=await wallet('faucet')
 async function mine(n=1){await cli(null,'generatetoaddress',String(n),miner)}
 const count=await cli(null,'getblockcount')
 if(count<101)await mine(101-count)
 async function fund(name,amount){
  const address=await wallet(name)
  if(!await cli(name,'getreceivedbyaddress',address,'0')){
   await verify()
   await cli('faucet','sendtoaddress','address='+address,'amount='+(amount/1e8).toFixed(8),'fee_rate=2')
  }
  if(!await cli(name,'getreceivedbyaddress',address,'1'))await mine()
  assert.ok(sats(await cli(name,'getreceivedbyaddress',address,'1'))>=amount)
  return address
 }
 // 1,000 reward sats plus a separate 100,000 sat fee allowance.
 await fund('vault',101000)
 await fund('mining',150000)
 const cache=new Map()
 async function identity(id){
  assert.ok(Number.isSafeInteger(id)&&id>0&&id<=64)
  if(cache.has(id))return cache.get(id)
  const name='player-'+id,external=await fund(name,100000),label='P'+id
  const deposit=(await cli('vault','listlabels')).includes(label)?Object.keys(await cli('vault','getaddressesbylabel',label))[0]:await cli('vault','getnewaddress',label,'bech32')
  assert.match(deposit,/^bcrt1/)
  const qr=await QR.toDataURL(deposit,{margin:2,width:160})
  const result={name,external,deposit,qr}
  cache.set(id,result);return result
 }
 async function balance(name){return sats(await cli(name,'getbalance','*','1'))}
 async function details(id){
  const {name,external,deposit,qr}=await identity(id)
  return {external,deposit,qr,outside:await balance(name),vault:await balance('vault')}
 }
 async function transfer(order,save,recover=false){
  const {id,action,amount,ref}=order
  assert.ok(['deposit','withdraw'].includes(action)&&Number.isSafeInteger(amount)&&amount>=500&&amount<=100000)
  await verify()
  const {name,external,deposit}=await identity(id)
  const incoming=action==='deposit',from=incoming?name:'vault',to=incoming?deposit:external,recipient=incoming?'vault':name
  assert.equal((await cli(recipient,'getaddressinfo',to)).ismine,true)
  if(!order.txid){
   if(recover){
    // Never resubmit an ambiguous send. Find the wallet's recorded transaction.
    const matches=(await cli(from,'listtransactions','*','100')).filter(x=>x.comment===ref&&x.category==='send')
    assert.equal(matches.length,1)
    order.txid=matches[0].txid
   }else{
    order.txid=await cli(from,'sendtoaddress','address='+to,'amount='+(amount/1e8).toFixed(8),'fee_rate=2','comment='+ref)
   }
   assert.match(order.txid,/^[a-f0-9]{64}$/);save()
  }
  const lookup=()=>cli(from,'gettransaction',order.txid)
  if((await lookup()).confirmations===0)await mine()
  const tx=await lookup(),credit=await cli(recipient,'gettransaction',order.txid)
  assert.ok(tx.confirmations>=1&&credit.confirmations>=1)
  assert.equal(tx.comment,ref);assert.equal(sats(tx.amount),-amount)
  assert.ok(credit.details.some(d=>d.category==='receive'&&d.address===to&&sats(d.amount)===amount))
  return {fee:-sats(tx.fee),txid:order.txid,block:tx.blockheight}
 }
 async function payout(order,save,recover=false){
  await verify()
  const to=require('./rewards.js').address(order.dest)
  assert.ok(Number.isSafeInteger(order.amount)&&order.amount>=500&&order.amount<=50000)
  assert.equal((await cli(null,'validateaddress',to)).isvalid,true)
  if(!order.txid){
   if(recover){
    const matches=(await cli('mining','listtransactions','*','100')).filter(x=>x.comment===order.ref&&x.category==='send')
    assert.equal(matches.length,1)
    order.txid=matches[0].txid
   }else{
    order.txid=await cli('mining','sendtoaddress','address='+to,'amount='+(order.amount/1e8).toFixed(8),'fee_rate=2','comment='+order.ref)
   }
   assert.match(order.txid,/^[a-f0-9]{64}$/);save()
  }
  const lookup=()=>cli('mining','gettransaction',order.txid)
  if((await lookup()).confirmations===0)await mine()
  const tx=await lookup()
  assert.ok(tx.confirmations>=1&&tx.comment===order.ref)
  assert.ok(tx.details.some(d=>d.category==='send'&&d.address===to&&sats(d.amount)===-order.amount))
  return {fee:-sats(tx.fee),txid:order.txid,block:tx.blockheight}
 }
 return {cli,details,transfer,payout,close,verify,balance}
 }catch(e){await close();throw e}
}
module.exports={startLab}
