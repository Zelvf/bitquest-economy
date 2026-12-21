// Watch-only Bitcoin adapter. Signing and broadcasting are deliberately external.
import {Transaction,Address,NETWORK,OutScript} from '@scure/btc-signer'
import {unsignedBatch} from './plan.js'
import {HOURLY_SATS,playerKey} from '../limits.js'
export const MIN=2000,MAX_FEE=500
const ensure=(ok,message)=>{if(!ok)throw Error(message)}
export const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('')
const bytes=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16))
export const isId=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
export function native(address){
 try{
  const d=Address(NETWORK).decode(address)
  if(d.type==='wpkh'&&address===address.toLowerCase())return hex(OutScript.encode(d))
 }catch{}
 throw Error('Use a lowercase native Bitcoin bc1q payment address.')
}
export async function rpc(method,...params){
 ensure(['gettxout','getrawtransaction','getblockcount','estimatesmartfee'].includes(method),'Read-only RPC')
 const r=await fetch('https://bitcoin-rpc.publicnode.com',{method:'POST',redirect:'error',signal:AbortSignal.timeout(7000),
  headers:{'content-type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params})})
 const data=await r.json()
 ensure(r.ok&&data.id===1&&!data.error,'Bitcoin lookup unavailable')
 return data.result
}
export async function prepare(row,vault,txid,index,read=rpc){
 ensure(isId(txid)&&Number.isSafeInteger(index)&&index>=0,'Invalid outpoint')
 const [coin,quote]=await Promise.all([read('gettxout',txid,index,true),read('estimatesmartfee',6)])
 ensure(coin?.confirmations>=1&&coin.scriptPubKey?.hex===native(vault)&&!coin.coinbase,'Vault input unavailable')
 const rate=Math.max(1,Math.ceil(quote.feerate*1e5))
 const source={address:vault,sats:Math.round(coin.value*1e8),txid,index,confirmations:coin.confirmations}
 const plan=unsignedBatch({network:'mainnet',source,claims:[{id:row.id,player:row.name,network:'mainnet',kind:'approved-reward',address:row.dest,sats:row.amount}],
  policy:{min:MIN,max:HOURLY_SATS,daily:HOURLY_SATS+MAX_FEE,rate,maxFee:MAX_FEE},
  spentToday:0,spentHour:new Map([[playerKey(row.name),0]]),usedIds:new Set()})
 return {psbt:btoa(String.fromCharCode(...plan.psbt)),fee:plan.fee,change:plan.change,txid,index}
}
async function lookup(id,read){
 ensure(isId(id),'Invalid Bitcoin transaction ID')
 const record=await read('getrawtransaction',id,true)
 ensure(typeof record?.hex==='string'&&record.hex.length<=2000000&&/^(?:[a-f0-9]{2})+$/.test(record.hex),'Missing transaction')
 const tx=Transaction.fromRaw(bytes(record.hex),{allowUnknownOutputs:true,allowUnknownInputs:true})
 ensure(tx.id===id&&Number.isSafeInteger(record.confirmations)&&record.confirmations>0,'Wait for confirmation')
 return {tx,confirmations:record.confirmations}
}
export async function verifyPayment(row,vault,id,read=rpc){
 const source=native(vault),dest=native(row.dest)
 ensure(source!==dest&&row.amount>=MIN&&row.amount<=HOURLY_SATS&&Number.isSafeInteger(row.amount),'Invalid payout')
 const {tx,confirmations}=await lookup(id,read)
 const height=await read('getblockcount')
 ensure(Number.isSafeInteger(height)&&Number.isSafeInteger(row.height)&&height-confirmations+1>row.height,'Payment predates approval')
 ensure(tx.inputsLength===1&&tx.outputsLength===2,'Review unexpected inputs or outputs manually')
 const input=tx.getInput(0)
 const previous=hex(input.txid)
 ensure(previous===row.plan.txid&&input.index===row.plan.index,'Unexpected funding input')
 const prev=(await lookup(previous,read)).tx.getOutput(input.index)
 ensure(hex(prev.script)===source,'Incorrect vault')
 const outs=[tx.getOutput(0),tx.getOutput(1)]
 ensure(outs.some(o=>hex(o.script)===dest&&o.amount===BigInt(row.amount))&&outs.some(o=>hex(o.script)===source&&o.amount>=500n),'Incorrect recipient, amount or change')
 const fee=Number(prev.amount-outs[0].amount-outs[1].amount)
 ensure(fee>0&&fee<=MAX_FEE,'Fee outside policy')
 return {txid:id,fee,height:height-confirmations+1}
}
