import {DurableObject} from 'cloudflare:workers'
import {page} from './page.js'
const enc=new TextEncoder()
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))),x=>x.toString(16).padStart(2,'0')).join('')
const cookie='__Host-bqreview'
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"}
function reply(body,status=200){return new Response(body,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}})}
function redirect(token){
 const h={...headers,Location:'/admin'}
 if(token!==undefined)h['Set-Cookie']=cookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+(token?1800:0)
 return new Response(null,{status:303,headers:h})
}
export default {async fetch(req,env){
 const url=new URL(req.url)
 if(url.pathname==='/')return redirect()
 if(req.method==='POST'&&(req.headers.get('Origin')!==url.origin||req.headers.get('Sec-Fetch-Site')==='cross-site'))return reply('Request refused',403)
 if(req.method==='POST'&&!(Number(req.headers.get('Content-Length')??Infinity)<=512))return reply('Request refused',413)
 if(!env.ADMIN_CHECK)return reply('Locked',503)
 return env.REVIEW.get(env.REVIEW.idFromName('practice-only-v1')).fetch(req)
}}
export class Review extends DurableObject {
 async fetch(req){return this.ctx.blockConcurrencyWhile(()=>this.handle(req))}
 async authenticate(req,pass,now){
   const store=this.ctx.storage
   const bucket='fail:'+await digest(req.headers.get('CF-Connecting-IP')||'unknown')
   const failures=await store.get(bucket)||[]
   if(failures.filter(t=>t>now-300000).length>=5)return reply(page(null,'Try again in five minutes.'),429)
   const [salt,expected]=this.env.ADMIN_CHECK.split('.')
   const key=await crypto.subtle.importKey('raw',enc.encode(pass||'-'),'PBKDF2',false,['deriveBits'])
   const hash=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),iterations:100000,hash:'SHA-256'},key,256)
   if(!pass||!crypto.subtle.timingSafeEqual(hash,Uint8Array.from(atob(expected),c=>c.charCodeAt(0)))){
    await store.put(bucket,[...failures.slice(-4),now])
    if(!await store.getAlarm())await store.setAlarm(now+300000)
    return reply(page(null,'Sign-in failed.'),401)
   }
   await store.delete(bucket)
 }
 async handle(req){
  const store=this.ctx.storage,path=new URL(req.url).pathname,now=Date.now()
  const token=req.headers.get('Cookie')?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)
  if(req.method==='POST'&&path==='/login'){
   const error=await this.authenticate(req,new URLSearchParams(await req.text()).get('password'),now)
   if(error)return error
   const session=crypto.randomUUID()
   await store.put('session',{hash:await digest(session),until:now+1800000})
   return redirect(session)
  }
  const session=token&&await store.get('session')
  if(!session||session.until<=now||session.hash!==await digest(token))return req.method==='GET'?reply(page()):reply('Sign in again',401)
  if(req.method==='POST'&&path==='/logout'){await store.delete('session');return redirect('')}
  const game=this.env.GAME.get(this.env.GAME.idFromName('bitquest-economy-v1'))
  if(req.method==='GET'&&path==='/admin')return reply(page(await game.listReviews(),'',await game.reviewBudget()))
  if(req.method==='POST'&&path==='/mint/check'){
   const mint=new URLSearchParams(await req.text()).get('mint')?.trim()
   delete session.preview
   await store.put('session',session)
   const candidate=mint&&await game.inspectMint(mint)
   if(!candidate)return reply('Could not verify an available Solana mainnet mint. Check the address, RPC and payout settings. <a href="/admin">Return</a>',422)
   session.preview={...candidate,nonce:crypto.randomUUID(),until:Date.now()+300000}
   await store.put('session',session)
   return reply(page(await game.listReviews(),'',await game.reviewBudget(),session.preview))
  }
  if(req.method==='POST'&&path==='/mint/activate'){
   const data=new URLSearchParams(await req.text()),preview=session.preview
   if(!preview||preview.until<=now||preview.nonce!==data.get('nonce')||preview.mint!==data.get('confirm')?.trim())
    return reply('Address mismatch or expired review. <a href="/admin">Check again</a>',409)
   const error=await this.authenticate(req,data.get('password'),now)
   if(error)return error
   delete session.preview
   await store.put('session',session)
   if(!await game.activateMint(preview))return reply('Activation failed. <a href="/admin">Check current settings</a>',409)
   return redirect()
  }
  const download=/^\/transaction\/(BTC-[a-f0-9-]{36})$/.exec(path)
  if(req.method==='GET'&&download){
   const budget=await game.reviewBudget()
   const row=budget.payments.find(r=>r.id===download[1])
   if(!budget.payouts.active||budget.paused||!row?.psbt)return reply('Unavailable',409)
   return new Response(Uint8Array.from(atob(row.psbt),c=>c.charCodeAt(0)),{headers:{...headers,
    'Content-Type':'application/octet-stream','Content-Disposition':'attachment; filename="'+download[1]+'.psbt"'}})
  }
  const payment=/^\/payment\/(fund|approve|reject|submit|confirm)\/(BTC-[a-f0-9-]{36})$/.exec(path)
  if(req.method==='POST'&&payment){
   const data=new URLSearchParams(await req.text()),n=data.get('index')
   const ok=await game.payoutAction(payment[1],{id:payment[2],txid:data.get('txid'),index:/^\d+$/.test(n)?Number(n):-1})
   return ok?redirect():reply('No change. Check eligibility, funding and confirmation status. Never repeat a wallet payment. <a href="/admin">Refresh</a>',409)
  }
  const control=/^\/(pause|resume)\/(\d+)$/.exec(path)
  if(req.method==='POST'&&control){
   if(await game.setPaused(control[1]==='pause',Number(control[2])))return redirect()
   return reply('Game status changed. <a href="/admin">Refresh dashboard</a>',409)
  }
  const match=/^\/(approve|reject)\/(BQ-[a-f0-9-]{36})$/.exec(path)
  if(req.method!=='POST'||!match)return reply('Missing',404)
  const result=await game.decideReview(match[2],match[1])
  if(result==='ok')return redirect()
  if(result==='locked'||result==='paused')return reply('Action locked. <a href="/admin">Refresh dashboard</a>',409)
  if(result==='limit')return reply('This player’s hourly limit would be exceeded. This request stays pending. <a href="/admin">Return to review</a>',429)
  if(result==='unavailable')return reply('Test signer unavailable. Funds remain reserved. <a href="/admin">Retry</a>',503)
  return reply('Already handled or unavailable. <a href="/admin">Review</a>',409)
 }
 async alarm(){
  const data=await this.ctx.storage.list({prefix:'fail:',limit:1000})
  for(const [k,v] of data)if(v.at(-1)<=Date.now()-300000)await this.ctx.storage.delete(k)
  if(data.size)await this.ctx.storage.setAlarm(Date.now()+300000)
 }
}
