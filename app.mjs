import {defaults,shoe,deal,score,act,advice,rank,val,odds,shufflePoint,needsShuffle,hiLoOdds,gradeMove} from './engine.mjs'
import {dealingSchedule,glassSamples,dealerStretch} from './presentation.mjs'
import {coachLimit,coachWarning} from './coach.mjs'
import {performanceLimit,performanceRound,performanceRecords,appendPerformance,performancePlot} from './performance.mjs'
import {createBank,buyChips,settleChips,recoverBank,cashOut,repayCredit,chipDenominations,chipBreakdown,ensureBank,inventoryValue,mergeChips,chipExchange,exchangeChips,stageChips,stageExact,returnChips,clearStaged,takeWager,reserveRound,chipStackLayout} from './bank.mjs'
const $=q=>document.querySelector(q),main=$('main'),dialog=$('dialog'),uid=()=>crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const signed=(n,k=0)=>(n>0?'+':'')+Number(n).toFixed(k), money=n=>signed(+Number(n).toFixed(2),Number.isInteger(n)?0:1)+' u'
const dollars=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100)
const pct=n=>(100*n).toFixed(1)+'%',tone=n=>n>0?'good':n<0?'bad':''
const suit=c=>'♠♥♦♣'[Math.floor(c/13)],face=c=>['','A',2,3,4,5,6,7,8,9,10,'J','Q','K'][rank(c)],dealerName=d=>d===11?'A':d
const short=arr=>arr.map(c=>face(c)+suit(c)).join(' ')
const offline=location.protocol==='file:'
async function api(path,p){
 if(globalThis.slopJackDesktop)return globalThis.slopJackDesktop.request(path,p)
 if(offline)return localAPI(path,p)
 let res=await fetch('/'+path,p?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)}:{})
 if(!res.ok)throw Error('Database request failed')
 return res.json()
}
const recoveryKey='SlopJack.resume.v1:'+location.pathname
function readRecovery(){
 try{
  // Look for the pre-rename checkpoint when upgrading in the same browser.
  const previousPath=location.pathname.replace(/\/SlopJack\.html$/i,'/Felt.html')
  return JSON.parse(localStorage.getItem(recoveryKey)??localStorage.getItem('Felt.resume.v1:'+previousPath))
 }catch{return null}
}
function writeRecovery(snapshot){if(liveTable)return;try{localStorage.setItem(recoveryKey,JSON.stringify(snapshot??checkpoint()))}catch{}}
let saves=Promise.resolve()
function save(path,p){
 let snapshot=structuredClone(p)
 saves=saves.catch(()=>{}).then(()=>api(path,snapshot))
 saves.then(()=>{
  if(path!=='settings'||!snapshot.pendingRounds?.length)return
  let saved=new Set(snapshot.pendingRounds.map(round=>round.id))
  pendingRounds=pendingRounds.filter(round=>!saved.has(round.id))
  writeRecovery()
 }).catch(()=>{$('#alert').textContent='Unable to save. Check available storage and reconnect.'})
}
let recovery=readRecovery(),settings
try{settings=await api('settings')}catch(error){if(!recovery)throw error;settings=recovery}
if(recovery?.checkpointVersion===1&&(recovery.updatedAt||0)>(settings.updatedAt||0))settings=recovery
let r=settings.r||structuredClone(defaults),guide=settings.guide??true,soundEnabled=settings.sound??true,showCount=settings.showCount??true,showTotals=settings.showTotals??true,showSmallChange=settings.showSmallChange??false
let bank=ensureBank(settings.bank||createBank()),minBet=settings.minBet??25,maxBet=settings.maxBet??1000,wager=settings.wager??minBet,pendingPurchase
let restored=settings.game,pendingRounds=settings.pendingRounds||[],checkpointTime=settings.updatedAt||0
let tab='play',session=restored?.session,s=restored?.shoe,g=restored?.round?{...restored.round,s,r}:null,log=restored?.log||[],last=restored?.last,stats=restored?.stats,worker,oddsData,hiLoData,analysisReady,seen=restored?.seen??guide,historyData,lab=structuredClone(r),N=10000,sim,busy=false,labWorker
if(!restored&&bank.committed){recoverBank(bank);$('#alert').textContent='Unfinished wagers from an older save returned to your chip stack.'}
let performance=(settings.performance||[]).slice(-performanceLimit)
let shoeArchive=settings.shoeArchive||[],liveTable=null,shufflePending=false
// Keep a pre-upgrade shoe on its original schedule until the next shuffle.
if(s&&s.cut==null){
 s.cut=Math.ceil(Math.min(52*r.decks,Math.max(52*r.decks*(1-r.cut/100),12+18*r.seats)))-1
}
let cameraView=settings.cameraView??'seated'
let realSpeed=settings.realSpeed??false
let coachEnabled=settings.coachEnabled??false,coachThreshold=coachLimit(settings.coachThreshold??30),coachPending=null
const coachDialog=$('#coach-dialog')
let chipSelection=null,chipPointer=null
let actionPending=false,animating=false,cardSerial=0,cardKeys=new WeakMap(),shownCards=new Map(),openingOrder=[],cardAnimations=[],animationRun=0
const bustSoundURL='./bust.mp3'
let bustBuffer,bustLoading
let audioContext,masterVolume,soundVoices=new Set(),pendingResult,celebratedRounds=new WeakSet()
function loadBustSound(){
 if(!audioContext)return Promise.resolve(null)
 return bustLoading??=fetch(bustSoundURL).then(response=>response.arrayBuffer()).then(data=>audioContext.decodeAudioData(data)).then(buffer=>bustBuffer=buffer).catch(()=>null)
}
function unlockSound(){
 if(!soundEnabled)return
 try{
  if(!audioContext){
   let Audio=window.AudioContext||window.webkitAudioContext
   if(!Audio)return
   audioContext=new Audio();masterVolume=audioContext.createGain()
   masterVolume.gain.value=.22;masterVolume.connect(audioContext.destination);loadBustSound()
  }
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{})
 }catch{}
}
function stopSounds(group){
 for(let voice of [...soundVoices])if(!group||voice.group===group){
  try{voice.source.stop()}catch{}
  voice.source.disconnect();voice.envelope.disconnect();voice.filter?.disconnect();soundVoices.delete(voice)
 }
}
function playSound(kind,delay=0,group='effect'){
 if(!soundEnabled||document.hidden)return
 unlockSound()
 if(!audioContext||audioContext.state!=='running')return
 let at=audioContext.currentTime+delay/1000
 function voice(frequency,start,duration,level,type='sine'){
  let source=audioContext.createOscillator(),envelope=audioContext.createGain()
  source.type=type;source.frequency.setValueAtTime(frequency,start)
  envelope.gain.setValueAtTime(.0001,start);envelope.gain.exponentialRampToValueAtTime(level,start+.006)
  envelope.gain.exponentialRampToValueAtTime(.0001,start+duration)
  source.connect(envelope);envelope.connect(masterVolume)
  let v={source,envelope,group};soundVoices.add(v)
  source.onended=()=>{source.disconnect();envelope.disconnect();soundVoices.delete(v)}
  source.start(start);source.stop(start+duration+.01)
 }
 if(kind==='bust'){
  let buffer=bustBuffer
  if(!buffer){let samples=glassSamples(audioContext.sampleRate);buffer=audioContext.createBuffer(1,samples.length,audioContext.sampleRate);buffer.getChannelData(0).set(samples)}
  let source=audioContext.createBufferSource(),envelope=audioContext.createGain()
  source.buffer=buffer;envelope.gain.setValueAtTime(.9,at)
  source.connect(envelope);envelope.connect(masterVolume)
  let v={source,envelope,group};soundVoices.add(v)
  source.onended=()=>{source.disconnect();envelope.disconnect();soundVoices.delete(v)}
  source.start(at);source.stop(at+buffer.duration)
 }else if(kind==='shuffle'){
  // Closely spaced, uneven paper snaps, followed by the two packets squaring up.
  let scale=realSpeed?2:1
  for(let i=0;i<16;i++)playSound('card',delay+scale*(i*18+(i%3)*3),group)
  voice(155,at+.36*scale,.09,.22,'triangle')
  voice(115,at+.53*scale,.12,.28,'triangle')
 }else if(kind==='card'){
  let duration=.085,buffer=audioContext.createBuffer(1,Math.ceil(audioContext.sampleRate*duration),audioContext.sampleRate),data=buffer.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  let source=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),envelope=audioContext.createGain()
  source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1900;filter.Q.value=.6
  envelope.gain.setValueAtTime(.0001,at);envelope.gain.exponentialRampToValueAtTime(.38,at+.009);envelope.gain.exponentialRampToValueAtTime(.0001,at+duration)
  source.connect(filter);filter.connect(envelope);envelope.connect(masterVolume)
  let v={source,filter,envelope,group};soundVoices.add(v)
  source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();soundVoices.delete(v)}
  source.start(at);source.stop(at+duration)
 }else if(kind==='chips'){
  for(let [i,hz] of [1800,2450,2100].entries())voice(hz,at+i*.045,.065,.13,'triangle')
 }else{
  let notes=kind==='win'?[523.25,659.25,783.99]:kind==='loss'?[220,174.61]:[392,392]
  notes.forEach((hz,i)=>voice(hz,at+i*.12,.24,kind==='win'?.18:.12))
 }
}
function playStretch(delay,duration){
 if(!soundEnabled||document.hidden||duration<=0)return
 unlockSound()
 if(!audioContext||audioContext.state!=='running')return
 let at=audioContext.currentTime+delay/1000,end=at+duration/1000,source=audioContext.createOscillator(),filter=audioContext.createBiquadFilter(),envelope=audioContext.createGain()
 source.type='sawtooth';source.frequency.setValueAtTime(105,at);source.frequency.exponentialRampToValueAtTime(540,end)
 source.detune.setValueCurveAtTime(Float32Array.from({length:Math.max(32,Math.ceil(duration/8))},(_,i)=>Math.sin(i*.55)*(16+i*.012)),at,duration/1000)
 filter.type='lowpass';filter.Q.value=5;filter.frequency.setValueAtTime(450,at);filter.frequency.exponentialRampToValueAtTime(1900,end)
 envelope.gain.setValueAtTime(.0001,at);envelope.gain.exponentialRampToValueAtTime(.3,Math.min(end,at+.04));envelope.gain.setValueAtTime(.3,Math.max(at+.04,end-.05));envelope.gain.exponentialRampToValueAtTime(.0001,end)
 source.connect(filter);filter.connect(envelope);envelope.connect(masterVolume)
 let v={source,filter,envelope,group:'table'};soundVoices.add(v)
 source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect();soundVoices.delete(v)}
 source.start(at);source.stop(end)
}
function resultSound(){
 if(pendingResult){playSound(pendingResult,0,'table');pendingResult=null}
 let banner=$('.round-outcome')
 if(banner&&g?.done){
  banner.hidden=false
  $('.felt').classList.add('round-'+banner.dataset.result)
  if(!celebratedRounds.has(g)){banner.classList.add('celebrate');celebratedRounds.add(g)}
 }
}
function updateSoundButton(){
 let button=$('#sound')
 button.textContent=soundEnabled?'♫ Sound on':'♫ Sound off'
 button.setAttribute('aria-pressed',String(soundEnabled))
 button.title=soundEnabled?'Mute sound effects':'Enable sound effects'
}
document.addEventListener('pointerdown',unlockSound)
document.addEventListener('keydown',unlockSound)
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSounds()})
function checkpoint(){
 let round
 if(g){let {s:shoe,r:rules,...state}=g;round=state}
 return {checkpointVersion:1,cameraView,shoeArchive,updatedAt:checkpointTime=Math.max(Date.now(),checkpointTime+1),r,guide,bank,minBet,maxBet,wager,sound:soundEnabled,showCount,showTotals,showSmallChange,pendingRounds,performance,coachEnabled,coachThreshold,realSpeed,
  game:s?{session,shoe:s,round,log,last,stats,seen}:null}
}
function persist(){if(liveTable)return;let snapshot=checkpoint();writeRecovery(snapshot);save('settings',snapshot)}
updateSoundButton()
const workerFor=()=>globalThis.slopJackDesktop?.worker()??new Worker('./worker.mjs',{type:'module'})
function compute(resuming=false){
 worker?.terminate();oddsData=hiLoData=null;if(!resuming)seen=guide
 if(g.done){
  if(resuming)return
  let total=g.hands.reduce((a,h)=>a+h.net,0)
  let net=g.hands.reduce((sum,h)=>sum+Math.round(h.net*g.wager*100),0)
  settleChips(bank,net,g.hands.map(h=>({chips:h.chipWager,net:Math.round(h.net*g.wager*100)})));pendingResult=net>0?'win':net<0?'loss':'push'
  stats.net+=total;stats.cash+=net;stats.round++;stats.hands+=g.hands.length
  let record={session,id:g.id??=uid(),created:new Date().toISOString().replace('T',' ').slice(0,19),r:{...r,wager:g.wager,handDecisions:g.hands.map(h=>h.decisionSteps||[]),decisionScope:g.decisionScope},dealer:g.dealer,count:s.count,hands:g.hands,log}
  if(s.initial){
   s.rounds++;s.cash+=net
   if(!liveTable&&needsShuffle(s,r))archiveShoe()
  }
  if(!liveTable)pendingRounds.push(record)
  performance=appendPerformance(performance,performanceRound(record))
  persist()
  return
 }
 let complete
 analysisReady=new Promise(resolve=>complete=resolve)
 let w=worker=workerFor()
 function received(data){
  if(w!==worker)return
  oddsData=data.odds;hiLoData=data.hiLo;complete(data)
  if(tab==='play')refreshOdds()
 }
 w.onerror=()=>{if(w===worker&&!g.done)received({odds:odds(g),hiLo:hiLoOdds(g)})}
 w.onmessage=e=>received(e.data)
 w.postMessage({g})
 if(!resuming)persist()
}
function archiveShoe(){
 if(liveTable||!s?.opening||!s.rounds||shoeArchive[0]?.opening.id===s.opening.id)return
 const {opening,initial,priority,burned,cut,rounds,cash,peak,recycled}=s
 shoeArchive.unshift({opening,initial,priority,burned,cut,rounds,cash,peak,recycled,remaining:s.cards.length})
 shoeArchive.length=Math.min(20,shoeArchive.length)
}
function shoeSummary(item){
 let total=item.opening.rules.decks*52,remaining=item.recycled?0:item.remaining??item.cards.length
 return `<div class=shoe-summary>
 ${metric('Dealt',pct((total-remaining-item.burned.length)/total))}
 ${metric('Rounds',item.rounds)}${showCount?metric('Peak TC',signed(item.peak,1)):''}
 ${metric('Net',signedDollars(item.cash))}</div>
 <small>${total/52}D · Cut at ${pct(1-item.cut/total)}${item.burned.length?' · 1 burned':''}${item.recycled?' · Discards recycled':''}</small>`
}
function shoeLibrary(){
 modal(`<h2>Shoe history</h2>
 ${s?.opening?`<section><h3>${liveTable?'Replay':needsShuffle(s,r)?'Cut reached':'Current shoe'}</h3>${shoeSummary(s)}</section>`:s?'<p>Full shoe tracking starts at the next shuffle.</p>':''}
 ${liveTable?'<button class="gold wide" data-do=return-live>Return to live table</button>':
 `<p>The last 20 finished shoes can be replayed with their original rules, chips and card order. Replay results stay separate. Exit or reload to return to your live table.</p>
 ${shoeArchive.map((item,i)=>`<section class=shoe-record><div class=line><b>${new Date(item.opening.time).toLocaleString()}</b><button data-replay="${i}">Replay</button></div>${shoeSummary(item)}</section>`).join('')||'<p>Finish a shoe or start a new session to save your first replay.</p>'}`}`)
}
function replayShoe(index){
 let entry=shoeArchive[index]
 if(!entry||liveTable||actionPending)return
 worker?.terminate();dialog.close();animating=false;pendingResult=null
 liveTable={r,bank,wager,minBet,maxBet,session,s,g,log,last,stats,performance,seen}
 const {opening,initial,priority,burned,cut}=structuredClone(entry)
 r=opening.rules;bank=opening.bank;wager=opening.wager;minBet=opening.minBet;maxBet=opening.maxBet
 s={opening,initial,priority,burned,cut,cards:[...initial],count:0,rounds:0,cash:0,peak:0}
 g=last=null;log=[];performance=[];chipSelection=null;pendingPurchase=null
 session=uid();stats=emptyStats();tab='play';start()
}
function returnLive(){
 if(!liveTable||actionPending)return
 worker?.terminate();worker=null;dialog.close()
 ;({r,bank,wager,minBet,maxBet,session,s,g,log,last,stats,performance,seen}=liveTable)
 liveTable=null;pendingPurchase=chipSelection=pendingResult=null;openingOrder=[];shufflePending=false
 shownCards.clear();tab='play'
 if(g){markShown();if(!g.done){seen||=guide;compute(true)}}
 persist();render()
}
const emptyStats=()=>({round:0,net:0,cash:0,hands:0,right:0,n:0})
function start(){
 if(actionPending||animating||chipPointer?.dragging||g&&!g.done)return
 if(liveTable&&needsShuffle(s,r))return shoeLibrary()
 let n=inventoryValue(bank.staged)||Math.round(wager*100)
 if(n<minBet*100||n>maxBet*100){chipMessage(`Place a bet from ${dollars(minBet*100)} to ${dollars(maxBet*100)}.`);return}
 try{
  let fresh=!s||needsShuffle(s,r)
  let next=fresh?shoe(r):s
  if(fresh)next.opening={id:uid(),time:Date.now(),rules:structuredClone(r),bank:structuredClone(bank),minBet,maxBet,wager:n/100}
  let bags=reserveRound(bank,r.seats,n)
  if(!bags){openBank({action:'start',needed:Math.max(1,n*r.seats-bank.chips-inventoryValue(bank.staged))});return}
  wager=n/100;chipSelection=null;playSound('chips')
  if(!s){session=uid();stats=emptyStats()}
  if(fresh)archiveShoe()
  s=next;shufflePending=fresh||s.rounds===0
  g=deal(s,r);g.id=uid();g.wager=wager
  for(let h of g.hands){h.chipWager=bags[h.seat-1];h.decisionSteps=[]}
  g.decisionScope='hand'
  log=[];last=null;shownCards.clear()
  let dealerKeys=keysFor(g.dealer)
  openingOrder=[...g.hands.map(h=>keysFor(h.cards)[0]),dealerKeys[0],...g.hands.map(h=>keysFor(h.cards)[1]),...dealerKeys.slice(1)]
  compute();render()
 }catch(error){chipMessage(error.message)}
}

function openBank(purchase){
 pendingPurchase=purchase;chipSelection=null;updateChipSelection()
 let needed=purchase?.needed||1,amount=Math.max(100000,Math.ceil(needed/100)*100)
 modal(`<h2>Casino bank</h2><div id=cashier-message role=status></div><p>Practice dollars · Your credit line has no limit.</p>
 <div class=metrics>${metric('Account balance',dollars(bank.balance))}${metric('Chips in stack',dollars(bank.chips))}${metric('Credit used',dollars(bank.debt))}${metric('Credit available','∞')}</div>
 ${purchase?`<p class=bank-notice>You need ${dollars(needed)} more in chips to ${purchase.action==='start'?'deal this round':purchase.action.toLowerCase()}. Buy chips to continue.</p>`:''}
 <form id=buy-form><label>Buy chips ($)<input id=buy-amount type=number required min=${needed/100} step=0.01 max=1000000000 value=${amount/100}></label>
 <label>Chip denomination<select id=buy-denomination>${chipDenominations.filter(chip=>chip.value>=100).map(chip=>`<option value=${chip.value} ${chip.value===2500?'selected':''}>${dollars(chip.value)} · ${chip.color}</option>`).join('')}</select></label>
 <div class=chip-options>${[100,500,1000,5000].map(n=>`<button type=button data-buy=${n}>${dollars(n*100)}</button>`).join('')}</div>
 <p>Purchases use your account balance first, then draw on your unlimited credit line. New chips use your chosen denomination, with smaller chips for any remainder. Your existing chips keep their colors.</p>
 <button class="gold wide" type=submit>Buy chips${purchase?' & '+(purchase.action==='start'?'deal':purchase.action.toLowerCase()):''}</button></form>
 <div class=bank-transfer><h3>Cashier</h3><p>Cash out available chips to your account, then use that balance to repay credit.</p>
 <form id=cash-form><label>Cash out ($)<input id=cash-amount type=number required min=0.01 max=${bank.chips/100} step=0.01 value=${bank.chips/100}></label><button class=wide ${bank.chips?'':'disabled'}>Cash out chips</button></form>
 <button class=wide data-do=repay ${bank.balance&&bank.debt?'':'disabled'}>Repay credit · ${dollars(Math.min(bank.balance,bank.debt))}</button></div>`)
}
function chipFace(chip){return `<span class="casino-chip chip-${chip.color}" aria-hidden=true><span>${chip.label}</span></span>`}
function chipFormation(chip){
 let layout=chipStackLayout(chip.count),stacks=layout.stacks.length?layout.stacks:[{count:0,row:0,column:0,x:0,y:0}]
 return `<span class=chip-formation data-stack-count=${layout.stacks.length} style="--formation-width:${layout.width};--formation-height:${layout.height};--stack-rows:${Math.max(1,layout.rows)}">
 ${stacks.map(stack=>`<span class="chip-tower physical-chip-stack chip-${chip.color}" data-chip-count=${stack.count} data-stack-row=${stack.row} data-stack-column=${stack.column} style="--chip-count:${Math.max(1,stack.count)};--stack-x:${stack.x};--stack-y:${stack.y};--stack-row:${stack.row}">
 ${Array.from({length:Math.max(1,stack.count)},(_,i)=>i===Math.max(1,stack.count)-1?`<span class=chip-layer style="--layer:${i}">${chipFace(chip)}</span>`:`<span class="chip-layer chip-edge" style="--layer:${i}"></span>`).join('')}</span>`).join('')}</span>`
}
function chipPile(chip,zone){
 let selected=chipSelection?.zone===zone&&chipSelection.value===chip.value,stacks=Math.ceil(chip.count/20)
 return `<button type=button class="chip-pile ${chip.count?'':'empty'} ${selected?'selected':''}" data-chip-zone=${zone} data-chip-value=${chip.value} aria-pressed=${selected} aria-label="${zone==='rack'?'Bet':'Return'} ${dollars(chip.value)} chips · ${chip.count.toLocaleString()} available in ${stacks.toLocaleString()} ${stacks===1?'stack':'stacks'}" title="${zone==='rack'?'Click to bet. Drag onto another color to exchange.':'Click to return chips to your stack.'} Tab/Shift-Tab changes quantity; Enter applies; Escape leaves selection.">
 ${chipFormation(chip)}<span class=chip-quantity ${selected?'':'hidden'}>${selected?chipSelection.count:1}</span><b>${dollars(chip.value)}</b><small>× ${chip.count.toLocaleString()}</small>${stacks>1?`<small class=stack-count>${stacks.toLocaleString()} stacks</small>`:''}</button>`
}

function rackItems(){
 return chipDenominations.filter(chip=>chip.value>=100||showSmallChange||bank.inventory[chip.value]||bank.staged[chip.value]).map(chip=>chipPile({...chip,count:bank.inventory[chip.value]||0},'rack')).join('')
}
function chipRack(){
 return `<section class=chip-tray><div class=line><button type=button class=stack-bank data-do=bank><span>My chip stack</span><small>Casino bank ↗</small></button><strong id=rack-balance>${dollars(bank.chips)}</strong></div>
 <div class=chip-rack id=chip-rack-items>${rackItems()}</div>
 <div id=chip-selection class=chip-selection role=status></div>
 <small class=limits>Min ${dollars(minBet*100)} · Max ${dollars(maxBet*100)}</small>
 <button type=button class=link data-do=small-change aria-expanded=${showSmallChange}>${showSmallChange?'Hide':'Show'} small change</button><div id=chip-feedback role=status></div></section>`
}
function wagerView(){
 let total=inventoryValue(bank.staged),active=g&&!g.done
 return `<div id=editable-wager class="bet-chips editable-wager ${active?'next-wager':''}" aria-label="${active?'Next round bet':'Editable wager'} ${dollars(total)}">
 ${total?chipDenominations.filter(chip=>bank.staged[chip.value]).map(chip=>chipPile({...chip,count:bank.staged[chip.value]},'table')).join(''):active?'<small class=empty-next>Next bet</small>':`<button type=button class="repeat-chip link" data-do=repeat-bet>Repeat ${dollars(wager*100)}</button>`}
 ${total?`<small>${active?'Next · ':''}${dollars(total)}</small><button type=button class=link data-do=clear-bet aria-label="Return all bet chips">↩</button>`:''}</div>`
}

function betChips(n,inventory){
 let chips=inventory?chipDenominations.map(chip=>({...chip,count:inventory[chip.value]||0})):chipBreakdown(n,10000)
 return `<div class=bet-chips aria-label="Live wager ${dollars(n)} · locked until settlement">${chips.filter(chip=>chip.count).map(chip=>`<span class=bet-denomination>${chipFormation(chip)}${chip.count>1?`<small>×${chip.count.toLocaleString()}</small>`:''}</span>`).join('')}</div>`
}
function chipMessage(message){
 let target=$('#chip-feedback')||$('#alert')
 if(target)target.textContent=message
 if($('#cashier-message'))$('#cashier-message').textContent=message
}
function chipAvailable(zone,value){return (zone==='rack'?bank.inventory:bank.staged)[value]||0}
function updateChipSelection(){
 document.querySelectorAll('[data-chip-zone]').forEach(button=>{
  let selected=chipSelection&&button.dataset.chipZone===chipSelection.zone&&Number(button.dataset.chipValue)===chipSelection.value
  button.classList.toggle('selected',!!selected);button.setAttribute('aria-pressed',String(!!selected))
  let badge=button.querySelector('.chip-quantity');badge.hidden=!selected;if(selected)badge.textContent=chipSelection.count
 })
 let hint=$('#chip-selection')
 if(hint)hint.textContent=chipSelection?`${chipSelection.count} × ${dollars(chipSelection.value)} selected · ${dollars(chipSelection.count*chipSelection.value)}`:''
 if(chipPointer?.ghost)chipPointer.ghost.querySelector('b').textContent='× '+(chipSelection?.count||1)
}
function refreshChips(focus=true){
 if(chipSelection){let max=chipAvailable(chipSelection.zone,chipSelection.value);if(!max)chipSelection=null;else chipSelection.count=Math.min(chipSelection.count,max)}
 if($('#chip-rack-items'))$('#chip-rack-items').innerHTML=rackItems()
 if($('#rack-balance'))$('#rack-balance').textContent=dollars(bank.chips)
 if($('#editable-wager'))$('#editable-wager').outerHTML=wagerView()
 updateChipSelection()
 if(focus&&chipSelection)document.querySelector(`[data-chip-zone="${chipSelection.zone}"][data-chip-value="${chipSelection.value}"]`)?.focus({preventScroll:true})
}
function applyChipSelection(){
 if(!chipSelection)return
 try{
  let {zone,value,count}=chipSelection
  if(zone==='rack'){
   if(inventoryValue(bank.staged)+value*count>maxBet*100)throw Error(`The maximum bet is ${dollars(maxBet*100)} per hand.`)
   stageChips(bank,value,count)
  }else returnChips(bank,value,count)
  playSound('chips');persist();refreshChips();chipMessage('')
 }catch(error){chipMessage(error.message)}
}
function selectChip(button){
 let zone=button.dataset.chipZone,value=Number(button.dataset.chipValue),max=chipAvailable(zone,value)
 if(!max){chipSelection=null;updateChipSelection();chipMessage('This stack is empty. Drag chips from another color here to make change.');return false}
 if(chipSelection?.zone!==zone||chipSelection.value!==value)chipSelection={zone,value,count:1}
 chipSelection.count=Math.min(chipSelection.count,max);updateChipSelection();return true
}
function endChipPointer(cancelled=false){
 let pointer=chipPointer;if(!pointer)return
 chipPointer=null;pointer.ghost?.remove();globalThis.SlopJackScene?.drag(null)
 document.querySelectorAll('.chip-drop-valid,.chip-drop-invalid').forEach(button=>button.classList.remove('chip-drop-valid','chip-drop-invalid'))
 if(cancelled)return
 if(pointer.dragging){
  let target=pointer.target
  if(!target||!chipSelection)return
  try{
   let from=chipSelection.value,to=Number(target.dataset.chipValue),count=chipSelection.count
   if(chipSelection.zone==='rack'&&target.dataset.chipZone==='rack'){
    let exchange=exchangeChips(bank,from,to,count)
    if(exchange.remaining)chipSelection.count=exchange.remaining
    persist();playSound('chips');refreshChips();chipMessage(`Exchanged ${exchange.used} × ${dollars(from)} for ${exchange.received} × ${dollars(to)}.${exchange.remaining?` Left ${exchange.remaining} × ${dollars(from)} in your stack.`:''}`)
   }else if(chipSelection.zone==='table'&&target.dataset.chipZone==='rack')applyChipSelection()
  }catch(error){chipMessage(error.message)}
 }else applyChipSelection()
}
function pickChip(event,el){
 const button=el?.closest('[data-chip-zone]')
 if(!el?.closest('.felt[data-view]')||(!button&&el.closest('button,select,input')))return button
 return globalThis.SlopJackScene?.pick(event.clientX,event.clientY)??button
}
document.addEventListener('pointerdown',event=>{
 let button=pickChip(event,event.target)
 if(!button||event.button!==0||dialog.open||chipPointer)return
 if(!selectChip(button))return
 button.focus({preventScroll:true});button.setPointerCapture(event.pointerId)
 chipPointer={id:event.pointerId,x:event.clientX,y:event.clientY,button,dragging:false,target:null}
})
document.addEventListener('pointermove',event=>{
 let pointer=chipPointer;if(!pointer||pointer.id!==event.pointerId)return
 if(!pointer.dragging&&Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)>7){
  pointer.dragging=true;let ghost=pointer.ghost=document.createElement('div');ghost.className='chip-drag-ghost'
  ghost.innerHTML=chipFace(chipDenominations.find(chip=>chip.value===chipSelection.value))+'<b>× '+chipSelection.count+'</b>';document.body.appendChild(ghost)
 }
 if(!pointer.dragging)return
 pointer.ghost.classList.toggle('mesh-drag',!!globalThis.SlopJackScene?.drag(pointer.button,event.clientX,event.clientY,chipSelection.count))
 pointer.ghost.style.left=event.clientX+'px';pointer.ghost.style.top=event.clientY+'px'
 document.querySelectorAll('.chip-drop-valid,.chip-drop-invalid').forEach(button=>button.classList.remove('chip-drop-valid','chip-drop-invalid'))
 pointer.target=pickChip(event,document.elementFromPoint(event.clientX,event.clientY))
 let target=pointer.target
 if(target){
  let to=Number(target.dataset.chipValue),valid=target.dataset.chipZone==='rack'
  if(valid&&chipSelection.zone==='rack'){try{chipExchange(chipSelection.value,to,chipSelection.count)}catch{valid=false}}
  target.classList.add(valid?'chip-drop-valid':'chip-drop-invalid')
 }
})
document.addEventListener('pointerup',event=>{if(chipPointer?.id===event.pointerId)endChipPointer()})
document.addEventListener('pointercancel',()=>endChipPointer(true))

function preferences(){
 return `<label>Camera<select id=camera-view>${[['seated','Seated · 3D'],['overhead','Overhead · 3D'],['classic','Classic · 2D']].map(([value,name])=>`<option value="${value}" ${cameraView===value?'selected':''}>${name}</option>`).join('')}</select></label>${!g?setup(r):''}${guideControl()}
 <label class=toggle>Show count<input type=checkbox id=show-count ${showCount?'checked':''}></label>
 <p>${summary(r)}${r.overrides.length?' · Custom':''}</p>
 <button data-do=shoes>Shoe history</button>
 ${liveTable?'<button data-do=return-live>Exit replay</button>':g?.done?'<button data-do=reset>New session</button>':''}
 <p>Click chips to bet or return them. Drag between stacks to exchange. Tab / Shift-Tab changes quantity. Enter applies, Esc cancels.</p>`
}
function countView(){
 return showCount?`<button class=count-readout data-do=count aria-label="Hi-Lo count details">${metric('Running',signed(s?.count||0))}${metric('True count',signed(g?trueCount():0,1))}</button>`:''
}
function outcomeView(net){
 let result=net>0?'win':net<0?'loss':'push',natural=net>0&&g.hands.some(h=>!h.split&&h.cards.length===2&&score(h.cards).n===21)
 let title=g.abandoned?'All hands bust':natural?'Blackjack!':net>0?'You win!':net<0?'House wins':'Push',value=net===0?'Bets returned':(net>0?'+':'−')+dollars(Math.round(Math.abs(net)*g.wager*100))
 return `<div class="round-outcome outcome-${result}" data-result=${result} hidden role=status aria-live=polite>
 ${result==='win'?`<div class=confetti aria-hidden=true>${Array.from({length:22},(_,i)=>{let angle=2*Math.PI*i/22;return `<i style="--x:${Math.round(Math.cos(angle)*230)}px;--y:${Math.round(Math.sin(angle)*150)}px;--spin:${i*47}deg;--delay:${i%4*45}ms"></i>`}).join('')}</div>`:''}
 <div class=outcome-badge><small>${title}</small><strong>${value}</strong></div></div>`
}

const trueCount=()=>s.count/Math.max(.25,(s.cards.length+(s.burned?.length||0)+(g.done?0:1))/52)
function flashAction(action,decision){
 let chosen=document.querySelector(`[data-move="${action}"]`)
 if(!chosen||matchMedia('(prefers-reduced-motion: reduce)').matches)return
 let grade=decision.grade,controls=[...document.querySelectorAll('[data-move]')].map(button=>({button,disabled:button.disabled})),highlighted=new Map()
 highlighted.set(chosen,grade==='count'?'feedback-count':grade==='book'?'feedback-right':'feedback-wrong')
 let bookButton=document.querySelector(`[data-move="${decision.book}"]`),countButton=decision.hiLo?.best&&document.querySelector(`[data-move="${decision.hiLo.best}"]`)
 if(bookButton&&bookButton!==chosen)highlighted.set(bookButton,'feedback-right')
 if(countButton&&countButton!==bookButton&&countButton!==chosen)highlighted.set(countButton,'feedback-count')
 for(let {button} of controls)button.disabled=true
 let sparkles
 if(grade==='count'){
  sparkles=document.createElement('span');sparkles.className='move-sparkles';sparkles.setAttribute('aria-hidden','true')
  sparkles.innerHTML=Array.from({length:10},(_,i)=>`<i style="--a:${i*36}deg;--delay:${i%3*40}ms">✦</i>`).join('');chosen.appendChild(sparkles)
 }
 let animations=[...highlighted].map(([button,style])=>{
  button.classList.add(style)
  return button.animate([{transform:'scale(1)',filter:'brightness(1)'},{transform:'scale(1.05)',filter:'brightness(1.35)',offset:.4},{transform:'scale(1)',filter:'brightness(1)'}],{duration:grade==='count'?600:300,easing:'ease-out'})
 })
 let review=$('.review')
 if(review)review.innerHTML=feedback(decision)+decisionMoves(decision)
 return Promise.allSettled(animations.map(animation=>animation.finished)).then(()=>{
  for(let animation of animations)animation.cancel()
  sparkles?.remove()
  for(let [button,style] of highlighted)button.classList.remove(style)
  for(let {button,disabled} of controls)button.disabled=disabled
 })
}

function showCoach(action,warning,round,hand,moves){
 coachPending={action,warning,round,hand}
 seen=true;persist()
 $('#coach-content').innerHTML=`<button class=close data-do=coach-cancel aria-label="Cancel action">×</button><h2 id=coach-title>Dealer Coach</h2>
 <div class=coach-scene>${peekCards(hand.cards)}<span>vs</span>${peekCards([round.dealer[0]])}</div>
 <h3>Are you sure?</h3><p><b>${action}</b> gives up <b>${pct(warning.loss)}</b> of your bet in expected value. <b>${warning.recommended}</b> is recommended.</p>
 <small>${warning.source} EV · ${action} ${signed(warning.chosenEV,3)} · ${warning.recommended} ${signed(warning.recommendedEV,3)}</small>
 <button class="gold wide" data-coach-move="${action}" autofocus>Continue with ${action} <kbd>↵ / Space</kbd></button>
 <div class=coach-alternatives>${moves.filter(move=>move!==action).map(move=>`<button data-coach-move="${move}">${move} <kbd>${({Hit:'H',Stand:'S',Double:'D',Split:'P'})[move]}</kbd></button>`).join('')}</div>
 <button class="link wide" data-do=coach-cancel>Cancel <kbd>Esc</kbd></button>`
 coachDialog.showModal()
}
function resolveCoach(action){
 let pending=coachPending
 if(!pending)return
 if(action&&!advice(pending.hand,pending.round.dealer[0],r).moves.includes(action))return
 coachPending=null;coachDialog.close()
 if(action&&g===pending.round&&!g.done&&g.hands[g.i]===pending.hand)return choose(action,pending)
}
coachDialog?.addEventListener('cancel',event=>{event.preventDefault();resolveCoach()})
async function choose(action,approval=null){
 if(actionPending||animating||dialog.open||coachPending||!g||g.done)return
 let round=g,h=g.hands[g.i],a=advice(h,g.dealer[0],r),extra=['Double','Split'].includes(action)
 if(!a.moves.includes(action))return
 if(extra&&bank.chips<Math.round(g.wager*100)){openBank({action,needed:Math.round(g.wager*100)-bank.chips});return}
 actionPending=true
 try{
  let analysis=await analysisReady
  if(g!==round||g.done)return
  let approved=approval?.round===round&&approval.hand===h
  let warning=coachEnabled&&!approved&&coachWarning(action,a.best,analysis,coachThreshold)
  if(warning){showCoach(action,warning,round,h,a.moves);return}
  let decision={seat:h.seat,cards:[...h.cards],...a,action,count:s.count,tc:trueCount(),guided:seen,stake:g.wager,odds:analysis?.odds||[],hiLo:analysis?.hiLo||null}
  decision.grade=gradeMove(action,a.book,decision.hiLo)
  let flash=flashAction(action,decision)
  if(flash)await flash
  if(g!==round||g.done)return
  let extraChips=extra?takeWager(bank,Math.round(g.wager*100)):null
  if(extra&&!extraChips){openBank({action,needed:Math.round(g.wager*100)-bank.chips});return}
  last=decision
  log.push(last);(h.decisionSteps??=[]).push(log.length-1);stats.n++;if(a.book===action)stats.right++
  let index=g.i,oldKeys=keysFor(h.cards),originalChips=h.chipWager
  act(g,action)
  if(action==='Split'){
   g.hands[index].decisionSteps=[...h.decisionSteps];g.hands[index+1].decisionSteps=[...h.decisionSteps]
   g.hands[index].chipWager=originalChips;g.hands[index+1].chipWager=extraChips
   cardKeys.set(g.hands[index].cards,[oldKeys[0]])
   cardKeys.set(g.hands[index+1].cards,[oldKeys[1]])
  }
  if(action==='Double')h.chipWager=mergeChips(originalChips,extraChips)
  compute();render()
 }catch(error){chipMessage(error.message)}finally{actionPending=false}
}

function card(c,key,owner,index=0){
 // Revealing the hole card must not change its resting angle or offset.
 let seed=(owner==='dealer'&&index===1?9:(c??9))*17+index*13+(owner==='dealer'?7:0)
 let data=key?` data-face="${c??-1}" data-card="${key}" data-owner="${owner}" style="--card-angle:${((seed%11)-5)*.45}deg;--card-x:${seed%5-2}px;--card-y:${index*3+(seed%5)-2}px;--dealer-draw:${Math.max(0,index-1)}"`:''
 if(c==null)return '<div class="card back"'+data+'></div>'
 let t=suit(c),corner='<b>'+face(c)+'<small>'+t+'</small></b>'
 return '<div class="card '+('♥♦'.includes(t)?'red':'')+(owner==='dealer'&&index>=2?' dealer-draw':'')+'"'+data+'>'+corner+'<em>'+t+'</em>'+corner+'</div>'
}
function keysFor(arr){
 let keys=cardKeys.get(arr)
 if(!keys){keys=[];cardKeys.set(arr,keys)}
 while(keys.length<arr.length)keys.push('c'+(++cardSerial))
 return keys
}
const cards=(arr,keys,owner)=>'<div class=cards role=img aria-label="'+arr.map(c=>c==null?'Face down':short([c])).join(', ')+'">'+arr.map((c,i)=>card(c,keys?.[i],owner,i)).join('')+'</div>'
function cardPositions(){
 return new Map([...document.querySelectorAll('.felt [data-card]')].map(el=>[el.dataset.card,el.getBoundingClientRect()]))
}
function shoeCount(remaining,reached){
 return `${remaining} CARDS${s?.burned?.length?' · 1 BURNED':''}${reached?' · SHUFFLE NEXT':''}`
}
function shoeLabel(remaining,cut,reached){
 return `Shoe: ${remaining} cards remaining out of ${r.decks*52}. Yellow cut card at approximately ${cut} cards remaining${reached?', ready to shuffle':''}.`
}
function updateShoeVisual(remaining){
 const shoe=$('.shoe')
 if(!shoe)return
 if(!shoe.closest('[data-view]')||matchMedia('(prefers-reduced-motion: reduce)').matches){
  shoe.outerHTML=shoeView(remaining)
  return
 }
 // The model advances its own instanced stock. Updating only the text node
 // avoids replacing hundreds of invisible layers and rebuilding all meshes.
 const cut=Number(shoe.dataset.cutRemaining),reached=s.recycled||remaining<=cut
 shoe.dataset.remaining=remaining
 shoe.dataset.cutReached=reached
 shoe.setAttribute('aria-label',shoeLabel(remaining,cut,reached))
 shoe.querySelector('.shoe-caption span').firstChild.data=shoeCount(remaining,reached)
}
function bustSoundKeys(){
 if(!g)return new Set()
 return new Set([...g.hands.map(hand=>hand.cards),g.dealer].filter(hand=>score(hand).n>21).map(hand=>keysFor(hand).at(-1)))
}
function animateShuffle(felt,previous,source,delay=0){
 const duration=realSpeed?2200:1100,rect=felt.getBoundingClientRect()
 const x=rect.width/2,y=rect.height*.35
 const targetX=source.x+source.width/2-rect.x-x,targetY=source.y+source.height/2-rect.y-y
 const old=[...previous.values()]
 const layer=document.createElement('div')
 layer.className='shuffle-scene';layer.setAttribute('aria-hidden','true')
 layer.innerHTML=Array.from({length:16},()=>card()).join('')+'<div class="card shuffle-cut"></div>'
 felt.appendChild(layer)
 function pose(dx,dy,angle=0,scale=1){
  return `translate(-50%,-50%) translate(${dx}px,${dy}px) rotate(${angle}deg) scale(${scale})`
 }
 for(const [i,el] of [...layer.children].entries()){
  let side=i%2?1:-1,oldCard=old[i%old.length],z=-i*.85
  let frames=i===16?[
   {offset:0,opacity:0},{offset:.6,opacity:0,transform:pose(105,10,12)},
   {offset:.73,opacity:1,transform:pose(9,-6)},{offset:.8,opacity:1,transform:pose(0,-6)},
   {offset:1,opacity:0,transform:pose(targetX,targetY,-13,.65)}
  ]:[
   {offset:0,opacity:oldCard?1:0,transform:oldCard?pose(oldCard.x-rect.x+oldCard.width/2-x,oldCard.y-rect.y+oldCard.height/2-y):pose(targetX,targetY,-13,.65)},
   {offset:.2,opacity:1,transform:pose(0,z)},
   {offset:.34,transform:pose(64*side,z,side*13)},
   {offset:.35+i*.014,transform:pose(57*side,z-8,side*11)},
   {offset:.44+i*.014,transform:pose(0,z)},
   {offset:.72,transform:pose(i<8?-44:44,z-5)},
   {offset:.8,opacity:1,transform:pose(0,z)},
   {offset:1,opacity:0,transform:pose(targetX,targetY+z,-13,.65)}
  ]
  cardAnimations.push(el.animate(frames,{duration,delay,fill:'both'}))
 }
 cardAnimations.push($('.shoe-pack').animate([{opacity:0},{offset:.84,opacity:0},{opacity:1}],{duration,delay,fill:'both'}))
 playSound('shuffle',delay+duration*.34,'table')
 playSound('card',delay+duration*.83,'table')
 return duration
}
function animateTable(previous){
 let run=++animationRun
 stopSounds('table')
 for(let animation of cardAnimations)animation.cancel()
 cardAnimations=[];animating=false
 let felt=$('.felt'),elements=[...document.querySelectorAll('.felt [data-card]')]
 if(!felt||!g){pendingResult=null;return}
 let fresh=elements.filter(el=>!shownCards.has(el.dataset.card))
 let busts=bustSoundKeys()
 let abandoned=g.done&&g.hands.every(hand=>score(hand.cards).n>21)
 let reveals=abandoned?[]:elements.filter(el=>shownCards.get(el.dataset.card)===true&&!el.classList.contains('back'))
 let opening=openingOrder.length>0,order=opening?openingOrder:[...fresh.filter(el=>el.dataset.owner==='player').map(el=>el.dataset.card),...reveals.map(el=>el.dataset.card),...fresh.filter(el=>el.dataset.owner==='dealer').map(el=>el.dataset.card)]
 openingOrder=[]
 let schedule=new Map(dealingSchedule(order.map(key=>{let el=elements.find(el=>el.dataset.card===key);return {key,owner:el?.dataset.owner,flip:reveals.includes(el)}}),realSpeed,opening?(r.seats+1)*2:0).map(event=>[event.key,event]))
 let reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,visualRemaining=s.cards.length+fresh.length
 if(fresh.length&&(!reduced||realSpeed))updateShoeVisual(visualRemaining)
 if(!reduced&&felt.dataset.view){
  // Leave enough time for one card to clear the gate before the next draw.
  for(const event of schedule.values()){
   event.delay*=realSpeed?1.6:1.45
   event.duration*=realSpeed?1.6:1.45
  }
 }
 let source=($('.shoe-top')||$('.shoe')).getBoundingClientRect()
 let sweep=opening&&!reduced&&previous.size&&felt.dataset.view?globalThis.SlopJackScene?.collect(realSpeed)||0:0
 if(sweep){
  for(let event of schedule.values())event.delay+=sweep
  playSound('card',sweep*.55,'table')
 }
 if(opening&&shufflePending){
  if(!reduced){
   let duration=animateShuffle(felt,sweep?new Map():previous,source,sweep)
   for(let event of schedule.values())event.delay+=duration
  }else playSound('shuffle',0,'table')
 }
 shufflePending=false
 if(reduced&&!realSpeed&&(fresh.length||reveals.length))playSound('card',0,'table')
 let stretch=(!reduced||realSpeed)&&dealerStretch([...schedule.values()],keysFor(g.dealer),fresh.map(el=>el.dataset.card),reduced)
 if(stretch&&stretch.duration>40)playStretch(stretch.delay,stretch.duration)
 for(let el of elements){
  let key=el.dataset.card,rect=el.getBoundingClientRect(),old=previous.get(key),isNew=!shownCards.has(key),flip=reveals.includes(el)
  shownCards.set(key,el.classList.contains('back'))
  if(reduced&&!realSpeed){if(isNew&&busts.has(key))playSound('bust',0,'table');continue}
  let timing=schedule.get(key),delay=timing?.delay||0,frames,options={duration:timing?.duration||340,delay:0,easing:'cubic-bezier(.2,.7,.25,1)',fill:'both'},cover
  if(isNew){
   playSound('card',delay+70,'table')
   // WebGL only needs a clock. Keep the DOM anchor at the final position.
   if(felt.dataset.view&&!reduced)frames=[{opacity:1},{opacity:1}]
   else frames=reduced?[{opacity:0},{opacity:1}]:[{opacity:0,transform:`translate(${source.x+source.width/2-rect.x-rect.width/2}px,${source.y-rect.y}px) rotate(-15deg) scale(.65)`},{opacity:1,transform:'translate(0,0) rotate(0) scale(1)'}]
   options.delay=delay;if(reduced)options.duration=1
  }else if(flip&&felt.dataset.view&&!reduced){
   playSound('card',delay+70,'table')
   frames=[{opacity:1},{opacity:1}]
   options.delay=delay
  }else if(flip){
   playSound('card',delay+70,'table')
   cover=document.createElement('div');cover.className='card back dealer-hole-back';cover.setAttribute('aria-hidden','true');el.appendChild(cover)
   frames=reduced?[{opacity:1},{opacity:1}]:[{transform:'rotateY(0)'},{transform:'rotateY(90deg)',offset:.49},{transform:'rotateY(-90deg)',offset:.5},{transform:'rotateY(0)'}]
   options.delay=delay;if(reduced)options.duration=1
   let back=cover.animate([{opacity:1},{opacity:0}],{duration:1,delay:delay+options.duration/2,fill:'forwards'})
   cardAnimations.push(back)
  }else if(!reduced&&old&&(Math.abs(old.x-rect.x)>1||Math.abs(old.y-rect.y)>1)){
   frames=[{transform:`translate(${old.x-rect.x}px,${old.y-rect.y}px)`},{transform:'translate(0,0)'}]
  }
  if(frames){
   if(isNew&&busts.has(key))playSound('bust',delay+options.duration,'table')
   if(felt.dataset.view&&(isNew||flip))options.easing='linear'
   let animation=el.animate(frames,options)
   if(flip&&felt.dataset.view&&!reduced)animation.id='reveal'
   if(isNew&&!reduced){
    animation.id='deal'
    el.dataset.drawOrder=order.indexOf(key)
    el.dataset.stock=s.cards.length+fresh.length
   }
   cardAnimations.push(animation)
   animation.finished.then(()=>{
    cover?.remove()
    if(run===animationRun&&isNew)updateShoeVisual(--visualRemaining)
   },()=>cover?.remove())
  }
 }
 if(!cardAnimations.length){resultSound();return}
 animating=true;felt.classList.add('dealing');felt.setAttribute('aria-busy','true')
 let controls=[...document.querySelectorAll('[data-move],[data-do=start],[data-do=reset]')].map(button=>({button,disabled:button.disabled}))
 for(let {button} of controls)button.disabled=true
 Promise.allSettled(cardAnimations.map(animation=>animation.finished)).then(()=>{
  if(run!==animationRun)return
  for(let animation of cardAnimations)animation.cancel()
  felt.querySelector('.shuffle-scene')?.remove()
  cardAnimations=[];animating=false;felt.classList.remove('dealing');felt.removeAttribute('aria-busy')
  updateShoeVisual(s.cards.length)
  for(let {button,disabled} of controls)button.disabled=disabled
  resultSound()
 })
}

const total=arr=>(score(arr).soft?'Soft ':'')+score(arr).n
function field(label,key,values,config,format=n=>n){
 return `<label>${label}<select data-field="${key}">${values.map(v=>`<option value="${v}" ${config[key]==v?'selected':''}>${format(v)}</option>`).join('')}</select></label>`
}
const range=(n,a=1)=>Array.from({length:n},(_,i)=>i+a)
function setup(config){
 return '<div class=two>'+field('Decks','decks',range(8),config)+field('Hands per round','seats',range(3),config)+'</div>'
}
function house(config){
 return `<div class=two>${field('Dealer on soft 17','h17',[false,true],config,v=>v?'Hit':'Stand')}${field('Double after split','das',[true,false],config,v=>v?'Allowed':'Off')}${field('Blackjack pays','pay',[1.5,1.2],config,v=>v===1.5?'3 to 2':'6 to 5')}${field('Target penetration','cut',[50,65,75,80,90],config,v=>v+'%')}${field('Cut variation','spread',[0,5],{spread:5,...config},v=>v?'±5 points':'Fixed')}${field('Burn first card','burn',[false,true],{burn:false,...config},v=>v?'Face down':'Off')}</div>`
}
const summary=c=>`${c.decks} deck${c.decks===1?'':'s'} · ${c.h17?'Hits':'Stands'} on soft 17 · ${c.das?'DAS':'No DAS'} · ${c.pay===1.5?'3:2':'6:5'}`
function guideControl(){return `<div class=helper-controls><label class=toggle>Strategy guide<input type=checkbox id=guide ${guide?'checked':''}></label><label class=toggle>Show hand totals<input type=checkbox id=show-totals ${showTotals?'checked':''}></label>
 <label class=toggle>Real speed<input type=checkbox id=real-speed ${realSpeed?'checked':''}></label>
 <div class=coach-settings><label class=toggle>Dealer Coach<input type=checkbox id=coach-enabled ${coachEnabled?'checked':''}></label><div id=coach-options ${coachEnabled?'':'hidden'}><label class=coach-limit>EV loss threshold <span><input id=coach-threshold type=number min=0 max=1000 step=0.1 value=${coachThreshold} aria-label="Dealer Coach EV loss threshold"> %</span></label><small>Lost expected value as a percentage of your original bet.</small></div></div></div>`}
function metric(label,value){return `<div><small>${label}</small><strong>${value}</strong></div>`}
function shoeView(remaining=s?.cards.length??r.decks*52){
 const onTable=g?g.dealer.length+g.hands.reduce((n,h)=>n+h.cards.length,0):0
 const discarded=Math.max(0,r.decks*52-(s?.cards.length??r.decks*52)-onTable)
 let cut=s?.cut??shufflePoint(r),cutDepth=Math.min(remaining,cut),reached=s?.recycled||remaining<=cut
 return `<div class=shoe data-remaining=${remaining} data-discarded=${discarded} data-cut-remaining=${cut} data-cut-reached=${reached} style="--remaining:${remaining};--cut-depth:${cutDepth}" role=img aria-label="${shoeLabel(remaining,cut,reached)}">
 <div class=shoe-pack><div class=shoe-base></div>${Array.from({length:remaining},(_,i)=>`<div class=shoe-leaf data-shoe-card=${i+1} style="--layer:${i+1}" aria-hidden=true><i class=leaf-front></i><i class=leaf-back></i><i class=leaf-left></i><i class=leaf-side></i></div>`).join('')}${remaining?`<div class=shoe-cut-card></div><div class="card shoe-top ${reached?'cut-exposed':'back'}">${reached?'<span>CUT</span>':''}</div>`:''}</div>
 <div class=shoe-caption>${r.decks} DECK SHOE <span>${shoeCount(remaining,reached)}</span></div></div>`
}

const wideTable=globalThis.matchMedia?.('(min-width: 960px)')
let guideExpanded=wideTable?.matches
wideTable?.addEventListener('change',event=>{
 guideExpanded=event.matches
 let panel=$('.strategy')
 if(panel)panel.open=guideExpanded
})
function table(){
 let active=g&&!g.done,cur=active&&g.hands[g.i],a=active&&advice(cur,g.dealer[0],r)
 let net=g?.done&&g.hands.reduce((n,h)=>n+h.net,0)
 return `<div class="layout play-layout"><div class=left><div class="felt ${g?'live':''}">
 <div class=arc></div>
 ${liveTable?'<button class=replay-exit data-do=return-live>Replay · Exit ↗</button>':''}
 <div class=shoe-station style="--shoe-scale:${1.14+r.decks*.205}"><div id=shoe-panel>${countView()}</div>${shoeView()}</div>
 ${!g?`<div class=intro><div class=club-mark>SlopJack<small>Blackjack Club</small></div><div class=fan>${card()}${card(0)}${card()}</div><div class=engrave>♦ &nbsp; BLACKJACK PAYS ${r.pay===1.5?'3 TO 2':'6 TO 5'} &nbsp; ♦</div>
 ${wagerView()}</div>`:
 `<div class=table-scene><div class=dealer style="--draws:${Math.max(1,g.dealer.length-2)}"><div class=cap>Dealer <i class=hand-total ${showTotals?'':'hidden'}>${active?dealerName(val(g.dealer[0])===1?11:val(g.dealer[0])):total(g.dealer)}</i></div>${cards(active?[g.dealer[0],null]:g.dealer,keysFor(g.dealer),'dealer')}</div>
 ${active?`<div class=engrave>BLACKJACK PAYS ${r.pay===1.5?'3 TO 2':'6 TO 5'}</div>`:`<div class=result-slot>${outcomeView(net)}</div>`}
 <div class="seats ${g.hands.length>3?'many':''}">${g.hands.map((h,i)=>`<div class="seat ${cur===h?'current':''} ${g.done?(h.net>0?'hand-win':h.net<0?'hand-loss':'hand-push'):''}">${cards(h.cards,keysFor(h.cards),'player')}<div class=hand-wagers>${active?betChips(h.bet*g.wager*100,h.chipWager):'<div class=settled-wager></div>'}${i===0?wagerView():''}</div><div class=cap>${cur===h?'▸ ':''}${g.hands.length===1?'You':'Hand '+h.seat+(h.split?String.fromCharCode(65+g.hands.filter((x,j)=>j<i&&x.seat===h.seat).length):'')} <i class=hand-total ${showTotals?'':'hidden'}>${total(h.cards)}</i> ${active?dollars(h.bet*g.wager*100):`<b class="${tone(h.net)}">${h.net===0?'Push':(h.net>0?'+':'−')+dollars(Math.round(Math.abs(h.net)*g.wager*100))}</b>`}</div></div>`).join('')}</div>
 </div>`}
 <div class=actions>${active?['Hit','Stand','Double','Split'].map((m,i)=>`<button data-move="${m}" ${a.moves.includes(m)?'':'disabled'} class="${guide&&a.best===m?'gold':''}">${m} <kbd>${'HSDP'[i]}</kbd></button>`).join(''):`<button class=gold data-do=start>${liveTable&&needsShuffle(s,r)?'Replay results':g?'Next round':'Deal first hand'} <kbd>↵</kbd></button>`}</div>
 ${chipRack()}
 </div></div>
 <aside class=port>
 ${g&&last?`<section class=review><h3>Last move</h3><span class=move-detail>${feedback(last)}</span><span class=brief-move>${feedback(last).split(' · ')[0]}</span>${decisionMoves(last)}
 ${g.done?'<button class=link data-do=review><span class=move-detail>Round </span>Review ↗</button>':''}</section>`:''}
 <div class="metrics three">${metric('Hands',stats?.hands||0)}${metric('Book',stats?.n?Math.round(100*stats.right/stats.n)+'%':'—')}${metric('Net',dollars(stats?.cash||0))}</div>
 </aside>
 <aside class=starboard><details class=strategy ${guideExpanded?'open':''}>
 <summary>Strategy guide</summary>
 ${g?`<h3 class=shoe-heading>Exact shoe EV</h3><div id=odds></div><div class=hilo-panel><h3>Hi-Lo EV</h3><div id=hilo-ev></div></div>`:
 `<div class=guide-intro><p>${guide?'Recommendations and odds appear here when you’re dealt in.':'Play unaided. Review the odds after each move.'}</p>
 <h3>Table rules</h3><p>${summary(r)}</p><button class=link data-do=rules>House rules ↗</button></div>`}
 </details></aside></div>`
}
function roundReview(){
 modal('<h2>Round review</h2>'+log.map(d=>'<details><summary>'+short(d.cards)+' vs '+dealerName(d.d)+' · '+feedback(d)+'</summary>'+decisionMoves(d)+analysisTables(d)+'</details>').join(''))
}
function feedback(d){
 let grade=d.grade||gradeMove(d.action,d.book||d.best,d.hiLo),label=grade==='count'?'✦ Hi-Lo correct':grade==='book'?'✓ Book correct':'✕ '+d.action
 return `<b class="${grade==='count'?'count-correct':grade==='book'?'good':'bad'}">${label}</b>${grade==='wrong'?'':' · '+d.action} · ${d.label} vs ${dealerName(d.d)}${d.custom?' · Override '+d.best:''}`
}
function decisionMoves(d){
 if(!d)return ''
 let book=d.book||d.best,count=d.hiLo?.best,grade=d.grade||gradeMove(d.action,book,d.hiLo)
 return `<div class=decision-moves aria-label="Best strategies for the previous decision">${(d.moves||['Hit','Stand','Double','Split']).map(move=>`<span class="decision-move ${move===book?'book-best':''} ${move===count?'count-best':''} ${move===d.action?'chosen chosen-'+grade:''}"><b>${move===d.action?'▸ ':''}${move}</b>${move===book?'<small>Book</small>':''}${move===count?'<small>Hi-Lo</small>':''}${move===d.action&&grade==='count'?'<i aria-hidden=true>✦</i>':''}</span>`).join('')}</div>`
}
function moveTable(rows,stake,best,counted=false){
 let highlight=counted?'count-ev-best':'ev-best',marker=counted?'✦':'★'
 return `<div class=move-scroll><table class=move-table aria-label="${counted?'Hi-Lo':'Exact shoe'} estimates">
 <thead><tr><th>Move</th><th>Win</th><th>Push</th><th>Loss</th><th title="Expected profit per unit wagered">EV</th><th title="Expected profit on ${dollars(stake*100)}">Bet Value</th></tr></thead>
 <tbody>${rows.map(({move,win,loss,ev})=>{
  let value=Math.round(ev*stake*100)
  return `<tr class="${move===best?highlight:''}"><td>${move}${move===best?' '+marker:''}</td><td>${pct(win)}</td><td>${pct(Math.max(0,1-win-loss))}</td><td>${pct(loss)}</td><td class="${tone(ev)}">${signed(ev,3)}</td><td class="${tone(value)}">${signedDollars(value||0)}</td></tr>`
 }).join('')}</tbody></table></div>`
}
function oddsTable(data,stake=g?.wager||wager){
 if(!Array.isArray(data))return analysisTables({odds:data?.rows||[],hiLo:data?.hiLo,stake})
 if(!data.length)return '<p>Estimate unavailable for this move.</p>'
 let best=data.reduce((a,b)=>b.ev>a.ev?b:a)
 return moveTable(data,stake,best.move)+`<button class=link data-do=math>About EV · ${dollars(stake*100)} bet ⓘ</button>`
}
function hiLoTable(data,stake=g?.wager||wager){
 if(!data?.available)return '<p>'+(data?.reason||'Hi-Lo estimate unavailable for this decision.')+'</p>'
 return `<div class="hilo-tip count-correct"><b>${data.best}</b> · Hi-Lo best${showCount?' · TC '+signed(data.trueCount,1):''}</div>
 ${moveTable(data.rows,stake,data.best,true)}
 <small>${data.trials.toLocaleString()} trials · Count-based estimate${data.close?' · Near tie; book favored':''}</small><p class=hilo-note>Uses the running count, unseen card count and visible cards. Future moves follow basic strategy; hidden shoe composition is excluded.</p>`
}
function analysisTables(d){return oddsTable(d.odds||[],d.stake)+(d.hiLo?'<h3 class=analysis-heading>Hi-Lo EV</h3>'+hiLoTable(d.hiLo,d.stake):'')}
function refreshOdds(){
 if(!$('#odds'))return
 if(g.done||!guide){
  $('#odds').innerHTML=last?'<p>Last decision · '+last.label+' vs '+dealerName(last.d)+'</p>'+oddsTable(last.odds,last.stake):'<p>'+(g.done?'No decisions this round.':'Recommendations hidden until after your move.')+'</p>'
  if($('#hilo-ev'))$('#hilo-ev').innerHTML=last?'<p>Last decision · '+last.label+' vs '+dealerName(last.d)+'</p>'+hiLoTable(last.hiLo,last.stake||g.wager):'<p>'+(g.done?'No decisions this round.':'Shown after your move.')+'</p>'
  return
 }
 let a=advice(g.hands[g.i],g.dealer[0],r)
 $('#odds').innerHTML=`<div class=tip><b>${a.best}</b> · ${a.label} vs ${dealerName(a.d)}${a.custom?' (custom)':''}</div>`+(oddsData?oddsTable(oddsData):'<p>Calculating…</p>')
 if($('#hilo-ev'))$('#hilo-ev').innerHTML=hiLoData?hiLoTable(hiLoData,g.wager):'<p>Calculating count-based EV…</p>'
}

function overrides(c){
 let opts=[...range(17,4).map(n=>'Hard '+n),...range(8,13).map(n=>'Soft '+n),...['A',...range(9,2)].map(n=>'Pair '+n)]
 return `<h3>Strategy overrides</h3><p>Pair rules take priority while splitting is legal. Unavailable moves fall back to the book.</p>
 <div class=override><select id=key>${opts.map(o=>`<option ${o==='Hard 16'?'selected':''}>${o}</option>`).join('')}</select><span>vs</span><select id=up>${range(10,2).map(d=>`<option value=${d} ${d===10?'selected':''}>${dealerName(d)}</option>`).join('')}</select><select id=move><option>Stand</option><option>Hit</option><option>Double</option><option>Split</option></select><button type=button data-do=add>Add</button></div>
 ${c.overrides.map((o,i)=>`<div class=line>${o.key} vs ${dealerName(o.d)} → ${o.move}<button type=button data-remove="${i}">×</button></div>`).join('')}`
}
function modal(html){$('#modal').innerHTML=html;dialog.showModal()}
let draft,draftMin,draftMax
function edit(){
 if(liveTable)return modal('<h2>Replay rules</h2><p>'+summary(r)+'</p><p>Exit replay to change rules.</p>')
 draft=structuredClone(r);draftMin=minBet;draftMax=maxBet
 if(g&&!g.done)return modal('<h2>Active rules</h2><p>'+summary(r)+'</p><p>Finish the round to change table rules. You can experiment freely in Simulator.</p>'+bookInfo)
 showDraft()
}
const bookInfo='<p>Multi-deck basic strategy for every shoe size, adjusted for soft 17 and doubling after splits. Dealer peeks. Split up to three times per original hand (four hands maximum), equal values only. Split aces get one card. No surrender or insurance. Each shoe gets its own cut. The minimum reserve is 8 cards plus 4 per seat. Finish the round at the cut, then reshuffle. A face-down burn stays unseen and uncounted.</p>'
function showDraft(){
 modal('<h2>Table rules</h2><form id=rules-form><h3>Bet limits</h3><div class=two><label>Minimum bet ($)<input id=min-bet type=number required min=1 max=1000000 step=1 value='+draftMin+'></label><label>Maximum bet ($)<input id=max-bet type=number required min=1 max=1000000 step=1 value='+draftMax+'></label></div>'+house(draft)+overrides(draft)+bookInfo+'<button class="gold wide" type=submit>Save rules'+(g?' & reset session':'')+'</button></form>')
}
function chart(x){
 let lo=Math.min(...x.curve),hi=Math.max(...x.curve),y=v=>155-145*(v-lo)/(hi-lo||1)
 return `<svg viewBox="0 0 600 165" aria-label="Cumulative net units"><path stroke="#707e83" stroke-dasharray="4 5" d="M0 ${y(0)}H600"/><polyline fill="none" stroke="#e7bd72" stroke-width="2" points="${x.curve.map((v,i)=>600*i/(x.curve.length-1)+','+y(v)).join(' ')}"/></svg><div class=line><small>Low ${money(lo)}</small><small>High ${money(hi)}</small></div>`
}
function labView(){
 let x=sim?.results
 return `<div class=heading><h1>Simulator</h1><span>Flat stakes · 1 unit per starting hand</span></div><div class="layout lab">
 <section><h3>Simulation rules</h3><fieldset ${busy?'disabled':''}>
 ${setup(lab)}${house(lab)}<label>Starting hands<input id=N type=number required min=1 max=1000000 value=${N}></label>
 ${overrides(lab)}<button data-do=run class="gold wide">${busy?'Simulating…':'Run simulation'}</button><button data-do=copy class=wide>Load table rules</button></fieldset></section>
 <div><section><h3>${x?'Last simulation':'Results'}</h3>${x?`<p>${summary(sim.r)} · ${x.N.toLocaleString()} hands · ${x.rounds.toLocaleString()} rounds · ${x.custom} overrides played</p>
 <div class="metrics three">${metric('Win',pct(x.win/x.N))}${metric('Push',pct(x.push/x.N))}${metric('Loss',pct(x.loss/x.N))}</div>
 ${chart(x)}<div class=metrics>${metric('Net units',money(x.net))}${metric('EV / hand',signed(x.net/x.N,4))}</div>`:'<p>Run a shoe simulation to see win, loss and push rates, cumulative returns and average profit per hand.</p>'}
 <p>Split results are combined per starting hand. Each run uses fresh random shoes. Small differences can be sampling noise.</p></section>
 <section><h3>Recent runs</h3>${(historyData?.sims||[]).map((row,i)=>{let x=JSON.parse(row.results);return `<button class="wide line" data-sim="${i}">${JSON.parse(row.rules).decks}D · ${x.N.toLocaleString()} hands · ${x.custom} custom plays <span class="${tone(x.net)}">${signed(x.net/x.N,4)} EV ↗</span></button>`}).join('')||'<p>No saved simulations yet.</p>'}</section></div></div>`
}
function historyDecisionLabel(d){
 let saved=JSON.parse(d.odds)
 return saved?.grade==='count'?'✦ Hi-Lo correct':d.action===d.book?'✓ Book correct':'Book '+d.book
}
function historyAnalysis(d,round){
 let saved=JSON.parse(d.odds),packed=Array.isArray(saved)?{rows:saved}:saved
 let decision={action:d.action,book:d.book,best:d.target,label:d.situation,d:d.up,moves:packed.moves,grade:packed.grade,hiLo:packed.hiLo,odds:packed.rows,stake:JSON.parse(round.rules).wager||1}
 return decisionMoves(decision)+analysisTables(decision)
}
function historyView(){
 if(!historyData)return '<p>Loading…</p>'
 let {summary:x,accuracy,mistakes,rounds,hands,decisions}=historyData
 return `<div class=heading><h1>History</h1><button data-do=shoes>Shoe history</button><span>${offline?'Stored in this browser':'Local SQLite database'}</span>${offline?'':'<a href="/practice.sqlite" download>Download SQLite ↓</a>'}</div>
 <div class=layout><div><section><div class="metrics three">${metric('Settled hands',x.hands)}${metric('Win rate',x.hands?pct(x.wins/x.hands):'—')}${metric('Net units',money(x.net||0))}${metric('Casino net',dollars(x.cash_net||0))}</div></section>
 <section><h3>Recent rounds</h3>${rounds.map(row=>{
 let hs=hands.filter(h=>h.round_id===row.id),ds=decisions.filter(d=>d.round_id===row.id),net=hs.reduce((n,h)=>n+h.net,0),stake=JSON.parse(row.rules).wager
 let result=n=>stake?(n>0?'+':'')+dollars(Math.round(n*stake*100)):money(n)
 return `<details><summary><b class="${tone(net)}">${result(net)}</b> &nbsp; ${row.created.slice(0,16)} UTC · Dealer ${short(JSON.parse(row.dealer))}</summary>
 <p>${summary(JSON.parse(row.rules))}${showCount?' · Final count '+signed(row.running):''}</p>
 ${hs.map(h=>'<p>Hand '+h.seat+' · '+short(JSON.parse(h.cards))+' · '+result(h.net)+'</p>').join('')}
 ${ds.map(d=>`<details><summary>${short(JSON.parse(d.cards))} → ${d.action} · ${historyDecisionLabel(d)}${showCount?' · Count '+signed(d.running):''}</summary><p>${d.guided?'Guided':'Unaided'} · Book ${d.book}${showCount?' · True count '+signed(d.true_count,1):''}</p>${historyAnalysis(d,row)}</details>`).join('')}</details>`
 }).join('')||'<p>Finish a round to see the cards, decisions and outcomes here.</p>'}</section></div>
 <aside><section><h3>Decision accuracy</h3>${accuracy.map(a=>`<p>${a.guided?'Guided':'Unaided'} · ${a.n} moves</p><div class=metrics>${metric('Active rules',pct(a.correct/a.n))}${metric('Book',pct(a.standard/a.n))}</div>`).join('')||'<p>No graded decisions yet.</p>'}</section>
 <section><h3>Book deviations</h3>${mistakes.map(d=>`<p>${d.situation} vs ${dealerName(d.up)} · ${d.n}×<br>${d.action} → ${d.target}</p>`).join('')||'<p>No book deviations recorded.</p>'}</section></aside></div>`
}
const signedDollars=n=>(n>0?'+':'')+dollars(n)
const adherenceLabel={book:'Book followed',count:'Hi-Lo-approved deviation',wrong:'Strategy mistake',none:'No decision needed'}
function performanceDescription(record,index){
 let plays=record.decisions,book=plays.filter(d=>d.book).length,count=plays.filter(d=>d.count!=null),correct=count.filter(d=>d.count).length
 return `Hand ${index+1} · ${record.net==null?'Dollar wager unavailable ('+money(record.units)+')':signedDollars(record.net)} · ${adherenceLabel[record.kind]}${plays.length?' · Book '+book+'/'+plays.length+' · Hi-Lo '+(count.length?correct+'/'+count.length:'unavailable'):''}${record.shared&&plays.length?' · Earlier decisions grouped by starting seat':''}`
}
function performanceView(){
 let plot=performancePlot(performance)
 return `<section id=performance class=performance aria-label="Last 200 hands performance">
 <svg class=performance-chart viewBox="0 0 ${plot.width} ${plot.height}" preserveAspectRatio=none role=group aria-label="Last 200 hands. Gains above zero; losses below. Click a hand for cards and actions.">
 <line class=performance-zero x1=0 x2=${plot.width} y1=${plot.baseline} y2=${plot.baseline}></line>
 ${plot.bars.map(({record,index,x,width,height,y})=>`<g data-performance-id=${index} tabindex=${index===performance.length-1?0:-1} role=button aria-haspopup=dialog aria-label="${performanceDescription(record,index)}" class="performance-bar ${record.net==null?'unknown':record.net>0?'profit':record.net<0?'loss':'push'}">
 <rect class=performance-hit x=${x-1} y=0 width=${width+2} height=${plot.height}></rect>
 <rect class=performance-value x=${x} y=${height?y:plot.baseline-1} width=${width} height=${height||2} rx=${Math.min(1.5,width/3)}></rect>
 <circle class="strategy-dot ${record.kind}" cx=${x+width/2} cy=${plot.height-4} r=${Math.min(2,width/2)}></circle></g>`).join('')}</svg>
 <div class=performance-footer><span id=performance-detail>${performance.length?performance.length+(performance.length===1?' hand':' hands')+' · Click to inspect':'Your last 200 hands appear here'}</span><div class=performance-legend><span><i class="strategy-dot book"></i>Book</span><span><i class="strategy-dot count"></i>Hi-Lo</span><span><i class="strategy-dot wrong"></i>Mistake</span><span><i class="strategy-dot none"></i>No move</span></div></div>
 <div id=hand-tooltip class=hand-tooltip popover=auto role=dialog aria-label="Hand details"></div></section>`
}
function refreshPerformance(){let panel=$('#performance');if(panel)panel.outerHTML=performanceView()}
function peekCards(hand){return `<div class=peek-cards aria-label="${short(hand)}">${hand.map(c=>card(c)).join('')}</div>`}
function openPerformance(index){
 let record=performance[index],tip=$('#hand-tooltip'),bar=$(`[data-performance-id="${index}"]`)
 if(!record||!tip||!bar)return
 tip.innerHTML=`<div class=peek-heading><b>Hand ${index+1}</b><b class="${tone(record.net)}">${record.net==null?money(record.units):signedDollars(record.net)}</b><button data-do=close-peek aria-label="Close hand details">×</button></div>
 <div class=peek-hands><div><small>You</small>${peekCards(record.cards||[])}</div><div><small>Dealer</small>${peekCards(record.dealer||[])}</div></div>
 <div class=peek-actions>${record.decisions.map(d=>`<div><i class="strategy-dot ${d.book?'book':d.count?'count':'wrong'}"></i><span>${(d.cards||[]).length?short(d.cards)+' → ':''}<b>${d.action||'Earlier action'}</b></span><small>${d.book?'Book':d.count?'Hi-Lo':d.countMove||d.bookMove?'Best: '+(d.countMove||d.bookMove):''}</small></div>`).join('')||'<small>No decision needed</small>'}</div>${record.shared&&record.decisions.length?'<small>Earlier history · decisions grouped by seat</small>':''}`
 tip.showPopover()
 let rect=bar.getBoundingClientRect()
 tip.style.left=Math.max(12,Math.min(window.innerWidth-tip.offsetWidth-12,rect.left+rect.width/2-tip.offsetWidth/2))+'px'
 tip.style.top=Math.max(12,Math.min(window.innerHeight-tip.offsetHeight-12,rect.bottom+6))+'px'
}
async function loadPerformance(){
 let initial=new Set(performance.map(record=>record.id))
 try{
  await saves.catch(()=>{})
  let data=await api('recent')
  if(liveTable)return
  let newHands=performance.filter(record=>!initial.has(record.id))
  performance=appendPerformance(performanceRecords(data),pendingRounds.flatMap(performanceRound))
  performance=appendPerformance(performance,newHands)
  persist();refreshPerformance()
 }catch{} // The recovery copy remains usable while storage is unavailable.
}
function inspectPerformance(event){
 let bar=event.target.closest?.('[data-performance-id]'),detail=$('#performance-detail')
 if(!bar||!detail)return
 let index=Number(bar.dataset.performanceId),record=performance[index]
 if(record)detail.textContent='#'+(index+1)+' · '+adherenceLabel[record.kind]
 if(event.type==='focusin')document.querySelectorAll('[data-performance-id]').forEach(item=>item.setAttribute('tabindex',item===bar?'0':'-1'))
}
document.addEventListener('pointerover',inspectPerformance)
document.addEventListener('focusin',inspectPerformance)
function render(){
 endChipPointer(true)
 let previous=cardPositions()
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('selected',b.dataset.tab===tab))
 let settings=$('#preferences')
 if(settings)settings.innerHTML=tab==='play'?preferences():''
 main.className=tab
 main.innerHTML=performanceView()+(tab==='play'?table():tab==='lab'?labView():historyView())
 if(tab==='play'){
  refreshOdds();updateChipSelection()
  let panel=$('.strategy')
  if(panel)panel.ontoggle=()=>{if(panel.isConnected)guideExpanded=panel.open}
  let current=$('.seat.current'),seats=$('.seats')
  if(current&&seats.scrollWidth>seats.clientWidth)seats.scrollLeft=current.offsetLeft-seats.offsetLeft-(seats.clientWidth-current.offsetWidth)/2
 }
 if(tab==='play')globalThis.SlopJackScene?.mount($('.felt'),cameraView,r)
 animateTable(previous)
}
async function reload(){await saves.catch(()=>{});historyData=await api('history');if(tab!=='play')render()}
function reset(){if(liveTable)return returnLive();archiveShoe();worker?.terminate();clearStaged(bank);chipSelection=null;s=g=stats=last=null;session=null;log=[];seen=guide;persist();render()}
document.onchange=e=>{
 let t=e.target,k=t.dataset.field
 if(t.id==='camera-view'){cameraView=t.value;persist();render();return}
 if(t.id==='real-speed'){realSpeed=t.checked;persist();return}
 if(t.id==='coach-enabled'){coachEnabled=t.checked;persist();$('#coach-options').hidden=!coachEnabled;return}
 if(t.id==='coach-threshold'){if(!t.reportValidity())return;coachThreshold=coachLimit(t.value);persist();return}
 if(t.id==='show-totals'){showTotals=t.checked;persist();document.querySelectorAll('.hand-total').forEach(total=>total.hidden=!showTotals);return}
 if(t.id==='show-count'){showCount=t.checked;persist();$('#shoe-panel').innerHTML=countView();refreshOdds();return}
 if(t.id==='guide'){guide=t.checked;seen||=guide;persist();render()}
 if(t.id==='N')N=+t.value
 if(t.id==='min-bet')draftMin=+t.value
 if(t.id==='max-bet')draftMax=+t.value
 if(k){
  let o=dialog.open?draft:tab==='lab'?lab:r
  o[k]=JSON.parse(t.value)
  if(o===r){persist();render()}
 }
}
document.onsubmit=e=>{
 if(!['rules-form','buy-form','cash-form'].includes(e.target.id))return
 e.preventDefault()
 unlockSound()
 try{
  if(e.target.id==='rules-form'){
   draftMin=+$('#min-bet').value;draftMax=+$('#max-bet').value
   if(draftMin>draftMax){$('#max-bet').setCustomValidity('Maximum must be at least the minimum.');$('#max-bet').reportValidity();$('#max-bet').oninput=()=>$('#max-bet').setCustomValidity('');return}
   minBet=draftMin;maxBet=draftMax;wager=Math.max(minBet,Math.min(maxBet,wager));r=draft;dialog.close();reset();return
  }
  if(e.target.id==='buy-form'){
   buyChips(bank,Math.round(Number($('#buy-amount').value)*100),Number($('#buy-denomination').value));playSound('chips');persist();dialog.close();render()
   let purchase=pendingPurchase;pendingPurchase=null
   if(purchase){if(purchase.action==='start')start();else choose(purchase.action)}
  }else{cashOut(bank,Math.round(Number($('#cash-amount').value)*100));playSound('chips');persist();render();openBank()}
  $('#alert').textContent=''
 }catch(error){chipMessage(error.message)}
}
document.onclick=e=>{
 let bar=e.target.closest('[data-performance-id]')
 if(bar)return openPerformance(Number(bar.dataset.performanceId))
 let t=e.target.closest('button');if(!t||t.disabled)return
 if(t.dataset.coachMove)return resolveCoach(t.dataset.coachMove)
 if(t.dataset.do==='coach-cancel')return resolveCoach()
 if(t.dataset.do==='close-peek')return $('#hand-tooltip').hidePopover()
 let {tab:page,move,do:op,remove,sim:index}=t.dataset
 if(t.dataset.chipZone){
  if(e.detail===0&&selectChip(t))applyChipSelection()
  return
 }
 if(op==='small-change'){showSmallChange=!showSmallChange;persist();$('.chip-tray').outerHTML=chipRack();updateChipSelection();return}
 if(op==='clear-bet'){clearStaged(bank);chipSelection=null;persist();refreshChips(false);playSound('chips');return}
 if(op==='repeat-bet'){
  try{
   if(!stageExact(bank,Math.round(wager*100))){openBank();return}
   persist();refreshChips(false);playSound('chips')
  }catch(error){chipMessage(error.message)}
  return
 }
 if(t.id==='sound'){soundEnabled=!soundEnabled;if(soundEnabled){unlockSound();playSound('chips')}else stopSounds();updateSoundButton();persist();return}
 if(page||['reset','shoes','return-live'].includes(op)||t.id==='rules')$('#menu')?.hidePopover()
 if(op==='shoes')return shoeLibrary()
 if(t.dataset.replay!=null)return replayShoe(+t.dataset.replay)
 if(op==='return-live')return returnLive()
 if(op==='review')return roundReview()
 if(t.id==='rules'||op==='rules')return edit()
 if(page&&liveTable&&page!=='play')return shoeLibrary()
 if(page){endChipPointer(true);chipSelection=null;tab=page;render();if(tab!=='play')reload();return}
 if(t.dataset.buy){$('#buy-amount').value=t.dataset.buy;return}
 if(op==='bank')return openBank()
 if(op==='repay'){repayCredit(bank);playSound('chips');persist();render();return openBank()}
 if(move)return choose(move)
 if(op==='start')return start()
 if(op==='reset')return reset()
 if(op==='count')return modal('<h2>Hi-Lo count</h2><p>2–6 add 1. 7–9 add nothing. Tens, face cards and aces subtract 1. The hidden card only counts at reveal.</p><p>True count divides the running count by unseen decks, with a quarter-deck minimum. A face-down burn stays in the unseen total. Both counts reset at shuffle.</p>')
 if(op==='math')return modal('<h2>Comparing moves</h2><p>Hi-Lo EV conditions unseen high, neutral and low cards on the running count, cards remaining and visible cards. It does not inspect the dealer hole card or actual remaining ranks. Near ties favor the book; purple rewards a statistically clear count-based improvement. <a href="https://wizardofodds.com/games/blackjack/card-counting/high-low/" target=_blank rel=noopener>About Hi-Lo</a></p><p>Each estimate samples the unseen cards without replacement, excluding dealer blackjack after the peek. Future moves follow your active strategy. Other hands are excluded from the rollout.</p><p>EV is average net profit in units per original stake. Bet Value is EV multiplied by the hand’s original wager, shown in dollars. Doubling can win or lose two units. Split outcomes are combined, so one win and one loss can count as a push. Estimates fluctuate and can differ from the fixed strategy chart.</p>'+bookInfo)
 if(op==='copy'){lab=structuredClone(r);render();return}
 if(op==='add'||remove!=null){
  let o=dialog.open?draft:lab
  if(op==='add'){
   let key=$('#key').value,d=+$('#up').value,move=$('#move').value
   if(move==='Split'&&!key.startsWith('Pair'))return alert('Choose a pair to split.')
   o.overrides=o.overrides.filter(v=>v.key!==key||v.d!==d);o.overrides.push({key,d,move})
  }else o.overrides.splice(+remove,1)
  if(dialog.open)showDraft();else render()
 }
 if(index!=null&&!busy){
  let row=historyData.sims[index];lab=JSON.parse(row.rules);sim={r:structuredClone(lab),results:JSON.parse(row.results)};N=sim.results.N;render()
 }
 if(op==='run'&&!busy){
  N=+$('#N').value;if(!$('#N').reportValidity()||N<1)return
  busy=true;render();let config=structuredClone(lab)
  labWorker=workerFor()
  labWorker.onmessage=async e=>{
   sim={id:uid(),r:config,results:e.data};busy=false;labWorker.terminate()
   if(tab==='lab')render()
   try{await api('simulation',sim);reload()}catch{$('#alert').textContent='Simulation completed. Storage unavailable.'}
  }
  labWorker.onerror=()=>{busy=false;$('#alert').textContent='Simulation worker unavailable. Open the downloaded game in Chrome.';render()}
  labWorker.postMessage({r:config,N})
 }
}
document.onkeydown=e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(coachPending&&coachDialog.open){
  if(e.repeat){e.preventDefault();return}
  let move=({h:'Hit',s:'Stand',d:'Double',p:'Split'})[e.key.toLowerCase()]
  if(['Escape','Enter',' '].includes(e.key)||move){
   e.preventDefault()
   if(e.key==='Escape')return resolveCoach()
   else if(move){if(advice(coachPending.hand,g.dealer[0],r).moves.includes(move))return resolveCoach(move)}
   else return resolveCoach(coachPending.action)
  }
  return
 }
 if($('#menu')?.matches(':popover-open')||e.target.tagName==='SUMMARY')return
 if($('#hand-tooltip')?.matches(':popover-open')){
  if(e.key==='Escape'){e.preventDefault();$('#hand-tooltip').hidePopover();return}
  if(!e.target.closest?.('[data-performance-id]'))return
 }
 if(e.target.closest?.('[data-performance-id]')){
  if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat)openPerformance(Number(e.target.closest('[data-performance-id]').dataset.performanceId));return}
  if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
   e.preventDefault();let items=[...document.querySelectorAll('[data-performance-id]')],i=items.indexOf(e.target.closest('[data-performance-id]'))
   items[e.key==='Home'?0:e.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowLeft'?-1:1)))]?.focus()
  }
  return
 }
 if(!dialog.open&&tab==='play'&&chipSelection&&(chipPointer||document.activeElement?.closest('[data-chip-zone]'))){
  if(e.key==='Tab'){
   e.preventDefault();let max=chipAvailable(chipSelection.zone,chipSelection.value)
   chipSelection.count=Math.max(1,Math.min(max,chipSelection.count+(e.shiftKey?-1:1)));updateChipSelection();return
  }
  if(e.key==='Escape'){e.preventDefault();endChipPointer(true);chipSelection=null;updateChipSelection();return}
  if(['Enter',' '].includes(e.key)){e.preventDefault();if(!e.repeat&&!chipPointer)applyChipSelection();return}
 }
 if(e.repeat||e.metaKey||e.ctrlKey||dialog.open||tab!=='play'||['INPUT','SELECT'].includes(e.target.tagName))return
 if(['Enter',' '].includes(e.key)&&(!g||g.done)&&e.target.tagName!=='BUTTON'){e.preventDefault();start()}
 else if(g&&!g.done){let move=({h:'Hit',s:'Stand',d:'Double',p:'Split'})[e.key.toLowerCase()];if(move)choose(move)}
}
if(g){
 if(!g.decisionScope){g.decisionScope='seat';for(let h of g.hands)h.decisionSteps=log.flatMap((d,i)=>d.seat===h.seat?[i]:[])}
 for(let h of g.hands)h.chipWager??=Object.fromEntries(chipBreakdown(Math.round(h.bet*g.wager*100),10000).filter(chip=>chip.count).map(chip=>[chip.value,chip.count]))
 markShown()
 if(g.done)celebratedRounds.add(g)
 else compute(true)
}
function markShown(){
 g.dealer.forEach((card,i)=>shownCards.set(keysFor(g.dealer)[i],!g.done&&i===1))
 for(let hand of g.hands)for(let key of keysFor(hand.cards))shownCards.set(key,false)
}
persist()

render()
loadPerformance()
