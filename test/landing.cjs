const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const url=process.argv[2]||'http://127.0.0.1:18771'
  const page=await browser.newPage()
  page.setDefaultTimeout(12000)
  const errors=[],connections=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('websocket',s=>connections.push(s.url()))
  await page.goto(url)
  assert.equal(await page.locator('a[href*="github"]').count(),0)
  for(const [width,height] of [[1440,900],[390,844],[320,568],[812,375]]){
   await page.setViewportSize({width,height})
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.ok(await page.locator('#playNow').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  }
  await page.setViewportSize({width:1280,height:800})
  await page.getByRole('link',{name:'Story',exact:true}).click()
  await page.locator('.plate').scrollIntoViewIfNeeded()
  await page.locator('.plate').evaluate(img=>img.decode())
  await page.locator('nav a[href="/docs"]').click()
  await page.locator('#blocks').waitFor()
  assert.equal(connections.length,0)
  await page.locator('header .play').click()
  await page.locator('#username').waitFor()
  await page.goto(url)
  await page.locator('#playNow').click()
  await page.locator('#username').waitFor()
  for(const world of ['Vale','Ridge']){
   await page.goto(url+'/?world='+world)
   await page.waitForURL('**/game?world='+world)
   await page.locator('#username').waitFor()
   assert.equal(await page.evaluate(()=>room),world)
  }
  assert.deepEqual(errors,[])
  console.log('PASS landing, responsive layout, story, docs, play and both world invitations')
 }finally{await browser.close()}
})()
