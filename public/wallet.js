'use strict'
let privateNode=false,walletInfo=null,offers=[],pendingOrder=false,walletTab='Overview'
const products={'1':'Turf','2':'Soil','3':'Stone','5':'Logs','7':'Amber','10':'Boards','14':'Copper ore','15':'Crystal','17':'Copper bar',grain:'Grain',meal:'Loaf',seeds:'Seeds'}
function order(action,fields={}){
 if(pendingOrder)return
 pendingOrder=true
 send({kind:'economy',action,seq:(p.seq||0)+1,...fields})
 if(menu==='wallet'){
  $('status').textContent=privateNode?'Checking the private node…':'Processing…'
  document.querySelectorAll('#content .submit').forEach(el=>el.disabled=true)
 }
}
function walletPanel({add,text,tags}){
 const con=$('content')
 const el=(parent,tag,value,cls='')=>{
  const x=document.createElement(tag);x.textContent=value;x.className=cls;parent.append(x);return x
 }
 const button=(parent,label,fn,cls='submit',disabled=false)=>{
  const b=el(parent,'button',label,cls)
  b.disabled=disabled||(cls==='submit'&&pendingOrder);b.onclick=fn;return b
 }
 function go(tab){walletTab=tab;show('wallet')}
 const top=add('div','');top.className='balances'
 for(const [title,value] of [['P'+p.id+' · Game',coins],[privateNode?'Test wallet':'Simulator',privateNode?walletInfo?.outside:p.outside??100000],['Reward pool',pool]]){
  let box=el(top,'div','');el(box,'span',title);el(box,'strong',value==null?'…':value.toLocaleString('en-US')).id=title==='Reward pool'?'poolTotal':title.includes('Game')?'gameTotal':'otherTotal'
 }
 const nav=add('div','');nav.className='nav'
 for(const t of ['Overview','Transfer','Market','History'])button(nav,t,()=>go(t),walletTab===t?'selected':'tab')
 const value=(label,initial,min=1,max=100000)=>{
  const field=add('label',label),input=el(field,'input','')
  Object.assign(input,{type:'number',min,max,step:1,value:initial,required:true})
  return ()=>input.valueAsNumber
 }
 const select=(label,options)=>{
  const field=add('label',label),sel=el(field,'select','')
  for(const [key,title] of options)el(sel,'option',title).value=key
  return ()=>sel.value
 }
 function history(n){
  if(!p.entries.length)text('No activity yet. Deposit test sats or earn a bounty in the valley.')
  for(const row of p.entries.slice(0,n)){
   const box=add('div','');box.className='entry'
   el(box,'b',(row.delta>0?'+':'')+row.delta)
   el(box,'span',row.memo)
   el(box,'div',new Date(row.at).toLocaleString()+(row.simulation?' · simulated':''))
   if(row.txid){
    el(box,'div','Confirmed · block '+row.block+' · '+row.fee+' sats fee')
    el(box,'code',row.txid)
   }
  }
 }
 if(walletTab==='Overview'){
  const collected=p.questDay===Math.floor(Date.now()/86400000)
  const earned=stats.slain+stats.sold+stats.harvest>(p.lastGoal||0)
  text('Earn 6–14 sats per monster. Sell amber or grain at the striped stall. A defeat, sale or harvest unlocks the daily bonus.')
  button(con,collected?'Daily bonus collected':earned?'Collect daily bonus  +20':'Daily bonus  ·  20 sats locked',()=>order('quest'), 'submit',collected||!earned||pool<20)
  button(con,'Deposit, withdraw or pay a player  →',()=>go('Transfer'),'tab')
  add('h3','Recent activity');history(3)
 }else if(walletTab==='Transfer'){
  text(privateNode?'Bitcoin Core regtest only. Leave 1,000 sats in your linked wallet for deposit fees. The vault covers withdrawal fees.':'Simulation only. Move test sats between your simulator balance and the game. No network fees or Bitcoin transactions.')
  if(privateNode&&!walletInfo&&!pendingOrder)button(con,'Reconnect test wallet',()=>order('info'))
  const amount=value('Test sats · minimum 500',5000,500)
  const actions=add('div','');actions.className='nav'
  for(const act of ['deposit','withdraw'])button(actions,act==='deposit'?'Deposit':'Withdraw',()=>order(act,{amount:amount()}),'submit',privateNode&&!walletInfo)
  if(privateNode&&walletInfo){
   const box=add('details','')
   el(box,'summary','Private test addresses & QR')
   const img=el(box,'img','');img.src=walletInfo.qr;img.alt='Regtest deposit address'
   el(box,'p','Deposit · use the buttons above only');el(box,'code',walletInfo.deposit)
   el(box,'p','Withdrawal · your linked test wallet');el(box,'code',walletInfo.external)
  }
  add('h3','Player payment')
  const others=peers.filter(x=>x.id!==p.id)
  if(others.length){
   const to=select('Recipient',others.map(x=>[x.id,'Player '+x.id]))
   const pay=value('Test sats to send',100)
   button(con,'Send test sats',()=>order('pay',{to:Number(to()),amount:pay()}))
  }else text('Open another tab in this world for a second player, then reopen Transfer.')
 }else if(walletTab==='Market'){
  text('Items stay in escrow until bought or cancelled. Sellers pay 2% rounded down to whole sats. Fees refill the reward pool.')
  const items=Object.entries(products).filter(([key])=>inv[key]>0).map(([key,name])=>[key,name+' × '+inv[key]])
  if(items.length){
   const item=select('Item',items),qty=value('Quantity',1,1,99),amount=value('Total price in test sats',100)
   button(con,'List for sale',()=>order('list',{item:item(),qty:qty(),amount:amount()}))
  }
  const list=add('div','');list.id='listings'
  showOffers()
 }else{
  add('h3','Latest 40 entries');history(40)
 }
}
function showOffers(){
 const box=$('listings');if(!box)return
 box.replaceChildren()
 const h=document.createElement('h3');h.textContent=offers.length?'Open listings':'No open listings';box.append(h)
 for(const o of offers){
  const own=o.owner===p.id,b=document.createElement('button')
  b.className='submit';b.disabled=pendingOrder
  b.textContent=(own?'Cancel':'Buy')+' · '+o.qty+' × '+products[o.item]+' · P'+o.owner+' · '+o.amount+' sats'
  b.onclick=()=>order(own?'cancel':'buy',{offer:o.id});box.append(b)
 }
}
