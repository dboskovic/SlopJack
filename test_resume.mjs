import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as engine from './engine.mjs'
import * as wallet from './bank.mjs'
import * as presentationHelpers from './presentation.mjs'
import * as coachHelpers from './coach.mjs'
import * as performanceHelpers from './performance.mjs'
const copy=value=>JSON.parse(JSON.stringify(value))
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor
const source=fs.readFileSync('app.mjs','utf8').replace(/^import .*\n/gm,'')
const boot=new AsyncFunction('deps','environment',`
 const {defaults,shoe,deal,score,act,advice,rank,val,odds,shufflePoint,needsShuffle,hiLoOdds,gradeMove,createBank,buyChips,commitChips,settleChips,recoverBank,cashOut,repayCredit,chipDenominations,chipBreakdown,ensureBank,inventoryValue,mergeChips,chipExchange,exchangeChips,stageChips,stageExact,returnChips,clearStaged,takeWager,reserveRound,chipStackLayout,performanceLimit,performanceRound,performanceRecords,appendPerformance,performanceSummary,performancePlot,coachLimit,coachWarning,dealingSchedule,glassSamples,dealerStretch}=deps
 const {document,location,localStorage,fetch,Worker,window,crypto}=environment
 ${source}
 return {camera:value=>document.onchange({target:{id:'camera-view',value,dataset:{}}}),replayShoe,returnLive,analysisTables,bustSoundKeys,keysFor,shoeView,choose,resolveCoach,start,reset,persist,key:(key,extras={})=>document.onkeydown({key,preventDefault(){},target:{tagName:'BODY',closest:()=>null},...extras}),drain:()=>saves,state:()=>({g,s,r,bank,stats,log,last,seen,wager,session,performance,coachPending,coachEnabled,coachThreshold,realSpeed}),snapshot:()=>checkpoint()}
`)
function fixture(draws){
 let r={...engine.defaults,decks:1},shoe={cards:[...Array(40).fill(1),...draws.toReversed()],count:0},g=engine.deal(shoe,r)
 g.id='saved-round';g.wager=25
 let {s,r:rules,...round}=g
 return {checkpointVersion:1,updatedAt:1,r,guide:false,wager:100,bank:{chips:7500,balance:0,debt:10000,committed:2500},
  game:{session:'saved-session',shoe:s,round,log:[],last:null,seen:true,stats:{round:0,net:0,cash:0,hands:0,right:0,n:0}}}
}
function harness(settings,analysis={odds:[],hiLo:null}){
 let backend=copy(settings),storage=new Map(),rounds=new Map(),connected=true
 async function open(pathname='/'){
  let elements=new Map(['main','dialog','#sound','#alert','#coach-dialog','#coach-content'].map(selector=>[selector,{innerHTML:'',textContent:'',open:false,setAttribute(){},addEventListener(){},showModal(){this.open=true},close(){this.open=false}}]))
  let document={querySelector:q=>elements.get(q)||null,querySelectorAll:()=>[],addEventListener(){},hidden:false}
  return boot({...engine,...wallet,...performanceHelpers,...coachHelpers,...presentationHelpers,odds:()=>[]},{document,location:{protocol:'http:',pathname},window:{},crypto,
   localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
   Worker:class{postMessage(){this.onmessage?.({data:analysis})} terminate(){}},
   fetch:async(path,options)=>{
    if(options?.method==='POST'){
     if(!connected)throw Error('Offline')
     let payload=JSON.parse(options.body)
     assert.equal(path,'/settings')
     backend=copy(payload)
     for(let round of payload.pendingRounds||[])if(!rounds.has(round.id))rounds.set(round.id,copy(round))
     return {ok:true,json:async()=>true}
    }
    if(path==='/recent'){
     let records=[...rounds.values()].reverse()
     return {ok:true,json:async()=>({rounds:records.map(r=>({id:r.id,rules:JSON.stringify(r.r),created:r.created})),hands:records.flatMap(r=>r.hands.map((h,position)=>({...h,position,round_id:r.id}))),decisions:records.flatMap(r=>r.log.map((d,step)=>({...d,step,round_id:r.id})))})}
    }
    return {ok:true,json:async()=>copy(backend)}
   }
  })
 }
 return {open,storage,rounds,setConnected:value=>connected=value,backend:()=>copy(backend)}
}
{
 const upgrade=harness({})
 upgrade.storage.set('Felt.resume.v1:/games/Felt.html',JSON.stringify(fixture([7,9,20,6])))
 const game=await upgrade.open('/games/SlopJack.html')
 assert.equal(game.state().g.id,'saved-round')
 game.persist()
 await game.drain()
 assert.ok(upgrade.storage.has('SlopJack.resume.v1:/games/SlopJack.html'))
}
let test=harness(fixture([7,9,20,6,33,46,7,9,9,9])),app=await test.open()
{
 const guide=app.analysisTables({stake:50,odds:[{move:'Stand',win:.4,loss:.5,ev:-.1}],
  hiLo:{available:true,best:'Hit',trials:100,trueCount:1,rows:[{move:'Hit',win:.6,loss:.35,ev:.25}]}})
 const headings=[...guide.matchAll(/<th(?: [^>]*)?>([^<]+)<\/th>/g)].map(m=>m[1])
 const columns=['Move','Win','Push','Loss','EV','Bet Value']
 assert.deepEqual(headings,[...columns,...columns])
 assert.match(guide,/40.0%.*10.0%.*50.0%.*-0.100.*-\$5</)
 assert.match(guide,/60.0%.*5.0%.*35.0%.*\+0.250.*\+\$12.50</)
}
await app.drain()
assert.equal(app.state().g.s,app.state().s)
assert.equal(app.state().g.r,app.state().r)
assert.equal(app.state().g.wager,25)
assert.equal(app.state().wager,100)
assert.equal(app.state().bank.committed,2500)
await app.choose('Split');await app.drain()
assert.equal(app.state().log[0].guided,true)
let first=copy(app.snapshot().game),money=copy(app.state().bank)
app=await test.open();await app.drain()
assert.deepEqual(copy(app.snapshot().game),first)
assert.deepEqual(app.state().bank,money)
await app.choose('Split');await app.choose('Split')
for(let i=0;i<4;i++)await app.choose('Stand')
await app.drain()
assert.equal(app.state().stats.round,1)
assert.equal(app.state().stats.hands,4)
assert.equal(app.state().stats.cash,5000)
assert.equal(app.state().bank.chips,15000)
assert.equal(app.state().bank.committed,0)
assert.equal(test.rounds.size,1)
assert.equal(app.state().performance.length,4)
assert.equal(performanceHelpers.performanceSummary(app.state().performance).net,5000)
assert.equal(performanceHelpers.performanceSummary(app.state().performance).book.total,app.state().log.length)
let settled=copy(app.state().bank),stats=copy(app.state().stats)
for(let i=0;i<3;i++){
 app=await test.open();await app.drain()
 assert(app.state().g.done)
 assert.equal(app.state().performance.length,4)
 assert.equal(performanceHelpers.performanceSummary(app.state().performance).net,5000)
 assert.deepEqual(app.state().bank,settled)
 assert.deepEqual(app.state().stats,stats)
 assert.equal(test.rounds.size,1)
}
app.reset();await app.drain()
app=await test.open();await app.drain()
assert.equal(app.state().g,null)
assert.equal(app.snapshot().game,null)
assert.deepEqual(app.state().bank,settled)
// Closing before a write completes must retain the action and replay its history once.
test=harness(fixture([4,9,5,6,9]));app=await test.open();await app.drain()
test.setConnected(false)
await app.choose('Double');await app.drain().catch(()=>{})
assert.equal(app.state().bank.chips,15000)
assert.equal(test.rounds.size,0)
test.setConnected(true)
app=await test.open();await app.drain()
assert(app.state().g.done)
assert.equal(app.state().bank.chips,15000)
assert.equal(app.state().bank.committed,0)
assert.equal(test.rounds.size,1)
assert.equal(app.state().stats.round,1)
assert.equal(test.backend().game.round.done,true)
console.log('Game resume, split wagers, settlement replay and recovery passed')

// Mixed live wagers and an independent next bet must survive a split and double.
let physical=fixture([7,9,20,6,2,9,1,9])
physical.bank=wallet.ensureBank(physical.bank)
physical.bank.committedInventory={500:5}
physical.game.round.hands[0].chipWager={500:5}
wallet.stageChips(physical.bank,2500,1)
test=harness(physical);app=await test.open();await app.drain()
await app.choose('Split');await app.drain()
assert.deepEqual(app.state().g.hands[0].chipWager,{500:5})
assert.deepEqual(app.state().g.hands[1].chipWager,{2500:1})
app=await test.open();await app.drain()
assert.deepEqual(app.state().bank.staged,{2500:1})
await app.choose('Double');await app.drain()
app=await test.open();await app.drain()
assert.deepEqual(app.state().g.hands[0].chipWager,{500:5,2500:1})
assert.deepEqual(app.state().bank.staged,{2500:1})
assert.equal(app.state().bank.committed,7500)
wallet.returnChips(app.state().bank,2500);app.persist();await app.choose('Double');await app.drain()
assert(app.state().g.done)
assert.equal(app.state().bank.chips,20000)
assert.deepEqual(app.state().bank.inventory,{500:10,2500:6})
assert.deepEqual(app.state().bank.staged,{})
console.log('Mixed-color splits, doubles and next-bet restoration passed')

// Coach pauses before cards, stakes, history or grading change. Alternatives are explicit approval.
const coachAnalysis={odds:[{move:'Stand',ev:.4},{move:'Hit',ev:-.6},{move:'Double',ev:-1}],hiLo:{available:true,best:'Stand',rows:[{move:'Stand',ev:.4},{move:'Hit',ev:-.6},{move:'Double',ev:-1}]}}
function coachFixture(enabled=true,threshold=30){return {...fixture([9,8,7,6,9]),coachEnabled:enabled,coachThreshold:threshold}}
test=harness(coachFixture(),coachAnalysis);app=await test.open();await app.drain()
let before=copy(app.state().g),beforeBank=copy(app.state().bank)
await app.choose('Hit');await app.drain()
assert.equal(app.state().coachPending.action,'Hit')
assert.deepEqual(copy(app.state().g),before)
assert.deepEqual(app.state().bank,beforeBank)
assert.equal(app.state().log.length,0)
assert.equal(app.state().stats.n,0)
assert.equal(app.snapshot().coachEnabled,true)
assert.equal(app.snapshot().coachThreshold,30)
await app.key('Escape')
assert.equal(app.state().coachPending,null)
assert.deepEqual(copy(app.state().g),before)
await app.choose('Hit')
await app.key('s');await app.drain()
assert.equal(app.state().coachPending,null)
assert.equal(app.state().log.length,1)
assert.equal(app.state().log[0].action,'Stand')
assert(app.state().g.done)
assert.equal(test.rounds.size,1)
for(let key of ['Enter',' ']){
 test=harness(coachFixture(),coachAnalysis);app=await test.open()
 await app.choose('Hit')
 assert(app.state().coachPending)
 await app.key(key);await app.drain()
 assert.equal(app.state().log.length,1)
 assert.equal(app.state().log[0].action,'Hit')
 assert.equal(app.state().g.hands[0].cards.length,3)
 assert.equal(app.state().coachPending,null)
 assert.equal(test.rounds.size,1)
}
// A different risky move is also executed immediately, without a second warning.
test=harness(coachFixture(),coachAnalysis);app=await test.open()
await app.choose('Hit');await app.key('d');await app.drain()
assert.equal(app.state().coachPending,null)
assert.equal(app.state().log[0].action,'Double')
assert.equal(app.state().g.hands[0].bet,2)
// Closing/reloading an unanswered warning retains the unplayed hand.
test=harness(coachFixture(),coachAnalysis);app=await test.open()
await app.choose('Hit');await app.drain();app=await test.open();await app.drain()
assert.equal(app.state().coachPending,null)
assert.equal(app.state().log.length,0)
assert.equal(app.state().g.hands[0].cards.length,2)
assert.equal(app.state().coachEnabled,true)
for(let [enabled,threshold] of [[false,30],[true,100]]){
 test=harness(coachFixture(enabled,threshold),coachAnalysis);app=await test.open()
 await app.choose('Hit');await app.drain()
 assert.equal(app.state().coachPending,null)
 assert.equal(app.state().log[0].action,'Hit')
}
console.log('Dealer Coach cancel, alternate moves, Enter/Space, thresholds, persistence and no premature mutation passed')

// The shoe renders one physical layer per card, with all four thickness faces.
for(let remaining of [0,1,30,52,104,312,416]){
 let html=app.shoeView(remaining)
 assert.equal((html.match(/data-shoe-card=/g)||[]).length,remaining)
 assert.equal((html.match(/class=leaf-front/g)||[]).length,remaining)
 assert.equal((html.match(/class=leaf-side/g)||[]).length,remaining)
 assert.equal((html.match(/class=leaf-back/g)||[]).length,remaining)
 assert.equal((html.match(/class=leaf-left/g)||[]).length,remaining)
 assert(html.includes('data-remaining='+remaining))
}
let speedSettings={...fixture([9,8,7,6,9]),realSpeed:true}
test=harness(speedSettings);app=await test.open();await app.drain()
assert.equal(app.snapshot().realSpeed,true)
app=await test.open();assert.equal(app.state().realSpeed,true)
console.log('One layer per shoe card and saved Real speed preference passed')

// Only the last card of each genuinely busted hand is eligible for the effect.
test=harness(fixture([9,8,7,6,9]));app=await test.open()
assert.equal(app.bustSoundKeys().size,0)
await app.choose('Hit')
assert.equal(app.bustSoundKeys().size,1)
assert(app.bustSoundKeys().has(app.keysFor(app.state().g.hands[0].cards).at(-1)))
test=harness(fixture([9,8,7,6,9]));app=await test.open()
await app.choose('Stand')
assert.equal(app.bustSoundKeys().size,1)
assert(app.bustSoundKeys().has(app.keysFor(app.state().g.dealer).at(-1)))
// A soft total becoming hard without exceeding 21 is not a bust.
app.state().g.dealer=[0,9,9]
assert.equal(app.bustSoundKeys().size,0)
console.log('Player/dealer bust detection and soft-hand sound exclusion passed')

// A saved shoe can be replayed without modifying the live round, history, or chips.
{
 const bank=wallet.createBank()
 wallet.buyChips(bank,100000,2500)
 const store=harness({r:{...engine.defaults,decks:1,burn:true,cut:50,spread:0},bank,wager:25})
 let game=await store.open()
 game.start()
 assert.match(game.shoeView(),/data-discarded=1 /) // burn only
 let original=copy(game.state().s),firstHand=copy(game.state().g.hands)
 do{
  while(!game.state().g.done)await game.choose('Stand')
  if(engine.needsShuffle(game.state().s,game.state().r))break
  const used=52-game.state().s.cards.length
  game.start()
  assert(game.shoeView().includes('data-discarded='+used+' '))
 }while(true)
 await game.drain()
 let [saved]=game.snapshot().shoeArchive
 assert.equal(saved.rounds,game.state().stats.round)
 assert.equal(saved.cash,game.state().stats.cash)
 assert.equal(saved.cut,26)
 assert.deepEqual(saved.initial,original.initial)
 game.start()
 await game.drain()
 game=await store.open();await game.drain()
 assert.match(game.shoeView(),/data-discarded=1 /) // new shoe after reload
 const before=copy(game.snapshot()),count=store.rounds.size
 game.replayShoe(0)
 assert.deepEqual(game.state().s.cards,original.cards)
 assert.deepEqual(game.state().s.burned,original.burned)
 assert.deepEqual(game.state().g.hands,firstHand)
 while(!game.state().g.done)await game.choose('Hit')
 await game.drain()
 assert.equal(store.rounds.size,count)
 assert.deepEqual(store.backend().game,before.game)
 assert.deepEqual(store.backend().bank,before.bank)
 game.returnLive()
 await game.drain()
 assert.deepEqual(copy(game.snapshot().game),before.game)
 assert.deepEqual(copy(game.state().bank),before.bank)
 assert.equal(game.snapshot().shoeArchive.length,1)
 console.log('Archived cut, original cards, hidden burn, replay isolation and live return passed')
}

// Camera changes must preserve every playing card and the reserved wagers.
{
 const store=harness(fixture([9,8,7,6,9]))
 const game=await store.open(),before=copy(game.snapshot().game)
 assert.equal(game.snapshot().cameraView,'seated')
 for(const view of ['overhead','classic','seated']){
  game.camera(view);await game.drain()
  const restored=await store.open()
  assert.equal(restored.snapshot().cameraView,view)
  assert.deepEqual(copy(restored.snapshot().game),before)
  assert.deepEqual(copy(restored.state().bank),copy(game.state().bank))
 }
 console.log('Camera changes and reload preserve live hands and wagers')
}
