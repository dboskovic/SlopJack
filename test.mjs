import {defaults,shoe,deal,score,act,odds,advice,simulate,tag,legal,shufflePoint} from './engine.mjs'
import assert from 'node:assert/strict'
import fs from 'node:fs'
assert.equal(shufflePoint(defaults),78)
assert.equal(shufflePoint({...defaults,decks:1}),13)
assert.equal(shufflePoint({...defaults,seats:3,cut:90}),31)
assert.equal(shufflePoint({...defaults,decks:8}),104)
let cutShoe={cards:Array(17).fill(1),count:0},cutRules={...defaults,decks:1}
deal(cutShoe,cutRules)
assert.equal(cutShoe.cards.length,13) // Land exactly on the marker.
deal(cutShoe,cutRules)
assert.equal(cutShoe.cards.length,48) // At the marker, shuffle before the next deal.
assert.deepEqual(score([0,13,8]),{n:21,soft:true})
assert.equal(advice({cards:[7,20]},9,defaults).best,'Split')
assert.equal(advice({cards:[9,5]},9,defaults).best,'Hit')
assert.equal(advice({cards:[9,5]},9,{...defaults,overrides:[{key:'Hard 16',d:10,move:'Stand'}]}).best,'Stand')
// Three splits are shared across all descendants of one original hand.
function rig(draws,seats=1){
 return deal({cards:[...Array(200).fill(1),...draws.toReversed()],count:0},{...defaults,seats})
}
let resplit=rig([7,9,20,6,33,46,7,9,9,9])
for(let i=1;i<=3;i++){
 assert(legal(resplit.hands[resplit.i],defaults).includes('Split'))
 act(resplit,'Split')
 assert.equal(resplit.hands.length,i+1)
 assert(resplit.hands.every(h=>h.splits===i))
}
assert(!legal(resplit.hands[0],defaults).includes('Split'))
assert.throws(()=>act(resplit,'Split'),/Illegal/)
assert(!odds(resplit,300).some(x=>x.move==='Split'))
while(!resplit.done)act(resplit,'Stand')
assert.equal(resplit.hands.reduce((n,h)=>n+h.net,0),2)
// A split used on one branch reduces the allowance on its siblings.
let branches=rig([7,9,20,6,2,33,46,9,9])
act(branches,'Split');act(branches,'Stand');act(branches,'Split');act(branches,'Split')
assert.equal(branches.hands.length,4)
assert(branches.hands.every(h=>h.splits===3))
// Each starting seat has an independent split allowance.
let seats=rig([7,7,9,20,20,6,33,46,7,9,9,9,33,46,7,9,9,9],2)
for(let seat=1;seat<=2;seat++){
 for(let i=0;i<3;i++)act(seats,'Split')
 assert.equal(seats.hands.filter(h=>h.seat===seat).length,4)
 while(!seats.done&&seats.hands[seats.i].seat===seat)act(seats,'Stand')
}
assert.equal(seats.hands.length,8)
let aces=rig([0,9,13,6,26,39])
act(aces,'Split')
assert(aces.done&&aces.hands.every(h=>h.cards.length===2))
// Trial policies must account for resplits rather than interpreting Split as Hit.
let paired=rig([7,9,20,6,33])
act(paired,'Split')
assert(odds(paired,500).some(x=>x.move==='Split'))
// Once every player hand busts, the dealer never draws another card.
let abandoned=rig([9,1,7,2,9,9,9])
let beforeBust=abandoned.s.cards.length
act(abandoned,'Hit')
assert(abandoned.done&&abandoned.abandoned)
assert.equal(abandoned.dealer.length,2)
assert.equal(abandoned.s.cards.length,beforeBust-1)
assert.equal(abandoned.hands[0].net,-1)
let stillPlaying=rig([9,8,1,7,9,2,9,9],2)
act(stillPlaying,'Hit')
assert(!stillPlaying.done) // Other live hands must still get their turn.
let losingPairs={s:{cards:Array(40).fill(7)},dealer:[9,6],hands:[{cards:[7,20],seat:1,split:false,splits:0,bet:1}],i:0,r:defaults}
assert.equal(odds(losingPairs,50).find(x=>x.move==='Split').ev,-4)
losingPairs.hands[0].splits=2
assert.equal(odds(losingPairs,50).find(x=>x.move==='Split').ev,-2)
for(let decks of [1,2,6,8]){
 let r={...defaults,decks,seats:3,cut:90}
 let s=shoe(r)
 for(let i=0;i<1500;i++){
  let g=deal(s,r)
  while(!g.done){
   assert.equal(g.s.count+tag(g.dealer[1])+s.cards.reduce((a,c)=>a+tag(c),0),0)
   if(i<5)for(let x of odds(g,300))assert(x.win+x.loss<=1.00001&&Math.abs(x.ev)<=8)
   act(g,advice(g.hands[g.i],g.dealer[0],r).best)
  }
  assert.equal(g.s.count+s.cards.reduce((a,c)=>a+tag(c),0),0)
 }
 let v=simulate(r,50001)
 assert.equal(v.win+v.loss+v.push,50001)
 console.log(decks,v.net/v.N)
}
let js=fs.readFileSync('SlopJack.html','utf8').split('<script type=module>')[1].split('</script>')[0]
let {encode,decode}=Function(js.slice(js.indexOf('function varint'),js.indexOf('const db=await'))+';return {encode,decode}')()
for(let len of [1,99,4040,4058,4061,4544,5000,8000,9000,100000,1000000]){
 let data={rounds:[{id:'test',running:2}],text:'a'.repeat(len)}
 let snapshot=encode(data)
 assert.deepEqual(decode(snapshot),data)
 fs.writeFileSync('/tmp/slopjacktest'+len+'.sqlite',snapshot.buf)
}

await import('./test_bank.mjs')

await import('./test_resume.mjs')

await import('./test_chip_inventory.mjs')

await import('./test_hilo.mjs')

await import('./test_chip_stacks.mjs')

await import('./test_performance.mjs')

await import('./test_coach.mjs')

await import('./test_presentation.mjs')

await import('./test_bust_audio.mjs')
await import('./test_shuffle.mjs')

const portable=fs.readFileSync('SlopJack.html','utf8')
assert(portable.includes(fs.readFileSync('table3d.js','utf8').replaceAll('</script','<\\/script')))
assert(!portable.includes('src=table3d.js'))
const graphics=Function(portable.split('<script>')[1].split('</script>')[0]+';return SlopJackScene')()
assert.equal(typeof graphics.mount,'function')
assert.equal(typeof graphics.pick,'function')
assert.equal(typeof graphics.drag,'function')
console.log('Standalone Three.js renderer embedded and initialized')
