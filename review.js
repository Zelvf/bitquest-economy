import {record} from './economy.js'
import {address} from './rewards.js'

export function hold(s,p,order){
 if(p.pendingReward||p.id!==order.id||!Number.isSafeInteger(order.amount)||order.amount<1||order.amount>p.mined||
  !['practice','devnet'].includes(order.method)||order.ref===p.lastPayout)throw Error('Invalid or pending request')
 const row={id:order.ref,name:p.username,amount:order.amount,dest:address(order.dest),method:order.method,at:Date.now(),state:'Pending'}
 p.pendingReward=row
 p.mined-=row.amount
 record(s,p,-row.amount,'Reserved for review',{mining:true,simulation:true,destination:row.dest,requestId:row.id})
}
export function decide(s,p,id,action,receipt){
 const row=p.pendingReward
 if(!row||row.id!==id||!['approve','reject'].includes(action))return false
 const approved=action==='approve'
 if(approved&&(!receipt?.simulation||!/^[a-f0-9]{64}$/.test(receipt.testReference)))throw Error('Invalid test receipt')
 const refund=approved?0:row.amount
 p.mined+=refund
 delete p.pendingReward
 p.lastPayout=id
 const result={...row,state:approved?'Approved':'Rejected',closed:Date.now(),ref:approved?receipt.testReference:null}
 const history=s.reviewHistory??=[]
 history.unshift(result)
 if(history.length>50)history.pop()
 record(s,p,refund,approved?'Approved · '+row.amount+' test sats':'Rejected · reservation returned',
  {mining:true,simulation:true,destination:row.dest,requestId:id,testReference:result.ref})
 return true
}
