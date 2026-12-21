// Fixed Bitcoin amount. No exchange rate or wall-clock hour boundaries.
export const HOURLY_SATS=20000
const HOUR=3600000
export function recent(s,now){
 if(s.hourlyApprovals)return s.hourlyApprovals.filter(([time])=>time>now-HOUR)
 // Migrate the old bounded history. If earlier approvals could be missing,
 // wait until the oldest visible decision ages out before allowing more.
 const rows=s.reviewHistory||[]
 if(rows.length>=50&&rows.at(-1).closed>now-HOUR)return [[rows.at(-1).closed,HOURLY_SATS],...rows.filter(r=>r.state==='Approved').map(r=>[r.closed,r.amount])]
 return rows.filter(r=>r.state==='Approved'&&r.closed>now-HOUR).map(r=>[r.closed,r.amount])
}
export function allowance(worlds,now=Date.now()){
 let remaining=HOURLY_SATS
 for(const s of worlds)for(const [,amount] of recent(s,now))remaining-=amount
 return Number.isSafeInteger(remaining)?Math.max(0,remaining):0
}
