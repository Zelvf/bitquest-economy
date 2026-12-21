'use strict'
globalThis.Mining=Object.freeze({
 block:200,hour:20000,
 btc(n){
  if(!Number.isSafeInteger(n))throw Error('Invalid mining amount')
  const digits=String(Math.abs(n)).padStart(9,'0')
  const fraction=digits.slice(-8).replace(/0+$/,'')
  return (n<0?'-':'')+digits.slice(0,-8)+(fraction?'.'+fraction:'')+' BTC'
 }
})
