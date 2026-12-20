const assert=require('node:assert/strict'),{chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createServer}=require('../server.cjs')
const {once}=require('node:events')
async function check(url){
 let browser,app,dir
 const local=!url
 try{
 if(local){
  dir=fs.mkdtempSync(path.join(os.tmpdir(),'bq-browser-'))
  app=await createServer({dir});app.server.listen(0,'127.0.0.1');await once(app.server,'listening')
  url='http://127.0.0.1:'+app.server.address().port
 }
 browser=await chromium.launch({channel:'chrome',headless:true})
 const errors=[]
 async function player(){
  const tab=await browser.newPage({viewport:{width:1200,height:810}})
  tab.setDefaultTimeout(30000)
  tab.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  tab.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,160))})
  await tab.goto(url)
 await require('./join.cjs')(tab)
  await tab.waitForFunction(()=>typeof ready!=='undefined'&&ready)
  assert.equal(await tab.evaluate(()=>privateNode),local)
  return tab
 }
 const a=await player(),b=await player()
 const click=async(tab,name)=>{await tab.waitForTimeout(220);await tab.getByRole('button',{name,exact:typeof name==='string'}).click()}
 const status=async(tab,pattern)=>{await tab.locator('#status').filter({hasText:pattern}).waitFor()}
 const readyWallet=async tab=>{
  await tab.keyboard.press('v');await tab.waitForFunction(()=>menu==='wallet'&&!pendingOrder&&!!walletInfo)
 }
 const aid=await a.evaluate(()=>p.id),bid=await b.evaluate(()=>p.id)
 assert.notEqual(aid,bid)
 await readyWallet(a);await readyWallet(b)
 await click(a,'Transfer')
 if(local){
  await a.locator('summary').click();assert.ok(await a.locator('details img').evaluate(e=>e.naturalWidth>0))
  await a.locator('summary').click()
 }
 await click(a,'Deposit');await status(a,/Deposit confirmed/)
 assert.equal(await a.evaluate(()=>coins),5000)
 console.log('PASS deposit')
 await a.locator('select').selectOption(String(bid))
 await a.getByLabel('Test sats to send').fill('1200')
 await click(a,'Send test sats');await status(a,/Sent 1200/)
 await b.waitForFunction(()=>coins===1200)
 await click(a,'Market');await a.locator('select').selectOption('10')
 await a.getByLabel('Quantity').fill('2');await click(a,'List for sale');await status(a,/Listed/)
 await click(b,'Market')
 await click(b,new RegExp('Buy · 2 × Boards · P'+aid+' · 100 sats'))
 await status(b,/Bought/)
 await a.waitForFunction(()=>coins===3898&&inv[10]===6)
 assert.equal(await b.evaluate(()=>inv[10]),10)
 assert.equal(await b.evaluate(()=>coins),1100)
 console.log('PASS player payment, escrow, sale and fee')
 await click(b,'Transfer')
 await b.getByLabel(/minimum 500/).fill('500');await click(b,'Return credits');await status(b,/Withdrawal confirmed/)
 assert.equal(await b.evaluate(()=>coins),600)
 await click(b,'History')
 if(local)assert.match(await b.locator('#content').innerText(),/Confirmed · block/)
 else assert.match(await b.locator('#content').innerText(),/simulated/)
 if(process.env.PREVIEW)await b.screenshot({path:process.env.PREVIEW})
 await b.reload()
 await b.waitForFunction(()=>typeof ready!=='undefined'&&ready)
 assert.deepEqual(await b.evaluate(()=>[p.id,coins,inv[10]]),[bid,600,10])
 assert.deepEqual(errors,[])
 console.log('PASS withdrawal, history, reconnect · '+(local?'Core':'simulation'))
 }finally{
 if(browser)await browser.close()
 if(app)await app.stop()
 if(dir)fs.rmSync(dir,{recursive:true,force:true})
 }
}
check(process.argv[2]).catch(e=>{console.error(e);process.exitCode=1})
