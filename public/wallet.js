'use strict'
let balanceCheck=false,privateNode=false,walletInfo=null,offers=[],pendingOrder=false,walletTab='Overview'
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
function mainnetView(){return rewardMode==='mainnet-read-only'}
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
  if(mainnetView()&&title==='Simulator')continue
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
  if(!p.entries.length)text('No activity yet. Earn a bounty in the valley.')
  for(const row of p.entries.slice(0,n)){
   const box=add('div','');box.className='entry'
   el(box,'b',(row.delta>0?'+':'')+(mainnetView()&&row.mining?Mining.btc(row.delta):row.delta))
   el(box,'span',row.memo)
   el(box,'div',new Date(row.at).toLocaleString()+(row.simulation?' · simulated':''))
   if(row.testReference)el(box,'div','Test signature verified · never broadcast · '+row.testReference.slice(0,12))
   if(row.destination)el(box,'code',row.destination)
   if(row.txid){
    el(box,'div','Confirmed · block '+row.block+' · '+row.fee+' sats fee')
    el(box,'code',row.txid)
   }
  }
 }
 if(p.pendingReward&&mainnetView())text('Earlier simulation · '+Mining.btc(p.pendingReward.amount)+' reserved. No BTC is owed.')
 else if(p.pendingReward)text('Pending admin review · '+p.pendingReward.amount+' test sats reserved. Rejection returns them to your mined balance.')
 if(walletTab==='Withdraw'){
  payoutPanel({add,text,button,con,go})
 }else if(walletTab==='Overview'){
  if(mainnetView()){
   add('h3',Mining.btc(paymentsActive?(p.payable?.[rewardMint]||0):p.mined)+' · '+p.blocksMined+(p.blocksMined===1?' block':' blocks'))
   if(paymentsActive)text('Available to request · '+Mining.btc(p.payable?.[rewardMint]||0)+'. Earlier game balances are excluded.')
   else text('Each block adds '+Mining.btc(Mining.block)+'. This game balance has no cash value.')
   button(con,'Withdraw BTC',()=>go('Withdraw'),'tab')
  }else{
  add('h3','₿  '+p.mined+' mined test sats · '+p.blocksMined+' blocks')
  text('Break orange ₿ blocks with your sunpick for 200 test sats each. Game credits cannot be withdrawn as Bitcoin.')
  button(con,'Withdraw mined test sats',()=>go('Withdraw'),'tab')
  }
  const collected=p.questDay===Math.floor(Date.now()/86400000)
  const earned=stats.slain+stats.sold+stats.harvest>(p.lastGoal||0)
  text('Earn 6–14 credits per monster. Sell amber or grain at the striped stall. A defeat, sale or harvest unlocks the daily bonus.')
  button(con,collected?'Daily bonus collected':earned?'Collect daily bonus  +20':'Daily bonus  ·  20 sats locked',()=>order('quest'), 'submit',collected||!earned||pool<20)
  button(con,'Move game credits or pay a player  →',()=>go('Transfer'),'tab')
  if(!privateNode){
   button(con,mainnetView()?'Check Bitcoin mainnet':'Check Bitcoin network & test signer',()=>{
    $('status').textContent='Checking Bitcoin network…'
    send({kind:'bitcoin'})
   },'tab')
  }
  if(balanceCheck&&!mainnetView()){
   add('h3','Check BitQuest holdings · Solana mainnet')
   const address=add('input','');address.placeholder='Public Solana address only';address.maxLength=44;address.style.width='100%'
   button(con,'Check balance only',()=>{send({kind:'holdings',owner:address.value.trim()});$('status').textContent='Checking…'},'tab')
  }
  add('h3','Recent activity');history(3)
 }else if(walletTab==='Transfer'){
  if(!mainnetView()){
  text(privateNode?'Bitcoin Core regtest only. Leave 1,000 sats in your linked wallet for deposit fees. The vault covers withdrawal fees.':'Simulation only. Move test sats between your simulator balance and the game. No network fees or Bitcoin transactions.')
  if(privateNode&&!walletInfo&&!pendingOrder)button(con,'Reconnect test wallet',()=>order('info'))
  const amount=value('Test sats · minimum 500',5000,500)
  const actions=add('div','');actions.className='nav'
  for(const act of ['deposit','withdraw'])button(actions,act==='deposit'?'Deposit':'Return credits',()=>order(act,{amount:amount()}),'submit',privateNode&&!walletInfo)
  if(privateNode&&walletInfo){
   const box=add('details','')
   el(box,'summary','Private test addresses & QR')
   const img=el(box,'img','');img.src=walletInfo.qr;img.alt='Regtest deposit address'
   el(box,'p','Deposit · use the buttons above only');el(box,'code',walletInfo.deposit)
   el(box,'p','Withdrawal · your linked test wallet');el(box,'code',walletInfo.external)
  }
  }else text('Send in-game credits only. Bitcoin transfers are locked.')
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

let paymentsActive=false,rewardMint='',lastStage
let rewardMode='disabled',practiceDestination='',proof=null,rewardWaiting=false
function requestPayout(data){
 if(rewardWaiting)return
 rewardWaiting=true
 $('status').textContent='Checking withdrawal…'
 send(data)
}
function payoutPanel({add,text,button,con,go}){
 if(mainnetView()){
  add('h3','Withdrawal eligibility')
  if(paymentsActive)return mainnetPanel({add,text,button,con})
  text('You need at least 1,000,000 BitQuest tokens to withdraw.')
  const field=add('label','Solana wallet')
  const address=document.createElement('input')
  address.placeholder='Public Solana address only'
  address.autocomplete='off';address.spellcheck=false;address.maxLength=44
  address.style.width='100%';field.append(address)
  address.disabled=!balanceCheck
  if(!balanceCheck)text('Token verification is unavailable until BitQuest launches. Withdrawals are closed.')
  else text('This checks your token balance only. BTC payouts are unavailable.')
  button(con,'Check BitQuest balance',()=>{
   const owner=address.value.trim()
   if(!balanceCheck)return
   if(!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner)){
    $('status').textContent='Enter a valid public Solana wallet address.'
    return
   }
   send({kind:'holdings',owner})
   $('status').textContent='Checking BitQuest holdings…'
  },'tab',!balanceCheck)
  text('No funds have been sent. Do not send SOL.')
  text('Per player · 0.0002 BTC per rolling hour across both worlds. 100 new blocks reach this limit.')
  return
 }
 const practice=rewardMode==='practice'
 const dest=privateNode?walletInfo?.external:practiceDestination
 const min=privateNode?500:1
 text('Available · '+p.mined+' mined test sats. '+(privateNode?'Private Bitcoin Core regtest only.':'Simulation only. No BTC or SOL will move.'))
 if(p.pendingReward)return
 if(!privateNode)text('Each player has a 20,000 test sat limit per rolling hour across both worlds. Submitted sats stay reserved until approval or rejection.')
 if(rewardMode==='disabled'){text('Token verification is unavailable.');return}
 text('Requires at least 1,000,000 BitQuest tokens. '+(practice?'Practice uses a simulated holder. Do not send any funds.':'Devnet tokens only.'))
 if(proof){
  text('Withdraw '+proof.amount+' test sats to')
  add('code',proof.dest)
  const sol=(proof.lamports/1e9).toFixed(9)
  if(practice){
   text('Practice transfer · '+sol+' simulated SOL. No payment required.')
   button(con,privateNode?'Simulate verification and withdraw':'Submit for admin review',()=>requestPayout({kind:'checkReward',nonce:proof.nonce,practice:true}))
  }else{
   text('Solana devnet only · send exactly '+sol+' devnet SOL from '+proof.owner+' to')
   add('code',proof.receiver)
   text('Required memo · expires '+new Date(proof.expires).toLocaleTimeString())
   add('code',proof.ref)
   text('Wait for finalization. Retry with the same transaction if needed. Never send twice.')
   const sig=add('input','');sig.placeholder='Devnet transaction signature';sig.style.width='100%'
   button(con,'Verify devnet transfer',()=>requestPayout({kind:'checkReward',nonce:proof.nonce,signature:sig.value.trim()}))
  }
  button(con,'Cancel request',()=>{proof=null;go('Overview')},'tab')
  return
 }
 const field=(title,initial='')=>{
  const label=add('label',title),input=document.createElement('input')
  label.style.display='block';input.style.cssText='width:100%;margin-top:5px';input.value=initial;input.autocomplete='off';label.append(input)
  return input
 }
 const owner=field('Solana wallet',practice?'Practice holder · 1,000,000 tokens':'')
 owner.disabled=practice
 const btc=field('Bitcoin regtest address · bcrt1q',dest||'')
 const max=privateNode?p.mined:Math.min(p.mined,20000)
 const amount=field('Mined test sats · minimum '+min,max)
 amount.type='number';amount.min=min;amount.max=max
 button(con,'Review withdrawal',()=>requestPayout({kind:'requestReward',owner:owner.value.trim(),dest:btc.value.trim(),amount:amount.valueAsNumber}),'submit',p.mined<min)
}

function mainnetPanel({add,text,button,con}){
 const row=p.payment,available=p.payable?.[rewardMint]||0
 text('Available · '+Mining.btc(available)+' · Minimum 0.00002 BTC · Hourly maximum 0.0002 BTC')
 function field(label){
  const box=add('label',label),input=document.createElement('input')
  input.autocomplete='off';input.spellcheck=false;input.style.width='100%';box.append(input)
  return input
 }
 const submit=data=>{send({kind:'payment',...data});$('status').textContent='Checking…'}
 if(row){
  text(row.stage+' · '+Mining.btc(row.amount));add('code',row.dest)
  if(row.txid)add('code',row.txid)
  if(row.stage==='Verify wallet'){
   text('Use the verified Solana address below. Send exactly '+(row.lamports/1e9).toFixed(9)+' SOL with the required memo. This transfer and network fees are nonrefundable. A separate BTC wallet approval is still required.')
   text('From');add('code',row.owner);text('To');add('code',row.receiver);text('Memo');add('code',row.id)
   text('If your wallet cannot attach a memo, stop. If already sent, retry the same signature. Never pay twice.')
   const sig=field('Finalized Solana transaction signature')
   button(con,'Verify transfer',()=>submit({action:'proof',id:row.id,signature:sig.value.trim()}))
  }
  if(!['Rejected','Confirmed'].includes(row.stage))return
 }
 text('Requires 1,000,000 BitQuest tokens. Eligibility is checked before a small, nonrefundable SOL verification transfer. No payment is needed to request review.')
 const owner=field('Public Solana address'),dest=field('Native SegWit Bitcoin address (bc1q)'),amount=field('Withdrawal in sats')
 amount.type='number';amount.min=2000;amount.max=Math.min(20000,available);amount.value=amount.max
 button(con,'Check holdings and request review',()=>submit({action:'open',owner:owner.value.trim(),dest:dest.value.trim(),amount:amount.valueAsNumber}),'submit',available<2000)
}
