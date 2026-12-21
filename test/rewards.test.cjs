const t=require('node:test'),a=require('node:assert/strict'),bs58=require('bs58').default
const {mode,challenge,authorize,complete,demoAddress,address}=require('../rewards.js')
const {makeWorld}=require('../rules.js'),{chooseName}=require('../identity.js')
const practice={REWARD_MODE:'practice'}
function miner(){
 const w=makeWorld(),p=w.join(1),slot=w.active.get(1)
 Object.assign(p,{username:'Miner',yaw:-.59,pitch:-.33})
 return {w,p,slot}
}
t('unique names and legacy users',()=>{
 a.ok(chooseName(null,'a',[]).error)
 a.ok(chooseName(null,'Alice',[{username:'ALICE'}]).error)
 a.equal(chooseName({username:'Amy'},'Alice',[]).username,'Amy')
})
t('ore pays once, remains gone after reload, cannot be placed or bought',async()=>{
 const {w,p,slot}=miner()
 p.coins=9000
 const m={amount:200,dest:demoAddress}
 await a.rejects(challenge(slot,m,practice,false))
 a.match(w.apply(p,'act'),/200 mined/)
 a.equal(p.mined,200);a.equal(p.coins,9000);a.equal(p.inv[20],undefined)
 const copy=makeWorld(0,JSON.parse(JSON.stringify(w.state)))
 a.equal(copy.map.solid(-2,5,11),0)
 a.equal(copy.join(1).mined,200)
 const c=await challenge(slot,m,practice,false)
 const proof={nonce:c.nonce,practice:true}
 const order=await authorize(slot,proof,practice)
 await a.rejects(authorize(slot,proof,practice))
 complete(w.state,p,order,{simulation:true})
 a.equal(p.mined,0);a.equal(p.coins,9000)
 a.throws(()=>address('bc1qexample'));a.throws(()=>address(demoAddress.slice(0,-1)+'q'))
})
const key=n=>bs58.encode(new Uint8Array(32).fill(n))
const owner=key(1),mint=key(2),receiver=key(3),sig=bs58.encode(new Uint8Array(64).fill(5))
const env={REWARD_MODE:'devnet',SOLANA_RPC_URL:'https://devnet.invalid',BITQUEST_MINT:mint,DEVNET_RECEIVER:receiver}
t('finalized devnet transfer, split token holdings, sender, memo, amount, mint and replay checks',async()=>{
 const {p,slot}=miner();p.mined=1000
 let c,broken=''
 const req=async(url,{body})=>{
  const {method}=JSON.parse(body)
  const acct=i=>({pubkey:key(i),account:{owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',data:{parsed:{info:{mint:broken==='mint'?key(4):mint,owner,state:'initialized',tokenAmount:{amount:broken==='poor'?'499999999999':'500000000000',decimals:6}}}}}})
  const result=method==='getGenesisHash'?(broken==='network'?'mainnet':'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'):method==='getTokenAccountsByOwner'?{context:{slot:52},value:[acct(5),acct(6)]}:{
   slot:51,meta:{err:broken==='failed'?{}:null,preBalances:[0],postBalances:[c.lamports]},
   transaction:{signatures:[sig],message:{accountKeys:[{pubkey:receiver},{pubkey:owner,signer:broken!=='owner'}],instructions:[
    {programId:'11111111111111111111111111111111',parsed:{type:'transfer',info:{source:owner,destination:broken==='dest'?mint:receiver,lamports:c.lamports+(broken==='amount'?1:0)}}},
    {programId:'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',parsed:broken==='memo'?'other':c.ref}]}}}
  return {ok:true,json:async()=>({result,id:1})}
 }
 a.equal(mode({...practice,BITQUEST_MINT:mint}),'disabled')
 const m={amount:500,owner,dest:demoAddress}
 c=await challenge(slot,m,env,false,req)
 const proof={nonce:c.nonce,signature:sig}
 for(broken of ['poor','network','memo','mint','owner','amount','dest','failed'])await a.rejects(authorize(slot,proof,env,req))
 broken=''
 a.equal((await authorize(slot,proof,env,req)).amount,500)
 await a.rejects(authorize(slot,proof,env,req))
})
t('Helius read-only preflight isolates mainnet from practice and devnet',async()=>{
 const {mainnetRead}=require('../rewards.js')
 const cfg={...practice,HELIUS_MAINNET_RPC_URL:'https://mainnet.helius-rpc.com/',BITQUEST_MAINNET_MINT:mint}
 const methods=[]
 const request=async(url,{body})=>{
  const {method,params}=JSON.parse(body)
  methods.push(method)
  const result=method==='getGenesisHash'?'5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d':method==='getSlot'?100:{
   context:{slot:101},value:[{pubkey:key(6),account:{owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',data:{parsed:{info:{owner:params[0],mint:params[1].mint,state:'initialized',tokenAmount:{decimals:6,amount:'1000000000000'}}}}}}]}
  return {ok:true,json:async()=>({result,id:1})}
 }
 a.equal(mode(cfg),'practice')
 await a.rejects(mainnetRead({...cfg,BITQUEST_MAINNET_MINT:''},owner,request))
 a.equal((await mainnetRead(cfg,undefined,request)).slot,100)
 a.equal((await mainnetRead(cfg,owner,request)).meetsMinimum,true)
 a.deepEqual(methods,['getGenesisHash','getSlot','getGenesisHash','getTokenAccountsByOwner'])
})
t('100 new ore blocks reach 0.0002 BTC and existing balances retain their original amount',()=>{
 const {w,p}=miner()
 a.equal(Mining.btc(50),'0.0000005 BTC')
 a.equal(Mining.btc(200),'0.000002 BTC')
 a.equal(Mining.btc(400),'0.000004 BTC')
 for(let i=0;i<100;i++){
  w.map.put(-2,5,11,20)
  w.state.time+=1
  a.match(w.apply(p,'act'),/200 mined/)
 }
 a.equal(p.mined,20000)
 a.equal(Mining.btc(p.mined),'0.0002 BTC')
 const old=JSON.parse(JSON.stringify(w.state))
 delete old.blockReward
 old.minePool=49950;old.players[1].mined=50
 const loaded=makeWorld(0,old)
 a.equal(loaded.join(1).mined,50)
 a.equal(loaded.state.minePool,999*200)
 a.equal(makeWorld(0,loaded.state).state.minePool,999*200)
})
