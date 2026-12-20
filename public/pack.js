// Shared deterministic slot operations. The server runs them again against its own inventory.
globalThis.Pack=(()=>{
 const types=['pick','blade','10','3','2','1','5','7','14',null,'18','19','15','17','seeds','grain','meal','helm','vest','hoe','edge','8','9','4']
 const labels=['Sunpick','Bronze blade','Cedar boards','Stone','Soil','Turf','Cedar logs','Amber','Copper ore','Empty hand','Workbench','Mosaic brick','Frost crystal','Copper bar','Seeds','Grain','Loaf','Copper helm','Copper vest','Field hoe','Crystal edge','Sand','Lagoon stone','Bedrock']
 const name=k=>labels[types.indexOf(k)]||'Material'
 const single=k=>['pick','blade','helm','vest','hoe','edge'].includes(k)
 const cap=k=>single(k)?1:64
 const plans=[
  ['10',4,[['5']]],
  ['18',1,[['10','10'],['10','10']]],
  ['hoe',1,[['10','10'],[null,'3']]],
  ['17',1,[['14','14'],['3',null]]],
  ['meal',1,[['grain','grain']]],
  ['helm',1,[['10','17','10']]],
  ['vest',1,[['17',null,'17'],[null,'15',null]]],
  ['edge',1,[['15'],['15'],['17']]],
  ['19',4,[['3','3','3'],['3','7','3'],['3','3','3']]]
 ]
 const range=(n,start=0)=>Array.from({length:n},(_,i)=>start+i)
 const storage=range(36),grid=range(9,39),cursor=48
 const fits=(i,k)=>i===37?k==='helm':i===38?k==='vest':true
 const valid=i=>Number.isInteger(i)&&i>=0&&i<48
 const small=[39,40,42,43]
 function insert(a,k,n,order=storage){
  for(const empty of [false,true])for(const i of order){
   if(!n)return 0
   if(!fits(i,k)||(empty?a[i]!=null:a[i]?.[0]!==k))continue
   const have=a[i]?.[1]||0,take=Math.min(n,cap(k)-have)
   if(take){a[i]=[k,have+take];n-=take}
  }
  return n
 }
 function match(a,large){
  const cells=grid.filter(i=>a[i])
  if(!cells.length||(!large&&cells.some(i=>!small.includes(i))))return
  const top=Math.min(...cells.map(i=>Math.floor((i-39)/3))),left=Math.min(...cells.map(i=>(i-39)%3))
  for(const plan of plans){
   const rows=plan[2]
   if(rows.flat().filter(Boolean).length!==cells.length)continue
   for(const flip of [false,true]){
    if(cells.every(i=>{
     const x=(i-39)%3-left,y=Math.floor((i-39)/3)-top
     return rows[y]?.[flip?rows[0].length-1-x:x]===a[i][0]
    }))return plan
   }
  }
 }
 function totals(a){
  const out={}
  for(const pair of a.slice(0,37))if(pair&&!['pick','blade'].includes(pair[0]))out[pair[0]]=(out[pair[0]]||0)+pair[1]
  return out
 }
 function commit(p,a){
  p.pack=a;p.packRev=(p.packRev||0)+1
  p.bar=[...a.slice(0,9),a[36]].map(pair=>pair?types.indexOf(pair[0]):9)
  const counts=totals(a)
  for(const k of Object.keys(p.inv))p.inv[k]=0
  Object.assign(p.inv,counts)
  Object.assign(p.gear,{helm:!!a[37],vest:!!a[38],hoe:!!counts.hoe,edge:!!counts.edge})
 }
 // Existing saves and world actions use aggregate counts. Preserve the chosen slot layout.
 function sync(p,preferred=-1){
  const fresh=!p.pack,a=p.pack||Array(49).fill(null)
  if(fresh){
   const old=p.bar||range(10)
   old.forEach((index,i)=>{
    const k=types[index],n=single(k)?1:Math.min(64,p.inv[k]||0)
    if(k&&n)a[i===9?36:i]=[k,n]
   })
   if(p.gear.helm)a[37]=['helm',1]
   if(p.gear.vest)a[38]=['vest',1]
   for(const k of ['hoe','edge'])if(p.gear[k])p.inv[k]=1
  }
  let dirty=fresh
  const counts=totals(a)
  for(const k of Object.keys(p.inv)){
   let diff=p.inv[k]-(counts[k]||0)
   if(!diff)continue
   dirty=true
   if(diff>0){
    const left=insert(a,k,diff,['seeds','grain','meal','hoe','edge','17'].includes(k)?[...range(27,9),...range(9)]:storage)
    if(left)(p.reserve??={})[k]=(p.reserve[k]||0)+left
   }else{
    for(const i of [preferred,...range(37)])if(a[i]?.[0]===k&&diff<0){
     const take=Math.min(a[i][1],-diff)
     a[i][1]-=take;diff+=take
     if(!a[i][1])a[i]=null
    }
   }
  }
  for(const [k,n] of Object.entries(p.reserve||{})){
   const left=insert(a,k,n)
   if(left!==n){dirty=true;if(left)p.reserve[k]=left;else delete p.reserve[k]}
  }
  if(dirty)commit(p,a)
 }
 function operate(p,m,large){
  if(m.rev!==p.packRev&&m.op!=='close')return 'Inventory changed. Try again.'
  const a=p.pack.map(v=>v&&[...v]),i=m.i,j=m.j,hand=a[cursor]
  const allowed=n=>valid(n)&&(n<39||large||small.includes(n))
  function clearGrid(){
   for(const n of [...grid,cursor])if(a[n]){
    const left=insert(a,...a[n])
    if(left)return false
    a[n]=null
   }
   return true
  }
  if(m.op==='close'){
   if(!clearGrid())return 'Items kept in crafting slots. Make space to return them.'
  }else if(m.op==='fill'){
   if(!Number.isInteger(i)||!plans[i])return 'Unknown recipe'
   const rows=plans[i][2]
   if(!large&&(rows.length>2||rows[0].length>2))return 'Right-click a placed workbench'
   if(!clearGrid())return 'Make room in your pack'
   for(const [y,row] of rows.entries())for(const [x,k] of row.entries())if(k){
    const src=storage.find(n=>a[n]?.[0]===k)
    if(src===undefined)return 'Missing '+name(k)
    a[39+y*3+x]=[k,1]
    if(!--a[src][1])a[src]=null
   }
  }else if(m.op==='craft'){
   const plan=match(a,large)
   if(!plan)return 'No matching recipe'
   const [k,n]=plan
   do{
    const copy=a.slice()
    if(insert(copy,k,n,m.shift?storage:[cursor]))return 'Make room for the result'
    for(let t=0;t<a.length;t++)a[t]=copy[t]
    for(const t of grid)if(a[t]&&!--a[t][1])a[t]=null
   }while(m.shift&&match(a,large)===plan)
  }else if(m.op==='spread'){
   if(!hand||!Array.isArray(m.path)||!m.path.every(allowed))return 'Pick up a stack first'
   const path=[...new Set(m.path)].filter(n=>fits(n,hand[0])&&(!a[n]||a[n][0]===hand[0]))
   if(!path.length)return 'No matching slots'
   const each=m.right?1:Math.max(1,Math.floor(hand[1]/path.length))
   for(const n of path){
    const count=Math.min(each,hand[1])
    hand[1]-=count-insert(a,hand[0],count,[n])
    if(!hand[1]){a[cursor]=null;break}
   }
  }else if(allowed(i)){
   const pair=a[i]
   if(m.op==='quick'&&pair){
    const equip=pair[0]==='helm'?37:pair[0]==='vest'?38:null
    const dest=i>=36?storage:equip&&!a[equip]?[equip]:i<9?range(27,9):range(9)
    const left=insert(a,...pair,dest)
    a[i]=left?[pair[0],left]:null
   }else if(m.op==='swap'&&allowed(j)&&j!==i){
    if(pair&&!fits(j,pair[0])||a[j]&&!fits(i,a[j][0]))return 'Wrong equipment slot'
    ;[a[i],a[j]]=[a[j],pair]
   }else if(m.op==='click'){
    if(!hand&&pair){
     const n=m.right?Math.ceil(pair[1]/2):pair[1]
     a[cursor]=[pair[0],n];pair[1]-=n;if(!pair[1])a[i]=null
    }else if(hand&&fits(i,hand[0])){
     if(pair&&pair[0]!==hand[0]){a[i]=hand;a[cursor]=pair}
     else{
      const n=m.right?1:hand[1]
      hand[1]-=n-insert(a,hand[0],n,[i])
      if(!hand[1])a[cursor]=null
     }
    }
   }else return 'Choose an occupied slot'
  }else return 'Invalid inventory action'
  commit(p,a)
  return ''
 }
 return {types,name,plans,match,sync,operate,small,grid}
})()
