const safe=s=>String(s).replace(/[^a-zA-Z0-9_: .-]/g,'')
const form=(id,action,label,fields='')=>`<form method="post" action="/payment/${action}/${id}">${fields}<button>${label}</button></form>`
export function signing(budget){
 if(!budget?.payouts)return ''
 const {active,vault,min,maxFee}=budget.payouts
 const status=active?'Enabled':'Transfers locked'
 const rows=budget.payments||[]
 return `<article><h2>Bitcoin · External signing</h2><strong>${status}</strong>
 <p>Vault ${vault?'configured':'missing'} · Mint ${budget.mint?'configured':'pending'}</p>
 <p>Minimum ${min.toLocaleString('en-US')} sats · Maximum fee ${maxFee} sats · 20,000 sats per player per rolling hour</p>
 <small>Confirm each native BTC send in MetaMask or a PSBT wallet. Never enter a private key here.</small></article>`+
 rows.map(r=>{
  const id=safe(r.id)
  let controls=''
  if(active&&!budget.paused){
   if(r.stage==='Requested')controls=`<p>Reserve one confirmed, ordinary vault output. Exclude inscriptions. This enables the SOL proof step and commits the reservation.</p>`+
    form(id,'fund','Reserve funding','<label>Vault funding transaction ID<input name="txid" pattern="[a-f0-9]{64}" required></label><label>Output index<input name="index" type="number" min="0" required></label>')+form(id,'reject','Reject and refund')
   if(r.stage==='Verified')controls=form(id,'approve','Approve for wallet signing')
   if(r.stage==='Awaiting signature')controls=`<p>Use only one method. Check all details on the wallet screen. Never repeat a send if the outcome is unclear.</p>
   <strong>Send ${(r.amount/1e8).toFixed(8)} BTC on Bitcoin mainnet</strong><code>${safe(r.dest)}</code>
   <p>In MetaMask choose native BTC and send the exact amount. Stop if the input, change address or fee cannot be checked. The dashboard cannot cap an external wallet fee.</p>
   <p><a style="color:#ffca64" href="bitcoin:${safe(r.dest)}?amount=${(r.amount/1e8).toFixed(8)}">Open Bitcoin wallet</a> · Check which wallet opens.</p>
   <details><summary>Alternative · sign and broadcast this PSBT in a compatible wallet</summary><a style="color:#ffca64" href="/transaction/${id}">Download PSBT</a><code>${r.psbt}</code></details>`+
   form(id,'submit','Record sent transaction','<label>Broadcast transaction ID<input name="txid" required pattern="[a-f0-9]{64}"></label>')
   if(r.stage==='Confirming')controls=form(id,'confirm','Check on-chain confirmation')
  }
  return `<article><section><h2>${safe(r.name)} · ${safe(r.world)}</h2><em>${safe(r.stage)}</em></section>
  <strong>${r.amount} sats</strong><code>${safe(r.dest)}</code>
  ${r.source?`<small>Reserved input</small><code>${safe(r.source)}</code><small>Change to vault</small><code>${safe(r.vault)}</code><p>Planned fee ${r.fee} sats · Change ${r.change} sats</p>`:''}
  ${r.txid?'<code>'+safe(r.txid)+'</code>':''}${controls}</article>`
 }).join('')
}
