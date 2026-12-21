// Local game only. Terminate the browser-facing socket without a close frame.
const {chromium}=require('playwright-core'),WS=require('ws'),assert=require('node:assert/strict')
const {once}=require('node:events')
const origin='http://127.0.0.1:18771'
async function test(){
 const server=require('node:http').createServer((req,res)=>{
  require('node:http').get(origin+req.url,r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res)})
 })
 const proxy=new WS.Server({server})
 server.listen(0,'127.0.0.1')
 await once(server,'listening')
 const connections=[],messages=[],closed=[],errors=[]
 proxy.on('connection',client=>{
  const remote=new WS('ws://127.0.0.1:18771/play',{origin})
  const index=connections.push(client)-1
  const pending=[]
  messages[index]=[]
  client.on('message',raw=>{
   messages[index].push(JSON.parse(raw))
   if(remote.readyState===1)remote.send(raw.toString())
   else pending.push(raw.toString())
  })
  remote.on('open',()=>{for(const m of pending)remote.send(m)})
  remote.on('message',data=>{if(client.readyState===1)client.send(data.toString())})
  client.on('close',code=>{closed[index]=code;remote.close()})
 })
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const page=await browser.newPage()
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await page.goto('http://127.0.0.1:'+server.address().port)
  await page.locator('#playNow').click()
  await page.locator('#username').waitFor()
  assert.equal(connections.length,0)
  await require('./join.cjs')(page)
  await page.waitForFunction(()=>ready&&connected)
  const id=await page.evaluate(()=>p.id)
  await page.evaluate(()=>{
   localStorage.setItem(key,JSON.stringify(['another guest']))
   sessionStorage.removeItem(key)
   bagBusy=true;pendingOrder=true;bagQueue.push({action:'stale'})
  })
  connections[0].terminate()
  await page.waitForFunction(()=>!connected&&document.querySelector('#fail').textContent.includes('Reconnecting'))
  await page.waitForFunction(()=>connected&&ready&&document.querySelector('#fail').textContent==='')
  assert.equal(await page.evaluate(()=>p.id),id)
  assert.equal(await page.evaluate(()=>bagBusy||pendingOrder||bagQueue.length>0||active),false)
  assert.equal(connections.length,2)
  assert.deepEqual(messages[1].map(m=>m.kind),['join'])
  assert.equal(messages[1][0].local,undefined)
  assert.equal(messages[1][0].resume.length,72)
  connections[1].close(1008,'Game paused by admin')
  await page.waitForFunction(()=>document.querySelector('#fail').textContent.includes('Game paused'))
  await page.waitForTimeout(1700)
  assert.equal(connections.length,2)
  await page.evaluate(()=>localStorage.removeItem(key))
  await page.reload()
  await page.waitForFunction(()=>ready&&connected)
  const done=once(connections[2],'close')
  await page.goto('about:blank')
  await done
  assert.equal(closed[2],1000)
  assert.deepEqual(errors,[])
  console.log('PASS no idle guest socket, network loss, same guest, no action replay, pause and clean exit')
 }finally{await browser.close();for(const c of connections)c.terminate();proxy.close();server.close()}
}
test()
