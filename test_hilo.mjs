import assert from 'node:assert/strict'
import {defaults,hiLoDistribution,hiLoOdds,gradeMove,legal,score} from './engine.mjs'
function situation(count=20){return {r:structuredClone(defaults),s:{cards:Array(155).fill(1),count},dealer:[9,1],hands:[{cards:[9,5],seat:1,bet:1,split:false,splits:0}],i:0}}
let g=situation(),model=hiLoDistribution(g)
assert.equal(model.size,156)
assert(Math.abs(model.states.reduce((n,state)=>n+state.probability,0)-1)<1e-10)
for(let state of model.states){assert.equal(state.counts[2]-state.counts[0],20);assert.equal(state.counts.reduce((a,b)=>a+b,0),156)}
assert(model.highFraction>hiLoDistribution(situation(-20)).highFraction)
let high=hiLoOdds(g)
assert.equal(high.book,'Hit')
assert.equal(high.best,'Stand')
assert.equal(high.close,false)
assert.equal(gradeMove('Stand','Hit',high),'count')
assert.equal(gradeMove('Hit','Hit',high),'book')
assert.equal(gradeMove('Double','Hit',high),'wrong')
let low=hiLoOdds(situation(-20))
assert.equal(low.best,'Hit')
for(let data of [high,low])for(let row of data.rows){assert(Number.isFinite(row.ev)&&Math.abs(row.ev)<=8);assert(row.se>=0);assert(row.win+row.loss<=1.000001)}
// No hidden-card, hidden-rank composition, shoe order, or wallet leakage into count EV.
let changed=structuredClone(g)
changed.s.cards=Array.from({length:155},(_,i)=>i%52);changed.dealer[1]=49;changed.hands[0].chipWager={500:5}
assert.deepEqual(hiLoOdds(changed,3000),hiLoOdds(g,3000))
assert.deepEqual(hiLoOdds(g,3000),hiLoOdds(g,3000))
// Multi-card decisions offer only legal moves; the model never recommends an unavailable double/split.
let multi=situation();multi.hands[0].cards=[9,1,3]
assert.equal(score(multi.hands[0].cards).n,16)
assert.deepEqual(hiLoOdds(multi,5000).rows.map(row=>row.move),legal(multi.hands[0],multi.r))
let capped=situation();capped.hands[0]={cards:[7,20],seat:1,bet:1,split:true,splits:3}
assert(!hiLoOdds(capped,3000).rows.some(row=>row.move==='Split'))
let invalid=situation(999)
assert.equal(hiLoDistribution(invalid),null)
assert.equal(hiLoOdds(invalid).available,false)
assert.equal(gradeMove('Stand','Hit',hiLoOdds(invalid)),'wrong')
console.log('Count-conditioned EV, deterministic grading and hidden-information isolation passed')
