const test=require('node:test'),a=require('node:assert/strict')
const {hold,decide}=require('../review.js'),{demoAddress}=require('../rewards.js')
const {page}=require('../admin/page.js')
for(const action of ['reject','approve'])test('Persistent review '+action,()=>{
 const order={id:1,ref:'BQ-'+crypto.randomUUID(),method:'practice',amount:50,dest:demoAddress}
 const s={journal:[],players:{1:{id:1,mined:70,entries:[],username:'Example'}}}
 const p=s.players[1]
 for(const invalid of [{id:2},{amount:71},{amount:-2},{method:'mainnet'},{dest:'bc1q'}])a.throws(()=>hold(s,p,{...order,...invalid}))
 hold(s,p,order)
 a.equal(p.mined,20)
 a.throws(()=>hold(s,p,{...order,amount:10}))
 const saved=JSON.parse(JSON.stringify(s)),q=saved.players[1]
 a.equal(decide(saved,q,'other',action),false)
 a.throws(()=>decide(saved,q,order.ref,'approve'))
 q.mined+=50
 a.equal(decide(saved,q,order.ref,action,{simulation:true,testReference:'a'.repeat(64)}),true)
 a.equal(decide(saved,q,order.ref,'reject'),false)
 a.equal(q.mined,action==='reject'?120:70)
 a.equal(saved.reviewHistory.length,1)
 a.equal(q.pendingReward,undefined)
 a.equal(saved.journal.length,2)
 a.ok(!page([{...saved.reviewHistory[0],name:'<img>'}]).includes('<img>'))
})
