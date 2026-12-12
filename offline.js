// Portable SQLite snapshot. Page 1 holds the schema created by Python.
// Page 2 holds one UTF-8 JSON record, with any overflow chained from page 3.
function varint(n){
 const a=[n%128]
 while((n=Math.floor(n/128)))a.unshift(128+n%128)
 return a
}
function layout(size){
 let type=varint(13+2*size),header=[1+type.length,...type],n=header.length+size
 let local=n<=4061?n:489+(n-489)%4092
 if(local>4061)local=489
 let prefix=[...varint(n),1,...header],pos=8192-prefix.length+header.length-local-(local<n?4:0)
 return {pos,prefix,first:local-header.length,pages:2+Math.ceil((n-local)/4092)}
}
function encode(data){
 let bytes=new TextEncoder().encode(JSON.stringify(data)),{pos,prefix,first,pages}=layout(bytes.length)
 let buf=new Uint8Array(4096*pages),view=new DataView(buf.buffer)
 buf.set(Uint8Array.from(atob('BASEPAGE'),c=>c.charCodeAt(0)))
 view.setUint32(28,pages);buf[4096]=13;view.setUint16(4099,1)
 view.setUint16(4101,pos-4096);view.setUint16(4104,pos-4096)
 buf.set(prefix,pos);buf.set(bytes.subarray(0,first),pos+prefix.length)
 if(pages>2)view.setUint32(8188,3)
 for(let i=2;i<pages;i++){
  let start=first+(i-2)*4092
  if(i+1<pages)view.setUint32(i*4096,i+2)
  buf.set(bytes.subarray(start,start+4092),i*4096+4)
 }
 return {buf,size:bytes.length}
}
function decode({buf,size}){
 let {pos,prefix,first,pages}=layout(size),bytes=new Uint8Array(size)
 bytes.set(buf.subarray(pos+prefix.length,pos+prefix.length+first))
 for(let i=2;i<pages;i++)bytes.set(buf.subarray(i*4096+4,Math.min((i+1)*4096,i*4096+4+size-first-(i-2)*4092)),first+(i-2)*4092)
 return JSON.parse(new TextDecoder().decode(bytes))
}
const db=await new Promise((resolve,reject)=>{
 // Keep the existing database name so upgrades retain hand history.
 let q=indexedDB.open('FeltPractice',1)
 q.onupgradeneeded=()=>q.result.createObjectStore('sqlite')
 q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)
}).catch(()=>null)
function transaction(fn){
 return new Promise((resolve,reject)=>{
  if(!db)return reject(Error('No browser storage'))
  let tx=db.transaction('sqlite','readwrite'),q=fn(tx.objectStore('sqlite'))
  tx.oncomplete=()=>resolve(q.result);tx.onabort=()=>reject(tx.error)
 })
}
let snap=await transaction(t=>t.get('practice')).catch(()=>null)
let state=snap?decode(snap):{rounds:[],hands:[],decisions:[],sims:[],settings:{}}
let blobURL
function download(){
 if(blobURL)URL.revokeObjectURL(blobURL)
 blobURL=URL.createObjectURL(new Blob([encode(state).buf],{type:'application/octet-stream'}))
 return blobURL
}
function localRound(p,created){
 let {rounds,hands,decisions}=state
 if(rounds.some(round=>round.id===p.id))return
 const j=JSON.stringify
 rounds.unshift({id:p.id,session:p.session,created:p.created||created,rules:j(p.r),dealer:j(p.dealer),running:p.count})
 p.hands.forEach((h,position)=>hands.push({round_id:p.id,position,seat:h.seat,cards:j(h.cards),bet:h.bet,net:h.net}))
 p.log.forEach((d,step)=>decisions.push({round_id:p.id,step,seat:d.seat,cards:j(d.cards),situation:d.label,up:d.d,running:d.count,true_count:d.tc,guided:+d.guided,action:d.action,book:d.book,target:d.best,odds:j({rows:d.odds,hiLo:d.hiLo,grade:d.grade,moves:d.moves})}))
}
async function localAPI(path,p){
 let {rounds,hands,decisions,sims}=state
 if(path==='settings'&&!p)return state.settings
 if(path==='recent'){
  let selected=hands.slice(-200),ids=new Set(selected.map(h=>h.round_id))
  return {rounds:rounds.filter(r=>ids.has(r.id)),hands:selected,decisions:decisions.filter(d=>ids.has(d.round_id))}
 }
 if(path==='history'){
  let stakes=new Map(rounds.map(r=>[r.id,JSON.parse(r.rules).wager||0]))
  let accuracy={},mistakes={},ids=new Set(rounds.slice(0,100).map(x=>x.id))
  for(let d of decisions){
   let a=accuracy[d.guided]??={guided:d.guided,n:0,correct:0,standard:0}
   a.n++;a.correct+=d.action===d.target;a.standard+=d.action===d.book
   if(d.action!==d.target){
    let k=[d.situation,d.up,d.action,d.target].join('/')
    let m=mistakes[k]??={...d,n:0};m.n++
   }
  }
  return {rounds:rounds.slice(0,100),hands:hands.filter(h=>ids.has(h.round_id)),decisions:decisions.filter(h=>ids.has(h.round_id)),sims:sims.slice(0,20),accuracy:Object.values(accuracy),mistakes:Object.values(mistakes).sort((a,b)=>b.n-a.n).slice(0,6),summary:{hands:hands.length,wins:hands.filter(h=>h.net>0).length,net:hands.reduce((n,h)=>n+h.net,0),cash_net:hands.reduce((n,h)=>n+Math.round(h.net*(stakes.get(h.round_id)||0)*100),0)}}
 }
 const j=JSON.stringify,created=new Date().toISOString().replace('T',' ').slice(0,19)
 if(path==='settings'){
  state.settings=structuredClone(p)
  for(let record of p.pendingRounds||[])localRound(record,created)
 }
 if(path==='simulation')sims.unshift({id:p.id,created,rules:j(p.r),results:j(p.results)})
 if(path==='round')localRound(p,created)
 await transaction(t=>t.put(encode(state),'practice'))
}
