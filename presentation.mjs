export function dealingSchedule(events,realSpeed=false,openingCount=0){
 let previous
 return events.map((event,index)=>{
  let duration=event.flip?(realSpeed?480:280):(realSpeed?440:340),delay=index*150
  if(realSpeed){
   if(index<openingCount)delay=index*480
   else if(!previous)delay=event.owner==='dealer'?450:120
   else delay=previous.delay+previous.duration+(event.owner==='dealer'?650:120)
  }
  return previous={...event,delay,duration}
 })
}

export function glassSamples(sampleRate,random=Math.random){
 let samples=new Float32Array(Math.ceil(sampleRate*.95))
 let shards=Array.from({length:12},(_,i)=>({start:.008+random()*.22,frequency:1800+i*510+random()*430,decay:9+random()*12,phase:random()*Math.PI*2}))
 let cracks=Array.from({length:16},()=>({start:random()*.16,decay:80+random()*100}))
 let previous=0
 for(let i=0;i<samples.length;i++){
  let t=i/sampleRate,noise=random()*2-1,bright=(noise-previous)*.5
  previous=noise
  let signal=bright*.8*Math.exp(-t*65)
  for(let crack of cracks){let age=t-crack.start;if(age>=0)signal+=bright*.16*Math.exp(-age*crack.decay)}
  for(let shard of shards){
   let age=t-shard.start
   if(age>=0){let phase=age*shard.frequency*Math.PI*2+shard.phase;signal+=.095*(1-Math.exp(-age*1600))*Math.exp(-age*shard.decay)*(Math.sin(phase)+.35*Math.sin(phase*1.47))}
  }
  samples[i]=.8*Math.tanh(signal)*Math.min(1,(.95-t)/.04)
 }
 return samples
}

export function dealerStretch(schedule,dealerKeys,freshKeys,reduced=false){
 let third=dealerKeys[4]
 if(!third||!freshKeys.includes(third))return null
 let start=schedule.find(event=>event.key===third),last=schedule.find(event=>event.key===dealerKeys.at(-1))
 if(!start||!last)return null
 // With instant reduced-motion dealing there is no interval to stretch across.
 if(reduced&&last.delay===0)return null
 let duration=last.delay+(reduced?1:last.duration)-start.delay
 return duration>0?{delay:start.delay,duration}:null
}
