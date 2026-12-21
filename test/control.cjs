// Local only. Never pause a public server from the test suite.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const game='http://127.0.0.1:18771',dashboard='http://127.0.0.1:18772'
async function run(){
 const b=await chromium.launch({channel:'chrome'})
 try{
 const admin=await b.newPage(),players=[]
 admin.setDefaultTimeout(10000)
 await admin.goto(dashboard+'/admin')
 await admin.fill('input',require('node:fs').readFileSync(0,'utf8').trim())
 const click=async name=>Promise.all([admin.waitForNavigation(),admin.getByRole('button',{name,exact:true}).click()])
 await click('Sign in')
 if(await admin.getByText('Resume game',{exact:true}).count())await click('Resume game')
 for(const world of ['Vale','Ridge']){
  const page=await b.newPage()
  page.setDefaultTimeout(12000)
  await page.goto(game+'/?world='+world)
  await require('./join.cjs')(page)
  await page.waitForFunction(()=>typeof ready!=='undefined'&&ready)
  assert.equal(await page.evaluate(()=>rewardMode),'mainnet-read-only')
  players.push(page)
 }
 const player=players[0]
 await player.keyboard.press('v')
 await player.getByText('Check Bitcoin mainnet').click()
 await player.waitForFunction(()=>document.getElementById('status').textContent.includes('Read only'))
 console.log(await player.locator('#status').innerText())
 await player.getByText('Bitcoin withdrawal status',{exact:true}).click()
 await player.getByText('Bitcoin withdrawals locked').waitFor()
 await player.evaluate(()=>send({kind:'requestReward',amount:1}))
 await player.waitForFunction(()=>document.getElementById('status').textContent.includes('locked'))
 const old=await admin.locator('form[action^="/pause/"]').getAttribute('action')
 await click('Pause game')
 for(const p of players)await p.waitForFunction(()=>document.getElementById('fail').textContent.includes('Game paused'))
 await player.reload()
 await player.waitForFunction(()=>document.getElementById('fail').textContent.includes('Game paused'))
 await admin.reload()
 await click('Resume game')
 assert.equal((await admin.request.post(dashboard+old,{headers:{Origin:dashboard},data:'repeat'})).status(),409)
 for(const p of players){
  await p.reload();await p.waitForFunction(()=>typeof ready!=='undefined'&&ready)
 }
 console.log('PASS transfer lock, global pause, blocked join, resume and stale form rejection')
 }finally{await b.close()}
}
run()
