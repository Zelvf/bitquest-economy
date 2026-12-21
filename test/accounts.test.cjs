const test=require('node:test'),a=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {Accounts}=require('../accounts.js')
const {allowance}=require('../limits.js')
function fixture(){
 const db=new DatabaseSync(':memory:')
 const sql={exec(q,...args){const rows=db.prepare(q).all(...args);return {toArray:()=>rows}}}
 const worlds=['Vale','Ridge'].map(name=>({name,state:{players:{},visitors:{},next:1},clients:new Map()}))
 let service=new Accounts(sql)
 const run=(m,ip='local')=>service.authorize({world:'Vale',...m},worlds,ip,()=>true,account=>account)
 return {run,db,worlds,restart(){service=new Accounts(sql)},logout:t=>service.logout(t)}
}
const register={action:'register',username:'123456',password:'!!!!!!'}
test('Minimum lengths, character freedom, salted verifiers and unique normalized accounts',async()=>{
 const {run,db}=fixture()
 a.ok((await run({...register,password:'12345'})).error)
 a.ok((await run({...register,username:'short'})).error)
 a.ok((await run({...register,username:'      '})).error)
 for(const username of ['123456','💎💎💎💎💎💎','Míne !','<name>']){
  const result=await run({...register,username})
  a.equal(result.username,username)
  a.equal(result.token.length,72)
 }
 a.match((await run({...register,username:'MI\u0301NE !'})).error,/taken/)
 const rows=db.prepare('SELECT * FROM accounts').all()
 a.equal(new Set(rows.map(r=>r.verifier)).size,4)
 a.ok(!JSON.stringify(rows).includes(register.password))
 a.equal(allowance([{hourlyApprovals:[[Date.now(),2000,'míne !']]}],'Míne !'),18000)
})
test('Guest upgrade requires proof, preserves both worlds and disables guest entry',async()=>{
 const {run,worlds,restart,logout,db}=fixture()
 const legacy=crypto.randomUUID()+crypto.randomUUID()
 for(const [i,w] of worlds.entries())w.state.players[i+1]={id:i+1,username:'Sam',mined:600}
 worlds[1].state.visitors[legacy]=2
 const data={...register,username:'sam',password:'123456'}
 a.ok((await run({username:'Sam',resume:legacy})).error)
 a.ok((await run(data)).error)
 a.ok((await run({...data,legacy:['fake']})).error)
 const user=await run({...data,legacy:[legacy]})
 a.equal(user.id,1)
 a.equal(user.username,'Sam')
 a.equal(worlds[0].state.players[1].mined,600)
 a.ok((await run({...data,legacy:[legacy]})).error)
 a.ok(!JSON.stringify(db.prepare('SELECT * FROM accounts').all()).includes(user.token))
 restart()
 a.equal((await run({resume:user.token,world:'Ridge'})).id,2)
 a.ok((await run({...data,action:'login',password:'654321'})).error)
 const next=await run({...data,action:'login'})
 a.equal(next.id,1)
 a.notEqual(next.token,user.token)
 a.ok((await run({resume:user.token})).error)
 logout(next.token)
 a.ok((await run({resume:next.token})).error)
})
test('Duplicate registration, expired session and repeated login failures',async()=>{
 const {run,db}=fixture()
 const both=await Promise.all([run(register),run(register)])
 a.equal(both.filter(r=>r.token).length,1)
 db.exec('UPDATE accounts SET expires=0')
 a.ok((await run({resume:both.find(r=>r.token).token})).error)
 for(let i=0;i<6;i++)a.match((await run({...register,action:'login',password:'wrong!'})).error,/Incorrect/)
 a.match((await run({...register,action:'login'})).error,/Too many/)
})
