const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const page=await b.newPage({viewport:{width:1280,height:800},deviceScaleFactor:2})
 page.setDefaultTimeout(15000)
 page.on('pageerror',e=>console.error(e))
 if(process.argv.includes('--high'))await page.addInitScript(()=>localStorage.setItem('bitquest-quality','High'))
 await page.goto('http://127.0.0.1:18771/')
 await require('./join.cjs')(page)
 await page.waitForFunction(()=>typeof ready!=='undefined'&&ready)
 await page.mouse.click(640,400)
 await page.waitForTimeout(800)
 console.log(await page.evaluate(async()=>{
 let bytes=0,packets=0,frames=0,calls=0,vertices=0
 const on=e=>{bytes+=e.data.length;packets++}
 socket.addEventListener('message',on)
 const orig=gl.drawArrays.bind(gl)
 gl.drawArrays=(mode,start,count)=>{vertices+=count;calls++;orig(mode,start,count)}
 const start=performance.now()
 let end=start
 while(end-start<4000){end=await new Promise(requestAnimationFrame);frames++}
 const sec=(end-start)/1000
 return {fps:+(frames/sec).toFixed(1),bytesSec:Math.round(bytes/sec),updates:+(packets/sec).toFixed(1),calls:Math.round(calls/frames),vertices:Math.round(vertices/frames),width:view.width,error:gl.getError()}
 }))
 if(process.argv.includes('--verify')){
  await page.evaluate(()=>{const sendNow=socket.send.bind(socket);socket.send=x=>setTimeout(()=>sendNow(x),130)})
  await page.keyboard.down('w')
  await page.waitForFunction(()=>typeof cameraBody!=='undefined'&&cameraBody.z<14.48&&p.z===14.5)
  await page.keyboard.up('w')
  await page.waitForTimeout(850)
  assert.ok(await page.evaluate(()=>Math.abs(cameraBody.z-p.z)<.08))
  await page.keyboard.press('Escape')
  for(const label of ['Low','Medium','High','Auto'])await page.getByRole('button',{name:label,exact:true}).click()
  console.log('PASS delayed movement, reconciliation and graphics presets')
 }
 }finally{await b.close()}
})()
