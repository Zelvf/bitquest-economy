'use strict'
let bench=false,dragging=null,overCell=-1,bagQueue=[],bagBusy=false,mutedGuests=new Set(),chatLines=[]
const make=(root,tag,cls,value='')=>{
 const el=document.createElement(tag);el.className=cls;el.textContent=value;root.append(el);return el
}
const chatFeed=make(document.body,'aside','feed')
chatFeed.setAttribute('aria-live','polite')
const carry=make(document.body,'div','carry')
function chatView(){
 chatFeed.replaceChildren()
 if(menu&&menu!=='chat'||hideHUD&&menu!=='chat')return
 const full=menu==='chat',root=full?$('transcript'):chatFeed
 if(!root)return
 root.replaceChildren()
 for(const line of chatLines.filter(l=>!mutedGuests.has(l.sender)&&(full||Date.now()-l.at<8500)).slice(full?-60:-4)){
  const row=make(root,'div','line')
  make(row,'strong','',line.sender?(line.username||'P'+line.sender)+'  ':'')
  make(row,'span','',line.text)
 }
 if(full)root.scrollTop=root.scrollHeight
}
function receiveChat(line){
 chatLines.push({...line,at:Date.now()});if(chatLines.length>60)chatLines.shift()
 chatView();setTimeout(chatView,8600)
}
function chatPanel(con){
 make(con,'p','',room+' · Public to everyone here. Keep personal and wallet details private.')
 make(con,'div','transcript').id='transcript'
 const form=make(con,'form','composer'),field=make(form,'input','')
 field.id='say';field.autocomplete='off';field.maxLength=160;field.placeholder='Message this world';field.setAttribute('aria-label',field.placeholder)
 make(form,'button','','Send')
 form.onsubmit=e=>{
  e.preventDefault()
  if(field.value.trim())send({kind:'chat',text:field.value})
  enter()
 }
 const row=make(con,'div','mute')
 for(const id of new Set([...peers.map(b=>b.id),...mutedGuests,...chatLines.map(l=>l.sender)])){
  if(!id||id===p.id)continue
  const label=()=> (mutedGuests.has(id)?'Unmute':'Mute')+' P'+id
  const b=make(row,'button','',label())
  b.onclick=()=>{if(mutedGuests.has(id))mutedGuests.delete(id);else mutedGuests.add(id);b.textContent=label();chatView();field.focus()}
 }
 chatView();field.focus()
}
function bagSend(op,more={}){
 bagQueue.push({op,bench,...more});pumpBag()
}
function pumpBag(){
 if(!bagBusy&&bagQueue.length){
  bagBusy=true;send({kind:'inventory',rev:p.packRev,...bagQueue.shift()})
 }
}
function bagReply(s){
 bagBusy=false
 if(s.error)bagQueue=bagQueue.filter(m=>m.op==='close')
 if(menu==='bag'){updateBag();$('status').textContent=s.error||''}
 pumpBag()
}
const art={
 pick:['..aaaa..','.aaaaaa.','a..a...a','...b....','...b....','...b....','...b....','...b....'],
 blade:['......aa','.....aaa','....aaa.','...aaa..','.baaa...','..bb....','.b..b...','b.......'],
 helm:['..aaaa..','.aaaaaa.','aaaabbaa','aaaaaaaa','aa....aa','a......a'],
 vest:['aa....aa','aaa..aaa','baaaaaab','baaaaaab','.aaaaaa.','.aaaaaa.','.bbbbbb.'],
 edge:['...aa...','..aaaa..','.aaaaaa.','..aaaa..','...aa...','...bb...'],
 hoe:['aaaaa...','....b...','....b...','....b...','....b...','....b...'],
 seeds:['...a..a.','..a..b..','...a..a.','.b..a...','..a...b.','...b....'],
 grain:['.a..a..a','..a.a.a.','.a.aaa..','..aaaaa.','...bbb..','....b...','...bb...'],
 meal:['..aaaa..','.ababaa.','aaaaabaa','aaaaaaab','bbbbbbb.'],
 17:['..aaaaa.','.aaaaaaa','aaaaaaab','abbbbbbb','bbbbbbb.']
}
function paint(root,pair){
 root.replaceChildren()
 if(!pair)return
 const [k,n]=pair,c=make(root,'canvas','sprite');c.width=c.height=32
 const g=c.getContext('2d'),draw=(col,...r)=>{g.fillStyle=col;g.fillRect(...r)}
 if(art[k]){
  const col=({blade:'#cbeaff',pick:'#ffc45b',edge:'#66f6ec',seeds:'#acdc61',helm:'#ffad74',vest:'#ff9654',17:'#e89b68'})[k]||'#efbf65'
  art[k].forEach((row,y)=>[...row].forEach((v,x)=>{if(v!=='.')draw(v==='a'?col:'#925639',x*4,y*4,4,4)}))
 }else{
  draw('#'+palette[k],2,2,28,28)
  draw('#ffffff42',2,2,28,5);draw('#0004',23,7,7,23);draw('#0003',2,25,21,5)
  for(let y=0;y<3;y++)for(let x=0;x<3;x++){
   const gem=({7:'#ffb32c',14:'#ff9164',15:'#7be8ff',18:'#402823',19:'#a3bad9'})[k]
   draw(gem||'#0002',4+x*8,6+y*7+(x+y)%2*2,k==='10'?8:4,k==='10'?2:4)
  }
  if(k==='18')for(let i of [11,20]){draw('#ffe3a3',i,3,2,25);draw('#ffe3a3',3,i,25,2)}
 }
 if(n>1)make(root,'span','amount',n)
}
function updateBag(){
 if(menu!=='bag')return
 const a=p.pack,plan=Pack.match(a,bench)
 for(const el of document.querySelectorAll('.cell')){
  const i=+el.dataset.cell,v=i===49?(plan?[plan[0],plan[1]]:null):a[i]
  paint(el,v)
  const label=v?Pack.name(v[0])+' × '+v[1]:el.dataset.empty
  el.title=label;el.setAttribute('aria-label',label)
  if(!v)el.textContent=el.dataset.mark||''
 }
 paint(carry,a[48]);carry.hidden=!a[48]
 $('heldItem').textContent=a[48]?'Holding '+Pack.name(a[48][0])+' × '+a[48][1]:'Left move · Right split / place one · Shift quick move'
 $('outputName').textContent=plan?Pack.name(plan[0]):'Result'
}
function inventoryPanel(con){
 const sheet=make(con,'div','sheet'),left=make(sheet,'div','mainPack'),side=make(sheet,'div','book')
 const top=make(left,'div','craftRow'),gear=make(top,'div',''),craft=make(top,'div','')
 function slotCell(parent,i,mark='',title='Empty slot'){
  const el=make(parent,'button','cell')
  Object.assign(el.dataset,{cell:i,empty:title,mark})
  el.oncontextmenu=e=>e.preventDefault()
  el.onpointerenter=()=>{overCell=i;if(dragging&&i!==49&&!dragging.path.includes(i)){dragging.path.push(i);el.classList.add('trail')}}
  el.onpointerleave=()=>{if(overCell===i)overCell=-1}
  el.onpointerdown=e=>{
   if(e.button!==0&&e.button!==2)return
   e.preventDefault()
   if(i===49){bagSend('craft',{shift:e.shiftKey});return}
   if(e.shiftKey){bagSend('quick',{i});return}
   dragging={i,path:[i],right:e.button===2}
  }
  el.onclick=e=>{if(e.detail===0)bagSend(i===49?'craft':'click',{i})}
 }
 make(gear,'h3','','Equipment')
 const row=make(gear,'div','gearRow')
 for(const [i,mark,title] of [[37,'Head','Helm'],[38,'Body','Vest'],[36,'F','Offhand']])slotCell(row,i,mark,title)
 make(gear,'p','','1–9 over a slot swaps it with your hotbar.')
 make(craft,'h3','',bench?'Workbench · 3 × 3':'Craft · 2 × 2')
 const line=make(craft,'div','craftLine'),grid=make(line,'div','grid '+(bench?'big':''))
 for(const i of bench?Pack.grid:Pack.small)slotCell(grid,i)
 make(line,'span','arrow','→')
 const out=make(line,'div','out');slotCell(out,49,'','Craft result');make(out,'div','').id='outputName'
 make(left,'h3','','Pack')
 for(const start of [9,18,27,0]){
  const r=make(left,'div','packRow'+(start?'':' belt'))
  for(let n=start;n<start+9;n++)slotCell(r,n,start?'':n+1)
 }
 make(left,'p','').id='heldItem'
 if(inv.meal){const b=make(left,'button','','Eat loaf');b.onclick=()=>cmd('eat')}
 make(side,'h3','','Recipe book')
 make(side,'p','','Select a recipe to fill the grid. Take the result to craft.')
 Pack.plans.forEach(([k,n,rows],i)=>{
  const locked=!bench&&(rows.length>2||rows[0].length>2)
  const b=make(side,'button','recipe',Pack.name(k)+(n>1?' × '+n:''))
  const needs=rows.flat().filter(Boolean)
  make(b,'div','', [...new Set(needs)].map(key=>needs.filter(x=>x===key).length+' '+Pack.name(key)).join(' · ')+(locked?' · 3×3':''))
  b.disabled=locked;b.onclick=()=>bagSend('fill',{i})
 })
 if(!bench)make(side,'p','','Place a workbench and right-click it for 3×3 recipes.')
 updateBag()
}
document.addEventListener('pointermove',e=>{carry.style.left=e.clientX+12+'px';carry.style.top=e.clientY+12+'px'})
document.addEventListener('pointercancel',()=>{dragging=null})
document.addEventListener('pointerup',e=>{
 if(!dragging||menu!=='bag')return
 const {i,path,right}=dragging;dragging=null
 document.querySelectorAll('.trail').forEach(el=>el.classList.remove('trail'))
 const end=e.target.closest?.('.cell')
 if(!end||+end.dataset.cell===49)return
 const j=+end.dataset.cell
 if(i===j)bagSend('click',{i,right})
 else if(p.pack[48])bagSend('spread',{path,right})
 else if(p.pack[i]){bagSend('click',{i,right});bagSend('click',{i:j})}
})
