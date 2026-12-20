import {demoAddress} from './rewards.js'

// PublicNode receives only a constant public chain query. Never forward a game payload.
export async function bitcoinHeight(request=fetch){
 const r=await request('https://bitcoin-rpc.publicnode.com',{
  method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getblockchaininfo',params:[]}),signal:AbortSignal.timeout(6000)
 })
 if(!r.ok)throw Error('RPC unavailable '+r.status)
 const {result,error}=await r.json()
 if(error||result?.chain!=='main'||result.initialblockdownload!==false||!Number.isSafeInteger(result.blocks)||result.blocks<1)throw Error('Invalid mainnet response')
 return result.blocks
}
export async function testReceipt(env,{amount,dest}){
 const ns=env.TEST_SIGNER
 const resp=await ns.get(ns.idFromName('test-v1')).fetch('https://internal/simulate',{
  method:'POST',body:JSON.stringify({amount,dest})
 })
 if(!resp.ok)throw Error('Signer failed')
 const r=await resp.json()
 if(r.simulation!==true||r.verified!==true||typeof r.reference!=='string'||!/^[a-f0-9]{64}$/.test(r.reference))throw Error('Invalid test receipt')
 return {simulation:true,testReference:r.reference}
}
export async function bitcoinStatus(env){
 const [height,signer]=await Promise.allSettled([bitcoinHeight(),testReceipt(env,{amount:500,dest:demoAddress})])
 if(height.status==='rejected')console.warn('Read-only Bitcoin check failed',height.reason?.message)
 return {kind:'bitcoin',height:height.status==='fulfilled'?height.value:null,testSigned:signer.status==='fulfilled'}
}
