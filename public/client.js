'use strict'
const slots=[0,-1,10,3,2,1,5,7,14,null,18,19,15],names=Pack.types.map(Pack.name)
const ores={1:'Turf',2:'Soil',3:'Stone',4:'Bedrock',5:'Cedar',7:'Amber',10:'Boards',14:'Copper',15:'Frost crystal',16:'Seedbed',18:'Workbench',19:'Mosaic brick'}
let using=false,lastForward=-Infinity,doubleRun=false,drops=[],camera=0,hideHUD=false,debugView=false
let ready=false,connected=false,loading=false,active=false,held=false,menu='',keys={},msg='',msgEnd=0,clock=0,swing=-5,hurt=-10
let p,inv,peers=[],foes=[],claims={},crops={},coins=0,pool=0,stats,slot=0,target,upgrade=false
const key='bitquest-session-v1'
let socket,sessionToken='',leaving=false,retryTimer,attempts=0,stableTimer
const send=data=>{if(socket?.readyState===1)socket.send(JSON.stringify(data))}
function legacyKeys(){
 const tokens=new Set()
 for(const name of ['bitquest-Vale','bitquest-Ridge']){
  try{
   tokens.add(sessionStorage.getItem(name))
   const saved=JSON.parse(localStorage.getItem(name)||'[]')
   if(Array.isArray(saved))for(const token of saved.slice(-8))tokens.add(token)
  }catch{}
 }
 return [...tokens].filter(t=>typeof t==='string'&&[48,72].includes(t.length))
}
function remember(token){
 sessionToken=token
 try{if(token)sessionStorage.setItem(key,token);else sessionStorage.removeItem(key)}catch{}
}
let authMode='login'
function selectMode(mode){
 authMode=mode
 const create=mode==='register'
 for(const id of ['register','login'])$(id).setAttribute('aria-pressed',String(id===mode))
 $('password').autocomplete=create?'new-password':'current-password'
 $('password').value=''
 $('submitAuth').textContent=create?'Create account →':'Log in →'
 $('nameError').textContent=''
 $('authHelp').textContent=create?'Use at least 6 characters for each. Any character mix works. Save your password. There is no password reset.'+
 (legacyKeys().length?' To keep a guest save, enter its original name and a new password.':''):
 (legacyKeys().length?'Returning guest? Choose Create account here once to keep your character.':'Use the same account on any device.')
}
function promptName(error=''){
 $('start').hidden=false;$('nameError').textContent=error;$('username').focus()
 for(const id of ['submitAuth','login','register'])$(id).disabled=false
}
function joinGame(credentials){
 send({kind:'join',stream:1,world:room,...(sessionToken?{resume:sessionToken}:credentials)})
}
function banner(text){
 const el=$('fail')
 el.textContent=text
 el.onclick=()=>location.reload()
}
function disconnected(code,reason){
 clearTimeout(stableTimer)
 connected=false
 stopInput()
 $('start').hidden=true
 $('veil').style.display='none'
 if(document.pointerLockElement)document.exitPointerLock()
 // Discard unsent actions. Only a fresh authoritative snapshot may restore play.
 menu='';carry.hidden=true;dragging=null;bench=false;overCell=-1;bagQueue=[];bagBusy=false
 pendingOrder=rewardWaiting=false;proof=null;walletInfo=null
 lastPacket='';localInput={};motionLog=[];peerTracks.clear();foeTracks.clear()
 if(['Signed out','Signed in elsewhere','Session expired'].includes(reason)){
  remember('')
  if(reason==='Signed out')return location.reload()
 }
 if(reason==='Game paused by admin')return banner('Game paused by admin · Click to retry after it resumes.')
 if(sessionToken&&[1001,1005,1006,1011,1012,1013,4000].includes(code)&&attempts<4){
  banner('Reconnecting to '+room+'… '+(attempts+1)+'/4')
  retryTimer=setTimeout(()=>connect(),750*2**attempts++)
  return
 }
 banner((reason||'Server disconnected')+' · Click to reconnect.')
}
function connect(credentials){
 if(leaving)return
 const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
 const deadline=setTimeout(()=>{
  if(ws!==socket||leaving)return
  ws.onclose=ws.onmessage=ws.onopen=null
  ws.close()
  disconnected(4000,'Connection timed out')
 },12000)
 ws.onopen=()=>{joinGame(credentials);credentials=null}
 ws.onclose=e=>{
  clearTimeout(deadline)
  if(ws===socket&&!leaving)disconnected(e.code,e.reason)
 }
 ws.onmessage=e=>{
  if(ws!==socket||leaving)return
  clearTimeout(deadline)
  receive(e)
 }
}
$('login').onclick=()=>selectMode('login')
$('register').onclick=()=>selectMode('register')
$('joinGame').onsubmit=e=>{
 e.preventDefault()
 if($('submitAuth').disabled)return
 const credentials={username:$('username').value,password:$('password').value,action:authMode}
 if(authMode==='register')credentials.legacy=legacyKeys()
 if([...credentials.password].length<6)return promptName('Use at least 6 characters for your password.')
 for(const id of ['submitAuth','login','register'])$(id).disabled=true
 $('nameError').textContent=''
 $('password').value=''
 if(socket?.readyState===1)joinGame(credentials)
 else connect(credentials)
}
window.addEventListener('pagehide',()=>{
 leaving=true;clearTimeout(retryTimer);clearTimeout(stableTimer)
 socket?.close(1000,'Leaving world')
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
selectMode('login')
try{sessionToken=sessionStorage.getItem(key)||''}catch{}
if(sessionToken)connect()
else promptName()
function receive(e){
 const s=JSON.parse(e.data)
 if(mainnetView()&&s.text)s.text=s.text.replace(/(\d+) mined test sats/g,(_,n)=>Mining.btc(Number(n))).replaceAll('test sats','credits')
 if(s.kind==='bitcoin'){
  if(menu==='wallet')$('status').textContent='PublicNode · '+(s.height?'mainnet block '+s.height:'unavailable')+(mainnetView()?' · Read only':' · Test signer '+(s.testSigned?'verified':'unavailable')+' · No broadcast')
  return
 }
 if(s.kind==='payment'){
  if(menu==='wallet')show('wallet',s.text)
  else notify(s.text)
  return
 }
 if(s.kind==='holdings'){if(menu==='wallet')$('status').textContent=s.text;return}
 if(s.kind==='name'){
  if(sessionToken){remember('');if(ready)return location.reload()}
  $('fail').textContent=''
  return promptName(s.error)
 }
 if(['proof','rewardError','rewardDone'].includes(s.kind)){
  rewardWaiting=false
  if(s.kind==='proof')proof=s
  if(s.kind==='rewardDone'){proof=null;walletTab='History'}
  if(menu==='wallet'){
   if(s.kind==='rewardError')$('status').textContent=s.text
   else show('wallet',s.text||'')
  }else notify(s.text||'Open your wallet to continue')
  return
 }
 if(s.kind==='chat')return receiveChat(s)
 if(s.kind==='chatError')return receiveChat({text:'Wait one second between messages. Limit 160 characters.'})
 if(s.kind==='inventory')return bagReply(s)
 if(s.kind==='welcome'){
 if(sessionToken&&sessionToken!==s.token)return socket.close(4001,'Session changed')
 remember(s.token)
 stableTimer=setTimeout(()=>{attempts=0},15000)
 $('fail').textContent=''
 if(ready){ready=false;cameraBody=null;hasSample=false}
 $('start').hidden=true;connected=true;privateNode=!!s.lab;balanceCheck=!!s.balanceCheck;paymentsActive=s.payouts===true;rewardMint=s.mint;rewardMode=s.rewardMode;practiceDestination=s.demoAddress
 $('mode').textContent=privateNode?'REGTEST · TEST SATS ONLY':paymentsActive?'MINING REWARDS':mainnetView()?'GAME BALANCE · NO CASH VALUE':'SIMULATION · NO CASH VALUE'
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
 if(menu==='chat')return
 if(menu==='bag'){ $('status').textContent=s.text;return }
 if(menu){show(menu,s.text)}else notify(s.text)
 if(s.text==='Back at camp'){p.yaw=0;p.pitch=-.075}
 return
 }
 if(s.kind==='motion')unpack(s)
 if(s.kind!=='state')return
 drops=s.drops||[]
 const oldRev=p?.packRev
 const a=s.me
 if(!ready){slot=a.slot;p=a}
 else {if(p.hp>a.hp)hurt=s.time;p={...a,yaw:p.yaw,pitch:p.pitch}}
 const changed=offers!==s.offers&&JSON.stringify(offers)!==JSON.stringify(s.offers)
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
 // Only the lantern and tower support columns affect the static scenery.
 if(!ready||changes.some(([x,z])=>['4,-6','8,-6','-14,-11','-9,-11','-14,-12','-3,-16','17,-14'].includes(x+','+z)))scenery()
 terrain(ready?changes:undefined)
 }
 if(!ready&&!privateNode)walletInfo={outside:p.outside??100000}
 syncCamera(s)
 if(menu==='wallet'&&walletTab==='Withdraw'&&paymentsActive&&lastStage!==p.payment?.stage)show('wallet')
 lastStage=p.payment?.stage
 if(oldRev!==p.packRev&&menu==='bag')updateBag()
 ready=true
}
function tile(){return floor(p.x/8)+','+floor(p.z/8)}
function zone(){let k=tile();return claims[k]?(claims[k]===p.id?'Your plot':'P'+claims[k]+' land'):k==='0,1'?'Camp':k==='-1,0'||k==='-2,0'?'Market':p.y<4?'Cavern':'Wilds'}
function near(){return hypot(p.x+5.5,p.z-2.5)<4.6&&abs(p.y-5)<2}
function notify(s){msg=s;msgEnd=clock+1.4}
let lastPacket='',lastSent=0;function input(){
 if(!ready||!connected)return
 const k=active&&!menu?keys:{}
 const controls={kind:'input',yaw:+p.yaw.toFixed(4),pitch:+p.pitch.toFixed(4),slot,w:!!k.KeyW,a:!!k.KeyA,s:!!k.KeyS,d:!!k.KeyD,jump:!!k.Space,run:!!(k.ControlLeft||doubleRun&&k.KeyW),sneak:!!k.ShiftLeft,using:using&&active&&!menu,held:held&&active&&!menu}
 const packet=JSON.stringify(controls)
 const now=performance.now()
 if(socket.readyState===1&&(packet!==lastPacket||now-lastSent>(held||using||k.ShiftLeft||k.KeyW||k.KeyA||k.KeyS||k.KeyD||k.Space?260:15000))){
 rememberInput(now,controls)
 socket.send(JSON.stringify({...controls,echo:Math.round(now)}));lastPacket=packet;lastSent=now
 }
}
setInterval(()=>{if(active)input()},50)
function cmd(action){input();send({kind:'do',action});if(action==='act'||action==='use'||action==='farm')swing=clock}
function updateFrame(dt){
 advanceCamera(dt)
 if(active&&!menu){
 p.yaw+=(+!!keys.ArrowRight-!!keys.ArrowLeft)*dt*2;p.pitch=clamp(p.pitch+(+!!keys.ArrowUp-!!keys.ArrowDown)*dt*1.6,-1.52,1.52)
 if((held||using)&&clock-swing>.34)swing=clock
 target=map.aim(cameraBody,foes)
 }
 for(let i=particles.length-1;i>=0;i--){let s=particles[i];s.x+=s.vx*dt;s.z+=s.vz*dt;s.y+=s.vy*dt;s.vy-=10*dt;if((s.life-=dt)<0)particles.splice(i,1)}
}
function quest(){
 if(!p.blocksMined)return ['Mine ₿ ore','+'+Mining.btc(Mining.block)]
 if(!stats.sold&&inv[7]<2&&!stats.slain)return ['Mine amber ore',inv[7]+' / 2']
 if(inv[7]&&!stats.sold)return ['Trade amber','RMB']
 if(!p.gear.hoe)return ['Craft a hoe','E']
 if(!stats.harvest)return ['Grow grain','G']
 if(!p.gear.helm)return ['Forge a helm','E']
 if(!Object.values(claims).includes(p.id))return ['Claim wild land','C']
 if(!p.gear.vest)return ['Explore the mines','6, −10']
 return ['Guard the valley','✓']
}
function hint(){
 if(msgEnd>clock)return msg
 if(target?.type===20)return mainnetView()?'Bitcoin ore · +'+Mining.btc(Mining.block):'Bitcoin ore · Sunpick · +200 test sats'
 if(target?.type===18)return 'Right-click   Open workbench'
 if(near())return 'Right-click   Trade with Saffron'
 if(target?.mob)return target.mob.kind+'   ·   '+target.mob.hp+' HP    ·    Strike'
 if(target?.block){
 const {x,z,type}=target,c=crops[x+','+z]
 if(type===16&&c)return c.ripe>clock?'Grain   ·   '+ceil(c.ripe-clock)+'s to harvest':'G   Harvest grain'
 if([1,2].includes(type)&&p.gear.hoe)return 'G   Plant grain   ·   '+inv.seeds+' seeds'
 if(slots[p.bar[slot]]>0&&inv[slots[p.bar[slot]]])return 'Right-click   Place '+names[p.bar[slot]]
 return (ores[type]||'Foliage')+'   ·   '+'Left-click to mine'
 }
 return 'E  Inventory    ·    G  Farm    ·    C  Claim'
}
function show(kind,feedback=''){
 if(!ready)return
 if(menu!==kind&&kind==='bag')bench=feedback==='bench'
 if(feedback==='bench')feedback=''
 menu=kind;active=false;chatView()
 document.querySelector('article').classList.toggle('bag',kind==='bag')
 held=using=doubleRun=false;keys={};input()
 $('veil').style.display='flex'
 if(document.pointerLockElement)document.exitPointerLock()
 const con=$('content');con.replaceChildren();con.closest('article').scrollTop=0
 $('title').textContent={chat:'World chat',pause:'Game menu',bag:'Inventory & crafting',claim:'Land charter',shop:'Juniper Market',help:'Field guide',wallet:mainnetView()?'Game wallet':'Test wallet',world:'Shared worlds'}[kind]
 const add=(tag,s)=>{let el=document.createElement(tag);el.textContent=s;con.append(el);return el}
 const text=s=>add('p',s)
 function tags(values){let row=add('div','');row.className='row';for(const v of values){let e=document.createElement('span');e.textContent=v;row.append(e)}}
 function button(title,cost,action,ok=true){let b=add('button',title),v=document.createElement('b');v.textContent=cost;b.append(v);b.disabled=!ok;b.onclick=()=>{if(typeof action==='function')action();else cmd(action)}}
 if(kind==='pause'){
 text('Multiplayer continues while this menu is open.')
 graphicsMenu(con)
 button(mainnetView()?'Withdraw BTC':'Withdraw mined test sats','₿',()=>{walletTab='Withdraw';show('wallet')})
 button('Inventory & crafting','E',()=>show('bag'))
 button('Controls','H',()=>show('help'))
 button('Mining & rewards guide','↗',()=>window.open('/docs','_blank','noopener'))
 button('Shared worlds','M',()=>show('world'))
 button('Log out','↗',()=>{remember('');send({kind:'logout'})})
 }else if(kind==='bag'){
 inventoryPanel(con)
 }else if(kind==='chat'){
 chatPanel(con)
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
 text('You are '+p.username+' · P'+p.id+' in '+room+'. '+(privateNode?'Private regtest. Open a second tab on this Mac to trade.':'Share this world with friends. Log in on another device to continue.'))
 tags(peers.map(b=>b.username+' · P'+b.id+' · '+floor(b.x)+', '+floor(b.z)))
 if(privateNode)button('Open second player','↗',()=>window.open(location.origin,'_blank','noopener'))
 else {
 const link=location.origin+'/?world='+room
 button('Copy invite link','↗',async()=>{try{await navigator.clipboard.writeText(link);$('status').textContent='Copied the '+room+' link.'}catch{$('status').textContent=link}})
 for(let name of ['Vale','Ridge'])button(name,name===room?'Current':'Enter',()=>location.assign('/?world='+name),name!==room)
 }
 }else{
 text('WASD move · Space jump · Left Ctrl or double-tap W to sprint · Left Shift sneak and stop at edges · Mouse to look · Esc menu.')
 text('Left-click attacks or mines. Right-click places blocks, farms with a free hand or trades at the striped stall. Hold to repeat. Middle-click selects a matching block you carry.')
 text('1–9 or wheel selects a slot. F swaps hands. Q drops one block, Ctrl+Q drops the stack. Walk over a drop to pick it up. Tools stay equipped.')
 text('T world chat · E inventory and crafting · Tab player list · F1 hide HUD · F3 coordinates · F5 camera. Browser or system shortcuts may take priority.')
 text('G plant or harvest · C claim land · V wallet & market · M worlds · R return to camp. Follow the blue marker to the caves.')
 button('Mining & rewards guide','↗',()=>window.open('/docs','_blank','noopener'))
 button('Shared worlds','M',()=>show('world'))
 }
 if(mainnetView()&&['shop','claim','wallet'].includes(kind)){
  const walker=document.createTreeWalker($('content'),NodeFilter.SHOW_TEXT)
  while(walker.nextNode())walker.currentNode.nodeValue=walker.currentNode.nodeValue.replace(/\b(?:test )?sats?\b/gi,x=>x.endsWith('s')?'credits':'credit')
 }
 $('status').textContent=feedback||(kind==='wallet'&&pendingOrder?'Checking the private node…':'')
}
function enter(){
 if(!ready||!connected)return
 if(menu==='bag'){bagSend('close');carry.hidden=true;dragging=null;overCell=-1;bench=false}
 menu='';chatView();$('veil').style.display='none';active=loading=true;held=using=doubleRun=false;keys={}
 try{view.requestPointerLock()?.catch(()=>notify('Arrow keys to aim'))}catch{notify('Arrow keys to aim')}
}
$('close').onclick=enter
function stopInput(){active=false;keys={};held=using=doubleRun=false;input()}
document.addEventListener('pointerlockchange',()=>{
 if(document.pointerLockElement!==view){
  const wasPlaying=active
  stopInput()
  if(wasPlaying&&!menu&&connected&&document.hasFocus())show('pause')
 }else if(!menu)active=true
})
window.onblur=stopInput
window.onfocus=()=>{if(document.pointerLockElement===view&&!menu)active=true}
view.oncontextmenu=e=>e.preventDefault()
view.onmousedown=e=>{
 e.preventDefault()
 if(!active){if(!menu)enter();return}
 if(e.button===1){
  const hit=map.aim(p,foes)
  const index=p.bar.slice(0,9).findIndex(i=>slots[i]===hit?.type)
  if(index>=0&&inv[hit.type]){slot=index;input()}else notify('No matching block in hotbar')
  return
 }
 if(e.button===2){
  if(!keys.ShiftLeft&&map.aim(p,foes)?.type===18)return show('bag','bench')
  if(near()&&!keys.ShiftLeft)return show('shop')
  using=true;cmd('use')
 }else if(e.button===0){held=true;cmd('act')}
}
window.onmouseup=e=>{
 if(e.button===0)held=false
 if(e.button===2)using=false
 input()
}
window.onmousemove=e=>{if(active&&document.pointerLockElement===view){p.yaw+=e.movementX*.00235;p.pitch=clamp(p.pitch-e.movementY*.00235,-1.52,1.52)}}
window.addEventListener('wheel',e=>{
 if(active&&e.deltaY){e.preventDefault();slot=(slot+Math.sign(e.deltaY)+9)%9;input()}
},{passive:false})
const panels={KeyB:'bag',KeyV:'wallet',KeyE:'bag',KeyC:'claim',KeyH:'help',KeyM:'world'}
window.onkeydown=e=>{
 if(e.metaKey||e.altKey||!ready||!connected)return
 const code=e.code
 if(menu){
  if(menu==='bag'&&overCell>=0&&overCell<48&&!e.repeat&&(/^Digit[1-9]$/.test(code)||code==='KeyF')){
   e.preventDefault();bagSend('swap',{i:overCell,j:code==='KeyF'?36:Number(code.slice(-1))-1});return
  }
  if(e.repeat||(['INPUT','SELECT'].includes(e.target.tagName)&&code!=='Escape'))return
  if(code==='Escape'||panels[code]===menu){e.preventDefault();enter()}
  return
 }
 if(code==='KeyT'&&!e.repeat){e.preventDefault();show('chat');return}
 if(!active&&!panels[code]){if(code==='Enter')enter();return}
 if(['Tab','Space','F1','F3','F5','Escape'].includes(code)||e.ctrlKey) e.preventDefault()
 if(e.repeat)return
 if(panels[code]){
  if(code==='KeyV')walletTab='Overview'
  show(panels[code]);return
 }
 if(code==='Escape'){show('pause');return}
 if(code==='KeyW'){
  const now=performance.now()
  doubleRun=now-lastForward<=300
  lastForward=now
 }
 keys[code]=true
 if(/^Digit[1-9]$/.test(code))slot=Number(code.slice(-1))-1
 if(code==='KeyR')cmd('home')
 if(code==='KeyF')cmd('swap')
 if(code==='KeyQ')cmd(e.ctrlKey?'stack':'drop')
 if(code==='KeyG')cmd('farm')
 if(code==='F1'){hideHUD=!hideHUD;chatView()}
 if(code==='F3')debugView=!debugView
 if(code==='F5')camera=(camera+1)%3
 input()
}
window.onkeyup=e=>{delete keys[e.code];if(e.code==='KeyW')doubleRun=false;if(active)input()}
requestAnimationFrame(render)
