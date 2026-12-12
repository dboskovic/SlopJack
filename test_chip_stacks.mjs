import assert from 'node:assert/strict'
import {chipStackLayout} from './bank.mjs'
for(let count of [0,1,9,19,20,21,39,40,41,45,59,60,61,100,120,121,199,200,1000,10000]){
 let layout=chipStackLayout(count)
 assert.equal(layout.stacks.length,Math.ceil(count/20))
 assert.equal(layout.stacks.reduce((n,stack)=>n+stack.count,0),count)
 assert(layout.stacks.every(stack=>stack.count>=1&&stack.count<=20))
 let positions=new Set()
 layout.stacks.forEach((stack,i)=>{
  assert.equal(stack.count,i<layout.stacks.length-1?20:(count-1)%20+1)
  assert(stack.column>=0&&stack.column<=stack.row)
  assert.equal(i,stack.row*(stack.row+1)/2+stack.column)
  let key=[stack.x,stack.y].join(',');assert(!positions.has(key));positions.add(key)
  assert(stack.y>=0)
  assert(1+(stack.count-1)*.052+stack.y<=layout.height+1e-10)
 })
}
assert.deepEqual(chipStackLayout(21).stacks.map(stack=>stack.count),[20,1])
assert.deepEqual(chipStackLayout(45).stacks.map(stack=>stack.count),[20,20,5])
assert.deepEqual(chipStackLayout(61).stacks.map(stack=>stack.count),[20,20,20,1])
let triangle=chipStackLayout(120)
assert.deepEqual(triangle.stacks.map(stack=>stack.row),[0,1,1,2,2,2])
assert(triangle.stacks[1].x<triangle.stacks[0].x)
assert(triangle.stacks[2].x>triangle.stacks[0].x)
assert(triangle.stacks[1].y>triangle.stacks[0].y)
assert(Math.abs(chipStackLayout(20).height-chipStackLayout(19).height-.052)<1e-10)
assert.throws(()=>chipStackLayout(-1))
assert.throws(()=>chipStackLayout(1.5))
console.log('Twenty-chip caps, triangle expansion and exact partial-stack height passed')
