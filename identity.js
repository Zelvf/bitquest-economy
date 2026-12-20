export function chooseName(existing,input,players){
 if(existing?.username)return {username:existing.username}
 const username=typeof input==='string'?input.trim():''
 if(!/^[A-Za-z][A-Za-z0-9_]{2,15}$/.test(username))return {error:username?'Start with a letter. Use 3–16 letters, numbers or underscores.':''}
 if(players.some(p=>p.username?.toLowerCase()===username.toLowerCase()))return {error:'That name is taken. Try another.'}
 return {username}
}
