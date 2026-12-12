// Integer cents and explicit chip inventories; existing chips are never recolored.
export const chipDenominations=[
 {value:100000,label:'$1K',color:'gold'},
 {value:50000,label:'$500',color:'purple'},
 {value:10000,label:'$100',color:'black'},
 {value:2500,label:'$25',color:'green'},
 {value:500,label:'$5',color:'red'},
 {value:100,label:'$1',color:'ivory'},
 {value:50,label:'50¢',color:'blue'},
 {value:25,label:'25¢',color:'bronze'},
 {value:10,label:'10¢',color:'silver'},
 {value:5,label:'5¢',color:'gray'},
 {value:1,label:'1¢',color:'copper'}
]
export const createBank=()=>({chips:0,balance:0,debt:0,committed:0,inventory:{},staged:{},committedInventory:{},version:2})
function amount(n){
 if(!Number.isSafeInteger(n)||n<0)throw Error('Enter a valid chip amount.')
 return n
}
function denomination(value){
 if(!chipDenominations.some(chip=>chip.value===value))throw Error('Unknown chip denomination.')
}
export function chipStackLayout(count){
 amount(count)
 const stacks=[],stackCount=Math.ceil(count/20),rows=Math.ceil((Math.sqrt(8*stackCount+1)-1)/2)
 let row=0,column=0,height=1
 for(let i=0;i<stackCount;i++){
  let chips=Math.min(20,count-i*20),x=(rows-1-row)/2*1.04+column*1.04,y=row*.48
  stacks.push({count:chips,row,column,x,y})
  height=Math.max(height,1+(chips-1)*.052+y)
  if(++column>row){row++;column=0}
 }
 return {stacks,rows,width:1+Math.max(0,rows-1)*1.04,height}
}
export function inventoryValue(inventory){return Object.entries(inventory).reduce((total,[value,count])=>total+Number(value)*count,0)}
export function mergeChips(...inventories){
 let result={}
 for(let inventory of inventories)for(let [value,count] of Object.entries(inventory))if(count)result[value]=(result[value]||0)+count
 return result
}
function subtract(inventory,chips){
 for(let [value,count] of Object.entries(chips))if((inventory[value]||0)<count)throw Error('Not enough chips in that stack.')
 for(let [value,count] of Object.entries(chips)){inventory[value]-=count;if(!inventory[value])delete inventory[value]}
}
export function chipBreakdown(total,max=100000){
 amount(total)
 return chipDenominations.map(chip=>{
  let count=chip.value<=max?Math.floor(total/chip.value):0
  total-=count*chip.value
  return {...chip,count}
 })
}
function mint(total,max=2500){return Object.fromEntries(chipBreakdown(total,max).filter(chip=>chip.count).map(chip=>[chip.value,chip.count]))}
export function ensureBank(bank){
 // A balance-only save has no previous colors to preserve. Migrate it once.
 if(!bank.inventory)bank.inventory=mint(bank.chips,bank.chips<250000?10000:bank.chips<1000000?50000:100000)
 if(!bank.committedInventory)bank.committedInventory=mint(bank.committed,10000)
 bank.staged??={};bank.version=2
 return bank
}
// Select exact change from existing chips, including bounded 25¢/10¢ combinations.
export function exactChips(inventory,total){
 amount(total)
 let coins=chipDenominations.filter(chip=>inventory[chip.value]>0),sums=Array(coins.length+1).fill(0),divisors=Array(coins.length+1).fill(0)
 const gcd=(a,b)=>b?gcd(b,a%b):a
 for(let i=coins.length-1;i>=0;i--){sums[i]=sums[i+1]+coins[i].value*inventory[coins[i].value];divisors[i]=gcd(coins[i].value,divisors[i+1])}
 function pick(i,n){
  if(!n)return {}
  if(i===coins.length||n>sums[i]||n%divisors[i])return null
  let value=coins[i].value,hi=Math.min(inventory[value],Math.floor(n/value)),lo=Math.max(0,Math.ceil((n-sums[i+1])/value))
  for(let count=hi;count>=lo;count--){
   let remaining=n-count*value
   if(remaining&&(!divisors[i+1]||remaining%divisors[i+1]))continue
   let rest=pick(i+1,remaining)
   if(rest)return count?{...rest,[value]:count}:rest
  }
  return null
 }
 return pick(0,total)
}
export function buyChips(bank,n,value=2500){
 ensureBank(bank);amount(n);denomination(value)
 if(!n)throw Error('Enter a positive chip amount.')
 let cash=Math.min(bank.balance,n),credit=n-cash,newChips=mint(n,value)
 amount(bank.chips+n);amount(bank.debt+credit)
 bank.balance-=cash;bank.debt+=credit;bank.chips+=n;bank.inventory=mergeChips(bank.inventory,newChips)
}
export function chipExchange(from,to,count){
 denomination(from);denomination(to);amount(count)
 if(!count||from===to)throw Error('Choose a different chip color.')
 let total=amount(from*count)
 let group=to/(function gcd(a,b){return b?gcd(b,a%b):a})(from,to)
 if(to<from&&total%to)throw Error(`Select a multiple of ${group} chips to make that exchange.`)
 let used=Math.floor(count/group)*group
 if(!used)throw Error(`Select at least ${group} chips to make that exchange.`)
 return {used,received:used*from/to,remaining:count-used}
}
export function exchangeChips(bank,from,to,count){
 ensureBank(bank)
 let exchange=chipExchange(from,to,count)
 if((bank.inventory[from]||0)<count)throw Error('Not enough chips in that stack.')
 subtract(bank.inventory,{[from]:exchange.used});bank.inventory[to]=(bank.inventory[to]||0)+exchange.received
 return exchange
}
export function stageChips(bank,value,count=1){
 ensureBank(bank);denomination(value);amount(count)
 if(!count)throw Error('Select at least one chip.')
 subtract(bank.inventory,{[value]:count});bank.staged=mergeChips(bank.staged,{[value]:count});bank.chips-=value*count
}
export function stageExact(bank,n){
 ensureBank(bank);amount(n)
 if(bank.chips<n)return false
 let chips=exactChips(bank.inventory,n)
 if(!chips)throw Error('Make change in your chip stack before repeating this bet.')
 subtract(bank.inventory,chips);bank.staged=mergeChips(bank.staged,chips);bank.chips-=n;return true
}
export function returnChips(bank,value,count=1){
 ensureBank(bank);denomination(value);amount(count)
 if(!count)throw Error('Select at least one chip.')
 subtract(bank.staged,{[value]:count});bank.inventory=mergeChips(bank.inventory,{[value]:count});bank.chips+=value*count
}
export function clearStaged(bank){
 ensureBank(bank);bank.inventory=mergeChips(bank.inventory,bank.staged);bank.chips+=inventoryValue(bank.staged);bank.staged={}
}
export function takeWager(bank,n){
 ensureBank(bank);amount(n)
 if(bank.chips<n)return null
 let chips=exactChips(bank.inventory,n)
 if(!chips)throw Error('Make change in your chip stack to cover this wager. Drag chips onto another color.')
 amount(bank.committed+n);subtract(bank.inventory,chips);bank.chips-=n;bank.committed+=n;bank.committedInventory=mergeChips(bank.committedInventory,chips)
 return chips
}
export function commitChips(bank,n){return !!takeWager(bank,n)}
export function reserveRound(bank,seats,fallback){
 ensureBank(bank)
 let rack={...bank.inventory},staged={...bank.staged},n=inventoryValue(staged)||fallback,bags=[]
 amount(n)
 if(!n)return null
 if(bank.chips+inventoryValue(staged)<n*seats)return null
 for(let i=0;i<seats;i++){
  let chips=i===0&&inventoryValue(staged)?staged:exactChips(rack,n)
  if(!chips)throw Error('Make change in your chip stack to cover each hand. Your chips keep their colors.')
  if(!(i===0&&inventoryValue(staged)))subtract(rack,chips)
  bags.push(chips)
 }
 bank.inventory=rack;bank.chips=inventoryValue(rack);bank.staged={};bank.committed+=n*seats;bank.committedInventory=mergeChips(bank.committedInventory,...bags)
 return bags
}
function profitChips(stake,profit){
 let value=inventoryValue(stake),times=value?Math.floor(profit/value):0,matched=Object.fromEntries(Object.entries(stake).map(([value,count])=>[value,count*times]))
 let smallest=Math.min(...Object.keys(stake).map(Number),2500)
 return mergeChips(matched,mint(profit-times*value,smallest))
}
export function settleChips(bank,net,payouts){
 ensureBank(bank)
 if(!Number.isSafeInteger(net)||net < -bank.committed)throw Error('Invalid round settlement.')
 amount(bank.chips+bank.committed+net)
 let returned={}
 if(payouts){
  for(let payout of payouts){
   let stake=inventoryValue(payout.chips)
   if(payout.net>=0)returned=mergeChips(returned,payout.chips,profitChips(payout.chips,payout.net))
   else if(payout.net!==-stake)throw Error('Invalid hand payout.')
  }
 }else if(net>=0)returned=mergeChips(bank.committedInventory,profitChips(bank.committedInventory,net))
 else returned=exactChips(bank.committedInventory,bank.committed+net)||mint(bank.committed+net)
 if(inventoryValue(returned)!==bank.committed+net)throw Error('Payout chips do not match the round result.')
 bank.inventory=mergeChips(bank.inventory,returned);bank.chips+=bank.committed+net;bank.committed=0;bank.committedInventory={}
}
export function recoverBank(bank){
 ensureBank(bank);bank.inventory=mergeChips(bank.inventory,bank.committedInventory);bank.chips+=bank.committed;bank.committed=0;bank.committedInventory={};return bank
}
export function cashOut(bank,n){
 ensureBank(bank);amount(n)
 if(!n||n>bank.chips)throw Error('Choose an amount within your available chip balance.')
 let chips=exactChips(bank.inventory,n)
 if(!chips)throw Error('Make change before cashing out that amount, or cash out your full stack.')
 amount(bank.balance+n);subtract(bank.inventory,chips);bank.chips-=n;bank.balance+=n
}
export function repayCredit(bank){let n=Math.min(bank.balance,bank.debt);bank.balance-=n;bank.debt-=n;return n}
