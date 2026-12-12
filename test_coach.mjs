import assert from 'node:assert/strict'
import {coachLimit,coachWarning} from './coach.mjs'
const analysis=(recommended,chosen)=>({hiLo:{available:true,best:'Stand',rows:[{move:'Stand',ev:recommended},{move:'Hit',ev:chosen}]}})
assert.equal(coachWarning('Hit','Stand',analysis(.2,-.1)),null) // Exactly 30%, not more.
assert.equal(coachWarning('Hit','Stand',analysis(-.2,-.51)).loss,.31)
assert(coachWarning('Hit','Stand',analysis(0,-.31)))
assert.equal(coachWarning('Hit','Stand',analysis(.2,.21)),null)
assert.equal(coachWarning('Stand','Hit',analysis(.2,-.5)),null)
assert(coachWarning('Hit','Stand',analysis(.2,.05),10))
assert.equal(coachWarning('Hit','Stand',analysis(.2,-.5),80),null)
assert.equal(coachWarning('Split','Stand',analysis(.2,-.5)),null)
assert.equal(coachWarning('Hit','Stand',analysis(.2,NaN)),null)
assert.equal(coachWarning('Hit','Stand',null),null)
assert.equal(coachWarning('Hit','Stand',{hiLo:{available:false},odds:[{move:'Hit',ev:-.8},{move:'Stand',ev:-.2}]}).source,'Shoe')
assert.equal(coachLimit(-1),30)
assert.equal(coachLimit(Infinity),30)
assert.equal(coachLimit('15'),15)
console.log('Coach EV gaps, negative/zero EV, threshold boundaries and estimate fallback passed')
