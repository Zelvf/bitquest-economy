const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try{
 const a=await b.newPage()
 a.on('pageerror',e=>{throw e})
 await a.goto(process.argv[2])
 await require('./join.cjs')(a)
 await a.waitForFunction(()=>typeof ready!=='undefined'&&ready)
 await a.keyboard.press('t')
 await a.locator('#say').waitFor()
 await a.keyboard.press('Escape')
 await a.keyboard.press('e')
 await a.locator('.recipe').filter({hasText:'Workbench'}).first().click()
 await a.waitForFunction(()=>p.pack[43]?.[0]==='10')
 for(const [width,height] of [[1280,850],[1152,720],[850,680],[740,600]]){
  await a.setViewportSize({width,height})
  const end=await a.locator('[data-cell="8"]').boundingBox(),book=await a.locator('.book').boundingBox()
  assert.ok(end.x+end.width<=book.x,'Hotbar overlaps recipe book')
  if(width===1280&&process.env.PREVIEW)await a.screenshot({path:process.env.PREVIEW})
 }
 await a.keyboard.press('e')
 await a.waitForFunction(()=>p.inv[10]===8)
 console.log('PASS world chat input, four inventory sizes, recipe preview and ingredient return')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
