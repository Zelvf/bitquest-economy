const test=require('node:test'),a=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite'),{registerHooks}=require('node:module')
const {pbkdf2Sync,timingSafeEqual}=require('node:crypto')
const mock='data:text/javascript,export class DurableObject{constructor(ctx,env){this.ctx=ctx;this.env=env}}'
registerHooks({resolve(id,ctx,next){return id==='cloudflare:workers'?{url:mock,shortCircuit:true}:next(id,ctx)}})
const {BitQuest}=require('../worker.js'),{Review}=require('../admin/worker.js')
const {inspectMainnetMint}=require('../rewards.js')
const key=n=>require('bs58').default.encode(Buffer.alloc(32,n))
const mint=key(2),env={REWARD_MODE:'mainnet-read-only',PAYOUT_POLICY:'external-wallet-v1',BITQUEST_MAINNET_MINT:'',
 BTC_VAULT_ADDRESS:require('bech32').bech32.encode('bc',[0,...require('bech32').bech32.toWords(Buffer.alloc(20,7))]),
 HELIUS_MAINNET_RPC_URL:'https://mainnet.helius-rpc.com/',SOLANA_MAINNET_RECEIVER:key(3)}
const genesis='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
const account={owner:'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',executable:false,
 data:{parsed:{type:'mint',info:{isInitialized:true,decimals:6,supply:'1000000000000'}}}}
function rpc(value,chain=genesis){
 return async(url,opt)=>{
  const {method,params}=JSON.parse(opt.body)
  if(method!=='getGenesisHash'){
   a.equal(method,'getAccountInfo')
   a.deepEqual(params,[mint,{encoding:'jsonParsed',commitment:'finalized'}])
  }
  return Response.json({id:1,result:method==='getGenesisHash'?chain:{value}})
 }
}
function context(){
 const db=new DatabaseSync(':memory:')
 return {storage:{sql:{exec(q,...args){const rows=db.prepare(q).all(...args);return {toArray:()=>rows}}}}}
}
test('Finalized initialized mainnet mint only',async()=>{
 for(const bad of [null,{...account,owner:key(1)},{...account,executable:true},{...account,data:{parsed:{type:'account'}}},
 {...account,data:{parsed:{type:'mint',info:{isInitialized:false,decimals:6,supply:'0'}}}}])
  await a.rejects(inspectMainnetMint(env,mint,rpc(bad)))
 await a.rejects(inspectMainnetMint(env,mint,rpc(account,'devnet')))
 await a.rejects(inspectMainnetMint(env,env.SOLANA_MAINNET_RECEIVER,rpc(account)))
 a.equal((await inspectMainnetMint(env,mint,rpc(account))).mint,mint)
})
test('Admin session, confirmation, recheck, one-time activation and restart',async t=>{
 t.mock.method(global,'fetch',rpc(account))
 const ctx=context(),game=new BitQuest(ctx,env)
 const store=new Map(),password=crypto.randomUUID()
 store.put=store.set;store.getAlarm=()=>true
 crypto.subtle.timingSafeEqual=timingSafeEqual
 const admin=new Review({storage:store},{GAME:{get:()=>game,idFromName:x=>x},ADMIN_CHECK:'test.'+pbkdf2Sync(password,'test',100000,32,'sha256').toString('base64')})
 let cookie=''
 const post=(path,data)=>admin.handle(new Request('https://example.org/'+path,{method:'POST',headers:{cookie},body:new URLSearchParams(data)}))
 a.equal((await post('mint/check',{mint})).status,401)
 cookie=(await post('login',{password})).headers.get('Set-Cookie').split(';')[0]
 const preview=async()=>{
  const res=await post('mint/check',{mint})
  a.match(await res.text(),/Activate mint for both worlds/)
  return {nonce:store.get('session').preview.nonce,confirm:mint,password}
 }
 const activate=data=>post('mint/activate',data)
 const old=await preview()
 store.get('session').preview.until=0
 a.equal((await activate(old)).status,409)
 const valid=await preview()
 a.equal((await activate(old)).status,409)
 a.equal((await activate({...valid,confirm:key(4)})).status,409)
 a.equal((await activate({...valid,password:'incorrect'})).status,401)
 global.fetch.mock.mockImplementation(rpc(null))
 a.equal((await activate(valid)).status,409)
 a.equal(game.reviewBudget().payouts.active,false)
 global.fetch.mock.mockImplementation(rpc(account))
 const fresh=await preview()
 a.equal((await activate(fresh)).status,303)
 a.equal((await activate(fresh)).status,409)
 const restarted=new BitQuest(ctx,env)
 a.equal(restarted.reviewBudget().mint,mint)
 a.equal(restarted.reviewBudget().payouts.active,true)
 a.equal(await restarted.inspectMint(key(4)),null)
 a.equal(env.BITQUEST_MAINNET_MINT,'')
})
