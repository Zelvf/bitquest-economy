// Local rehearsal only. Temporary Bitcoin Core wallets, no external network.
const http=require('node:http'),fs=require('node:fs'),os=require('node:os'),path=require('node:path')
const {randomUUID}=require('node:crypto')
const {unsignedBatch}=require('./plan.js')
async function start(port=18766){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bitquest-review-'))
 let lab,server
 async function close(){
  if(server?.listening)await new Promise(resolve=>server.close(resolve))
  await lab?.close()
  fs.rmSync(dir,{recursive:true,force:true})
 }
 try{
  lab=await require('../lab.cjs').startLab(dir)
  const {cli}=lab
  const address=await cli('faucet','getnewaddress','preview','bech32')
  const txid=await cli('faucet','sendtoaddress','address='+address,'amount=0.00015000','fee_rate=2')
  const [block]=await cli(null,'generatetoaddress',1,address)
  const prev=await cli(null,'getrawtransaction',txid,1,block)
  const index=prev.vout.find(o=>o.scriptPubKey.address===address).n
  const source={address,txid,index,sats:15000,confirmations:1}
  const claims=['Finch','Rowan'].map(name=>({player:name,id:'demo-'+name,network:'regtest',kind:'approved-reward',address:require('./transaction.js').newWallet().output.address,sats:2500}))
  const plan=unsignedBatch({network:'regtest',source,claims,spentToday:0,spentHour:new Map([['finch',0],['rowan',0]]),usedIds:new Set(),policy:{min:2000,max:5000,daily:20000,maxFee:400,rate:1}})
  const nonce=randomUUID()
  let status='Awaiting review'
  server=http.createServer(async(req,res)=>{
   const host='127.0.0.1:'+server.address().port
   res.setHeader('Content-Type','text/html; charset=utf-8')
   res.setHeader('Cache-Control','no-store')
   res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'")
   function fail(n){res.writeHead(n);res.end('Request refused')}
   if(req.headers.host!==host)return fail(403)
   if(req.method==='POST'){
    if(req.headers.origin!=='http://'+host||!['/approve/'+nonce,'/reject/'+nonce].includes(req.url))return fail(403)
    if(status!=='Awaiting review')return fail(409)
    if(req.url.startsWith('/reject/'))status='Rejected'
    else{
     status='Checking with Bitcoin Core'
     try{
      await lab.verify()
      const signed=await cli('faucet','walletprocesspsbt',Buffer.from(plan.psbt).toString('base64'))
      if(!signed.complete)throw Error()
      const result=await cli(null,'finalizepsbt',signed.psbt)
      const [check]=await cli(null,'testmempoolaccept',[result.hex])
      if(!check.allowed||(await cli(null,'getrawmempool')).includes(check.txid))throw Error()
      status='Signed and validated · No broadcast'
     }catch{status='Validation failed · No broadcast'}
    }
    res.writeHead(303,{Location:'/admin'});return res.end()
   }
   if(req.method!=='GET'||req.url!=='/admin')return fail(404)
   res.end(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>BitQuest · Review</title>
   <style>body{background:#0e191c;color:#e7f1eb;font:16px/1.6 system-ui;max-width:700px;margin:6vh auto;padding:20px}b{color:#ffbc57}article{background:#18292c;border:1px solid #345153;border-radius:14px;padding:22px;margin:16px 0}code{color:#aed1cb;overflow-wrap:anywhere}strong{float:right}form{display:inline}button{cursor:pointer;background:#ffbc57;font:bold 16px system-ui;border:0;padding:14px;border-radius:8px;margin:4px}form+form button{background:#b5caca}</style>
   <b>BITQUEST &nbsp; / &nbsp; REGTEST ONLY</b><h1>Review payouts</h1>
   Two fictional players · Valueless test coins · No broadcast
   <article>Temporary test wallet <strong>15,000 sats</strong><br><code>${address}</code></article>
   ${claims.map(c=>`<article>${c.id}<strong>2,500 sats</strong><br><code>${c.address}</code></article>`).join('')}
   <article>Player total <strong>${plan.paid} sats</strong><br>Network fee <strong>${plan.fee} sats</strong><br>Change to test wallet <strong>${plan.change} sats</strong></article>
   <h3>${status}</h3>${status==='Awaiting review'?`<form method="post" action="/approve/${nonce}"><button>Approve & sign test batch</button></form><form method="post" action="/reject/${nonce}"><button>Reject</button></form>`:''}`)
  })
  server.listen(port,'127.0.0.1')
  await require('node:events').once(server,'listening')
  return {url:'http://127.0.0.1:'+server.address().port+'/admin',close}
 }catch(e){await close();throw e}
}
module.exports={start}
if(require.main===module)start().then(({url,close})=>{
 console.log(url)
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,close)
})
