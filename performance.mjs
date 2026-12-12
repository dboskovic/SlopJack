export const performanceLimit=200
function performanceCards(cards){
 if(Array.isArray(cards))return [...cards]
 try{return JSON.parse(cards||'[]')}catch{return []}
}

function performanceDecision(decision,step,roundId){
 let packed=decision.hiLo?{hiLo:decision.hiLo}:decision.odds
 if(typeof packed==='string'){try{packed=JSON.parse(packed)}catch{packed=null}}
 let hiLo=packed?.hiLo
 return {id:roundId+':decision:'+step,book:decision.action===decision.book,count:hiLo?.available&&hiLo.best?decision.action===hiLo.best:null,guided:!!decision.guided,action:decision.action,cards:performanceCards(decision.cards),bookMove:decision.book,countMove:hiLo?.best||null}
}

// The selected hand's path includes its ancestral split decisions, but not its siblings' later moves.
export function performanceRound(round){
 let rules=typeof round.rules==='string'?JSON.parse(round.rules):round.r||round.rules||{},log=round.log||round.decisions||[],stake=Number(rules.wager),tracked=rules.handDecisions
 return round.hands.map((hand,index)=>{
  let position=hand.position??index,steps=tracked?.[position],exact=Array.isArray(steps)
  let decisions=log.map((decision,i)=>({decision,step:decision.step??i})).filter(({decision,step})=>exact?steps.includes(step):decision.seat===hand.seat).map(({decision,step})=>performanceDecision(decision,step,round.id))
  let kind=decisions.length?decisions.some(d=>!d.book&&!d.count)?'wrong':decisions.some(d=>!d.book&&d.count)?'count':'book':'none'
  return {id:round.id+':hand:'+position,roundId:round.id,position,seat:hand.seat,created:round.created||'',net:stake>0?Math.round(hand.net*stake*100):null,units:hand.net,stake:stake>0?Math.round(stake*100):null,kind,decisions,cards:performanceCards(hand.cards),dealer:performanceCards(round.dealer),shared:!exact||rules.decisionScope==='seat'}
 })
}

export function performanceRecords(data){
 let handsByRound=new Map(),decisionsByRound=new Map()
 for(let hand of data.hands||[]){if(!handsByRound.has(hand.round_id))handsByRound.set(hand.round_id,[]);handsByRound.get(hand.round_id).push(hand)}
 for(let decision of data.decisions||[]){if(!decisionsByRound.has(decision.round_id))decisionsByRound.set(decision.round_id,[]);decisionsByRound.get(decision.round_id).push(decision)}
 return [...(data.rounds||[])].reverse().flatMap(round=>performanceRound({...round,hands:(handsByRound.get(round.id)||[]).sort((a,b)=>a.position-b.position),decisions:decisionsByRound.get(round.id)||[]})).slice(-performanceLimit)
}

export function appendPerformance(existing,added){
 let records=new Map()
 for(let record of [...existing,...added])records.set(record.id,record)
 return [...records.values()].slice(-performanceLimit)
}

export function performanceSummary(records){
 let decisions=new Map(),net=0,gained=0,lost=0,unknown=0
 for(let record of records){
  if(record.net==null)unknown++
  else{net+=record.net;gained+=Math.max(0,record.net);lost+=Math.max(0,-record.net)}
  for(let decision of record.decisions)decisions.set(decision.id,decision)
 }
 let plays=[...decisions.values()],countPlays=plays.filter(d=>d.count!=null)
 return {hands:records.length,net,gained,lost,unknown,book:{right:plays.filter(d=>d.book).length,total:plays.length},count:{right:countPlays.filter(d=>d.count).length,total:countPlays.length}}
}

export function performancePlot(records){
 let slots=Math.max(24,records.length),step=992/slots,width=1000,baseline=30
 let maximum=records.reduce((max,record)=>Math.max(max,Math.abs(record.net||0)),1),offset=slots-records.length
 let bars=records.map((record,i)=>{
  let height=record.net==null||record.net===0?0:Math.abs(record.net)/maximum*25,x=4+(i+offset)*step+step*.15,barWidth=Math.max(1,step*.7)
  return {record,index:i,x,width:barWidth,height,y:record.net>0?baseline-height:baseline}
 })
 return {width,height:68,baseline,maximum,bars}
}
