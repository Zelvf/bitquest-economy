const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {createServer}=require('../server.cjs'),{submit,reconcile}=require('../settlement.cjs'),{reserve}=require('../economy.js')
test('Private Core · confirmed deposits, withdrawals, restart, rejected orders and crash recovery',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bq-test-'))
 let app
 try{
 app=await createServer({dir})
 const {lab}=app,w=app.worlds.get('Vale'),s=w.state,p=w.join(1),b=w.join(2)
 s.next=3
 const save=()=>{w.changed=true}
 const send=(action,amount,seq=1,extra={})=>submit(s,p,{action,amount,seq,...extra},lab,save)
 await lab.verify()
 const info=await lab.details(1),other=await lab.details(2)
 a.notEqual(info.deposit,other.deposit);a.match(info.deposit,/^bcrt1/);a.equal(info.outside,100000)
 await a.rejects(send('deposit',500,1,{dest:other.external}))
 await a.rejects(send('deposit',100000));await a.rejects(send('withdraw',500))
 await send('deposit',5000);a.equal(p.coins,5000)
 const receipt=p.entries[0];a.ok(receipt.fee>0);a.match(receipt.txid,/^[0-9a-f]{64}$/)
 a.equal((await lab.details(1)).outside,95000-receipt.fee)
 await a.rejects(send('deposit',5000));a.equal(p.coins,5000)
 await send('pay',1500,2,{to:2})
 await submit(s,b,{action:'withdraw',amount:1000,seq:1},lab,save)
 a.equal((await lab.details(2)).outside,101000)
 a.equal(b.coins,500);a.equal(await lab.balance('vault'),reserve(s)+100000-s.fees)
 const {challenge,authorize}=require('../rewards.js')
 p.username='Miner';p.mined=500
 const env={REWARD_MODE:'practice'},slot=w.active.get(1)
 const c=await challenge(slot,{dest:other.external,amount:500},env,true)
 const approved=await authorize(slot,{nonce:c.nonce,practice:true},env)
 s.pending={...approved,action:'mining'}
 await reconcile(s,lab,save,false)
 a.equal(p.mined,0);a.equal((await lab.details(2)).outside,101500)
 a.equal(p.entries[0].destination,other.external)
 a.equal((await lab.cli('mining','gettransaction',p.entries[0].txid)).confirmations,1)
 s.pending={id:1,action:'withdraw',amount:600,ref:'bq-1-3',seq:3}
 await lab.transfer(s.pending,save)
 delete s.pending.txid
 await a.rejects(send('withdraw',600,3))
 await app.stop();app=null
 app=await createServer({dir})
 const state=app.worlds.get('Vale').state
 a.equal(state.players[1].coins,2900);a.equal(state.players[1].seq,3);a.equal(state.pending,undefined)
 a.equal(await app.lab.balance('vault'),reserve(state)+100000-state.fees)
 a.equal((await app.lab.details(1)).outside,95600-receipt.fee)
 await reconcile(state,app.lab,save)
 a.equal(state.players[1].coins,2900)
 a.equal((await app.lab.cli(null,'getrawmempool')).length,0)
 }finally{if(app)await app.stop();fs.rmSync(dir,{recursive:true,force:true})}
})
