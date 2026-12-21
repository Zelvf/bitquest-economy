const {chromium}=require('playwright-core'),a=require('node:assert/strict')
const origin='http://127.0.0.1:18771'
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
  const one=await b.newPage(),two=await b.newPage({viewport:{width:375,height:740}})
  const username='!'+crypto.randomUUID().slice(0,6),password='123456'
  for(const p of [one,two]){
   p.setDefaultTimeout(12000)
   await p.goto(origin+'/game')
   a.equal(await p.locator('input').filter({visible:true}).count(),2)
  }
  async function submit(p,mode,pw){
   await p.locator('#'+mode).click()
   await p.fill('#username',username)
   await p.fill('#password',pw)
   await p.locator('#submitAuth').click()
  }
  await submit(one,'register',password)
  await one.waitForFunction(()=>ready)
  const id=await one.evaluate(()=>p.id)
  await submit(two,'login','000000')
  await two.getByText(/Incorrect username/).waitFor()
  a.equal(await one.evaluate(()=>connected),true)
  await submit(two,'login',password)
  await two.waitForFunction(()=>ready)
  a.equal(await two.evaluate(()=>p.id),id)
  await one.getByText(/Signed in elsewhere/).waitFor()
  a.equal(await two.evaluate(()=>document.getElementById('password').value),'')
  await two.goto(origin+'/game?world=Ridge')
  await two.waitForFunction(()=>typeof ready!=='undefined'&&ready)
  a.equal(await two.evaluate(()=>p.username),username)
  await two.goto(origin+'/game')
  await two.waitForFunction(()=>typeof ready!=='undefined'&&ready)
  a.equal(await two.evaluate(()=>p.id),id)
  await two.evaluate(()=>show('pause'))
  await two.getByRole('button',{name:/Log out/}).click()
  await two.locator('#username').waitFor()
  a.ok(await two.evaluate(()=>!sessionStorage.getItem('bitquest-session-v1')))
  console.log('PASS registration, failed login, device switch, world switch and logout')
 }finally{await b.close()}
})()
