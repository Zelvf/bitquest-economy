const {complete}=require('./rewards.js')
const {reserve,validate,settle,execute}=require('./economy.js')
const assert=require('node:assert/strict')
async function reconcile(s,lab,save,recover=true){
 if(!s.pending)return
 const order=s.pending,p=s.players[order.id]
 if(order.action==='mining'){
  const receipt=await lab.payout(order,save,recover)
  complete(s,p,order,receipt)
  delete s.pending;save()
  return 'Bitcoin Core confirmed the regtest withdrawal.'
 }
 assert.equal(order.seq,(p.seq||0)+1)
 const receipt=await lab.transfer(order,save,recover)
 const delta=order.action==='deposit'?order.amount:-order.amount-receipt.fee
 assert.equal(await lab.balance('vault'),reserve(s)+100000-s.fees+delta)
 assert.ok(s.fees+(order.action==='withdraw'?receipt.fee:0)<=100000)
 const message=settle(s,p,order,receipt)
 delete s.pending;save()
 return message
}
async function submit(s,p,m,lab,save){
 if(m.action==='info')return ''
 validate(s,p,m)
 if(!['deposit','withdraw'].includes(m.action)){
  const message=execute(s,p,m)
  save();return message
 }
 const info=await lab.details(p.id)
 assert.equal(info.vault,reserve(s)+100000-s.fees)
 if(m.action==='deposit'&&info.outside<m.amount+1000)throw Error('Leave 1,000 test sats for network fees')
 if(m.action==='withdraw'&&s.fees>99000)throw Error('Fee reserve exhausted')
 s.pending={id:p.id,seq:m.seq,action:m.action,amount:m.amount,ref:'bq-'+p.id+'-'+m.seq}
 save()
 return reconcile(s,lab,save,false)
}
module.exports={submit,reconcile}
