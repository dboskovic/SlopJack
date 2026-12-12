import assert from 'node:assert/strict'
import fs from 'node:fs'
import {performanceRound,performanceRecords,appendPerformance,performanceSummary,performancePlot} from './performance.mjs'

const move=(action,book,best)=>({seat:1,action,book,hiLo:best?{available:true,best}:null})
const round={id:'split',r:{wager:25,handDecisions:[[0,1],[0,2],[0,3],[]]},hands:[{seat:1,net:2},{seat:1,net:-1},{seat:1,net:0},{seat:2,net:1.5}],log:[move('Split','Split','Split'),move('Stand','Hit','Stand'),move('Hit','Stand','Stand'),move('Stand','Stand',null)]}
let records=performanceRound(round)
assert.deepEqual(records.map(r=>r.net),[5000,-2500,0,3750])
assert.deepEqual(records.map(r=>r.kind),['count','wrong','book','none'])
assert.deepEqual(records.map(r=>r.decisions.length),[2,2,2,0])
let summary=performanceSummary(records)
assert.equal(summary.net,6250)
assert.equal(summary.gained,8750)
assert.equal(summary.lost,2500)
assert.deepEqual(summary.book,{right:2,total:4}) // The ancestral Split is counted only once.
assert.deepEqual(summary.count,{right:2,total:3})
assert.equal(performanceSummary([]).book.total,0)

let old=performanceRound({id:'old',rules:'{}',hands:[{seat:1,net:1}],decisions:[{...move('Hit','Hit'),step:0,odds:'[]'}]})[0]
assert.equal(old.net,null)
assert.equal(old.kind,'book')
assert.equal(old.shared,true)
assert.equal(old.decisions[0].count,null)
assert.equal(performanceSummary([old]).unknown,1)
assert.equal(performanceSummary([old]).net,0)

let raw={rounds:[],hands:[],decisions:[]}
for(let i=0;i<205;i++){
 raw.rounds.unshift({id:'r'+i,rules:JSON.stringify({wager:i+1,handDecisions:[[0]]})})
 raw.hands.push({round_id:'r'+i,position:0,seat:1,net:i%2?1:-1})
 raw.decisions.push({round_id:'r'+i,step:0,seat:1,action:'Stand',book:'Hit',odds:JSON.stringify({hiLo:{available:true,best:'Stand'}})})
}
let last=performanceRecords(raw)
assert.equal(last.length,200)
assert.equal(last[0].roundId,'r5')
assert.equal(last.at(-1).roundId,'r204')
assert.equal(last.at(-1).net,-20500)
assert.equal(last[0].kind,'count')
assert.deepEqual(appendPerformance(last,last),last)
let newer={...last.at(-1),id:'new'}
assert.equal(appendPerformance(last,[newer]).length,200)
assert.equal(appendPerformance(last,[newer])[0].roundId,'r6')

{
 let plot=performancePlot([...records,old])
 for(let bar of plot.bars){
  if(bar.record.net>0)assert.equal(bar.y+bar.height,plot.baseline)
  if(bar.record.net<0){assert.equal(bar.y,plot.baseline);assert(bar.height>0)}
  if(bar.record.net===0||bar.record.net==null)assert.equal(bar.height,0)
  assert(bar.y>=0&&bar.y+bar.height<=plot.height)
  assert(bar.x+bar.width<=plot.width)
 }
}
assert.equal(performancePlot(last).bars.length,200)
assert(performancePlot(last).height<80)
assert.equal(records[0].decisions[1].action,'Stand')
assert.equal(performanceRecords({...raw,hands:raw.hands.map(h=>({...h,cards:'[9,7]'})),rounds:raw.rounds.map(r=>({...r,dealer:'[8,6,9]'}))})[0].cards.length,2)

// The standalone game's history has the same 200-hand boundary and split metadata.
let source=fs.readFileSync('offline.js','utf8'),start=source.indexOf('async function localAPI'),AsyncFunction=Object.getPrototypeOf(async function(){}).constructor
let localRecent=new AsyncFunction('state','return ('+source.slice(start)+')("recent")')
let recent=await localRecent({...raw,sims:[]})
assert.equal(recent.hands.length,200)
assert.deepEqual(performanceRecords(recent),last)
console.log('Hand profit bars, split attribution, adherence, 200-hand cap and portable history passed')
