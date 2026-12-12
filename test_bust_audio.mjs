import assert from 'node:assert/strict'
import fs from 'node:fs'
import {glassSamples} from './presentation.mjs'
for(let rate of [24000,44100,48000]){
 let seed=17,random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
 let samples=glassSamples(rate,random),energy=(a,b)=>samples.slice(a,b).reduce((sum,n)=>sum+n*n,0)/(b-a)
 assert.equal(samples.length,Math.ceil(rate*.95))
 assert(samples.every(n=>Number.isFinite(n)&&Math.abs(n)<.8))
 assert(energy(0,rate*.1)>.001)
 assert(energy(rate*.8,rate*.9)<energy(0,rate*.1)/100)
}

// Exercise the actual sound path with a clocked audio graph, including mute and cancellation.
let sources=[],disconnected=0
const parameter=()=>({setValueAtTime(){},exponentialRampToValueAtTime(){},setValueCurveAtTime(){}})
const gain=()=>({gain:{value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){disconnected++}})
class AudioContext{
 state='running';currentTime=10;sampleRate=24000;destination={}
 createGain(){return gain()}
 decodeAudioData(){return Promise.resolve({duration:2.16})}
 createBiquadFilter(){return {frequency:parameter(),Q:{value:0},connect(){},disconnect(){disconnected++}}}
 createOscillator(){let source=this.createBufferSource();source.frequency=parameter();source.detune=parameter();return source}
 createBuffer(channels,length,rate){let data=new Float32Array(length);return {duration:length/rate,getChannelData:()=>data}}
 createBufferSource(){let source={connect(){},disconnect(){disconnected++},start(at){source.startAt=at},stop(at){source.stopAt=at}};sources.push(source);return source}
}
let app=fs.readFileSync('app.mjs','utf8'),soundCode=app.slice(app.indexOf('function loadBustSound()'),app.indexOf('function resultSound()'))
let makeSound=Function('glassSamples','window','fetch',`
 const bustSoundURL='./bust.mp3'
 let realSpeed=false,bustBuffer,bustLoading,soundEnabled=true,audioContext,masterVolume,soundVoices=new Set(),document={hidden:false}
 ${soundCode}
 return {unlockSound,loadBustSound,playStretch,playSound,stopSounds,mute:()=>soundEnabled=false,hide:()=>document.hidden=true,voices:()=>soundVoices.size}
`)
let sound=makeSound(glassSamples,{AudioContext},()=>Promise.reject(Error('Fixture offline')))
sound.playSound('bust',700,'table')
assert.equal(sources.length,1)
assert.equal(sources[0].startAt,10.7)
assert(Math.abs(sources[0].stopAt-11.65)<1e-8)
assert.equal(sources[0].buffer.duration,.95)
assert.equal(sound.voices(),1)
sound.stopSounds('effect');assert.equal(sound.voices(),1)
sound.stopSounds('table');assert.equal(sound.voices(),0)
assert.equal(sources[0].stopAt,undefined)
assert(disconnected>=2)
sound.mute();sound.playSound('bust');assert.equal(sources.length,1)
console.log('Glass effect signal, landing-time scheduling, mute and animation cancellation passed')

let recorded=makeSound(glassSamples,{AudioContext},async()=>({arrayBuffer:async()=>new ArrayBuffer(1)}))
recorded.unlockSound();await recorded.loadBustSound()
recorded.playSound('bust',500,'table')
assert.equal(sources.at(-1).buffer.duration,2.16)
assert(Math.abs(sources.at(-1).stopAt-sources.at(-1).startAt-2.16)<1e-8)
recorded.playStretch(1000,3000)
assert.equal(sources.at(-1).startAt,11)
assert.equal(sources.at(-1).stopAt,14)
assert.equal(recorded.voices(),2)
recorded.stopSounds('table');assert.equal(recorded.voices(),0)
let portable=fs.readFileSync('SlopJack.html','utf8')
assert(portable.includes('data:audio/mpeg;base64,'+fs.readFileSync('bust.mp3').toString('base64')))
console.log('Provided MP3 playback, portable embedding and elastic sound timing passed')

let riffle=makeSound(glassSamples,{AudioContext},()=>Promise.reject(Error('Offline')))
let startIndex=sources.length
riffle.playSound('shuffle',300,'table')
assert.equal(riffle.voices(),18)
assert.equal(sources[startIndex].startAt,10.3)
assert(sources.at(-1).startAt>sources[startIndex].startAt+.5)
riffle.stopSounds('table')
assert.equal(riffle.voices(),0)
riffle.mute();riffle.playSound('shuffle')
assert.equal(riffle.voices(),0)
console.log('Shuffle sound timing, cancellation and mute passed')
