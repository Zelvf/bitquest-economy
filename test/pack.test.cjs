const t=require('node:test'),a=require('node:assert/strict')
const {makeWorld}=require('../rules.js'),{chat,inventory}=require('../messages.js'),{execute}=require('../economy.js')
function game(){
 const w=makeWorld(),p=w.join(1)
 function run(op,i,data={}){return Pack.operate(p,{op,i,rev:p.packRev,...data},true)}
 return {w,p,run}
}
t('migrate legacy balances, equipped armor and offhand without duplicating',()=>{
 const {p,w}=game()
 delete p.pack;delete p.packRev
 p.bar=[0,1,9,3,4,5,6,7,8,2];p.inv[10]=144;p.coins=77;p.gear={helm:true,vest:true,hoe:true}
 const old=JSON.parse(JSON.stringify(w.state))
 const q=makeWorld(0,old).join(1)
 a.deepEqual(q.pack[36],['10',64]);a.equal(q.inv[10],144);a.equal(q.coins,77);a.equal(q.pack[37][0],'helm')
 a.equal(q.inv.hoe,1);a.equal(q.gear.vest,true)
 const snap=JSON.stringify(q);Pack.sync(q);a.equal(JSON.stringify(q),snap)
})
t('all plans consume exact ingredients, mirrored and translated shapes work',()=>{
 for(const [i,[k,n,rows]] of Pack.plans.entries()){
  const {p,run}=game()
  for(const key of rows.flat().filter(Boolean))p.inv[key]=(p.inv[key]||0)+1
  Pack.sync(p)
  const before={...p.inv}
  a.equal(run('fill',i),'')
  a.equal(Pack.match(p.pack,true)[0],k)
  a.equal(run('craft',0,{shift:true}),'')
  for(const key of rows.flat().filter(Boolean))a.equal(p.inv[key],before[key]-rows.flat().filter(x=>x===key).length)
  a.equal(p.inv[k],(before[k]||0)+n)
 }
 const grid=Array(49).fill(null)
 grid[43]=grid[44]=['10',1];grid[46]=['3',1]
 a.equal(Pack.match(grid,true)[0],'hoe');a.equal(Pack.match(grid,false),undefined)
})
t('server requires aimed workbench and rejects stale or forged inventory commands',()=>{
 const {w,p}=game()
 Object.assign(p,{yaw:.5,pitch:-.26});p.inv[17]=1;Pack.sync(p)
 const m={op:'fill',i:5,bench:true,rev:p.packRev}
 a.match(inventory(w,p,m).error,/workbench/)
 w.map.put(2,5,10,18)
 a.equal(inventory(w,p,m).error,'')
 a.match(inventory(w,p,m).error,/changed/)
 w.map.put(2,5,10,0)
 a.match(inventory(w,p,{op:'craft',bench:true,rev:p.packRev}).error,/recipe/)
 a.equal(inventory(w,p,{op:'close'}).error,'')
 a.equal(p.inv[17],1);a.equal(p.inv[10],8)
 const before=JSON.stringify(p)
 for(const i of [-1,49,'__proto__',2.2,null])a.ok(inventory(w,p,{op:'click',i,rev:p.packRev}).error)
 a.equal(JSON.stringify(p),before)
})
t('split, distribute, bulk craft, duplicate rejection and escrow isolation',()=>{
 const {p,w,run}=game()
 run('click',2);run('spread',0,{path:[39,40,42,43]})
 a.equal(p.inv[10],0)
 a.throws(()=>execute(w.state,p,{action:'list',item:'10',qty:1,amount:2,seq:1},true))
 a.equal(run('craft',0,{shift:true}),'');a.equal(p.inv[18],2)
 a.ok(run('craft'));a.equal(p.inv[18],2)
 run('click',2,{right:true});a.equal(p.pack[48][1],1)
 run('close');a.equal(p.inv[18],2)
})
t('full pack keeps overflow until space opens',()=>{
 const {p,run}=game()
 p.inv[3]=2500;Pack.sync(p);a.equal(p.inv[3]+p.reserve[3],2500)
 a.ok(p.pack.slice(0,36).every(x=>x&&x[1]<=64))
 run('click',3);Pack.sync(p);a.equal(p.inv[3]+p.reserve[3]+p.pack[48][1],2500)
})
t('chat server assigns sender, limits bursts and rejects control codes and long text',()=>{
 const s={p:{id:5}}
 a.equal(chat(s,{text:'a'.repeat(161)}),undefined)
 a.deepEqual(chat(s,{sender:99,text:'Hi\nthere\u202e'},1000),{kind:'chat',sender:5,username:undefined,text:'Hi there'})
 a.equal(chat(s,{text:'Spam'},1010),undefined);a.equal(chat(s,{text:'OK'},2000).sender,5)
})
