import './public/mining.js'
export const HOURLY_SATS=Mining.hour
const HOUR=3600000
export function playerKey(name){
 if(typeof name!=='string'||!name.trim()||[...name].length>24)throw Error('Missing player identity')
 return name.normalize('NFC').toLowerCase()
}
export function recent(s,now){
 const cutoff=now-HOUR
 if(s.hourlyApprovals?.every(row=>row.length===3))return s.hourlyApprovals.filter(([time])=>time>cutoff)
 const history=s.reviewHistory||[]
 const rows=history.filter(r=>r.state==='Approved'&&r.closed>cutoff).map(r=>[r.closed,r.amount,playerKey(r.name)])
 // Match legacy approvals to receipts. Missing historical receipts expire within an hour.
 const unmatched=rows.slice()
 for(const [at,amount] of s.hourlyApprovals||[]){
  if(at<=cutoff)continue
  const index=unmatched.findIndex(([t,n])=>at===t&&amount===n)
  if(index>=0)unmatched.splice(index,1)
  else rows.push([at,HOURLY_SATS,null])
 }
 if(!s.hourlyApprovals&&history.length>=50&&history.at(-1).closed>cutoff)rows.push([history.at(-1).closed,HOURLY_SATS,null])
 return rows
}
export function allowance(worlds,name,now=Date.now()){
 const player=playerKey(name)
 let remaining=HOURLY_SATS
 for(const s of worlds)for(const [,amount,owner] of recent(s,now)){
  if(owner===player||owner===null)remaining-=amount
 }
 return Number.isSafeInteger(remaining)?Math.max(0,remaining):0
}
