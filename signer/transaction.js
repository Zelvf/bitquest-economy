import {Transaction,p2wpkh,p2pkh,TEST_NETWORK} from '@scure/btc-signer'
import {secp256k1} from '@noble/curves/secp256k1.js'

const regtest={...TEST_NETWORK,bech32:'bcrt'}
export function newWallet(){
 const key=secp256k1.utils.randomSecretKey()
 const pub=secp256k1.getPublicKey(key,true)
 const output=p2wpkh(pub,regtest)
 return {key,pub,output}
}
// Only the isolated Core integration test supplies an actual regtest input.
// The service creates its own synthetic input and never returns transaction bytes.
export function signTest(wallet,source,destination,amount){
 if(!Number.isSafeInteger(amount)||amount<1||amount>50000||typeof destination!=='string'||!destination.startsWith('bcrt1q'))throw Error('Test scope only')
 const value=BigInt(amount),funding=value+500n
 const tx=new Transaction()
 tx.addInput({txid:source.txid,index:source.index,witnessUtxo:{script:wallet.output.script,amount:funding}})
 tx.addOutputAddress(destination,value,regtest)
 if(tx.sign(wallet.key)!==1)throw Error('Signing failed')
 const sig=tx.getInput(0).partialSig[0][1]
 const hash=tx.preimageWitnessV0(0,p2pkh(wallet.pub).script,1,funding)
 if(sig.at(-1)!==1||!secp256k1.verify(sig.slice(0,-1),hash,wallet.pub,{format:'der',prehash:false}))throw Error('Invalid signature')
 tx.finalize()
 return {raw:tx.extract(),id:tx.id}
}
export function simulate({dest,amount}){
 const wallet=newWallet()
 try{
  const result=signTest(wallet,{txid:crypto.getRandomValues(new Uint8Array(32)),index:0},dest,amount)
  return {simulation:true,verified:true,reference:result.id}
 }finally{wallet.key.fill(0)}
}
