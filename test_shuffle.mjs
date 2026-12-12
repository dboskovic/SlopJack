import assert from 'node:assert/strict'
import {shoe,defaults,shufflePoint,needsShuffle,deal,act,tag,hiLoDistribution,hiLoOdds,odds} from './engine.mjs'

const cuts=new Set()
for(let i=0;i<100;i++){
 const pack=shoe({...defaults,burn:true})
 assert.equal(pack.burned.length,1)
 assert.equal(pack.count,0)
 assert.equal(pack.cards.length,311)
 assert.deepEqual([...pack.cards,...pack.burned].sort((a,b)=>a-b),Array.from({length:312},(_,i)=>Math.floor(i/6)))
 assert(pack.cut>=62&&pack.cut<=94)
 cuts.add(pack.cut)
}
assert(cuts.size>1)
for(let seats of [1,2,3]){
 let rules={...defaults,decks:1,seats,cut:90,spread:0,burn:true}
 let pack=shoe(rules)
 assert.equal(pack.cut,8+4*seats)
 let round=deal(pack,rules)
 while(!round.done)act(round,'Stand')
 assert(!needsShuffle(pack,rules))
 assert.equal(pack.count+pack.cards.concat(pack.burned).reduce((sum,c)=>sum+tag(c),0),0)
}
assert.equal(shufflePoint({...defaults,decks:1}),13)
const rules={...defaults,decks:1,burn:true,spread:0}
let pack=shoe(rules)
pack.initial=pack.cards=Array.from({length:51},(_,i)=>i)
pack.cards=[...pack.initial];pack.burned=[51]
let game=deal(pack,rules)
assert.equal(hiLoDistribution(game).size,49)
assert.equal(game.s.count,tag(50)+tag(49)+tag(48))
let alternate=structuredClone(game)
;[alternate.s.burned[0],alternate.s.cards[0]]=[alternate.s.cards[0],alternate.s.burned[0]]
assert.deepEqual(hiLoOdds(game,500),hiLoOdds(alternate,500))
assert(odds(game,100).every(row=>Number.isFinite(row.ev)))
// Force a rare runout. The remaining dealer draw must come from previous discards.
let short={...shoe(rules),initial:[14,1,2,3,4,5],priority:[0,1,2,3,4,5],cards:[14,1,2,3,4,5],cut:1,burned:[10]}
short.initial.push(6,7,8)
short.priority.push(6,7,8)
short.count=tag(6)+tag(7)+tag(8)
let exhausted=deal(short,rules)
act(exhausted,'Hit')
act(exhausted,'Stand')
assert(short.recycled)
assert(needsShuffle(short,rules))
assert.deepEqual(exhausted.dealer,[4,2,14,8])
assert.deepEqual(short.cards,[6,7])
console.log('Variable and fixed cuts, burn uncertainty, reserves and emergency discard recycling passed')
