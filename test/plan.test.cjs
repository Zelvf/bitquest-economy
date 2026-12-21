const test=require('node:test'),a=require('node:assert/strict')
const {Transaction}=require('@scure/btc-signer')
const {newWallet}=require('../signer/transaction.js')
const {unsignedBatch}=require('../signer/plan.js')
function fixture(){
 const wallet=newWallet()
 const input={network:'regtest',source:{sats:15000,txid:'ab'.repeat(32),index:0,confirmations:3,address:wallet.output.address},
 claims:[1,2].map(i=>({network:'regtest',kind:'approved-reward',player:'Miner'+i,id:'reward-0'+i,address:newWallet().output.address,sats:2500})),
 spentToday:0,spentHour:new Map([['miner1',0],['miner2',0]]),usedIds:new Set(),policy:{min:1000,max:3000,daily:8000,rate:1,maxFee:400}}
 return {wallet,input}
}
test('offline batch preserves exact outputs, change and fee',()=>{
 const {wallet,input}=fixture(),plan=unsignedBatch(input)
 const tx=Transaction.fromPSBT(plan.psbt)
 a.equal(tx.isFinal,false)
 a.equal(tx.outputsLength,3);a.equal(tx.fee,173n)
 a.equal(tx.getOutput(0).amount,2500n);a.equal(tx.getOutput(1).amount,2500n)
 a.equal(tx.getOutput(2).amount,9827n)
 a.equal(tx.sign(wallet.key),1);tx.finalize()
 a.ok(tx.vsize<=plan.vbytes)
})
test('reject duplicate, stale, unfunded, practice and over-budget requests',()=>{
 const {input}=fixture()
 for(const update of [
 {usedIds:new Set(['reward-01'])},{claims:[input.claims[0],input.claims[0]]},
 {network:'mainnet'},{policy:null},{spentToday:3000},{spentHour:undefined},{spentHour:-1},{spentHour:new Map([['miner1',17501],['miner2',0]])},
 {policy:{...input.policy,maxFee:100}},{source:{...input.source,confirmations:0}},
 {source:{...input.source,sats:5400}},
 ...[{kind:'practice'},{network:'practice'},{sats:50},{sats:3001},{sats:1.5},{address:'fake'}].map(c=>({claims:[{...input.claims[0],...c}]}))
 ])a.throws(()=>unsignedBatch({...input,...update}))
})
test('isolated Core validates a two-player batch without broadcasting the payout',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bq-plan-'))
 let lab
 try{
  lab=await require('../lab.cjs').startLab(dir)
  const {wallet,input}=fixture()
  const txid=await lab.cli('faucet','sendtoaddress','address='+wallet.output.address,'amount=0.00015000','fee_rate=2')
  const prev=await lab.cli(null,'getrawtransaction',txid,'1')
  const index=prev.vout.find(o=>o.scriptPubKey.address===wallet.output.address).n
  await lab.cli(null,'generatetoaddress',1,newWallet().output.address)
  const out=await lab.cli(null,'gettxout',txid,index)
  Object.assign(input.source,{txid,index,confirmations:out.confirmations,sats:Math.round(out.value*1e8)})
  const plan=unsignedBatch(input)
  const tx=Transaction.fromPSBT(plan.psbt)
  tx.sign(wallet.key);tx.finalize()
  const [result]=await lab.cli(null,'testmempoolaccept',[Buffer.from(tx.extract()).toString('hex')])
  a.equal(result.allowed,true,result['reject-reason'])
  a.equal((await lab.cli(null,'getrawmempool')).includes(tx.id),false)
  await lab.verify()
 }finally{if(lab)await lab.close();fs.rmSync(dir,{recursive:true,force:true})}
})
test('separate players can each receive the hourly maximum, duplicates across outputs cannot',()=>{
 const {input}=fixture()
 input.source.sats=50000
 input.policy.max=20000;input.policy.daily=50000
 for(const c of input.claims)c.sats=20000
 a.equal(unsignedBatch(input).paid,40000)
 input.claims[1].player='MINER1'
 a.throws(()=>unsignedBatch(input),/Hourly player/)
})
