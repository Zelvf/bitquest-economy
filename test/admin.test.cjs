const test=require('node:test'),assert=require('node:assert/strict')
const {start}=require('../signer/admin.cjs')
for(const action of ['approve','reject'])test('regtest review '+action,async()=>{
 const app=await start(0)
 try{
  const html=await (await fetch(app.url)).text()
  const target=new URL(html.match(new RegExp('action="(/'+action+'/[^"]+)"'))[1],app.url)
  const post=origin=>fetch(target,{method:'POST',headers:{origin}})
  assert.equal((await post('https://example.org')).status,403)
  const reply=await post(target.origin)
  assert.match(await reply.text(),action==='approve'?/Signed and validated/:/Rejected/)
  assert.equal((await post(target.origin)).status,409)
 }finally{await app.close()}
})
