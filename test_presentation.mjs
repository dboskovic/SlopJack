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

import {stockPoint,thickness,step,lean,travel,drawPhase} from './src/stock.mjs'
assert(Math.abs(step*Math.cos(lean)-thickness)<1e-10)
for(const [index,event] of opening.slice(1,4).entries()){
 assert(event.delay-opening[index].delay>=opening[index].duration*drawPhase)
}
for(let progress of [0,.25,.5,.75,1]){
 let distance=0,prev=stockPoint(-progress*travel)
 for(let i=1;i<=1000;i++){
  const point=stockPoint(i/1000-progress*travel)
  distance+=Math.hypot(point[0]-prev[0],point[1]-prev[1])
  prev=point
 }
 assert(Math.abs(distance-1)<.00001)
}
assert.deepEqual(stockPoint(1-travel),[1-travel,0])
console.log('Shoe pitch, draw clearance and constant card length through the slot passed')
