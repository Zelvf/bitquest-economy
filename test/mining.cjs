const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),join=require('./join.cjs')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const url=process.argv[2],a=await browser.newPage({viewport:{width:1280,height:800}}),b=await browser.newPage()
 const user='Miner'+crypto.randomUUID().slice(0,6)
 a.setDefaultTimeout(12000);b.setDefaultTimeout(12000)
 a.on('pageerror',e=>{throw e})
 await a.goto(url);await join(a,user);await a.waitForFunction(()=>ready)
 await b.goto(url);await join(b,user.toLowerCase())
 await b.waitForFunction(()=>document.getElementById('nameError').textContent.includes('taken'))
 await b.close()
 await a.reload();await a.waitForFunction(()=>typeof ready!=='undefined'&&ready)
 assert.equal(await a.evaluate(()=>p.username),user)
 console.log('PASS unique username and returning player')
 if(new URL(url).hostname==='127.0.0.1'){
  await a.mouse.click(640,400)
  await a.evaluate(()=>{p.yaw=-.59;p.pitch=-.33})
  await a.mouse.click(640,400)
  await a.waitForFunction(()=>p.mined===50)
 }
 await a.keyboard.press('v')
 await a.getByText('Withdraw mined test sats',{exact:true}).click()
 if(new URL(url).hostname==='127.0.0.1'){
  await a.getByText('Review withdrawal').click()
  await a.waitForTimeout(450)
  await a.getByText('Simulate verification and withdraw').click()
  await a.waitForFunction(()=>p.mined===0&&walletTab==='History')
  console.log('PASS mined 50 and simulated withdrawal')
 }else assert.equal(await a.getByText('Review withdrawal').isDisabled(),true)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
