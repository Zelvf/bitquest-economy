const test=require('node:test'),a=require('node:assert/strict')
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{DatabaseSync}=require('node:sqlite')
const {bech32}=require('bech32'),bs58=require('bs58').default
const {Payouts,payoutConfig,available}=require('../payouts.js')
const {verifyPayment}=require('../signer/vault.js')
const key=n=>bs58.encode(new Uint8Array(32).fill(n))
const owner=key(1),mint=key(2),receiver=key(3),signature=bs58.encode(new Uint8Array(64).fill(9))
const env={REWARD_MODE:'mainnet-read-only',PAYOUT_POLICY:'external-wallet-v1',BITQUEST_MAINNET_MINT:mint,SOLANA_MAINNET_RECEIVER:receiver,HELIUS_MAINNET_RPC_URL:'https://mainnet.helius-rpc.com/'}
test('mint and vault required, reservations count across worlds and hourly spend expires',()=>{
 a.equal(payoutConfig(env).active,false)
 const rows=[{name:'Miner',amount:2000,stage:'Awaiting signature'},{name:'miner',amount:5000,closed:5000,stage:'Confirmed'}]
 a.equal(available(rows,'Miner',3604999),13000)
 a.equal(available(rows,'Miner',3605000),18000)
 a.equal(available(rows,'Other',5000),20000)
})
test('isolated external wallet payout with mocked Solana ownership and real regtest confirmation',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bq-sign-')),save=global.fetch,db=new DatabaseSync(':memory:')
 let lab
 try{
  lab=await require('../lab.cjs').startLab(dir)
  const {cli}=lab
  const reg=await cli('faucet','getnewaddress','vault','bech32'),dst=await cli('faucet','getnewaddress','player','bech32')
  // Encoding changes only the network prefix. All actual inputs and transactions stay on regtest.
  const asMain=s=>bech32.encode('bc',bech32.decode(s).words)
  const vault=asMain(reg),dest=asMain(dst)
  const settings={...env,BTC_VAULT_ADDRESS:vault}
  a.equal(payoutConfig({...settings,BITQUEST_MAINNET_MINT:''}).active,false)
  const txid=await cli('faucet','sendtoaddress','address='+reg,'amount=0.00045000','fee_rate=2')
  const funding=await cli(null,'getrawtransaction',txid,1),index=funding.vout.find(o=>o.scriptPubKey.address===reg).n
  const [block]=await cli(null,'generatetoaddress',1,reg)
  const p={id:1,username:'Miner',mined:50000},w={name:'Vale',clients:new Map(),state:{players:{1:p}}},c={p,w}
  w.clients.set(1,c)
  const g={settings,ctx:{storage:{transactionSync:fn=>fn()}},room:()=>w,save(){},snapshot(){},
   sql:{exec:(stmt,...args)=>{const rows=db.prepare(stmt).all(...args);return {toArray:()=>rows}}}}
  const payouts=new Payouts(g)
  let proof,poor=false,wrongMemo=false,fee=1,sentBlock
  async function read(method,...args){
   if(method==='estimatesmartfee')return {feerate:fee/100000}
   if(method==='getrawtransaction')return cli(null,method,args[0],1,args[0]===txid?block:sentBlock)
   if(['gettxout','getblockcount'].includes(method))return cli(null,method,...args)
   throw Error('Unexpected method')
  }
  global.fetch=async(url,opts)=>{
   if(String(url).startsWith('http://127.0.0.1:'))return save(url,opts)
   const {method,params}=JSON.parse(opts.body)
   let result
   if(url==='https://bitcoin-rpc.publicnode.com')result=await read(method,...params)
   else{
    a.equal(url,env.HELIUS_MAINNET_RPC_URL)
    if(method==='getGenesisHash')result='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
    else if(method==='getTokenAccountsByOwner')result={context:{slot:42},value:[{pubkey:key(4),account:{owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',data:{parsed:{info:{state:'initialized',owner,mint,tokenAmount:{decimals:0,amount:poor?'999999':'1000000'}}}}}}]}
    else if(method==='getTransaction')result={slot:42,meta:{err:null,preBalances:[0],postBalances:[proof.lamports]},transaction:{signatures:[signature],message:{accountKeys:[{pubkey:receiver},{pubkey:owner,signer:true}],instructions:[
     {programId:'11111111111111111111111111111111',parsed:{type:'transfer',info:{destination:receiver,source:owner,lamports:proof.lamports}}},
     {programId:'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',parsed:wrongMemo?'wrong':proof.id}]}}}
    else throw Error('Unexpected lookup')
   }
   return {ok:true,json:async()=>({id:1,result})}
  }
  const open=()=>payouts.run('open',{dest,owner,amount:2000},c)
  await a.rejects(open()) // old balances never qualify
  p.payable={[mint]:2500}
  poor=true;await a.rejects(open());poor=false
  await open();await a.rejects(open())
  const id=p.payment.id
  a.equal(p.payable[mint],500)
  await a.rejects(payouts.run('approve',{id}))
  fee=4;await a.rejects(payouts.run('fund',{id,txid,index}));fee=1
  a.equal(p.payment.receiver,undefined)
  await payouts.run('fund',{id,txid,index})
  proof=p.payment
  a.equal(proof.receiver,receiver)
  wrongMemo=true;await a.rejects(payouts.run('proof',{id,signature},c));wrongMemo=false
  await payouts.run('proof',{id,signature},c)
  await a.rejects(payouts.run('proof',{id,signature},c))
  poor=true;await a.rejects(payouts.run('approve',{id}));poor=false
  await payouts.run('approve',{id})
  await a.rejects(payouts.run('reject',{id}))
  const row=payouts.rows()[0]
  const signed=await cli('faucet','walletprocesspsbt',row.plan.psbt)
  a.ok(signed.complete)
  const {hex}=await cli(null,'finalizepsbt',signed.psbt)
  await lab.verify()
  const sent=await cli(null,'sendrawtransaction',hex)
  ;[sentBlock]=await cli(null,'generatetoaddress',1,reg)
  await a.rejects(verifyPayment({...row,amount:2100},vault,sent,read))
  await payouts.run('submit',{id,txid:sent})
  const recovered=new Payouts(g)
  await recovered.run('confirm',{id})
  a.equal(p.payment.stage,'Confirmed')
  a.equal(recovered.rows()[0].actualFee,142)
  await a.rejects(recovered.run('confirm',{id}))
  await lab.verify()
 }finally{global.fetch=save;if(lab)await lab.close();db.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('dashboard offers one wallet handoff only after proof and approval',()=>{
 const {signing}=require('../admin/signing.js')
 const r={name:'Alice',id:'BTC-123',world:'Vale',stage:'Requested',dest:'bc1qexample',amount:2000}
 const cfg={payouts:{active:true,vault:true,min:2000,maxFee:500},payments:[r]}
 a.doesNotMatch(signing(cfg),/bitcoin:|Download PSBT/)
 r.stage='Verified'
 a.match(signing(cfg),/Approve for wallet signing/)
 a.doesNotMatch(signing(cfg),/bitcoin:|Download PSBT/)
 r.stage='Awaiting signature'
 a.match(signing(cfg),/bitcoin:bc1qexample\?amount=0.00002000/)
 a.match(signing(cfg),/Download PSBT/)
 a.doesNotMatch(signing({...cfg,paused:true}),/bitcoin:|Download PSBT/)
 r.stage='Confirming'
 a.doesNotMatch(signing(cfg),/bitcoin:|Download PSBT/)
})
