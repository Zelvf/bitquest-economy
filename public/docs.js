'use strict'
const blocks=document.getElementById('blocks')
function calculate(){
 const count=blocks.valueAsNumber
 const amount=count*Mining.block
 document.getElementById('total').value=blocks.validity.valid&&Number.isSafeInteger(count)
  ?amount.toLocaleString('en-US')+' sats · '+Mining.btc(amount)
  :'Enter a whole number from 0 to 1,000,000.'
}
blocks.addEventListener('input',calculate)
calculate()
