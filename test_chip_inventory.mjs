import assert from 'node:assert/strict'
import {createBank,ensureBank,buyChips,exchangeChips,stageChips,stageExact,returnChips,clearStaged,reserveRound,takeWager,settleChips,cashOut,inventoryValue,mergeChips,exactChips,chipExchange,chipDenominations} from './bank.mjs'
const clone=value=>structuredClone(value)
function conserved(bank,total){
 assert.equal(bank.chips,inventoryValue(bank.inventory))
 assert.equal(bank.committed,inventoryValue(bank.committedInventory))
 assert.equal(bank.chips+bank.committed+inventoryValue(bank.staged),total)
}
let bank=createBank()
buyChips(bank,100000,2500)
assert.deepEqual(bank.inventory,{2500:40})
exchangeChips(bank,2500,10000,4)
assert.deepEqual(bank.inventory,{2500:36,10000:1})
exchangeChips(bank,10000,500,1)
assert.deepEqual(bank.inventory,{2500:36,500:20})
conserved(bank,100000)
let before=clone(bank)
assert.throws(()=>exchangeChips(bank,2500,10000,1),/at least 4/)
assert.deepEqual(bank,before)
assert.throws(()=>exchangeChips(bank,10000,2500,1),/Not enough/)
assert.deepEqual(bank,before)
stageChips(bank,500,3)
stageChips(bank,2500,2)
assert.deepEqual(bank.staged,{500:3,2500:2})
assert.deepEqual(bank.inventory,{500:17,2500:34})
conserved(bank,100000)
returnChips(bank,500,2)
assert.deepEqual(bank.staged,{500:1,2500:2})
conserved(bank,100000)
let resumed=ensureBank(JSON.parse(JSON.stringify(bank)))
assert.deepEqual(resumed,bank)
clearStaged(bank)
assert.deepEqual(bank.inventory,{500:20,2500:36})
assert.deepEqual(bank.staged,{})
conserved(bank,100000)
// Exact wagers use existing pieces without breaking a chip into smaller colors.
let black=createBank();buyChips(black,10000,10000)
before=clone(black)
assert.throws(()=>stageExact(black,2500),/Make change/)
assert.deepEqual(black,before)
assert.throws(()=>takeWager(black,2500),/Make change/)
assert.deepEqual(black,before)
exchangeChips(black,10000,2500,1)
assert(stageExact(black,2500))
assert.deepEqual(black.inventory,{2500:3})
let bags=reserveRound(black,2,2500)
assert.deepEqual(bags,[{2500:1},{2500:1}])
assert.deepEqual(black.inventory,{2500:2})
conserved(black,10000)
// A push returns the exact original colors. The losing hand returns no chips.
settleChips(black,-2500,[{chips:bags[0],net:0},{chips:bags[1],net:-2500}])
assert.deepEqual(black.inventory,{2500:3})
conserved(black,7500)
let mixed=createBank();buyChips(mixed,10000,500);buyChips(mixed,10000,10000)
stageChips(mixed,500,5)
bags=reserveRound(mixed,1,2500)
let unbet=clone(mixed.inventory)
settleChips(mixed,2500,[{chips:bags[0],net:2500}])
assert.deepEqual(mixed.inventory,mergeChips(unbet,{500:10}))
// Blackjack returns the wager unchanged and pays matching denominations plus exact fractional chips.
stageChips(mixed,500,5);bags=reserveRound(mixed,1,2500);unbet=clone(mixed.inventory)
settleChips(mixed,3750,[{chips:bags[0],net:3750}])
assert.equal(mixed.inventory[10000],unbet[10000])
assert.equal(mixed.inventory[500]-unbet[500],12)
assert.equal(mixed.inventory[100]- (unbet[100]||0),2)
assert.equal(mixed.inventory[50]- (unbet[50]||0),1)
conserved(mixed,26250)
// A failed multi-hand reservation must leave both rack and editable bet intact.
let failed=createBank();buyChips(failed,10000,10000);buyChips(failed,2500,2500);stageChips(failed,2500)
before=clone(failed)
assert.throws(()=>reserveRound(failed,2,2500),/Make change/)
assert.deepEqual(failed,before)
assert.equal(reserveRound(failed,8,2500),null)
assert.deepEqual(failed,before)
// Bounded selection cannot greedily consume the only quarter when three dimes are needed.
assert.deepEqual(exactChips({25:1,10:3},30),{10:3})
assert.equal(exactChips({25:1,10:2},30),null)
// Migration happens once; later reads never redistribute colors.
let legacy=ensureBank({chips:97500,committed:5000,balance:0,debt:100000})
exchangeChips(legacy,10000,500,1)
before=clone(legacy)
ensureBank(legacy)
assert.deepEqual(legacy,before)
// Cashing out also requires existing pieces, rather than recoloring the remainder.
let cash=createBank();buyChips(cash,10000,10000);before=clone(cash)
assert.throws(()=>cashOut(cash,2500),/Make change/)
assert.deepEqual(cash,before)
cashOut(cash,10000);conserved(cash,0)
console.log('Physical chip colors, exchange, staging, returns and payouts passed')

// Independently enumerate reachable values to verify bounded exact-chip selection.
for(let trial=0;trial<300;trial++){
 let inventory=Object.fromEntries([100,50,25,10,5,1].map(value=>[value,Math.floor(Math.random()*5)])),possible=new Set([0])
 for(let [value,count] of Object.entries(inventory)){
  let previous=[...possible]
  for(let amount of previous)for(let n=1;n<=count;n++)possible.add(amount+Number(value)*n)
 }
 let total=Math.floor(Math.random()*800),selected=exactChips(inventory,total)
 assert.equal(selected!==null,possible.has(total))
 if(selected){assert.equal(inventoryValue(selected),total);assert(Object.entries(selected).every(([value,count])=>count<=inventory[value]))}
}

assert.deepEqual(ensureBank({chips:300000,committed:0,balance:0,debt:0}).inventory,{50000:6})

// Coloring up consumes only whole exchange groups and preserves every leftover piece.
for(let selected of [4,5,6,7,8,10,21]){
 let rack=createBank();buyChips(rack,25*2500,2500);buyChips(rack,5000,500)
 stageChips(rack,500,2)
 let staged=clone(rack.staged),equity=rack.chips
 let result=exchangeChips(rack,2500,10000,selected)
 assert.equal(result.used,Math.floor(selected/4)*4)
 assert.equal(result.received,Math.floor(selected/4))
 assert.equal(result.remaining,selected%4)
 assert.equal(rack.inventory[2500],25-result.used)
 assert.equal(rack.inventory[10000],result.received)
 assert.equal(rack.inventory[500],8)
 assert.equal(rack.chips,equity)
 assert.deepEqual(rack.staged,staged)
 conserved(rack,67500)
}
// Fractional colors also leave whole original chips: 8 dimes become 2 quarters + 3 dimes.
let fractional=createBank();buyChips(fractional,80,10)
assert.deepEqual(exchangeChips(fractional,10,25,8),{used:5,received:2,remaining:3})
assert.deepEqual(fractional.inventory,{10:3,25:2})
conserved(fractional,80)
for(let from of chipDenominations.map(chip=>chip.value))for(let to of chipDenominations.map(chip=>chip.value).filter(value=>value>from))for(let selected of [1,3,5,10,21,99]){
 let rack=createBank();buyChips(rack,selected*from,from)
 let before=clone(rack),exchange
 try{exchange=chipExchange(from,to,selected)}catch{
  assert.throws(()=>exchangeChips(rack,from,to,selected))
  assert.deepEqual(rack,before);continue
 }
 exchangeChips(rack,from,to,selected)
 assert(Number.isInteger(exchange.used)&&Number.isInteger(exchange.received))
 assert.equal(exchange.used+exchange.remaining,selected)
 assert.equal(exchange.used*from,exchange.received*to)
 assert.equal(rack.inventory[from]||0,exchange.remaining)
 assert.equal(rack.inventory[to],exchange.received)
 conserved(rack,selected*from)
}
console.log('Color-up leftovers, fractional exchange groups and value conservation passed')
