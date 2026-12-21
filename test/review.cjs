const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
async function test(){
 const origin=process.argv[2]
 const password=require('node:fs').readFileSync(0,'utf8').trim()
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:390,height:820}})
 p.setDefaultTimeout(9000)
 const click=async label=>{await Promise.all([p.waitForNavigation().then(r=>console.log(r.status())),p.getByRole('button',{name:label}).first().click()]);console.log(label,await p.title())}
 await p.goto(origin+'/admin')
 assert.equal(await p.locator('code').count(),0)
 await p.fill('input','incorrect');await click('Sign in')
 assert.match(await p.innerText('body'),/Sign-in failed/)
 await p.fill('input',password);await click('Sign in')
 assert.match(await p.innerText('body'),/Player requests/)
 assert.match(await p.innerText('body'),/Refresh queue/)
 assert.match(await p.innerText('body'),/20,000 sats/)
 assert.match(await p.innerText('body'),/Transfers locked/)
 assert.match(await p.innerText('body'),/Bitcoin · External signing/)
 assert.match(await p.innerText('body'),/Minimum 2,000 sats · Maximum fee 500 sats/)
 if(origin.startsWith('https:'))assert.match(await p.innerText('body'),/Vault configured · Mint pending/)
 const fake='BTC-00000000-0000-0000-0000-000000000000'
 assert.equal((await p.request.get(origin+'/transaction/'+fake)).status(),409)
 assert.equal((await p.request.post(origin+'/payment/approve/'+fake,{headers:{Origin:origin},data:'test'})).status(),409)
 assert.match(await p.innerText('body'),/Pause game|Resume game/)
 const action='/reject/BQ-00000000-0000-0000-0000-000000000000'
 const post=async source=>(await p.request.post(origin+action,{headers:{Origin:source},data:'test'})).status()
 assert.equal(await post('https://example.org'),403)
 assert.equal(await post(origin),409)
 assert.equal(await p.getByLabel('Public mint address').inputValue(),'')
 const mintPost=async(originHeader,path='check')=>(await p.request.post(origin+'/mint/'+path,{headers:{Origin:originHeader},form:{mint:'invalid'}})).status()
 assert.equal(await mintPost('https://example.org'),403)
 assert.equal(await mintPost(origin,'activate'),409)
 assert.equal(await mintPost(origin),422)
 await p.reload()
 assert.equal(await p.getByLabel('Public mint address').inputValue(),'')
 assert.match(await p.innerText('body'),/Transfers locked/)
 await click('Sign out')
 assert.equal(await mintPost(origin),401)
 assert.equal(await post(origin),401)
 console.log('Review passed')
 }finally{await b.close()}
}
test()
