// Offline payout preparation only. No private keys, signing or broadcast.
import {HOURLY_SATS,playerKey} from '../limits.js'
import {Transaction,TEST_NETWORK,NETWORK,Address,OutScript} from '@scure/btc-signer'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const sats=n=>Number.isSafeInteger(n)&&n>0&&n<=2100000000000000
const regtest={...TEST_NETWORK,bech32:'bcrt'}
function script(address,network){
 const decoded=Address(network).decode(address)
 check(decoded?.type==='wpkh','Use a native P2WPKH address')
 return OutScript.encode(decoded)
}
export function unsignedBatch({network,source,claims,policy,spentToday,spentHour,usedIds}){
 check(network==='regtest'||network==='mainnet','Network missing')
 const net=network==='regtest'?regtest:NETWORK
 check(policy&&[policy.min,policy.max,policy.daily,policy.maxFee,policy.rate].every(sats)
  &&policy.min>=500&&policy.min<=policy.max&&policy.max<=policy.daily,'Configure payout limits')
 check(usedIds instanceof Set&&Number.isSafeInteger(spentToday)&&spentToday>=0,'Require settled and reserved amounts')
 check(source&&sats(source.sats)&&Number.isSafeInteger(source.confirmations)&&source.confirmations>=1
  &&/^[0-9a-f]{64}$/.test(source.txid)&&Number.isSafeInteger(source.index)&&source.index>=0&&source.index<4294967295,'Invalid funding input')
 const fundingScript=script(source.address,net)
 check(Array.isArray(claims)&&claims.length>0&&claims.length<=25,'Invalid batch size')
 const ids=new Set(usedIds)
 check(spentHour instanceof Map,'Hourly spend by player required')
 const totals=new Map(spentHour)
 const outputs=new Map()
 let paid=0
 for(const c of claims){
  check(c.network===network&&c.kind==='approved-reward'&&typeof c.id==='string'&&/^[A-Za-z0-9_-]{8,80}$/.test(c.id)&&!ids.has(c.id),'Invalid or duplicate claim')
  check(sats(c.sats)&&c.sats>=policy.min&&c.sats<=policy.max,'Outside payout limits')
  const player=playerKey(c.player),used=totals.get(player)
  check(Number.isSafeInteger(used)&&used>=0&&c.sats<=HOURLY_SATS-used,'Hourly player budget missing or exceeded')
  totals.set(player,used+c.sats)
  ids.add(c.id)
  script(c.address,net)
  const addr=c.address.toLowerCase()
  check(addr!==source.address.toLowerCase(),'Refusing self payment')
  outputs.set(addr,(outputs.get(addr)||0)+c.sats)
  paid+=c.sats
  check(paid<=policy.daily-spentToday,'Daily budget exhausted')
 }
 // Conservative size estimate for one compressed P2WPKH input and one change output.
 const vbytes=11+69+31*(outputs.size+1)
 const fee=vbytes*policy.rate
 check(fee<=policy.maxFee&&paid+fee<=policy.daily-spentToday,'Fee or daily budget exceeded')
 const change=source.sats-paid-fee
 check(change>=500,'Insufficient input or change below minimum')
 const tx=new Transaction()
 tx.addInput({txid:source.txid,index:source.index,witnessUtxo:{script:fundingScript,amount:BigInt(source.sats)}})
 for(const [address,sats] of outputs)tx.addOutputAddress(address,BigInt(sats),net)
 tx.addOutputAddress(source.address,BigInt(change),net)
 check(tx.fee===BigInt(fee),'Fee mismatch')
 return {psbt:tx.toPSBT(),fee,paid,change,vbytes,outputs:outputs.size}
}
