const test=require('node:test'),assert=require('node:assert/strict')
const {patch,motionFrame}=require('../stream.js')
const {makeWorld}=require('../rules.js')
test('Movement packets isolate private state and recover inventory and world changes after skipped sends',()=>{
 const w=makeWorld(),a=w.join(1),b=w.join(2)
 a.username='Alex';b.username='Ben';a.entries.push({memo:'private'})
 const c={p:a,echo:100,lastInput:175},other={p:b}
 const base=motionFrame({peers:[a,b],foes:w.state.foes,time:2})
 const shared={offers:'[]',roster:'[{"id":1},{"id":2}]',pool:'1000'}
 const first=patch(c,base,shared,192)
 assert.equal(first.wait,17);assert.equal(first.echo,100)
 assert.deepEqual(first.me.entries,a.entries)
 assert.ok(!JSON.stringify(patch(other,base,shared,201)).includes('private'))
 const second=patch(c,base,shared,230)
 for(const k of ['me','offers','pool','roster','echo'])assert.ok(!(k in second))
 a.inv[7]++;shared.pool='990'
 const changed=patch(c,base,shared,350)
 assert.equal(changed.me.inv[7],1);assert.equal(changed.pool,990)
 assert.equal(patch({p:a},base,shared,360).me.id,1)
})
test('Block updates send changed cells and fall back to saved terrain after restart',()=>{
 const w=makeWorld(),p=w.join(1)
 w.state.edits[100]=2
 Object.assign(p,{yaw:-.59,pitch:-.33})
 const revision=w.state.revision
 assert.match(w.apply(p,'act'),/200 mined/)
 assert.deepEqual(w.editsSince(revision),{[w.map.idx(-2,5,11)]:0})
 assert.deepEqual(w.editsSince(w.state.revision),{})
 const saved=makeWorld(0,JSON.parse(JSON.stringify(w.state)))
 assert.deepEqual(saved.editsSince(revision),w.state.edits)
 assert.deepEqual(saved.editsSince(),w.state.edits)
})
