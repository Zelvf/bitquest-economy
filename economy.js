import './public/pack.js'
// All amounts are integer regtest sats. Only the server can settle an order.
export const goods={'1':'Turf','2':'Soil','3':'Stone','5':'Logs','7':'Amber','10':'Boards','14':'Copper ore','15':'Crystal','17':'Copper bar',grain:'Grain',meal:'Loaf',seeds:'Seeds'}
function check(ok,message){if(!ok)throw Error(message)}
const integer=(n,max=100000)=>Number.isSafeInteger(n)&&n>0&&n<=max
export function setup(s){
 s.offers??={};s.serial??=0;s.journal??=[];s.fees??=0
}
export function record(s,p,n,memo,extra={}){
 const entry={delta:n,memo,at:Date.now(),...extra}
 p.entries.unshift(entry);p.entries.length=Math.min(p.entries.length,40)
 s.journal.push({...entry,player:p.id})
 // Keep the SQLite world row bounded. Balances and sequence numbers never expire.
 if(s.journal.length>1000)s.journal.splice(0,100)
}
export function reserve(s){
 return s.pool+Object.values(s.players).reduce((n,p)=>n+p.coins,0)
}
export function validate(s,p,m){
 check(!s.pending,'Transfer pending. Please wait.')
 check(Number.isSafeInteger(m.seq)&&m.seq===(p.seq||0)+1,'Order already processed or out of date')
 check(!['address','dest','toAddress','network','txid'].some(k=>Object.hasOwn(m,k)),'Only the linked test wallet is allowed')
 if(['deposit','withdraw'].includes(m.action)){
  check(integer(m.amount)&&m.amount>=500,'Use 500 to 100,000 whole test sats')
  if(m.action==='withdraw')check(p.coins>=m.amount,'Insufficient game balance')
 }
}
export function settle(s,p,m,receipt){
 const incoming=m.action==='deposit',n=incoming?m.amount:-m.amount
 p.coins+=n;p.seq=m.seq
 if(!incoming)s.fees+=receipt.fee
 record(s,p,n,incoming?'Deposit':'Withdrawal',receipt)
 return incoming?'Deposit confirmed':'Withdrawal confirmed'
}
export function execute(s,p,m,simulated=false){
 Pack.sync(p)
 const msg=processOrder(s,p,m,simulated)
 Pack.sync(p)
 return msg
}
function processOrder(s,p,m,simulated){
 validate(s,p,m)
 const {amount,action,item,qty,offer,to}=m
 let msg
 switch(action){
 case 'deposit':case 'withdraw':{
  check(simulated,'Use the private node')
  const external=p.outside??100000
  if(action==='deposit')check(external>=amount,'Insufficient test wallet balance')
  p.outside=external+(action==='deposit'?-amount:amount)
  return settle(s,p,m,{fee:0,simulation:true})
 }
 case 'pay':{
  const peer=s.players[to]
  check(integer(to,400)&&peer&&peer!==p,'Select another player')
  check(integer(amount)&&amount<=p.coins,'Invalid amount or insufficient balance')
  peer.coins+=amount;p.coins-=amount
  record(s,p,-amount,'Sent to P'+to);record(s,peer,amount,'From P'+p.id)
  msg='Sent '+amount+' test sats to P'+to;break
 }
 case 'list':{
  check(typeof item==='string'&&Object.hasOwn(goods,item)&&integer(qty,99)&&p.inv[item]>=qty,'Check item and quantity')
  check(integer(amount),'Invalid price')
  const orders=Object.values(s.offers)
  check(orders.length<48&&orders.filter(o=>o.owner===p.id).length<5,'Listing limit reached')
  p.inv[item]-=qty
  const id=++s.serial
  s.offers[id]={id,item,qty,amount,owner:p.id}
  msg='Listed '+qty+' × '+goods[item];record(s,p,0,msg);break
 }
 case 'cancel':case 'buy':{
  const o=s.offers[offer]
  check(integer(offer,Number.MAX_SAFE_INTEGER)&&o,'Listing closed')
  const seller=s.players[o.owner],what=o.qty+' × '+goods[o.item]
  if(action==='cancel'){
   check(p===seller,'Only the seller can cancel')
   msg='Returned '+what;record(s,p,0,msg)
  }else{
   check(p!==seller,'Cannot buy your own listing')
   check(p.coins>=o.amount,'Insufficient game balance')
   const fee=Math.floor(o.amount*2/100)
   p.coins-=o.amount;seller.coins+=o.amount-fee;s.pool+=fee
   msg='Bought '+what+' from P'+seller.id
   record(s,p,-o.amount,msg);record(s,seller,o.amount-fee,'Sold '+what+' to P'+p.id+' · fee '+fee)
  }
  p.inv[o.item]+=o.qty;delete s.offers[offer];break
 }
 case 'quest':{
  const day=Math.floor(Date.now()/86400000)
  check(p.questDay!==day,'Already collected today')
  check(p.stats.slain+p.stats.sold+p.stats.harvest>(p.lastGoal||0),'Defeat a foe, sell crops or ore, or harvest')
  check(s.pool>=20,'Reward pool depleted')
  p.lastGoal=p.stats.slain+p.stats.sold+p.stats.harvest;p.questDay=day
  s.pool-=20;p.coins+=20;msg='Daily bounty';record(s,p,20,msg);break
 }
 default:throw Error('Unknown order')
 }
 p.seq=m.seq;return msg
}
