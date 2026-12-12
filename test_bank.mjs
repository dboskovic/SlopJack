import assert from 'node:assert/strict'
import {createBank,buyChips,commitChips,settleChips,recoverBank,cashOut,repayCredit,chipBreakdown,exchangeChips,inventoryValue,mergeChips,takeWager,reserveRound} from './bank.mjs'
import {defaults,deal,act,shoe,advice} from './engine.mjs'

for(let total of [0,1,5,10,25,50,99,100,1250,3750,100000,100001,100000000000]){
 for(let max of [10000,50000,100000]){
  let chips=chipBreakdown(total,max)
  assert.equal(chips.reduce((sum,chip)=>sum+chip.value*chip.count,0),total)
  assert(chips.every(chip=>Number.isSafeInteger(chip.count)&&chip.count>=0&&(!chip.count||chip.value<=max)))
 }
}
assert.throws(()=>chipBreakdown(-1))
assert.throws(()=>chipBreakdown(1.5))
let bank=createBank()
assert.equal(commitChips(bank,2500),false)
buyChips(bank,10000)
assert.equal(bank.debt,10000)
exchangeChips(bank,2500,500,2)
cashOut(bank,4000)
buyChips(bank,5000)
assert.equal(bank.chips,11000);assert.equal(bank.debt,11000);assert.equal(bank.balance,0)
assert.deepEqual(bank.inventory,{2500:3,500:7})
cashOut(bank,5000)
assert.equal(repayCredit(bank),5000)
assert.equal(bank.chips,6000);assert.equal(bank.debt,6000);assert.equal(bank.balance,0)
assert.deepEqual(bank.inventory,{2500:1,500:7})
assert.throws(()=>cashOut(bank,6001))
assert.throws(()=>buyChips(bank,Infinity))
assert.throws(()=>buyChips(bank,-100))
assert.throws(()=>commitChips(bank,1.5))
assert.equal(commitChips(bank,2500),true)
assert.deepEqual(recoverBank(structuredClone(bank)).inventory,{2500:1,500:7})

function round(draws,moves,expected,config={}){
 let r={...defaults,decks:1,...config},bank=createBank(),stake=2500
 buyChips(bank,10000)
 assert(commitChips(bank,stake*r.seats))
 let g=deal({cards:[...Array(40).fill(1),...draws.toReversed()],count:0},r)
 for(let move of moves){
  if(['Double','Split'].includes(move))assert(commitChips(bank,stake))
  act(g,move)
 }
 assert(g.done)
 let net=Math.round(g.hands.reduce((n,h)=>n+h.net,0)*stake)
 assert.equal(net,expected)
 settleChips(bank,net)
 assert.equal(bank.committed,0)
 assert.equal(bank.chips,10000+expected)
}
round([0,8,9,7],[],3750) // Natural 3:2, including a half-dollar payout.
round([0,8,9,7],[],3000,{pay:1.2})
round([8,0,7,9],[],-2500) // Dealer blackjack.
round([9,9,6,6],['Stand'],0)
round([4,9,5,6,9],['Double'],5000)
round([7,9,20,6,2,9,1,9],['Split','Double','Double'],10000)
round([7,9,20,6,33,46,7,9,9,9],['Split','Split','Split','Stand','Stand','Stand','Stand'],5000)

// Account equity must track actual outcomes across multi-hand, split and doubled rounds.
for(let seats of [1,2,3]){
 let r={...defaults,seats},s=shoe(r),bank=createBank(),net=0,purchased=100000
 buyChips(bank,purchased)
 function fund(n){
  if(bank.chips<n){buyChips(bank,100000);purchased+=100000}
  let chips=takeWager(bank,n);assert(chips);return chips
 }
 for(let i=0;i<500;i++){
  if(bank.chips<seats*2500){buyChips(bank,100000);purchased+=100000}
  let bags=reserveRound(bank,seats,2500);assert(bags)
  let g=deal(s,r)
  for(let h of g.hands)h.chipWager=bags[h.seat-1]
  while(!g.done){
   let h=g.hands[g.i],index=g.i,move=advice(h,g.dealer[0],r).best,extra=['Double','Split'].includes(move)?fund(2500):null
   act(g,move)
   if(move==='Split'){g.hands[index].chipWager=h.chipWager;g.hands[index+1].chipWager=extra}
   if(move==='Double')h.chipWager=mergeChips(h.chipWager,extra)
  }
  let result=g.hands.reduce((n,h)=>n+Math.round(h.net*2500),0)
  settleChips(bank,result,g.hands.map(h=>({chips:h.chipWager,net:Math.round(h.net*2500)})));net+=result
  assert.equal(bank.chips,purchased+net)
  assert.equal(bank.chips-bank.debt,net)
  assert.equal(inventoryValue(bank.inventory),bank.chips)
 }

}
console.log('Casino account, payouts and 1,500 multi-hand rounds passed')
