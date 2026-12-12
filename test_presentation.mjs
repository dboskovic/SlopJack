import assert from 'node:assert/strict'
import {dealingSchedule,dealerStretch} from './presentation.mjs'
let moves=[{key:'player',owner:'player'},{key:'hole',owner:'dealer',flip:true},{key:'draw1',owner:'dealer'},{key:'draw2',owner:'dealer'}]
let quick=dealingSchedule(moves),real=dealingSchedule(moves,true)
assert.deepEqual(quick.map(event=>event.delay),[0,150,300,450])
for(let index=1;index<real.length;index++)assert(real[index].delay>=real[index-1].delay+real[index-1].duration+650)
assert(real.at(-1).delay>quick.at(-1).delay*5)
assert.equal(real[1].duration,480)
let opening=dealingSchedule([...moves,...moves],true,4)
assert.deepEqual(opening.slice(0,4).map(event=>event.delay),[0,480,960,1440])
assert(opening[4].delay>=opening[3].delay+opening[3].duration)
assert.deepEqual(dealingSchedule([],true),[])
console.log('Real-speed sequential dealing, dealer pauses and quick-mode timing passed')

let dealer=['up','hole','one','two','three','four'],events=dealingSchedule(dealer.slice(1).map((key,i)=>({key,owner:'dealer',flip:i===0})),true)
let tension=dealerStretch(events,dealer,dealer.slice(2))
assert.equal(tension.delay,events[3].delay)
assert.equal(tension.delay+tension.duration,events.at(-1).delay+events.at(-1).duration)
assert.equal(dealerStretch(events,dealer.slice(0,4),dealer),null)
assert.equal(dealerStretch(events,dealer,[]),null)
console.log('Elastic tension starts on the third dealer draw and ends with the final card passed')
