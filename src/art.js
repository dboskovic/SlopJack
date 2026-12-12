// Original printed artwork and repeating material maps, generated offline in the browser.
const tau=Math.PI*2
function rng(seed=98121){
 return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
export function paint(w,h,draw){
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d')
 c.textAlign='center';c.textBaseline='middle'
 draw(c,w,h,rng())
 return canvas
}
function disc(c,x,y,r,color){
 c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill()
}
function ring(c,r,color,width=1){
 c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.arc(0,0,r,0,tau);c.stroke()
}
function letters(c,text,r,size,angle,color){
 c.fillStyle=color;c.font='bold '+size+'px Georgia'
 Array.from(text).forEach((letter,i)=>{
  c.save();c.rotate(angle+(i-(text.length-1)/2)*size*.86/r)
  c.fillText(letter,0,-r);c.restore()
 })
}
export function fabric(kind){
 return paint(512,512,(c,w,h,rand)=>{
  const data=c.createImageData(w,h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   let i=(y*w+x)*4,n=(rand()+rand()-1)*64
   let v=kind==='oak'?162+n*.4+22*Math.sin(y*.47+2*Math.sin(x*.012)+Math.sin(y*.06))+14*Math.sin(y*1.8+x*.025):
    kind==='leather'?154+n*.75+12*Math.sin(x*.56+Math.sin(y*.5))*Math.cos(y*.91):188+n+10*Math.cos((x+2*y)*Math.PI/2)
   data.data.set([v,v,v,255],i)
  }
  c.putImageData(data,0,0)
  if(kind==='felt')for(let i=0;i<18000;i++){
   let x=rand()*w,y=rand()*h
   c.strokeStyle=rand()>.5?'#ffffff24':'#00000020';c.lineWidth=.6
   c.beginPath();c.moveTo(x,y);c.lineTo(x+rand()*6-3,y+rand()*4-2);c.stroke()
  }
 })
}
export function lounge(){
 return paint(2048,512,(c,w,h,rand)=>{
  c.fillStyle='#100e10';c.fillRect(0,0,w,h)
  c.filter='blur(12px)'
  for(let j=0;j<17;j++){
   let x=j*135-40
   c.fillStyle=j%3?'#371e17':'#271617';c.fillRect(x,0,96,h)
   c.fillStyle='#9c6743';c.fillRect(x+3,0,9,h)
   for(let k=0;k<4;k++){
    c.fillStyle=['#967031','#a2412b','#286670','#f6a83c'][k]
    c.fillRect(x+18,110+rand()*240,64,rand()*70)
   }
  }
  c.filter='blur(6px)'
  for(let j=0;j<290;j++){
   let x=rand()*w,y=rand()*h
   c.globalAlpha=.16+rand()*.67
   disc(c,x,y,4+rand()*22,['#ffd98a','#f57535','#ffe6a3','#67cddd','#ffcf8a','#e22c31'][j%6])
  }
  c.globalAlpha=1
  for(let x of [110,475,1560,1910]){
   c.fillStyle='#190e0b';c.fillRect(x-72,-10,144,h+20)
   c.fillStyle='#8f542b';c.fillRect(x-60,-10,9,h+20)
   let g=c.createRadialGradient(x,210,18,x,210,155)
   g.addColorStop(0,'#fff4bc');g.addColorStop(.32,'#ffae40a8');g.addColorStop(1,'#a74d1300')
   disc(c,x,210,155,g);c.fillStyle='#ffe5a5';c.fillRect(x-15,118,30,147)
  }
  c.filter='none'
  let shade=c.createLinearGradient(0,0,w,0)
  for(let [p,v] of [[0,.16],[.22,.45],[.35,.92],[.65,.92],[.78,.45],[1,.16]])shade.addColorStop(p,'rgba(10,8,8,'+v+')')
  c.fillStyle=shade;c.fillRect(0,0,w,h)
 })
}
export function chipArt(color,label,edge=false){
 return paint(edge?768:384,edge?64:384,(c,w,h,rand)=>{
  c.fillStyle=color;c.fillRect(0,0,w,h)
  if(edge){
   for(let i=0;i<6;i++){
    c.fillStyle='#fdf0cc';c.fillRect(i*128,0,21,h);c.fillRect(i*128+29,0,11,h)
   }
   let g=c.createLinearGradient(0,0,0,h)
   for(let [p,v] of [[0,'#fff7'],[.2,'#fff1'],[.76,'#0001'],[1,'#000b']])g.addColorStop(p,v)
   c.fillStyle=g;c.fillRect(0,0,w,h)
  }else{
   c.translate(192,192)
   for(let i=0;i<6;i++){
    c.rotate(tau/6);c.fillStyle='#fff1d4'
    c.fillRect(-29,-200,32,70);c.fillRect(15,-200,16,70)
   }
   disc(c,0,0,145,color);ring(c,186,'#fff7',3);ring(c,152,'#0003',5)
   ring(c,141,'#fff6',2);ring(c,126,'#fff9',3)
   c.setLineDash([8,7]);ring(c,133,'#fcf2cc',4);c.setLineDash([])
   const ink=color==='#efe4c8'?'#392e21':'#fff4d9'
   disc(c,0,0,116,'#0002');ring(c,110,ink,2)
   letters(c,'SLOPJACK',84,21,0,ink);letters(c,'CLUB',84,23,Math.PI,ink)
   c.font='bold 76px Georgia';c.fillStyle=ink;c.fillText(label,0,3,208)
   for(let side of [-1,1])disc(c,side*90,-48,4,ink)
  }
  c.resetTransform()
  for(let i=0;i<18000;i++){c.fillStyle=rand()>.5?'#fff2':'#0002';c.fillRect(rand()*w,rand()*h,1,1)}
 })
}
export function cardArt(id){
 return paint(384,546,(c,w,h)=>{
  c.beginPath();c.roundRect(0,0,w,h,23);c.clip()
  c.fillStyle='#fffdf4';c.fillRect(0,0,w,h)
  if(id<0){
   c.translate(w/2,h/2)
   c.fillStyle='#132633';c.fillRect(-175,-256,350,512)
   c.save();c.beginPath();c.rect(-170,-250,340,500);c.clip()
   for(let a of [-1,1])for(let x=-600;x<600;x+=28){
    c.strokeStyle='#cdaa70';c.lineWidth=2;c.beginPath();c.moveTo(x-a*260,-260);c.lineTo(x+a*260,260);c.stroke()
   }
   c.restore()
   disc(c,0,0,98,'#112631');ring(c,92,'#dcb776',5);ring(c,83,'#dcb776',2)
   c.fillStyle='#efcb88';c.font='134px Georgia';c.fillText('♠',0,3)
   return
  }
  const n=id%13+1,rank=['','A',2,3,4,5,6,7,8,9,10,'J','Q','K'][n],suit='♠♥♦♣'[Math.floor(id/13)],ink='♥♦'.includes(suit)?'#bd1e30':'#151920'
  c.fillStyle=ink
  for(let i=0;i<2;i++){
   c.font='bold 76px Georgia';c.fillText(rank,41,54,68)
   c.font='70px Georgia';c.fillText(suit,41,121)
   c.translate(w,h);c.rotate(Math.PI)
  }
  c.translate(w/2,h/2)
  if(n===1){c.font='210px Georgia';c.fillText(suit,0,0);return}
  if(n>=11){
   c.lineWidth=4;c.strokeStyle='#27242a';c.strokeRect(-116,-218,232,436)
   for(let i=0;i<2;i++){
    const poly=(color,...p)=>{c.beginPath();c.moveTo(p[0],p[1]);for(let j=2;j<p.length;j+=2)c.lineTo(p[j],p[j+1]);c.closePath();c.fillStyle=color;c.fill();c.stroke()}
    poly('#19385c',-110,0,-110,-71,-25,-113,71,-80,110,-47,110,0)
    poly('#bc2934',-110,-71,-90,-80,60,0,0,0)
    poly('#e3aa38',-83,0,71,-80,98,-61,-28,0)
    for(let j=0;j<5;j++)disc(c,5+j*16,-39-j*8,5,ink)
    poly('#35252a',-46,-78,-68,-146,-24,-178,49,-165,64,-75,32,-58)
    poly('#ffe1a0',-33,-140,36,-146,42,-114,53,-98,37,-95,31,-69,2,-61,-33,-105)
    disc(c,23,-118,5,'#121923');c.fillStyle='#9b2530';c.fillRect(21,-87,15,4)
    if(n===13)poly('#30242a',-33,-111,12,-78,39,-79,11,-42,-19,-66)
    poly(n===11?ink:'#e7ad37',-61,-141,-78,-204,-33,-180,-8,-211,24,-182,61,-205,47,-142)
    for(let j=-2;j<=2;j++)disc(c,j*19,-157,6,j%2?'#bd1d30':'#133055')
    c.fillStyle=ink;c.font='56px Georgia';c.fillText(suit,85,-157)
    c.rotate(Math.PI)
   }
   return
  }
  const pip=(x,y)=>{c.save();c.translate(x,y);if(y>0)c.rotate(Math.PI);c.font='90px Georgia';c.fillText(suit,0,0);c.restore()}
  if(n<4){pip(0,-169);pip(0,169)}
  else for(let x of [-77,77])for(let y of n>=9?[-173,-58,58,173]:n>=6?[-173,0,173]:[-173,173])pip(x,y)
  if([3,5,9].includes(n))pip(0,0)
  if([7,8,10].includes(n))pip(0,n===10?-114:-87)
  if([8,10].includes(n))pip(0,n===10?114:87)
 })
}
