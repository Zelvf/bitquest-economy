import {signing} from './signing.js'
const form=(path,label,cls='')=>`<form method="post" action="/${path}"><button class="${cls}">${label}</button></form>`
const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export function page(rows,error='',budget){
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
 <title>BitQuest · Payout review</title>
 <style>
 *{box-sizing:border-box}body{margin:0;background:#101917;color:#f5f4df;font:16px/1.55 system-ui}
 main{max-width:810px;margin:auto;padding:6vh 20px}header,section,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
 header{border-bottom:1px solid #37453d;padding-bottom:20px}b{font:bold 20px monospace;letter-spacing:2px;color:#ffca64}
 em{font:bold 12px monospace;color:#9ae5b0;background:#234234;padding:6px 10px;border-radius:5px}
 article{padding:22px;background:#192824;border:1px solid #364b42;border-radius:14px;margin:18px 0}
 code{display:block;overflow-wrap:anywhere;color:#c0d6cb;margin:6px 0 16px}small,p{color:#b6c8be}h1{letter-spacing:-1px;margin:32px 0 4px}h2,p{margin:0 0 8px}strong{color:#ffca64}
 button,input{padding:13px 16px;font:bold 16px system-ui;border:0;border-radius:7px}input{display:block;width:100%;margin:10px 0 18px;background:#101917;border:1px solid #698778;color:white}
 button{cursor:pointer;background:#ffca64;color:#182421}.quiet{color:#e4ece6;background:#34473f}footer{justify-content:start}
 </style><main><header><b>▦ BITQUEST</b><em>ADMIN</em>${rows?form('logout','Sign out','quiet'):''}</header>
 <h1>Game control</h1>
 ${budget?`<article><section><h2>${budget.paused?'Paused':'Running'}</h2>${form((budget.paused?'resume/':'pause/')+budget.revision,budget.paused?'Resume game':'Pause game')}</section>
 <small>Vale and Ridge · Pausing saves both worlds and disconnects everyone. Players can refresh after you resume.</small></article>`:''}
 <h2>Player requests</h2>
 ${signing(budget)}
 ${budget?.readOnly&&!budget?.payouts?.active?`<p>Bitcoin mainnet · Read only. Transfers locked. BitQuest mint ${budget.mint?'configured':'pending'}.</p><p>Per player · 0.0002 BTC (20,000 sats) per rolling hour across both worlds</p><small>Earlier simulation requests can only be rejected and returned to the game balance.</small>`:''}
 ${budget&&!budget.readOnly?`<article><strong>${budget.limit.toLocaleString('en-US')} test sats per player</strong><br><small>Per player across both worlds · Rolling 60 minutes</small></article>`:''}
 ${rows?'<section><h2>'+rows.filter(r=>r.state==='Pending').length+' pending</h2><a style="color:#ffca64" href="/admin">Refresh queue</a></section>'+rows.map(r=>`<article><section><h2>${escape(r.name)} · ${escape(r.world)}</h2><strong>${r.amount.toLocaleString('en-US')} test sats</strong></section>
 ${!budget?.readOnly&&r.remaining!==undefined?'<p>'+r.remaining.toLocaleString('en-US')+' of 20,000 available for this player</p>':''}
 <small>${new Date(r.at).toISOString()} · ${escape(r.method)}<br>Regtest destination</small><code>${escape(r.dest)}</code>
 ${r.state==='Pending'?budget?.paused?'<small>Paused</small>':'<footer>'+(budget?.readOnly?'':budget&&r.amount>r.remaining?'<small>Waiting for hourly allowance</small>':form('approve/'+r.id,'Approve & sign test'))+form('reject/'+r.id,'Reject','quiet')+'</footer>':'<em>'+r.state+'</em>'}
 ${r.ref?'<p>Test signature verified · Simulation reference</p><code>'+r.ref+'</code>':''}</article>`).join('')+
 (budget?.readOnly?'':'<p>Approval uses reserved test sats and a disposable test key. Rejection releases the reservation. Showing the latest 50 decisions per world.</p>'):
 `<article><form action="/login" method="post"><label>Admin password<input type="password" name="password" autocomplete="current-password" required maxlength="96"></label><p role="alert">${error}</p><button>Sign in</button></form></article>`}
 </main></html>`
}
