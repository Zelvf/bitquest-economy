import {createHash,randomUUID,scrypt,timingSafeEqual} from 'node:crypto'
import {Buffer} from 'node:buffer'
import {playerKey} from './limits.js'

const digest=value=>createHash('sha256').update(value).digest('hex')
const derive=(password,salt)=>new Promise((resolve,reject)=>{
 scrypt(password,salt,32,{N:16384,r:8,p:5},(error,key)=>error?reject(error):resolve(key))
})
const fail=error=>({error})
const invalid='Incorrect username or password.'
const expired='Session ended. Log in again.'
const taken='Name taken. Log in or use your original browser to secure a guest save.'
const lifetime=24*60*60*1000
const size=value=>typeof value==='string'&&value.isWellFormed()?[...value].length:0

// Only the game server sees this table. No verifier or session key belongs in player snapshots.
export class Accounts{
 constructor(sql,privateLab=false){
  this.sql=sql
  this.privateLab=privateLab
  sql.exec('CREATE TABLE IF NOT EXISTS accounts (name TEXT PRIMARY KEY, display TEXT NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, session TEXT UNIQUE, expires INTEGER NOT NULL)')
  this.attempts=new Map()
  this.working=0
 }
 row(query,...args){return this.sql.exec(query,...args).toArray()[0]}
 logout(token){this.sql.exec('UPDATE accounts SET session=NULL,expires=0 WHERE session=?',digest(token))}
 limited(key,limit){
  const now=Date.now()
  for(const [k,b] of this.attempts)if(b.end<=now)this.attempts.delete(k)
  const bucket=this.attempts.get(key)||{end:now+300000,n:0}
  if(this.attempts.size>=2048&&!this.attempts.has(key))return true
  this.attempts.set(key,bucket)
  return ++bucket.n>limit
 }
 async authorize(m,worlds,ip,live,commit){
  const resume=typeof m.resume==='string'&&m.resume.length===72
  const create=m.action==='register'
  let name,display,salt,verifier,prior,token,expires
  if(resume){
   const account=this.row('SELECT * FROM accounts WHERE session=? AND expires>?',digest(m.resume),Date.now())
   if(!account)return fail(expired)
   ;({name,display,expires}=account)
   token=m.resume
  }else{
   if(!create&&m.action!=='login')return fail('Log in or create an account to play.')
   if(!size(m.username)||size(m.username)>24)return fail('Enter a username up to 24 characters.')
   display=m.username.trim().normalize('NFC')
   if(!display||/[\r\n]/.test(display))return fail('Enter a visible username.')
   name=playerKey(display)
   if(size(m.password)<6||size(m.password)>256)return fail('Use 6–256 characters for your password.')
   if(this.working>=2||this.limited('ip:'+ip,30)||this.limited('user:'+name,6))return fail('Too many attempts. Wait five minutes and retry.')
   prior=this.row('SELECT * FROM accounts WHERE name=?',name)
   if(create){
    if(prior)return fail(taken)
    // The old server reserved names across both worlds. Only a matching guest
    // credential can convert that name, and conversion is possible just once.
    const keys=(Array.isArray(m.legacy)?m.legacy:[]).slice(0,18)
     .filter(t=>typeof t==='string'&&t.length===(this.privateLab?48:72)).map(t=>this.privateLab?digest(t):t)
    let reserved=false,proved=false
    for(const w of worlds){
     const {players,visitors}=w.state
     for(const p of Object.values(players))if(p.username&&playerKey(p.username)===name){
      reserved=true;display=p.username
      if(keys.some(k=>Object.hasOwn(visitors,k)&&visitors[k]===p.id))proved=true
     }
    }
    if(reserved&&!proved)return fail(taken)
    if(!reserved&&size(display)<6)return fail('New usernames need at least 6 characters.')
   }else if(prior)display=prior.display
   salt=prior?.salt||randomUUID()
   this.working++
   let key
   try{key=await derive(m.password,salt)}finally{this.working--}
   if(!create&&(!prior||!timingSafeEqual(key,Buffer.from(prior.verifier,'hex'))))return fail(invalid)
   if(create&&this.row('SELECT name FROM accounts WHERE name=?',name))return fail(taken)
   verifier=key.toString('hex')
   token=randomUUID()+randomUUID()
   expires=Date.now()+lifetime
  }
  // Recheck capacity after hashing. All remaining work is synchronous.
  if(!live())return fail('Connection ended.')
  const w=worlds.find(room=>room.name===m.world)
  const existing=Object.values(w.state.players).find(p=>p.username&&playerKey(p.username)===name)
  if(!existing&&w.state.next>(this.privateLab?64:120))return fail('Character limit reached in this world.')
  if(w.clients.size>=8&&!w.clients.has(existing?.id))return fail('World full. Choose another world.')
  if(!resume){
   if(create)this.sql.exec('INSERT INTO accounts VALUES(?,?,?,?,?,?)',name,display,salt,verifier,digest(token),expires)
   else this.sql.exec('UPDATE accounts SET session=?,expires=? WHERE name=?',digest(token),expires,name)
   this.attempts.delete('user:'+name)
  }
  return commit({username:display,token,expires,id:existing?.id})
 }
}
