import './public/pack.js'
export function chat(slot,m,now=Date.now()){
 if(typeof m.text!=='string')return
 const text=m.text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ').trim().replace(/\s+/g,' ')
 if(!text||text.length>160||now<(slot.chatNext||0))return
 slot.chatNext=now+1000
 return {kind:'chat',sender:slot.p.id,username:slot.p.username,text}
}
export function inventory(w,p,m){
 Pack.sync(p)
 const t=w.map.aim(p,w.state.foes)
 const large=m.bench===true&&t?.type===18
 const error=Pack.operate(p,m,large)
 return {kind:'inventory',error}
}
