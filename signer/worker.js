import {DurableObject} from 'cloudflare:workers'
import {simulate} from './transaction.js'

// Private Durable Object binding only. No public Worker entry point or key storage.
export class TestSigner extends DurableObject {
 async fetch(req){
  if(req.method!=='POST'||new URL(req.url).pathname!=='/simulate')return new Response(null,{status:404})
  try{
   const m=await req.json()
   if(Object.keys(m).sort().join(',')!=='amount,dest')throw Error()
   return Response.json(simulate(m))
  }catch{return new Response(null,{status:400})}
 }
}
export default {fetch(){return new Response(null,{status:404})}}
