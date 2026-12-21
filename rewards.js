import bs58 from 'bs58'
import {bech32} from 'bech32'
import {record} from './economy.js'

const requireThat=(ok,message)=>{if(!ok)throw Error(message)}
const programs=new Set(['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA','TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'])
function pubkey(value){
 try{if(typeof value==='string'&&value.length<=44&&bs58.decode(value).length===32)return bs58.decode(value)}catch{}
 throw Error('Invalid Solana public key')
}
export function address(value){
 try{
  const {prefix,words}=bech32.decode(value)
  if(prefix==='bcrt'&&words[0]===0&&[20,32].includes(bech32.fromWords(words.slice(1)).length))return value.toLowerCase()
 }catch{}
 throw Error('Use a valid regtest bcrt1q address. Real Bitcoin addresses are disabled.')
}
const genesis='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG'
const system='11111111111111111111111111111111'
const memo='MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'
export const demoAddress=bech32.encode('bcrt',[0,...bech32.toWords(new Array(20).fill(42))])
export function mode(env){
 const {BITQUEST_MINT:mint,DEVNET_RECEIVER:receiver,SOLANA_RPC_URL:rpc}=env
 // Practice is opt-in, never a fallback for a broken connection.
 if(env.REWARD_MODE==='practice'&&!mint&&!receiver&&!rpc)return 'practice'
 try{
  pubkey(mint);pubkey(receiver)
  if(env.REWARD_MODE==='devnet'&&mint!==receiver&&new URL(rpc).protocol==='https:')return 'devnet'
 }catch{}
 return 'disabled'
}
async function rpc(env,request,method,params=[]){
 try{
  const response=await request(env.SOLANA_RPC_URL,{method:'POST',redirect:'error',signal:AbortSignal.timeout(8000),
   headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
  if(!response.ok)throw Error()
  const body=await response.json()
  if(body.error||body.id!==1)throw Error()
  return body.result
 }catch{throw Error('Solana check unavailable. No payout made.')}
}
async function checkNet(env,request){
 requireThat(mode(env)==='devnet'&&await rpc(env,request,'getGenesisHash')===genesis,'Only Solana devnet is supported')
}
async function holdings(owner,env,request,minContextSlot=0){
 const mint=env.BITQUEST_MINT
 const result=await rpc(env,request,'getTokenAccountsByOwner',[owner,{mint},{commitment:'finalized',encoding:'jsonParsed',minContextSlot}])
 requireThat(Array.isArray(result?.value)&&result.context?.slot>=minContextSlot,'Invalid Solana balance response')
 let total=0n,decimals
 const seen=new Set()
 for(const {pubkey:key,account} of result.value){
  const info=account?.data?.parsed?.info
  if(!programs.has(account?.owner)||!key||seen.has(key)||info?.owner!==owner||info.mint!==mint||info.state!=='initialized')continue
  seen.add(key)
  const t=info.tokenAmount
  if(!Number.isInteger(t?.decimals)||t.decimals<0||t.decimals>18||typeof t.amount!=='string'||!/^\d{1,20}$/.test(t.amount))continue
  decimals??=t.decimals
  requireThat(t.decimals===decimals,'Inconsistent mint decimals')
  total+=BigInt(t.amount)
 }
 requireThat(decimals!==undefined&&total>=1000000n*10n**BigInt(decimals),'At least 1,000,000 BitQuest tokens required')
}
export async function challenge(slot,m,env,local,request=fetch){
 const p=slot.p,method=mode(env)
 requireThat(method!=='disabled','Incomplete token settings. Withdrawals disabled.')
 requireThat(p.username&&Number.isSafeInteger(m.amount)&&m.amount>=(local?500:1)&&m.amount<=p.mined,'Check your mined balance and withdrawal minimum')
 const dest=address(m.dest)
 const owner=method==='devnet'?m.owner:'practice'
 if(method==='devnet'){
  pubkey(owner);requireThat(owner!==env.DEVNET_RECEIVER,'Use a different sender')
  await checkNet(env,request);await holdings(owner,env,request)
 }
 const nonce=crypto.randomUUID(),expires=Date.now()+600000
 const lamports=10000+crypto.getRandomValues(new Uint32Array(1))[0]%10000
 const receiver=method==='devnet'?env.DEVNET_RECEIVER:'Practice only'
 const ref='BQ-'+nonce
 slot.challenge={id:p.id,amount:m.amount,dest,owner,receiver,nonce,expires,method,lamports,ref}
 return {kind:'proof',...slot.challenge}
}
function matchesMemo(ix,ref){
 if(ix.programId!==memo)return false
 if(typeof ix.parsed==='string')return ix.parsed===ref
 try{return new TextDecoder().decode(bs58.decode(ix.data))===ref}catch{return false}
}
export async function authorize(slot,m,env,request=fetch){
 const c=slot.challenge
 requireThat(c&&m.nonce===c.nonce&&c.expires>Date.now()&&c.id===slot.p.id&&mode(env)===c.method,'Request expired or already used')
 if(c.method==='devnet'){
  await checkNet(env,request)
  await verifyTransfer(c,m,env,request)
 }else requireThat(m.practice===true,'Confirm the simulation')
 requireThat(slot.challenge===c&&c.expires>Date.now()&&slot.p.mined>=c.amount,'Balance or request changed')
 delete slot.challenge
 return {amount:c.amount,id:c.id,dest:c.dest,ref:c.ref,method:c.method}
}
export function complete(s,p,order,receipt){
 requireThat(p.id===order.id&&p.mined>=order.amount&&p.lastPayout!==order.ref,'Invalid settlement')
 p.mined-=order.amount;p.lastPayout=order.ref
 record(s,p,-order.amount,'Mining withdrawal',{mining:true,destination:order.dest,verification:order.method,...receipt})
}

// Read-only preflight. Never authorize a payout or expose the provider URL.
export async function inspectMainnetMint(env,mint,request=fetch){
 pubkey(mint)
 requireThat(validMintConfig({...env,BITQUEST_MAINNET_MINT:mint}),'Invalid settings')
 const cfg={SOLANA_RPC_URL:env.HELIUS_MAINNET_RPC_URL}
 requireThat(await rpc(cfg,request,'getGenesisHash')==='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','Wrong network')
 const account=(await rpc(cfg,request,'getAccountInfo',[mint,{encoding:'jsonParsed',commitment:'finalized'}]))?.value
 const parsed=account?.data?.parsed,info=parsed?.info
 requireThat(programs.has(account?.owner)&&account.executable===false&&parsed?.type==='mint'&&info?.isInitialized===true&&
  Number.isInteger(info.decimals)&&info.decimals>=0&&info.decimals<=18&&typeof info.supply==='string'&&/^\d{1,20}$/.test(info.supply),'Invalid mint')
 return {mint,program:account.owner,decimals:info.decimals}
}
export async function mainnetRead(env,owner,request=fetch){
 const endpoint=env.HELIUS_MAINNET_RPC_URL
 requireThat(typeof endpoint==='string'&&endpoint.startsWith('https://mainnet.helius-rpc.com/'),'Helius mainnet endpoint missing')
 const config={SOLANA_RPC_URL:endpoint,BITQUEST_MINT:env.BITQUEST_MAINNET_MINT}
 if(owner!==undefined){pubkey(owner);pubkey(config.BITQUEST_MINT)}
 requireThat(await rpc(config,request,'getGenesisHash')==='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d','Wrong Solana network')
 if(owner===undefined){
  const slot=await rpc(config,request,'getSlot',[{commitment:'finalized'}])
  requireThat(Number.isSafeInteger(slot)&&slot>0,'Invalid slot')
  return {network:'mainnet-beta',slot}
 }
 await holdings(owner,config,request)
 return {network:'mainnet-beta',meetsMinimum:true}
}

async function verifyTransfer(c,m,env,request){
  let ok=false
  try{ok=typeof m.signature==='string'&&m.signature.length<=88&&bs58.decode(m.signature).length===64}catch{}
  requireThat(ok,'Enter the Solana transaction signature')
  const tx=await rpc(env,request,'getTransaction',[m.signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}])
  requireThat(tx?.meta?.err===null&&tx.transaction.signatures[0]===m.signature&&Number.isSafeInteger(tx.slot),'Waiting for a successful finalized Solana transfer')
  const {accountKeys:keys,instructions:ix}=tx.transaction.message
  const receiver=keys.findIndex(k=>k.pubkey===c.receiver)
  const paid=ix.filter(i=>i.programId===system&&i.parsed?.type==='transfer'&&i.parsed.info.source===c.owner&&i.parsed.info.destination===c.receiver&&i.parsed.info.lamports===c.lamports)
  const memos=ix.filter(i=>i.programId===memo)
  requireThat(receiver>=0&&keys.some(k=>k.pubkey===c.owner&&k.signer===true)&&paid.length===1&&memos.length===1&&matchesMemo(memos[0],c.ref)&&
   Number.isSafeInteger(tx.meta.postBalances[receiver])&&Number.isSafeInteger(tx.meta.preBalances[receiver])&&tx.meta.postBalances[receiver]-tx.meta.preBalances[receiver]===c.lamports,'Transfer sender, amount, destination or memo did not match')
  await holdings(c.owner,env,request,tx.slot)

}
export async function verifyMainnetProof(env,row,signature,request=fetch){
 requireThat(row.mint===env.BITQUEST_MAINNET_MINT&&row.receiver===env.SOLANA_MAINNET_RECEIVER&&row.owner!==row.receiver,'Proof configuration changed')
 await mainnetRead(env,row.owner,request)
 await verifyTransfer({...row,ref:row.id},{signature},{SOLANA_RPC_URL:env.HELIUS_MAINNET_RPC_URL,BITQUEST_MINT:row.mint},request)
}
export function validMintConfig(env){
 try{
  pubkey(env.BITQUEST_MAINNET_MINT);pubkey(env.SOLANA_MAINNET_RECEIVER)
  return env.BITQUEST_MAINNET_MINT!==env.SOLANA_MAINNET_RECEIVER&&env.HELIUS_MAINNET_RPC_URL?.startsWith('https://mainnet.helius-rpc.com/')===true
 }catch{return false}
}
