const t=require('node:test'),a=require('node:assert/strict'),{makeWorld,damage}=require('../rules.js')
t('mine, exchange, buy and persist',()=>{
 const w=makeWorld(),p=w.join(1)
 Object.assign(p,{yaw:.5,pitch:-.26});a.match(w.apply(p,'act'),/Amber/);a.equal(w.map.solid(2,5,10),0)
 a.equal(w.apply(p,'sell'),'Visit the striped stall')
 Object.assign(p,{x:-5,z:6});a.equal(w.apply(p,'sell'),'Sold');a.equal(p.coins,5);w.apply(p,'buy');a.equal(p.inv[10],16);a.equal(w.state.pool+p.coins,1000)
 const loaded=makeWorld(0,JSON.parse(JSON.stringify(w.state)));a.equal(loaded.map.solid(2,5,10),0);a.equal(loaded.join(1).coins,2)
})
t('walk down both cave entrances and reach connected rooms',()=>{
 const w=makeWorld()
 for(let [x,z] of [[6,-6],[-11,-10]]){
 let p=w.join(1);Object.assign(p,{x:x+.5,y:5,z,yaw:0})
 w.active.get(1).input={w:true};for(let i=0;i<60;i++)w.tick()
 a.ok(p.z<z-12);a.equal(p.y,1);a.ok(w.map.columnTop(x,Math.floor(p.z))>5)
 }
 let seen=new Set(),queue=[[6,-20]]
 while(queue.length){let [x,z]=queue.pop();if(seen.has(x+','+z)||w.map.collide(x+.5,1,z+.5))continue
 seen.add(x+','+z);queue.push([x+1,z],[x-1,z],[x,z-1],[x,z+1])}
 a.ok(seen.has('-11,-25'))
})
function craft(p,k){
 Pack.sync(p)
 const op=(action,i)=>Pack.operate(p,{op:action,i,shift:true,rev:p.packRev},true)
 const result=op('fill',Pack.plans.findIndex(plan=>plan[0]===k))
 if(result)return result
 a.equal(op('craft'),'')
 if(['helm','vest'].includes(k))a.equal(op('quick',p.pack.findIndex(item=>item?.[0]===k)),'')
 return 'Crafted'
}
t('ore recipes, armor, combat cooldown, drops and respawn',()=>{
 let w=makeWorld(),p=w.join(1)
 a.match(craft(p,'helm'),/Missing/)
 Object.assign(p.inv,{14:8,15:3});for(let action of ['17','17','17','17','helm','vest','edge'])a.match(craft(p,action),/Crafted/)
 a.equal(p.inv[14],0);a.equal(p.inv[17],0);a.equal(damage(p,19),9)
 let m=w.state.foes[0];Object.assign(p,{x:m.x,z:m.z+1.15,pitch:-.6,slot:1});w.tick()
 a.equal(p.hp,95);a.match(w.apply(p,'act'),/defeated/);a.equal(p.stats.slain,1);a.equal(p.coins,6);w.apply(p,'act');a.equal(p.coins,6)
 w.apply(p,'home');for(let i=0;i<765;i++)w.tick();a.equal(m.hp,3)
})
t('sow, grow, protect, harvest and eat',()=>{
 const w=makeWorld(),p=w.join(1);p.x=2.5;p.pitch=-.85
 a.match(craft(p,'hoe'),/Crafted/);a.match(w.apply(p,'farm'),/Planted/)
 for(let i=0;i<10;i++)w.tick()
 a.match(w.apply(p,'farm'),/Ready/)
 const b=w.join(2);b.x=p.x;b.pitch=p.pitch;a.match(w.apply(b,'farm'),/another farmer/)
 for(let i=0;i<600;i++)w.tick()
 a.match(w.apply(p,'farm'),/Harvest/);a.equal(p.inv.grain,3);craft(p,'meal');p.hp=40;w.apply(p,'eat');a.equal(p.hp,80)
})
t('cross-border mining and placement checked at destination',()=>{
 const w=makeWorld(),p=w.join(1),b=w.join(2)
 Object.assign(p,{x:2.5,z:6,coins:10});a.equal(w.apply(p,'claim'),'Plot protected')
 Object.assign(b,{x:2.5,z:8.3,yaw:0,pitch:-.8,coins:10});a.match(w.apply(b,'act'),/Protected/)
 b.slot=2;for(let i=0;i<6;i++)w.tick();a.match(w.apply(b,'use'),/Protected/);a.equal(b.inv[10],8)
 b.z=6;a.match(w.apply(b,'claim'),/owned/);a.equal(b.coins,10)
})
t('attack mines with blocks selected and use places from either hand',()=>{
 const w=makeWorld(),p=w.join(1)
 Object.assign(p,{yaw:.5,pitch:-.26,slot:2})
 a.match(w.apply(p,'act'),/Amber/);a.equal(p.inv[10],8)
 w.apply(p,'swap');p.slot=0;p.cool=0
 a.equal(w.apply(p,'use'),'Placed');a.equal(p.inv[10],7)
 a.equal(w.map.solid(2,5,10),10)
 const foe=w.state.foes[0]
 Object.assign(p,{x:foe.x,z:foe.z+1.15,pitch:-.6,slot:1,cool:0})
 a.match(w.apply(p,'use'),/Left-click/);a.equal(foe.hp,3)
})
t('sneak prevents ledge falls and overrides sprint, jump clears ground',()=>{
 const w=makeWorld(),p=w.join(1),s=w.active.get(1)
 for(let z=11;z<=13;z++)for(let y=1;y<=4;y++)w.map.put(0,y,z,0)
 w.tick();s.input={sneak:true,w:true,run:true}
 for(let i=0;i<30;i++)w.tick()
 a.ok(p.z<14.5&&p.z>13.69);a.equal(p.y,5)
 s.input={w:true,run:true}
 const before=p.z;w.tick();a.ok(before-p.z>.3)
 for(let i=0;i<5;i++)w.tick()
 a.ok(p.y<5)
 w.apply(p,'home');w.tick();s.input={jump:true};w.tick();a.ok(p.y>5)
})
t('drop one or stack, other player picks it up once, tools stay equipped',()=>{
 const w=makeWorld(),p=w.join(1),b=w.join(2)
 a.match(w.apply(p,'drop'),/Select/)
 p.slot=2;b.z=12.9
 w.apply(p,'drop');a.equal(p.inv[10],7);w.tick();a.equal(b.inv[10],9)
 w.apply(p,'stack');w.tick();w.tick();a.equal(p.inv[10],0);a.equal(b.inv[10],16)
 a.equal(w.state.drops.length,0)
})
