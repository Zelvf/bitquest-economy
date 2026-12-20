const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(18000)
  await page.goto(process.argv[2])
  await require('./join.cjs')(page)
  await page.waitForFunction(()=>typeof ready!=='undefined'&&ready)
  assert.equal(await page.evaluate(()=>rewardMode),'practice')
  await page.keyboard.press('v')
  await page.getByText('Check Bitcoin network & test signer').click()
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('No broadcast'))
  const message=await page.locator('#status').innerText()
  console.log(message)
  assert.match(message,/mainnet block \d+ · Test signer verified/)
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
