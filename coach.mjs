export function coachLimit(value){
 let number=Number(value)
 return Number.isFinite(number)&&number>=0&&number<=1000?number:30
}

// EV is expressed per original stake; the gap remains meaningful through zero
// and when the recommendation itself has negative expectation.
export function coachWarning(action,recommendation,analysis,threshold=30){
 let hiLo=analysis?.hiLo,rows=hiLo?.available?hiLo.rows:analysis?.odds
 let recommended=hiLo?.available?hiLo.best:recommendation
 if(!Array.isArray(rows)||action===recommended)return null
 let chosen=rows.find(row=>row.move===action),best=rows.find(row=>row.move===recommended)
 if(!Number.isFinite(chosen?.ev)||!Number.isFinite(best?.ev))return null
 let loss=best.ev-chosen.ev
 if(loss<=coachLimit(threshold)/100+1e-10)return null
 return {action,recommended,chosenEV:chosen.ev,recommendedEV:best.ev,loss,source:hiLo?.available?'Hi-Lo':'Shoe'}
}
