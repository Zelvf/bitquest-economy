'use strict'
const slots=[0,-1,10,3,2,1,5,7],names=['Sunpick','Bronze blade','Cedar boards','Stone','Clay soil','Meadow turf','Cedar logs','Amber ore']
const ores={1:'Turf',2:'Soil',3:'Stone',4:'Bedrock',5:'Cedar',7:'Amber',10:'Boards',14:'Copper',15:'Frost crystal',16:'Seedbed'}
let ready=false,connected=false,loading=false,active=false,held=false,menu='',keys={},msg='',msgEnd=0,clock=0,swing=-5,hurt=-10
let p,inv,peers=[],foes=[],claims={},crops={},coins=0,pool=0,stats,slot=0,target,upgrade=false
const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
const key='bitquest-'+room
const send=data=>{if(socket.readyState===1)socket.send(JSON.stringify(data))}
socket.onopen=()=>{
 let resume='',local=[]
 try{resume=sessionStorage.getItem(key)||'';local=JSON.parse(localStorage.getItem(key)||'[]')}catch{}
 send({kind:'join',world:room,resume,local})
}
socket.onclose=e=>{
 connected=active=false
 $('veil').style.display='none'
 if(document.pointerLockElement)document.exitPointerLock()
 $('fail').style.pointerEvents='auto';$('fail').onclick=()=>location.reload()
 $('fail').style.background='#ffdc86'
 $('fail').textContent=(e.reason||'Server disconnected')+' · Refresh to reconnect or open the other world.'
}
socket.onmessage=e=>{
 const s=JSON.parse(e.data)
 if(s.kind==='welcome'){
 connected=true;privateNode=!!s.lab
 $('mode').textContent=privateNode?'REGTEST · TEST SATS ONLY':'SIMULATION · NO CASH VALUE'
 try{sessionStorage.setItem(key,s.token);const old=JSON.parse(localStorage.getItem(key)||'[]');localStorage.setItem(key,JSON.stringify([...new Set([...old,s.token])].slice(-8)))}catch{}
 return
 }
 if(s.kind==='result'){
 pendingOrder=false
 if(s.info)walletInfo=s.info
 if(menu==='wallet')show('wallet',s.text)
 else if(s.text)notify(s.text)
 return
 }
 if(s.kind==='notice'){
 if(menu){show(menu,s.text)}else notify(s.text)
 if(s.text==='Back at camp'){p.yaw=0;p.pitch=-.075}
 return
 }
 if(s.kind!=='state')return
 const a=s.me
 if(!ready){slot=a.slot;p=a}
 else {if(p.hp>a.hp)hurt=s.time;p={...a,yaw:p.yaw,pitch:p.pitch}}
 const changed=JSON.stringify(offers)!==JSON.stringify(s.offers)
 offers=s.offers||[]
 if(changed)showOffers()
 inv=p.inv;coins=p.coins;stats=p.stats;upgrade=p.upgrade
 ;({foes,claims,crops,peers,pool,time:clock}=s)
 if(menu==='wallet'&&$('gameTotal')){
  for(const [id,n] of [['gameTotal',coins],['poolTotal',pool]]){
   const str=n.toLocaleString('en-US');if($(id).textContent!==str)$(id).textContent=str
  }
 }
 if(s.edits){
 const changes=[]
 for(let [k,v] of Object.entries(s.edits)){
 if(world[k]===v)continue
 const x=k%S-R,z=floor(k/S)%S-R,y=floor(k/S/S)
 if(ready&&v===0&&hypot(x-p.x,z-p.z)<7)burst(x+.5,y+.55,z+.5,palette[world[k]])
 world[k]=v;changes.push([x,z])
 }
 if(!ready||changes.length>4)terrain();else for(let [x,z] of changes)terrain(x,z)
 scenery()
 }
 if(!ready&&!privateNode)walletInfo={outside:p.outside??100000}
 ready=true
}
function tile(){return floor(p.x/8)+','+floor(p.z/8)}
function zone(){let k=tile();return claims[k]?(claims[k]===p.id?'Your plot':'P'+claims[k]+' land'):k==='0,1'?'Camp':k==='-1,0'||k==='-2,0'?'Market':p.y<4?'Cavern':'Wilds'}
function near(){return hypot(p.x+5.5,p.z-2.5)<4.6&&abs(p.y-5)<2}
function notify(s){msg=s;msgEnd=clock+1.4}
let lastPacket='',lastSent=0;function input(){
 if(!ready||!connected)return
 const k=active&&!menu?keys:{}
 const packet=JSON.stringify({kind:'input',yaw:+p.yaw.toFixed(4),pitch:+p.pitch.toFixed(4),slot,w:!!k.KeyW,a:!!k.KeyA,s:!!k.KeyS,d:!!k.KeyD,jump:!!k.Space,run:!!k.ShiftLeft,held:held&&active&&!menu})
 const now=performance.now()
 if(socket.readyState===1&&(packet!==lastPacket||now-lastSent>(held||k.KeyW||k.KeyA||k.KeyS||k.KeyD||k.Space?260:15000))){
 socket.send(packet);lastPacket=packet;lastSent=now
 }
}
setInterval(()=>{if(active)input()},100)
function cmd(action){input();send({kind:'do',action});if(action==='act'||action==='farm')swing=clock}
function updateFrame(dt){
 if(active&&!menu){
 p.yaw+=(+!!keys.ArrowRight-!!keys.ArrowLeft)*dt*2;p.pitch=clamp(p.pitch+(+!!keys.ArrowUp-!!keys.ArrowDown)*dt*1.6,-1.52,1.52)
 if(held&&clock-swing>.34)swing=clock
 target=map.aim(p,foes)
 }
 for(let i=particles.length-1;i>=0;i--){let s=particles[i];s.x+=s.vx*dt;s.z+=s.vz*dt;s.y+=s.vy*dt;s.vy-=10*dt;if((s.life-=dt)<0)particles.splice(i,1)}
}
function quest(){
 if(!stats.sold&&inv[7]<2&&!stats.slain)return ['Mine amber ore',inv[7]+' / 2']
 if(inv[7]&&!stats.sold)return ['Trade amber','E']
 if(!p.gear.hoe)return ['Craft a hoe','B']
 if(!stats.harvest)return ['Grow grain','G']
 if(!p.gear.helm)return ['Forge a helm','B']
 if(!Object.values(claims).includes(p.id))return ['Claim wild land','C']
 if(!p.gear.vest)return ['Explore the mines','6, −10']
 return ['Guard the valley','✓']
}
function hint(){
 if(msgEnd>clock)return msg
 if(near())return 'E   Trade with Saffron'
 if(target?.mob)return target.mob.kind+'   ·   '+target.mob.hp+' HP    ·    Strike'
 if(target?.block){
 const {x,z,type}=target,c=crops[x+','+z]
 if(type===16&&c)return c.ripe>clock?'Grain   ·   '+ceil(c.ripe-clock)+'s to harvest':'G   Harvest grain'
 if([1,2].includes(type)&&p.gear.hoe)return 'G   Plant grain   ·   '+inv.seeds+' seeds'
 if(slot>=2)return 'Place '+names[slot]
 return (ores[type]||'Foliage')+'   ·   '+(slot===0?'Mine':'1 for pick')
 }
 return 'B  Pack & craft    ·    G  Farm    ·    C  Claim'
}
function show(kind,feedback=''){
 if(!ready)return
 menu=kind;held=false;keys={};input()
 $('veil').style.display='flex'
 if(document.pointerLockElement)document.exitPointerLock()
 const con=$('content');con.replaceChildren();con.closest('article').scrollTop=0
 $('title').textContent={bag:'Field workshop',claim:'Land charter',shop:'Juniper Market',help:'Field guide',wallet:'Test wallet',world:'Shared worlds'}[kind]
 const add=(tag,s)=>{let el=document.createElement(tag);el.textContent=s;con.append(el);return el}
 const text=s=>add('p',s)
 function tags(values){let row=add('div','');row.className='row';for(const v of values){let e=document.createElement('span');e.textContent=v;row.append(e)}}
 function button(title,cost,action,ok=true){let b=add('button',title),v=document.createElement('b');v.textContent=cost;b.append(v);b.disabled=!ok;b.onclick=()=>{if(typeof action==='function')action();else cmd(action)}}
 if(kind==='bag'){
 tags(['Logs '+inv[5],'Boards '+inv[10],'Stone '+inv[3],'Amber '+inv[7],'Copper '+inv[14],'Bars '+inv[17],'Crystal '+inv[15],'Seeds '+inv.seeds,'Grain '+inv.grain,'Meals '+inv.meal])
 const recipes=[
 ['boards','4 boards','1 log',inv[5]],['hoe','Field hoe','2 boards + 1 stone',inv[10]>=2&&inv[3]],
 ['bar','Copper bar','2 copper + 1 stone',inv[14]>=2&&inv[3]],
 ['helm','Helm · 20% guard','1 bar + 2 boards',inv[17]&&inv[10]>=2],
 ['vest','Vest · 35% guard','2 bars + 1 crystal',inv[17]>=2&&inv[15]],
 ['edge','Crystal edge','1 bar + 2 crystals',inv[17]&&inv[15]>=2],['meal','Grain loaf','2 grain',inv.grain>=2]]
 for(const [id,title,cost,ok] of recipes)button(title,p.gear[id]?'Equipped':cost,id,!!ok&&!p.gear[id])
 button('Eat loaf','+40 health','eat',inv.meal>0&&p.hp<100)
 }else if(kind==='shop'){
 tags([coins+' test sats',inv[7]+' amber',inv.grain+' grain'])
 button('Sell amber','+5 test sats','sell',inv[7]>0);button('Sell grain','+3 test sats','grain',inv.grain>0)
 button('Buy 3 seeds','−1 test sat','seed',coins>=1)
 button('Buy 8 boards','−3 test sats','buy',coins>=3)
 button('Upgrade sunpick',upgrade?'Equipped':'−12 test sats','upgrade',!upgrade&&coins>=12)
 button('Full health','−2 test sats','heal',p.hp<100&&coins>=2)
 }else if(kind==='claim'){
 tags([zone(),coins+' test sats','Plot '+tile()])
 text('Each claim protects 8 × 8 blocks from bedrock to sky. Only its owner can build, mine or farm there. Teal flags mark your land. Coral flags mark a neighbor’s.')
 button('Claim current plot','−10 test sats','claim',zone()!=='Market'&&zone()!=='Camp'&&!claims[tile()]&&coins>=10)
 text('Your plots · '+(Object.keys(claims).filter(k=>claims[k]===p.id).join('  /  ')||'None'))
 }else if(kind==='wallet'){
 walletPanel({add,text,tags})
 if(privateNode&&!walletInfo&&!pendingOrder&&!feedback)order('info')
 }else if(kind==='world'){
 text('You are P'+p.id+' in '+room+'. '+(privateNode?'Private regtest. Open a second tab on this Mac to trade.':'Share this world with friends. Keep browser data to retain your guest.'))
 tags(peers.map(b=>'P'+b.id+' · '+floor(b.x)+', '+floor(b.z)))
 if(privateNode)button('Open second player','↗',()=>window.open(location.origin,'_blank','noopener'))
 else {
 const link=location.origin+'/?world='+room
 button('Copy invite link','↗',async()=>{try{await navigator.clipboard.writeText(link);$('status').textContent='Copied the '+room+' link.'}catch{$('status').textContent=link}})
 for(let name of ['Vale','Ridge'])button(name,name===room?'Current':'Enter',()=>location.assign('/?world='+name),name!==room)
 }
 }else{
 text('WASD move · Shift sprint · Space jump · Mouse or arrows look · 1–8 or wheel choose item · Click or F use · Esc pause controls. The world keeps running.')
 text('Pick 1 mines, blade 2 fights, slots 3–8 build. Copper has orange veins, frost crystals glow blue. Follow the lanterns to the north stairs at 6, −10 or −11, −12. Press R to return to camp.')
 text('B opens crafting. Make a hoe, aim at open turf and press G to sow. Harvest with G after 30 seconds. Bake loaves or sell grain. Defeat brambles for seeds and sentinels for crystals.')
 text('E trades near the striped market. C registers land. V shows your wallet. M switches worlds. Gold and blue compass marks point to the market and cave.')
 button('Shared worlds','M',()=>show('world'))
 }
 $('status').textContent=feedback||(kind==='wallet'&&pendingOrder?'Checking the private node…':'')
}
function enter(){
 if(!ready||!connected)return
 menu='';$('veil').style.display='none';active=loading=true;held=false;keys={}
 try{view.requestPointerLock()?.catch(()=>notify('Arrow keys to aim'))}catch{notify('Arrow keys to aim')}
}
$('close').onclick=enter
function stopInput(){active=false;keys={};held=false;input()}
document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement!==view)stopInput();else if(!menu)active=true})
window.onblur=stopInput
window.onfocus=()=>{if(document.pointerLockElement===view&&!menu)active=true}
view.oncontextmenu=e=>e.preventDefault()
view.onmousedown=e=>{if(!active){enter();return}held=e.button===0;cmd('act')}
window.onmouseup=()=>{held=false;input()}
window.onmousemove=e=>{if(active&&document.pointerLockElement===view){p.yaw+=e.movementX*.00235;p.pitch=clamp(p.pitch-e.movementY*.00235,-1.52,1.52)}}
window.onwheel=e=>{if(active)slot=(slot+Math.sign(e.deltaY)+8)%8}
const panels={KeyB:'bag',KeyV:'wallet',KeyE:'shop',KeyC:'claim',KeyH:'help',KeyM:'world'}
window.onkeydown=e=>{
 if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||!ready)return
 if(menu&&['INPUT','SELECT'].includes(e.target.tagName)&&e.code!=='Escape')return
 if(menu){if(e.code==='Escape'||panels[e.code])enter();return}
 if(panels[e.code]){
 if(e.code==='KeyE'&&!near())return notify('Move closer to the striped market')
 if(e.code==='KeyV')walletTab='Overview'
 show(panels[e.code])
 return
 }
 if(!active){if(e.code==='Enter')enter();return}
 keys[e.code]=true
 if(e.code==='Escape'){stopInput();document.exitPointerLock()}
 if(/^[1-8]$/.test(e.key))slot=Number(e.key)-1
 if(e.code==='KeyR')cmd('home')
 if(e.code==='KeyF')cmd('act')
 if(e.code==='KeyG')cmd('farm')
 input()
}
window.onkeyup=e=>{delete keys[e.code];if(active)input()}
requestAnimationFrame(render)
