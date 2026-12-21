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
const {allowance}=require('../limits.js')
test('Rolling budget spans worlds, restarts and races, refund never consumes allowance',()=>{
 const states=[0,1].map(()=>({journal:[],players:{}})),t=4000000
 function pending(s,amount,username='Alex'){
  const p={username,mined:amount,id:1,entries:[]}
  hold(s,p,{id:1,ref:'BQ-'+crypto.randomUUID(),method:'practice',amount,dest:demoAddress})
  return p
 }
 const receipt={simulation:true,testReference:'a'.repeat(64)}
 const finish=(s,p,now,action='approve')=>decide(s,p,p.pendingReward.id,action,receipt,states,now)
 const [a1,b]=states
 a.throws(()=>pending(a1,20001))
 const first=pending(a1,12000),second=pending(b,8001)
 a.equal(finish(a1,first,t),true)
 a.equal(finish(b,second,t+1),'limit')
 a.equal(second.pendingReward.amount,8001)
 a.equal(finish(b,second,t+2,'reject'),true)
 a.equal(second.mined,8001)
 a.equal(finish(b,pending(b,8000),t+3),true)
 a.equal(allowance(states,'aLEX',t+4),0)
 a.equal(allowance(states,'Blair',t+4),20000)
 a.equal(finish(a1,pending(a1,20000,'Blair'),t+5),true)
 a.equal(allowance(states,'Blair',t+6),0)
 const restored=JSON.parse(JSON.stringify(states))
 a.equal(allowance(restored,"Alex",t+3599999),0)
 a.equal(allowance(restored,"Alex",t+3600000),12000)
 a.equal(allowance(restored,"Alex",t+3600003),20000)
 const html=page([{...b.reviewHistory[0],state:'Pending',remaining:0}],'',{limit:20000,remaining:0})
 a.ok(html.includes('Waiting for hourly allowance')&&!html.includes('Approve & sign test')&&html.includes('Reject'))
})
test('Old decisions migrate and 50-row dashboard truncation cannot reset budget',()=>{
 const t=4000000,s={journal:[],reviewHistory:[{name:'Alex',state:'Approved',amount:100,closed:t}]}
 for(let i=0;i<60;i++){
  const p={username:"Alex",mined:10,id:1,entries:[]},ref='BQ-'+crypto.randomUUID()
  hold(s,p,{id:1,ref,method:'practice',amount:10,dest:demoAddress})
  decide(s,p,ref,'approve',{simulation:true,testReference:'a'.repeat(64)},[s],t+i)
 }
 a.equal(s.reviewHistory.length,50)
 a.equal(allowance([s],"Alex",t+100),19300)
})
