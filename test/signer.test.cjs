const test=require('node:test'),a=require('node:assert/strict')
const {newWallet,signTest,simulate}=require('../signer/transaction.js')
const {demoAddress}=require('../rewards.js')
const {bitcoinHeight,testReceipt}=require('../bitcoin.js')
test('PublicNode is pinned to a read-only chain query and rejects wrong networks',async()=>{
 const query=chain=>async(url,req)=>{
  a.equal(url,'https://bitcoin-rpc.publicnode.com')
  a.deepEqual(JSON.parse(req.body),{jsonrpc:'2.0',id:1,method:'getblockchaininfo',params:[]})
  return Response.json({result:{chain,initialblockdownload:false,blocks:123}})
 }
 a.equal(await bitcoinHeight(query('main')),123)
 await a.rejects(bitcoinHeight(query('test')))
})
test('Signer accepts only test addresses and bounded integer amounts, returns no key or raw bytes',async()=>{
 const m={dest:demoAddress,amount:50}
 const first=simulate(m)
 a.deepEqual(Object.keys(first).sort(),['reference','simulation','verified'])
 a.notEqual(first.reference,simulate(m).reference)
 for(const amount of [0,-1,1.2,50001,'500'])a.throws(()=>simulate({...m,amount}))
 a.throws(()=>simulate({...m,dest:'bc1qexample'}))
 const env={TEST_SIGNER:{idFromName:x=>x,get:()=>({fetch:async()=>Response.json({...first,verified:false})})}}
 await a.rejects(testReceipt(env,m))
})
test('Bitcoin Core accepts a signed disposable regtest spend, without broadcasting it',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path')
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bitquest-sign-'))
 let lab
 try{
  lab=await require('../lab.cjs').startLab(dir)
  const wallet=newWallet()
  const txid=await lab.cli('faucet','sendtoaddress','address='+wallet.output.address,'amount=0.00001000','fee_rate=2')
  const tx=await lab.cli(null,'getrawtransaction',txid,'1')
  const index=tx.vout.find(o=>o.scriptPubKey.address===wallet.output.address).n
  const {raw,id}=signTest(wallet,{txid,index},demoAddress,500)
  const hex=Buffer.from(raw).toString('hex')
  const [check]=await lab.cli(null,'testmempoolaccept',[hex])
  a.equal(check.txid,id);a.equal(check.allowed,true,check['reject-reason'])
  a.equal((await lab.cli(null,'getrawmempool')).includes(id),false)
  await lab.verify()
 }finally{if(lab)await lab.close();fs.rmSync(dir,{recursive:true,force:true})}
})
