export const defaults={decks:6,seats:1,cut:75,spread:5,burn:false,h17:false,das:true,pay:1.5,overrides:[]}
export const rank=c=>c%13+1, val=c=>Math.min(rank(c),10)
export const tag=c=>val(c)===1||val(c)===10?-1:val(c)<=6?1:0
export function score(cards){
 let n=0,a=false
 for(let c of cards){n+=val(c);if(val(c)===1)a=true}
 let soft=a&&n<=11
 return {n:n+(soft?10:0),soft}
}
// Reject the incomplete final interval so each valid index has equal weight.
function randomIndex(limit){
 const ceiling=4294967296-4294967296%limit
 let value
 do{
  if(!entropyLeft){crypto.getRandomValues(entropy);entropyLeft=entropy.length}
  value=entropy[--entropyLeft]
 }while(value>=ceiling)
 return value%limit
}
const entropy=new Uint32Array(512)
let entropyLeft=0
function shuffled(cards){
 for(let i=cards.length-1;i;i--){
  let j=randomIndex(i+1)
  ;[cards[i],cards[j]]=[cards[j],cards[i]]
 }
 return cards
}
export const shufflePoint=(r,percent=r.cut)=>Math.max(8+4*r.seats,Math.round(52*r.decks*(100-percent)/100))
export function shoe(r){
 const cards=shuffled(Array.from({length:r.decks*52},(_,i)=>i%52))
 const spread=r.spread??5,percent=r.cut+(spread?randomIndex(2*spread+1)-spread:0)
 const burned=r.burn?[cards.pop()]:[]
 // A second independent order makes even an emergency discard shuffle replayable.
 return {cards,count:0,burned,cut:shufflePoint(r,percent),initial:[...cards],
  priority:shuffled(cards.map((_,i)=>i)),peak:0,rounds:0,cash:0}
}
export function needsShuffle(s,r){
 return s.recycled||s.cards.length<=(s.cut??shufflePoint(r))
}
function expose(s,c,holeHidden){
 s.count+=tag(c)
 if(s.peak!=null)s.peak=Math.max(s.peak,s.count/Math.max(.25,(s.cards.length+s.burned.length+Number(holeHidden))/52))
}
function draw(s,hidden=false){
 if(!s.cards.length){
  // Only earlier rounds can be recycled. Never return a live hand or the burn.
  if(!s.initial||s.recycled)throw Error('Shoe exhausted')
  s.cards=s.priority.filter(i=>i>=s.roundStart).map(i=>s.initial[i])
  if(!s.cards.length)throw Error('No discarded cards available')
  for(let card of s.cards)s.count-=tag(card)
  s.recycled=true
 }
 let c=s.cards.pop()
 if(hidden)s.holeHidden=true
 else expose(s,c,s.holeHidden??false)
 return c
}
const hand=(cards,seat,split=false,splits=0)=>({cards,seat,split,splits,bet:1})
export function deal(s,r){
 if(needsShuffle(s,r)){
  Object.assign(s,shoe(r))
  s.recycled=false
 }
 s.roundStart=s.cards.length
 let hands=Array.from({length:r.seats},(_,i)=>hand([draw(s)],i+1))
 let dealer=[draw(s)]
 for(let h of hands)h.cards.push(draw(s))
 dealer.push(draw(s,true))
 let g={s,r,hands,dealer,i:0}
 if(score(dealer).n===21)g.i=hands.length
 advance(g)
 return g
}
function advance(g){
 while(g.i<g.hands.length){
  let h=g.hands[g.i]
  if(h.cards.length===1)h.cards.push(draw(g.s))
  if(score(h.cards).n<21&&!(h.split&&val(h.cards[0])===1))return
  g.i++
 }
 g.abandoned=g.hands.every(h=>score(h.cards).n>21)
 g.s.holeHidden=false;expose(g.s,g.dealer[1],false)
 if(!g.abandoned&&g.hands.some(h=>score(h.cards).n<=21&&!natural(h)))dealerPlay(g.dealer,g.r,()=>draw(g.s))
 for(let h of g.hands)h.net=result(h,g.dealer,g.r)
 g.done=true
}
function dealerPlay(d,r,pick){
 while(true){let {n,soft}=score(d);if(n>17||n===17&&(!soft||!r.h17))return;d.push(pick())}
}
const natural=h=>!h.split&&h.cards.length===2&&score(h.cards).n===21
function result(h,d,r){
 let a=score(h.cards).n,b=score(d).n
 if(b===21&&d.length===2)return natural(h)?0:-h.bet
 if(natural(h))return r.pay
 return h.bet*(a>21?-1:b>21?1:Math.sign(a-b))
}
export function legal(h,r){
 let list=['Hit','Stand']
 if(h.cards.length===2){
  if(!h.split||r.das)list.push('Double')
  if((h.splits??0)<3&&!(h.split&&val(h.cards[0])===1)&&val(h.cards[0])===val(h.cards[1]))list.push('Split')
 }
 return list
}
export function advice(h,up,r){
 let {n,soft}=score(h.cards),d=val(up)===1?11:val(up),p=val(h.cards[0]),moves=legal(h,r)
 let pair=moves.includes('Split'),key=(soft?'Soft ':'Hard ')+n
 let book='Hit'
 if(pair&&(p===1||p===8||p===9&&d<=9&&d!==7||p===7&&d<=7||p===6&&d<=6&&(r.das||d>=3)||p===4&&r.das&&[5,6].includes(d)||p<=3&&d<=7&&(r.das||d>=4)))book='Split'
 else if(soft){
  if(n>=19||n===18&&d<=8)book='Stand'
  if(moves.includes('Double')&&(n===19&&r.h17&&d===6||n===18&&d<=6&&(d>=3||r.h17)||n===17&&d>=3&&d<=6||n>=15&&n<=16&&d>=4&&d<=6||n<=14&&[5,6].includes(d)))book='Double'
 }else if(n>=17||n>=13&&d<=6||n===12&&d>=4&&d<=6)book='Stand'
 else if(moves.includes('Double')&&(n===11&&(d<=10||r.h17)||n===10&&d<=9||n===9&&d>=3&&d<=6))book='Double'
 let label=pair?'Pair '+(p===1?'A':p):key
 let rule=r.overrides.find(o=>o.key===label&&o.d===d&&moves.includes(o.move))
 return {label,d,book,best:rule?.move||book,custom:!!rule,moves}
}
export function act(g,move){
 let h=g.hands[g.i]
 if(!legal(h,g.r).includes(move))throw Error('Illegal play')
 if(move==='Split'){
  let splits=(h.splits??0)+1
  g.hands.splice(g.i,1,...h.cards.map(c=>hand([c],h.seat,true,splits)))
  for(let x of g.hands)if(x.seat===h.seat)x.splits=splits
 }else{
  if(move!=='Stand')h.cards.push(draw(g.s))
  if(move==='Double')h.bet=2
  if(move!=='Hit')g.i++
 }
 advance(g)
}
// Condition the unknown hole card on the dealer's completed blackjack check.
// Randomly sample without replacement, restoring the pool after each trial.
export function odds(g,trials=15000){
 let pool=[...g.s.cards,...(g.s.burned||[]),g.dealer[1]],up=g.dealer[0],h=g.hands[g.i],r=g.r
 let swaps=[],end
 function pick(){
  if(end<=(g.s.burned?.length||0))throw exhausted
  let j=Math.floor(Math.random()*end),c=pool[j]
  swaps.push(j);pool[j]=pool[--end];pool[end]=c;return c
 }
 function rollout(move){
  let splits=h.splits??0,xs=[hand([...h.cards],1,h.split,splits)]
  for(let i=0;i<xs.length;i++){
   let x=xs[i]
   if(x.cards.length===1)x.cards.push(pick())
   let m=i===0?move:advice(x,up,r).best
   while(score(x.cards).n<21&&!(x.split&&val(x.cards[0])===1)){
    if(m==='Stand')break
    if(m==='Split'){
     splits++
     xs.splice(i,1,...x.cards.map(c=>hand([c],1,true,splits)))
     for(let sibling of xs)sibling.splits=splits
     x=xs[i];x.cards.push(pick())
    }else{
     x.cards.push(pick())
     if(m==='Double'){x.bet=2;break}
    }
    m=advice(x,up,r).best
   }
  }
  return xs
 }
 const exhausted=new Error('Insufficient cards for estimate')
 try{return legal(h,r).map(move=>{
  let win=0,loss=0,sum=0
  for(let i=0;i<trials;i++){
   end=pool.length
   let j
   do{j=Math.floor(Math.random()*end)}while(val(pool[j])+val(up)===11&&(val(up)===10||val(up)===1))
   let d=[up,pool[j]]
   swaps.push(j);pool[j]=pool[--end];pool[end]=d[1]
   let xs=rollout(move)
   dealerPlay(d,r,pick)
   let net=0
   for(let x of xs)net+=result(x,d,r)
   sum+=net;if(net>0)win++;if(net<0)loss++
   while(swaps.length){let k=swaps.pop(),c=pool[k];pool[k]=pool[end];pool[end++]=c}
  }
  return {move,win:win/trials,loss:loss/trials,ev:sum/trials}
 })}catch(error){if(error===exhausted)return [];throw error}
}
export function simulate(r,N){
 let s=shoe(r),win=0,loss=0,push=0,net=0,played=0,rounds=0,curve=[0],custom=0
 while(played<N){
  let config=N-played<r.seats?{...r,seats:N-played}:r
  let g=deal(s,config)
  while(!g.done){let a=advice(g.hands[g.i],g.dealer[0],r);if(a.custom)custom++;act(g,a.best)}
  for(let i=1;i<=config.seats;i++){
   let v=0
   for(let h of g.hands)if(h.seat===i)v+=h.net
   net+=v;if(v>0)win++;else if(v<0)loss++;else push++
   if(++played%Math.ceil(N/150)===0||played===N)curve.push(net)
  }
  rounds++
 }
 return {win,loss,push,net,rounds,curve,custom,N}
}

// Count-only posterior: unseen high - low = running count. Card identities already
// discarded are deliberately not inspected; current visible cards are public evidence.
export function hiLoDistribution(g){
 let r=g.r,size=g.s.cards.length+1+(g.s.burned?.length||0),running=g.s.count,available=Array(10).fill(4*r.decks);available[9]=16*r.decks
 let visible=[g.dealer[0],...g.hands.flatMap(h=>h.cards)]
 for(let card of visible)available[val(card)-1]--
 if(available.some(n=>n<0)||size<2||!Number.isInteger(running))return null
 let groups=[[1,2,3,4,5],[6,7,8],[0,9]],capacity=groups.map(indices=>indices.reduce((n,i)=>n+available[i],0)),factorials=[0]
 for(let i=1;i<=52*r.decks;i++)factorials[i]=factorials[i-1]+Math.log(i)
 const choose=(n,k)=>k<0||k>n?-Infinity:factorials[n]-factorials[k]-factorials[n-k]
 let states=[]
 for(let low=0;low<=capacity[0];low++){
  let high=low+running,neutral=size-low-high
  if(high<0||high>capacity[2]||neutral<0||neutral>capacity[1])continue
  states.push({counts:[low,neutral,high],logWeight:choose(capacity[0],low)+choose(capacity[1],neutral)+choose(capacity[2],high)})
 }
 if(!states.length)return null
 let peak=Math.max(...states.map(state=>state.logWeight)),weight=0
 for(let state of states){state.weight=Math.exp(state.logWeight-peak);weight+=state.weight}
 let cumulative=0
 for(let state of states){state.probability=state.weight/weight;cumulative+=state.probability;state.cumulative=cumulative}
 states.at(-1).cumulative=1
 return {available,groups,states,size,running,trueCount:running/Math.max(.25,size/52),highFraction:states.reduce((sum,state)=>sum+state.counts[2]*state.probability/size,0)}
}
export function hiLoOdds(g,trials=30000){
 let model=hiLoDistribution(g)
 if(!model)return {available:false,rows:[],best:null,reason:'Count model unavailable for this shoe.'}
 let h=g.hands[g.i],up=g.dealer[0],r={...g.r,overrides:[]},book=advice(h,up,r).book,moves=legal(h,r),bookIndex=moves.indexOf(book)
 let sums=moves.map(()=>({sum:0,square:0,win:0,loss:0,difference:0,differenceSquare:0})),seed=2166136261
 // Stable estimates depend only on public information, never hidden-card identity/order.
 for(let char of JSON.stringify([model.available,model.size,model.running,h.cards,h.split,h.splits,val(up),r]))seed=Math.imul(seed^char.charCodeAt(0),16777619)>>>0
 function rng(seed){let state=seed||1;return ()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}}
 let seeds=rng(seed),rankCounts,groupCounts,random,remaining
 function pick(){
  if(remaining<=(g.s.burned?.length||0))throw Error('Count model exhausted its unseen cards.')
  let j=random()*remaining,group=0
  while(group<2&&j>=groupCounts[group])j-=groupCounts[group++]
  groupCounts[group]--;remaining--
  let indices=model.groups[group],total=indices.reduce((sum,i)=>sum+rankCounts[i],0),rankPick=random()*total,index=indices.at(-1)
  for(let i of indices){rankPick-=rankCounts[i];if(rankPick<0){index=i;break}}
  rankCounts[index]--;return index===9?9:index
 }
 function trial(move,trialSeed){
  random=rng(trialSeed)
  let hole,attempts=0
  do{
   if(++attempts>1000)throw Error('No dealer hole card consistent with the completed peek.')
   let roll=random(),state=model.states.find(state=>roll<state.cumulative)||model.states.at(-1)
   groupCounts=[...state.counts];rankCounts=[...model.available];remaining=model.size
   hole=pick()
  }while(val(hole)+val(up)===11&&(val(up)===10||val(up)===1))
  let dealer=[up,hole],splits=h.splits??0,hands=[hand([...h.cards],1,h.split,splits)]
  for(let i=0;i<hands.length;i++){
   let x=hands[i]
   if(x.cards.length===1)x.cards.push(pick())
   let action=i===0?move:advice(x,up,r).book
   while(score(x.cards).n<21&&!(x.split&&val(x.cards[0])===1)){
    if(action==='Stand')break
    if(action==='Split'){
     splits++;hands.splice(i,1,...x.cards.map(c=>hand([c],1,true,splits)))
     for(let sibling of hands)sibling.splits=splits
     x=hands[i];x.cards.push(pick())
    }else{x.cards.push(pick());if(action==='Double'){x.bet=2;break}}
    action=advice(x,up,r).book
   }
  }
  dealerPlay(dealer,r,pick)
  return hands.reduce((sum,x)=>sum+result(x,dealer,r),0)
 }
 try{
  for(let i=0;i<trials;i++){
   let trialSeed=Math.floor(seeds()*4294967296),results=moves.map(move=>trial(move,trialSeed)),base=results[bookIndex]
   results.forEach((net,j)=>{let x=sums[j],difference=net-base;x.sum+=net;x.square+=net*net;x.win+=net>0;x.loss+=net<0;x.difference+=difference;x.differenceSquare+=difference*difference})
  }
 }catch{return {available:false,rows:[],best:null,reason:'Not enough compatible unseen cards for a reliable count estimate.'}}
 let rows=moves.map((move,i)=>{
  let x=sums[i],ev=x.sum/trials,difference=x.difference/trials
  return {move,ev,win:x.win/trials,loss:x.loss/trials,se:Math.sqrt(Math.max(0,x.square/trials-ev*ev)/trials),difference,differenceSE:Math.sqrt(Math.max(0,x.differenceSquare/trials-difference*difference)/trials)}
 })
 let raw=rows.reduce((best,row)=>row.ev>best.ev?row:best),clear=raw.move===book||raw.difference>Math.max(.002,2.58*raw.differenceSE),best=clear?raw.move:book
 return {available:true,rows,best,estimatedBest:raw.move,close:!clear,book,trials,running:model.running,trueCount:model.trueCount,highFraction:model.highFraction}
}
export function gradeMove(action,book,hiLo){return action===book?'book':hiLo?.available&&hiLo.best===action?'count':'wrong'}
