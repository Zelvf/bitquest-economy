import {mainnetRead,verifyMainnetProof,validMintConfig} from './rewards.js'
import {MIN,MAX_FEE,native,prepare,verifyPayment,rpc,isId} from './signer/vault.js'
import {playerKey,HOURLY_SATS} from './limits.js'
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
export function payoutConfig(env){
 let vault=false
 try{vault=!!native(env.BTC_VAULT_ADDRESS)}catch{}
 const active=!!(vault&&env.REWARD_MODE==='mainnet-read-only'&&validMintConfig(env)&&env.PAYOUT_POLICY==='external-wallet-v1')
 return {active,vault,min:MIN,maxFee:MAX_FEE,limit:HOURLY_SATS}
}
export function available(rows,name,now){
 let left=HOURLY_SATS
 for(const r of rows)if(playerKey(r.name)===playerKey(name)&&r.stage!=='Rejected'&&(r.stage!=='Confirmed'||r.closed>now-3600000))left-=r.amount
 return left
}
export function publicStatus(row){
 const {id,stage,amount,dest,txid}=row
 return {id,stage,amount,dest,txid,...(stage==='Verify wallet'?{lamports:row.lamports,receiver:row.receiver,owner:row.owner}:{})}
}
// Both worlds live in one actor. Persist the request and balance in the same SQLite transaction.
export class Payouts{
 constructor(game){
  this.game=game
  this.sql=game.sql
  this.sql.exec('CREATE TABLE IF NOT EXISTS payouts (id TEXT PRIMARY KEY, body TEXT NOT NULL, proof TEXT UNIQUE, outpoint TEXT UNIQUE, btc TEXT UNIQUE)')
 }
 rows(){return this.sql.exec('SELECT body FROM payouts').toArray().map(r=>JSON.parse(r.body))}
 list(){
  return this.rows().reverse().map(({plan,signature,...r})=>({...r,fee:plan?.fee,change:plan?.change,source:plan&&plan.txid+':'+plan.index,
    psbt:r.stage==='Awaiting signature'?plan.psbt:undefined}))
 }
 async run(action,m,c){
  const g=this.game,env=g.settings,rev=g.revision
  check(payoutConfig(env).active&&!g.paused,'Transfers locked')
  const rows=this.rows(),old=rows.find(r=>r.id===m.id)
  const opening=action==='open'
  check(opening?!!c:!!old,'Unknown request')
  const w=opening?c.w:g.room(old.world),p=opening?c.p:w.state.players[old.player]
  const mint=env.BITQUEST_MAINNET_MINT,vault=env.BTC_VAULT_ADDRESS
  const row=opening?{id:'BTC-'+crypto.randomUUID(),name:p.username,world:w.name,player:p.id,amount:m.amount,dest:m.dest,owner:m.owner,
   receiver:env.SOLANA_MAINNET_RECEIVER,mint,vault,created:Date.now(),stage:'Requested'}:{...old}
  const live=()=>!g.paused&&rev===g.revision&&(!c||w.clients.get(p.id)===c&&c.p===p)
  check(live()&&row.name===p.username&&row.mint===mint&&row.vault===vault&&row.receiver===env.SOLANA_MAINNET_RECEIVER,'Configuration or account changed')
  if(opening){
   check(typeof row.owner==='string'&&row.owner!==row.receiver&&typeof row.dest==='string'&&row.dest.length===42&&native(row.dest)!==native(vault),'Use a different payment address')
   check(Number.isSafeInteger(row.amount)&&row.amount>=MIN&&row.amount<=HOURLY_SATS&&row.amount<=(p.payable?.[mint]||0),'Check eligible mining rewards')
   await mainnetRead(env,row.owner)
  }else if(action==='reject'){
   check(row.stage==='Requested','Cannot cancel once funding is committed')
   row.stage='Rejected';row.closed=Date.now()
  }else if(action==='fund'){
   check(row.stage==='Requested','Already reviewed')
   await mainnetRead(env,row.owner)
   row.plan=await prepare(row,vault,m.txid,m.index)
   row.stage='Verify wallet'
   row.lamports=10000+crypto.getRandomValues(new Uint32Array(1))[0]%10000
  }else if(action==='proof'){
   check(c&&row.stage==='Verify wallet','Proof not requested')
   await verifyMainnetProof(env,row,m.signature)
   row.signature=m.signature;row.stage='Verified'
  }else if(action==='approve'){
   check(row.stage==='Verified'&&row.signature,'Proof required')
   await verifyMainnetProof(env,row,row.signature)
   row.plan=await prepare(row,vault,row.plan.txid,row.plan.index)
   row.height=await rpc('getblockcount')
   check(Number.isSafeInteger(row.height)&&row.height>0,'Invalid chain height')
   row.stage='Awaiting signature'
  }else if(action==='submit'){
   check(row.stage==='Awaiting signature'&&isId(m.txid),'Check the transaction ID')
   row.txid=m.txid;row.stage='Confirming'
  }else if(action==='confirm'){
   check(row.stage==='Confirming','No payment to check')
   const result=await verifyPayment(row,vault,row.txid)
   row.actualFee=result.fee;row.block=result.height;row.stage='Confirmed';row.closed=Date.now()
  }else throw Error('Unsupported action')
  // No awaits after this point. Recheck balances, stage, and uniqueness after remote reads.
  check(live(),'Session changed')
  const current=this.rows()
  if(opening){
   check(!current.some(r=>r.name===p.username&&!['Confirmed','Rejected'].includes(r.stage)),'Request pending')
   check(row.amount<=available(current,p.username,Date.now())&&row.amount<=p.payable[mint],'Player allowance exceeded')
  }else check(current.find(r=>r.id===row.id)?.stage===old.stage,'Already processed')
  g.ctx.storage.transactionSync(()=>{
   this.sql.exec('INSERT INTO payouts VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body,proof=excluded.proof,outpoint=excluded.outpoint,btc=excluded.btc',
    row.id,JSON.stringify(row),row.signature||null,row.plan?row.plan.txid+':'+row.plan.index:null,row.txid||null)
   if(opening)p.payable[mint]-=row.amount
   if(action==='reject')p.payable[mint]+=row.amount
   p.payment=publicStatus(row)
   w.dirty=true;g.save(w)
  })
  const client=w.clients.get(p.id)
  if(client)g.snapshot(w,client)
  return row.stage
 }
}
