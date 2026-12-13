import * as T from 'three'
import {paint,chipArt,cardArt,fabric,lounge} from './art.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {thickness,aspect,lean,step,drawPhase,travel,stockPoint} from './stock.mjs'

const clamp=t=>Math.max(0,Math.min(1,t))
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
const half=Math.PI/2,up=new T.Vector3(0,1,0),floor=new T.Plane(up,0)
const colors={ivory:'#efe4c8',red:'#bd2527',green:'#128052',black:'#24232d',purple:'#78459e',gold:'#bf8421',blue:'#3163aa',bronze:'#a76136',silver:'#9aadb8',gray:'#67647a',copper:'#ad5933'}
const v=(x,y,z)=>new T.Vector3(x,y,z)
const mat=(color,opts)=>new T.MeshPhongMaterial({color,...opts})
const flat=opts=>new T.MeshBasicMaterial(opts)
function texture(canvas){
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=16
 return tex
}
function mesh(parent,geometry,material,x=0,y=0,z=0){
 const obj=new T.Mesh(geometry,material)
 parent.add(obj);obj.position.set(x,y,z)
 return obj
}
function box(parent,w,h,d,m,x,y,z,r=0){
 return mesh(parent,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z)
}
function decal(parent,map,w,h,x,y,z,opacity=1){
 let obj=mesh(parent,new T.PlaneGeometry(w,h),flat({map,transparent:true,opacity,depthWrite:false}),x,y,z)
 obj.rotation.x=-half
 return obj
}
function clear(group){
 group.traverse(o=>{
  if(o.isInstancedMesh)o.dispose()
  if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose()
  for(let m of [o.material].flat())if(m&&!m.userData.shared){
   if(m.map&&!m.map.userData.shared)m.map.dispose()
   m.dispose()
  }
 })
 group.clear()
}
// Only darken the immediate contact patch. The key light casts the
// directional shadow from actual geometry, including moving cards and chips.
function contactMap(round=false){
 return paint(256,256,c=>{
  c.fillStyle=c.shadowColor='#02100b'
  c.shadowBlur=14
  c.beginPath()
  c.roundRect(28,28,200,200,round?100:10)
  c.fill()
 })
}
function rail(group,width,start,curve,depth,height,material,base=0){
 // Swept elliptical cushion with a continuous texture around the bend.
 let pts=[],uv=[],indices=[],steps=96,sides=24
 for(let i=0;i<=steps;i++)for(let j=0;j<=sides;j++){
  let x=i/steps*2-1,angle=j/sides*Math.PI*2
  pts.push(width*x,base+height*Math.cos(angle),start+curve*x*x+depth*Math.sin(angle))
  uv.push(i/steps*12,j/sides)
  if(i&&j){
   let b=i*(sides+1)+j,a=b-sides-1
   indices.push(a-1,a,b,b,b-1,a-1)
  }
 }
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pts,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(indices);geo.computeVertexNormals()
 mesh(group,geo,material)
}
function imprint(rules){
 return paint(2048,300,(c,w,h)=>{
  c.fillStyle=c.strokeStyle='#dfc68b'
  function arc(y,k){
   c.lineWidth=k;c.beginPath();c.moveTo(0,y-140);c.quadraticCurveTo(w/2,y+140,w,y-140);c.stroke()
  }
  function line(text,y,size,step){
   c.font='bold '+size+'px Georgia'
   Array.from(text).forEach((ch,i)=>{
    let x=(i-(text.length-1)/2)*step
    c.save();c.translate(w/2+x,y-140*(x/1024)**2);c.rotate(-280*x/1024**2);c.fillText(ch,0,0);c.restore()
   })
  }
  arc(100,4);arc(109,2);arc(260,3);arc(270,5)
  line('♦  BLACKJACK PAYS '+(rules.pay===1.5?'3 TO 2':'6 TO 5')+'  ♦',165,80,64)
  line('DEALER '+(rules.h17?'HITS':'STANDS ON')+' SOFT 17',230,38,37)
 })
}
function shared(resource){if(Array.isArray(resource))return resource.map(shared);resource.userData.shared=true;return resource}

class Table{
 constructor(){
  const canvas=document.createElement('canvas')
  canvas.className='table-canvas';canvas.setAttribute('aria-hidden','true')
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:globalThis.slopJackDesktop?'high-performance':'low-power'})
  this.renderer.shadowMap.enabled=true
  this.renderer.shadowMap.type=T.PCFShadowMap
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.fallback()})
  canvas.addEventListener('webglcontextrestored',()=>{if(this.felt.isConnected)this.mount(this.felt,this.view,this.rules)})
  this.world=new T.Scene()
  this.room=new T.Group();this.pieces=new T.Group();this.world.add(this.room,this.pieces)
  this.camera=new T.PerspectiveCamera(38,1,5,9000)
  this.ray=new T.Raycaster()
  this.world.add(new T.HemisphereLight(0xfff8ef,0xaaabac,1.32))
  let key=new T.DirectionalLight(0xfff6ec,1.45)
  key.position.set(-410,1060,-310)
  key.castShadow=true
  Object.assign(key.shadow.camera,{left:-1050,right:1050,top:950,bottom:-950,near:25,far:2400})
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(2048,2048)
  key.shadow.radius=3.4;key.shadow.intensity=.72
  key.shadow.bias=-.00012;key.shadow.normalBias=.9
  this.world.add(key)
  const light=new T.PointLight(0xfff7e3,435000,2300)
  light.position.set(80,610,170);this.world.add(light)
  this.maps=new Map()
  this.contact=shared(texture(contactMap()))
  this.chipContact=shared(texture(contactMap(true)))
  this.paper=shared(mat(0xede6cf,{shininess:12}))
  this.cardBody=shared(new RoundedBoxGeometry(1,thickness,aspect,1,thickness/2))
  let cardPlane=new T.PlaneGeometry(1,aspect,32,8)
  let p=cardPlane.attributes.position
  for(let i=0;i<p.count;i++)p.setZ(i,.005+.012*Math.pow(p.getX(i)*2,6)*Math.pow(p.getY(i)/.71,4))
  cardPlane.computeVertexNormals();cardPlane.rotateX(-half)
  this.cardPlane=shared(cardPlane)
  this.chipGeo=shared(new T.CylinderGeometry(.5,.5,.085,48))
  this.resize=new ResizeObserver(()=>this.request(true))
  this.observe=new MutationObserver(()=>this.request())
  this.reduced=matchMedia('(prefers-reduced-motion: reduce)')
  this.frame=()=>this.draw()
  this.lastChips=new Map()
  this.inPlay=new Map()
  this.bent=new Map()
  this.dragged=new T.Group();this.world.add(this.dragged)
 }
 fallback(){
  this.observe.disconnect();this.resize.disconnect()
  this.felt?.removeAttribute('data-view')
  this.renderer.domElement.remove()
  this.picks=[]
  if(this.felt)this.felt.dataset.graphics='unavailable'
 }
 mount(felt,view,rules){
  this.observe.disconnect();this.resize.disconnect()
  this.felt=felt;this.view=view;this.rules=rules
  this.top=view==='overhead'
  felt.dataset.graphics='webgl';felt.dataset.view=view
  felt.prepend(this.renderer.domElement)
  this.resize.observe(felt)
  this.observe.observe(felt,{childList:true,subtree:true})
  felt.addEventListener('scroll',()=>this.request(),true)
  this.request(true)
 }
 request(layout=false){
  this.layoutDirty||=layout
  this.dirty=true
  if(!this.pending)this.pending=requestAnimationFrame(this.frame)
 }
 // Project layout anchors onto the felt. Keyboard controls and hit targets
 // remain in the DOM while meshes have their own height above the surface.
 point(x,y){
  this.ray.setFromCamera({x:x/this.width*2-1,y:1-y/this.height*2},this.camera)
  return this.ray.ray.intersectPlane(floor,new T.Vector3())
 }
 cached(key,make){
  if(!this.maps.has(key))this.maps.set(key,shared(make()))
  return this.maps.get(key)
 }
 surface(kind){
  return this.cached(kind,()=>{
   let map=texture(fabric(kind))
   map.wrapS=map.wrapT=T.RepeatWrapping
   return map
  })
 }
 layout(){
  const {felt,camera,renderer,room,top}=this
  const w=this.width=felt.clientWidth,h=this.height=felt.clientHeight
  const roomKey=[w,h,this.view,devicePixelRatio,this.rules.h17,this.rules.pay,felt.classList.contains('live'),!!felt.querySelector('.seat:nth-child(2)'),!!felt.querySelector('.result-slot')].join('/')
  if(roomKey===this.roomKey)return
  this.roomKey=roomKey
  // Supersample fine print on standard displays and preserve native Retina
  // detail. Bound the framebuffer by pixel count rather than window width.
  const maxSide=renderer.capabilities.maxTextureSize
  const ratio=Math.min(Math.max(2,devicePixelRatio*1.25),3,
   Math.sqrt(12582912/(w*h)),maxSide/Math.max(w,h))
  // Result banners and split hands change room geometry, not buffer size.
  if(this.bufferWidth!==w||this.bufferHeight!==h||renderer.getPixelRatio()!==ratio){
   renderer.setDrawingBufferSize(w,h,ratio)
   this.bufferWidth=w;this.bufferHeight=h
  }
  camera.aspect=w/h;camera.fov=top?22:38
  let distance=400/Math.tan(camera.fov*Math.PI/360),angle=(top?83:43)*Math.PI/180
  camera.position.set(0,distance*Math.sin(angle),distance*Math.cos(angle))
  camera.lookAt(0,0,0);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  let far=this.point(w*.5,h*(top ? .086:.119)).z,near=this.point(w*.5,h*(top ? .997:1.008)).z
  let width=this.point(w,h*.126).x*1.12,front=this.point(w,h*.985).x*1.12
  clear(room)
  const background=this.cached('lounge',()=>texture(lounge()))
  background.repeat.set(1,5.8);background.offset.y=-4.8
  this.world.background=background
  const wool=this.surface('felt')
  const feltMat=mat(0x0e7659,{map:wool,shininess:5,specular:0x11110c})
  wool.repeat.set(width/112,(near-far+200)/224)
  const cloth=mesh(room,new T.PlaneGeometry(width*2,near-far+200),feltMat,0,0,(far+near+200)/2)
  cloth.rotation.x=-half;cloth.receiveShadow=true
  const leather=this.surface('leather'),oak=this.surface('oak')
  const trim=mat(0x9d692d,{specular:0xffd979,shininess:42})
  const cushion=mat(0x3b201b,{map:leather,bumpMap:leather,bumpScale:1.3,shininess:23,specular:0x472f25})
  const wood=mat(0x813e20,{map:oak,shininess:34,specular:0x704128})
  rail(room,width,far,0,48,24,cushion,13)
  rail(room,width,far+43,0,14,7,wood,6)
  rail(room,width,far+55,0,4,3,trim,4)
  let bend=-Math.min(42,front*.055)
  rail(room,front,near-18,bend,22,7,wood,5)
  rail(room,front,near-35,bend,3,3,trim,4)
  rail(room,front,near+43,bend,63,32,cushion,9)
  rail(room,front,near-20,bend,2,2,trim,18)
  const stitch=paint(256,32,c=>{
   c.fillStyle='#ca9461'
   for(let i=0;i<256;i+=32)c.fillRect(i,13,20,6)
  })
  let thread=texture(stitch);thread.wrapS=T.RepeatWrapping;thread.repeat.x=front/230
  rail(room,front,near-7,bend,2,1,flat({map:thread,transparent:true}),30)
  const center=this.point(w/2,h*(w<701 ? (top ? .418 : .385):top ? .347:.341)),printWidth=Math.min(top?556:745,width*1.45)
  if(felt.classList.contains('live'))decal(room,texture(imprint(this.rules)),printWidth,printWidth*.154,0,.5,center.z,felt.querySelector('.result-slot') ? .23:.86)
  else decal(room,texture(imprint(this.rules)),printWidth*.8,printWidth*.123,0,.5,this.point(w/2,h*.485).z,.85)
  const line=paint(2048,256,(c,W,H)=>{
   c.strokeStyle='#d9bf82'
   for(let y of [235,247]){
    c.lineWidth=y===235?4:2;c.beginPath();c.moveTo(0,y-195);c.quadraticCurveTo(W/2,y+195,W,y-195);c.stroke()
   }
  })
  decal(room,texture(line),width*2,102,0,.4,this.point(w/2,h*.743).z-45,.71)
  // One scale for the entire deck, including stock inside both trays.
  this.unit=Math.min(top?72:86,w/h*(w<=700?(top?84:100):top?61:68))
  if(w>980&&felt.classList.contains('live')&&!felt.querySelector('.seat:nth-child(2)')){
   const medallion=texture(paint(384,384,c=>{
    c.translate(192,192);c.strokeStyle=c.fillStyle='#d4b67e'
    for(let r of [155,165]){
     c.lineWidth=r===155?3:5;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()
    }
    c.font='130px Georgia';c.fillText('♠',0,-12)
    c.font='bold 30px Georgia';c.fillText('SLOPJACK',0,83,212)
   }))
   for(let side of [-1,1]){
    const spot=this.point(w/2+side*Math.min(w*.153,210),h*.573)
    decal(room,medallion,145,145,spot.x,.44,spot.z,.29)
   }
  }
  if(!top)this.tray(far)
 }
 tray(far){
  const {room,unit}=this
  const tray=new T.Group()
  room.add(tray);tray.position.set(0,30,far+23);tray.scale.setScalar(Math.min(.92,unit/108))
  box(tray,458,23,98,mat(0x151212),0,0,0,7)
  box(tray,449,5,91,mat(0x996634),0,12,0,2)
  box(tray,443,4,84,mat(0x120f0d),0,15,0)
  let geo=new T.CylinderGeometry(12,12,3.25,20)
  let rack=new T.InstancedMesh(geo,mat(0xffffff),16*21),m=new T.Matrix4(),n=0
  for(let i=0;i<16;i++)for(let j=0;j<21;j++){
   m.makeRotationX(half);m.setPosition((i-7.5)*27,19,(j-10)*3.56)
   rack.setMatrixAt(n,m);rack.setColorAt(n++,new T.Color(j%5===0?'#ebd6a2':['#b52227','#25815b','#343038','#efe2bc','#753581','#343038','#25815b','#b52227'][i>>1]))
  }
  tray.add(rack)
 }
 face(id){
  return this.cached('card'+id,()=>mat(0xffffff,{map:texture(cardArt(id)),alphaTest:.45,shininess:20,specular:0x141414,side:T.DoubleSide}))
 }
 card(parent,id,size){
  const group=new T.Group()
  parent.add(group);group.scale.setScalar(size)
  // The printed surface bows just clear of the stock at the corners.
  mesh(group,this.cardPlane,this.face(id)).receiveShadow=true
  const edge=mesh(group,this.cardBody,this.paper)
  edge.scale.set(.96,1,.965);edge.castShadow=true
  const back=mesh(group,this.cardPlane,this.face(-1))
  back.rotation.z=Math.PI
  return group
 }
 position(el){
  if(el.classList.contains('dealer-draw')){
   // The dealer resolves the full hand before its animation starts. Reserve
   // room for the fan once so no settled card slides as another lands.
   const cards=el.parentElement.children
   const anchor=this.position(cards[0]),count=cards.length-2
   const remaining=cards.length-1-[...cards].indexOf(el)
   const space=anchor.x-this.bin.tray.position.x-2.45*this.unit
   const stride=T.MathUtils.clamp(space/this.unit/Math.max(1,count-1),.24,.49)
   anchor.x-=this.unit*(1.17+remaining*stride)
   anchor.z+=this.unit*(.05+(count-remaining-1)*.035)
   return anchor
  }
  let rect=el.getBoundingClientRect()
  return this.point(rect.x+rect.width/2-this.rect.x,rect.y+rect.height/2-this.rect.y)
 }
 shoe(){
  const el=this.felt.querySelector('.shoe')
  const remaining=+(this.felt.querySelector('[data-stock]')?.dataset.stock??el.dataset.remaining)
  const cut=Number(el.dataset.cutRemaining),capacity=this.rules.decks*52
  const station=this.felt.querySelector('.shoe-station').getBoundingClientRect()
  const x=station.left+station.width/2-this.rect.left
  const mobile=this.width<=700
  // Model the shoe in card widths. Cards rest on their long edges and lean
  // against the draw gate. The follower slides forward as the shoe empties.
  const pitch=thickness
  const length=Math.max(2.65,capacity*step+1.42),front=length/2
  const pack=this.pack=new T.Group()
  this.pieces.add(pack)
  pack.rotation.y=mobile?(this.top?-.22:-.42):-1.18
  pack.scale.setScalar(this.unit)
  pack.position.copy(this.point(mobile?this.width*.816:Math.min(x,this.width*.81),this.height*(mobile ? .219 : .284)))
  const black=mat(0x14171b,{shininess:55,specular:0x63676a})
  const brass=mat(0xc0924b,{shininess:45,specular:0xffdf9b})
  const glass=mat(0x90c0ca,{transparent:true,opacity:.15,shininess:82,specular:0xe1fcff,depthWrite:false,side:T.DoubleSide})
  const rim=flat({color:0xd1f6ff,transparent:true,opacity:.61})
  decal(pack,this.contact,2.19,(length+.21)*1.28,0,.015,0,.42)
  const base=box(pack,1.71,.15,length+.21,black,0,.083,0,.047)
  base.castShadow=true
  box(pack,1.705,.021,length+.2,brass,0,.102,0,.009)
  const ramp=new T.Group()
  pack.add(ramp)
  ramp.rotation.x=.13
  ramp.position.y=.21+front*Math.sin(.13)
  box(ramp,1.57,.075,length,black,0,-.036,0)
  // Fill the wedge under the ramp with smoked acrylic.
  const wedge=new T.Shape()
  wedge.moveTo(-front,0);wedge.lineTo(front,0)
  wedge.lineTo(front,.06+length*Math.sin(.13));wedge.lineTo(-front,.06)
  const support=mesh(pack,new T.ExtrudeGeometry(wedge,{depth:1.55,bevelEnabled:false}),mat(0x253139),-.775,.14,0)
  support.rotation.y=half
  const stack=new T.Group()
  ramp.add(stack)
  stack.position.z=front-.11
  stack.rotation.x=-lean
  const leaves=new T.InstancedMesh(new T.BoxGeometry(aspect,1,pitch*.98),mat(0xfff8e5),remaining)
  const transform=new T.Matrix4()
  for(let i=0;i<remaining;i++){
   transform.makeTranslation(0,.50+i*pitch*Math.tan(lean),-i*pitch)
   leaves.setMatrixAt(i,transform)
   leaves.setColorAt(i,new T.Color(i%4?'#f7f0dd':'#bfb7a7'))
  }
  leaves.castShadow=true;stack.add(leaves)
  // The front card is a movable mesh. Instance only the stock behind it.
  this.stock={leaves,remaining,cut,
   marker:box(stack,1.49,1.07,.019,mat(0xffb90e),0,0,0,.006)}
  this.stock.pusher=new T.Group()
  ramp.add(this.stock.pusher)
  const pusher=this.stock.pusher
  const follower=front-.11-remaining*step
  box(pusher,1.43,.94,.089,black,0,.413,follower-.32,.026).rotation.x=-lean
  const roller=mesh(pusher,new T.CylinderGeometry(.225,.225,1.28,36),black,0,.24,follower-.55)
  roller.rotation.z=half
  for(const side of [-1,1]){
   const rail=side*.79
   mesh(pusher,new T.CylinderGeometry(.222,.222,.046,36),brass,side*.55,.24,follower-.55).rotation.z=half
   box(ramp,.057,.99,length,glass,rail,.49,0)
   box(ramp,.045,.015,length,rim,rail,.99,0)
   box(ramp,.025,.018,length,rim,rail,.055,0)
   for(const end of [-1,1])box(ramp,.024,1,.024,rim,rail,.49,end*front)
  }
  box(ramp,1.58,.99,.049,glass,0,.49,-front)
  box(ramp,1.62,.015,.04,rim,0,.99,-front)
  // Arched thumb opening and a narrow slot above the projecting draw lip.
  const gate=new T.Shape()
  gate.moveTo(-.79,.04);gate.lineTo(-.34,.04);gate.lineTo(-.34,.44)
  gate.absarc(0,.44,.34,Math.PI,0,true)
  gate.lineTo(.34,.04);gate.lineTo(.79,.04);gate.lineTo(.79,1.04)
  gate.lineTo(-.79,1.04);gate.closePath()
  mesh(stack,new T.ExtrudeGeometry(gate,{depth:.06,bevelThickness:.012,bevelSize:.012,bevelSegments:3}),black,0,0,.046)
  for(const side of [-1,1]){
   box(stack,.32,.017,.012,brass,side*.56,.16,.119)
   for(const y of [.26,.89])mesh(stack,new T.CylinderGeometry(.032,.032,.018,16),brass,side*.68,y,.12).rotation.x=half
  }
  box(ramp,1.59,.048,.30,black,0,-.012,front+.04,.018)
  this.exit=ramp.localToWorld(v(0,.034,front-.056))
  // Orient the long edge toward the player at the slot. No in-plane
  // half-turn is needed to line up with the hand after extraction.
  this.exitRotation=ramp.getWorldQuaternion(new T.Quaternion()).multiply(new T.Quaternion().setFromEuler(new T.Euler(0,half,Math.PI,'YXZ')))
  this.feedAxis=v(-1,0,0).applyQuaternion(this.exitRotation)
  this.discardTray(+el.dataset.discarded)
 }
 // Route the card stock around a small circular lip. Arc length is preserved
 // as successive strips of the same two-sided card reach the flat outlet.
 extract(obj,travel){
  const center=.5-travel
  obj.visible=true
  obj.quaternion.copy(this.exitRotation)
  obj.position.copy(this.exit).addScaledVector(this.feedAxis,center*this.unit)
  if(travel>=1){this.flatten(obj);return}
  if(this.bent.has(obj)&&obj.userData.travel===travel)return
  obj.userData.travel=travel
  if(!this.bent.has(obj)){
   const surfaces=[obj.children[0],obj.children[2]]
   for(const side of surfaces)side.geometry=this.cardPlane.clone()
   obj.children[1].visible=false
   this.bent.set(obj,surfaces)
  }
  const src=this.cardPlane.attributes.position
  for(const side of this.bent.get(obj)){
   const sign=side===obj.children[0]?1:-1
   const dst=side.geometry.attributes.position
   for(let i=0;i<src.count;i++){
    const d=center-sign*src.getX(i),y=sign*src.getY(i)
    const [x,h]=stockPoint(d,y)
    dst.setXY(i,sign*(center-x),-sign*h)
   }
   dst.needsUpdate=true
   side.geometry.computeVertexNormals()
   side.geometry.computeBoundingSphere()
  }
 }
 flatten(obj){
  if(!this.bent.has(obj))return
  for(const side of this.bent.get(obj)){
   side.geometry.dispose()
   side.geometry=this.cardPlane
  }
  obj.children[1].visible=true
  this.bent.delete(obj)
 }
 feed(){
  const {leaves,remaining,cut,marker,pusher}=this.stock
  const pitch=thickness
  let released=0,next=this.frontCard,advance=1
  for(const {el,obj} of this.draws){
   const animation=el.getAnimations().find(a=>a.id==='deal')
   if(!animation){released++;continue}
   const p=animation.effect.getComputedTiming().progress??1
   if(p>=drawPhase){released++;continue}
   if(p>0){
    advance=p/drawPhase
    this.extract(obj,advance*travel)
    released++
   }else{
    obj.visible=false
    if(next===this.frontCard)next=obj
   }
  }
  const left=Math.max(0,remaining-released)
  this.frontCard.visible=false
  this.feedCard=next
  if(left){
   this.extract(next,0)
   // Keep the next sheet one thickness behind the moving sheet until
   // the follower has advanced. This also avoids coincident printed faces.
   next.position.addScaledVector(this.feedAxis,(1-advance)*step*this.unit)
  }
  leaves.count=Math.max(0,left-1)
  leaves.position.set(0,pitch*Math.tan(lean),-pitch).multiplyScalar(2-advance)
  pusher.position.z=(released+advance-1)*step
  const depth=(left-cut+1-advance)*pitch
  marker.visible=depth>0
  marker.position.set(0,.529+depth*Math.tan(lean),-depth+.011)
 }
 turn(obj,t){
  // Rotate around the long edge, raising the center only as much as
  // necessary for the lower edge to skim the felt.
  const roll=Math.PI*smooth(t)
  obj.position.y+=this.unit*.51*Math.sin(roll)
  obj.rotateZ(roll)
 }
 deliver(obj,p,angle,hidden){
  const t=clamp((p-drawPhase)/(1-drawPhase))
  const start=this.exit.clone().addScaledVector(this.feedAxis,(.5-travel)*this.unit)
  const target=obj.position.clone()
  obj.position.lerpVectors(start,target,1-(1-t)**2)
  const down=new T.Quaternion().setFromEuler(new T.Euler(0,angle,Math.PI,'YXZ'))
  obj.quaternion.slerpQuaternions(this.exitRotation,down,smooth(t/.42))
  if(!hidden)this.turn(obj,(t-.18)/.72)
 }
 discardTray(count){
  const tray=new T.Group()
  this.pieces.add(tray)
  const {width:w,height:h,unit}=this
  const guide=this.felt.closest('.play')?.querySelector('.starboard')
  const edge=w>=960&&guide?guide.getBoundingClientRect().right-this.rect.left:0
  const x=Math.max(w*.125,edge+unit*h/800*(this.top ? .88 : .79))
  tray.position.copy(this.point(x,h*(w<=700 ? .26 : .27)))
  tray.rotation.y=.22
  tray.scale.setScalar(unit)
  const black=mat(0x15191b,{shininess:62}),brass=mat(0xb38948)
  const glass=mat(0x78acba,{transparent:true,opacity:.18,depthWrite:false,side:T.DoubleSide})
  const rim=flat({color:0xd1f6ff,transparent:true,opacity:.55})
  decal(tray,this.contact,1.62,2.14,0,.012,0,.48)
  box(tray,1.25,.105,1.67,black,0,.06,0,.035).castShadow=true
  box(tray,1.25,.016,1.67,brass,0,.068,0,.007)
  box(tray,1.04,.008,1.46,mat(0x24383a),0,.114,0)
  const rise=Math.max(.53,Math.min(1.38,this.rules.decks*52*thickness*.85))
  for(const side of [-1,1]){
   box(tray,.05,rise,1.55,glass,side*.56,.12+rise/2,0)
   box(tray,.024,.016,1.55,rim,side*.56,.12+rise,0)
   for(const end of [-1,1])box(tray,.019,rise,.02,rim,side*.56,.12+rise/2,end*.765)
   box(tray,.22,.28,.052,black,side*.45,.25,.76,.016)
  }
  box(tray,1.12,rise,.045,glass,0,.12+rise/2,-.765)
  box(tray,1.12,.016,.025,rim,0,.12+rise,-.765)
  const n=this.sweep?this.sweep.base:count
  const stack=new T.InstancedMesh(new T.BoxGeometry(1,thickness,aspect),mat(0xffffff),Math.max(1,n,count))
  for(let i=0;i<stack.instanceMatrix.count;i++){
   stack.setMatrixAt(i,new T.Matrix4().makeTranslation(0,.12+(i+.5)*thickness,0))
   stack.setColorAt(i,new T.Color(i%4?0xf7efdc:0xbcb29b))
  }
  stack.castShadow=true;tray.add(stack)
  const top=mesh(tray,this.cardPlane,this.face(-1))
  this.bin={tray,stack,top,count,rise}
  this.fillTray(n)
 }
 fillTray(count){
  const {stack,top}=this.bin
  stack.count=count
  top.visible=count>0
  top.position.y=.12+count*thickness
 }
 collect(real){
  if(!this.bin||!this.inPlay.size||this.reduced.matches)return 0
  const cards=[...this.inPlay.values()].reverse().map(obj=>({obj,from:obj.position.clone(),rotation:obj.quaternion.clone()}))
  const duration=real?900:520
  this.sweep={cards,base:this.bin.count,start:performance.now(),duration}
  return duration
 }
 collectFrame(){
  if(!this.sweep)return false
  const {cards,base,start,duration}=this.sweep
  const {tray,count,rise}=this.bin
  const t=(performance.now()-start)/duration
  if(t>=1){
   for(const {obj} of cards)obj.removeFromParent()
   this.sweep=null
   this.fillTray(count)
   return false
  }
  const down=tray.quaternion.clone().multiply(new T.Quaternion().setFromAxisAngle(v(0,0,1),Math.PI))
  cards.forEach(({obj,from,rotation},i)=>{
   const p=clamp((t-.28*i/cards.length)/.72)
   const target=tray.localToWorld(v(0,.12+(base+i+.5)*thickness,0))
   const height=tray.position.y+(Math.max(rise,(base+cards.length)*thickness)+.36+i*.014)*this.unit
   obj.visible=true
   obj.position.lerpVectors(from,target,smooth(p/.81))
   obj.position.y=T.MathUtils.lerp(from.y,height,smooth(p/.47))+(target.y-height)*smooth((p-.81)/.19)
   obj.quaternion.slerpQuaternions(rotation,down,smooth((p-.14)/.6))
  })
  return true
 }
 chips(){
  const {felt,pieces,unit}=this
  this.picks=[];this.drops=[]
  const batches=new Map(),next=new Map()
  for(let el of felt.querySelectorAll('.chip-formation')){
   const button=el.closest('[data-chip-zone]'),clip=el.closest('.bet-chips,.chip-rack')
   if(!clip)continue
   const area=clip.getBoundingClientRect(),rack=clip.classList.contains('chip-rack')
   const towers=[...el.querySelectorAll('.chip-tower')]
   for(let t of towers){
    const rect=t.getBoundingClientRect(),cx=rect.x+rect.width/2
    const seats=el.closest('.seats')?.getBoundingClientRect()
    if(seats&&(cx<seats.left||cx>seats.right))continue
    if(cx<area.left||cx>area.right||rect.bottom<area.top||rect.top>area.bottom)continue
    const kind=[...t.classList].find(k=>colors[k.slice(5)])?.slice(5)
    const label=t.querySelector('.casino-chip').textContent,color=colors[kind]
    const count=+t.dataset.chipCount,empty=!count
    const size=Math.min(unit*.619,rect.width*800/this.height*(rack ? .91:1.08))
    const row=+t.dataset.stackRow
    let base
    if(rack){
     const mid=el.getBoundingClientRect()
     base=this.point(mid.x+mid.width/2-this.rect.x,this.height*(this.width<700 ? .876:.887))
     base.x+=(+t.style.getPropertyValue('--stack-x')-(+el.style.getPropertyValue('--formation-width')-1)/2)*size
     base.z-=row*size*.91
    }else{
     const anchor=el.getBoundingClientRect()
     const bottom=Math.min(anchor.bottom,area.bottom)
     base=this.point(cx-this.rect.x,bottom-this.rect.y-size*.33*this.height/800)
     base.z-=row*size*.91
    }
    const key=kind+empty
    if(!batches.has(key)){
     let materials=this.cached(key,()=>{
      const coat=edge=>shared(mat(0xffffff,{map:texture(chipArt(color,label,edge)),shininess:19,specular:0x33312a,transparent:empty,opacity:empty ? .5:1}))
      const face=coat(false)
      return [coat(true),face,face]
     })
     batches.set(key,{materials,items:[]})
    }
    let items=batches.get(key).items
    if(!empty)decal(pieces,this.chipContact,size*1.28,size*1.28,base.x,.72,base.z,.44)
    let identity=(rack?'rack':button?'bet':'live')+kind+':'+towers.indexOf(t)
    next.set(identity,count)
    for(let i=0;i<Math.max(1,count);i++){
     let matrix=new T.Matrix4().makeRotationY(empty||i===count-1?half:i*1.78)
     matrix.scale(v(size,size,size));matrix.setPosition(base.x+Math.sin(i*9)*.39,1+size*.085*(i+.5),base.z+Math.cos(i*3)*.39)
     items.push({button,matrix,fall:!empty&&this.lastChips.size&&i>=(this.lastChips.get(identity)??0)&&!this.reduced.matches})
    }
   }
  }
  this.lastChips=next
  for(let {materials,items} of batches.values()){
   const group=new T.InstancedMesh(this.chipGeo,materials,items.length)
   group.frustumCulled=false;group.castShadow=!materials[0].transparent;group.receiveShadow=true
   items.forEach(({matrix,fall},i)=>{
    group.setMatrixAt(i,matrix)
    if(fall)this.drops.push({group,matrix,i,start:performance.now()})
   })
   group.userData.buttons=items.map(item=>item.button)
   pieces.add(group);this.picks.push(group)
  }
 }
 drag(button,x,y,count){
  const group=this.dragged
  if(!button||!this.felt.isConnected||!this.picks){
   if(group.children.length){group.clear();this.requestFrame()}
   return false
  }
  const rect=this.felt.getBoundingClientRect()
  if(!group.children.length||group.children.length!==Math.min(20,count)){
   group.clear()
   const batch=this.picks.find(b=>b.userData.buttons.includes(button))
   if(!batch)return false
   const size=this.unit*.619
   for(let i=0;i<Math.min(20,count);i++){
    let chip=mesh(group,this.chipGeo,batch.material,0,i*size*.085,0)
    chip.castShadow=true;chip.scale.setScalar(size);chip.rotation.y=i===Math.min(20,count)-1?half:i
   }
  }
  this.point(x-rect.x,y-rect.y)
  this.ray.ray.intersectPlane(new T.Plane(up,-38),group.position)
  this.requestFrame()
  return true
 }
 requestFrame(){if(!this.pending)this.pending=requestAnimationFrame(this.frame)}
 pick(x,y){
  if(!this.felt?.isConnected||!this.picks||this.dirty)return
  const rect=this.felt.getBoundingClientRect()
  this.ray.setFromCamera({x:2*(x-rect.x)/rect.width-1,y:1-2*(y-rect.y)/rect.height},this.camera)
  const hit=this.ray.intersectObjects(this.picks,false)[0]
  return hit?.object.userData.buttons[hit.instanceId]
 }
 rebuild(){
  let {felt,pieces,unit}=this
  // DOM updates (including the shoe counter) must not replace moving cards.
  for(const obj of this.inPlay.values())obj.removeFromParent()
  this.frontCard?.removeFromParent()
  for(const {obj} of this.sweep?.cards||[])obj.removeFromParent()
  clear(pieces)
  this.shoe();this.chips()
  this.cards=[]
  const live=new Map()
  const draws=[...felt.querySelectorAll('[data-draw-order]')].sort((a,b)=>a.dataset.drawOrder-b.dataset.drawOrder)
  for(const el of draws){
   if(this.inPlay.has(el.dataset.card))continue
   const card=this.frontCard||this.card(pieces,-1,unit)
   this.inPlay.set(el.dataset.card,card)
   this.frontCard=null
  }
  this.frontCard??=this.card(pieces,-1,unit)
  pieces.add(this.frontCard)
  for(const el of felt.querySelectorAll('[data-card],.intro .fan>.card,.shuffle-scene>.card')){
   const fan=el.closest('.fan'),shuffle=el.closest('.shuffle-scene')
   const id=el.dataset.face!=null?Number(el.dataset.face):el.classList.contains('back')?-1:0
   const index=[...el.parentElement.children].indexOf(el)
   const dealer=el.dataset.owner==='dealer'
   const depth=dealer?10+index:fan&&index===1?3:index
   const size=unit,key=el.dataset.card
   const obj=this.inPlay.get(key)||this.card(pieces,id,size)
   pieces.add(obj)
   obj.scale.setScalar(unit)
   obj.children[0].material=this.face(id)
   if(key)live.set(key,obj)
   if(el.classList.contains('shuffle-cut'))obj.children[0].material=this.cached('cut',()=>mat(0xffc327))
   const shade=decal(pieces,this.contact,size*1.28,size*1.82,0,.65,0,.32)
   const angle=fan?(1-index)*.43:-parseFloat(el.style.getPropertyValue('--card-angle')||0)*Math.PI/180
   this.cards.push({el,obj,shade,angle,depth,shuffle,fan,dealer,id})
  }
  for(const [key,obj] of this.inPlay)if(!live.has(key))this.flatten(obj)
  this.inPlay=live
  this.draws=draws.map(el=>({el,obj:live.get(el.dataset.card)}))
  this.frontCard.scale.setScalar(unit)
  if(this.sweep){
   for(const {obj} of this.sweep.cards)pieces.add(obj)
  }
 }
 update(){
  // Follow the deal timeline used for sounds, flips and control locking.
  let running=this.collectFrame()
  this.feed()
  for(const {el,obj,shade,depth,angle,shuffle,fan,dealer,id} of this.cards){
   let animation=el.getAnimations()[0],p=animation?.effect.getComputedTiming().progress??1
   if(animation?.playState==='running')running=true
   const seats=el.closest('.seats')?.getBoundingClientRect()
   const bounds=el.getBoundingClientRect()
   const clipped=seats&&!animation&&(bounds.right<=seats.left||bounds.left>=seats.right)
   if(animation?.id==='deal'&&p<drawPhase){
    shade.visible=false
    continue
   }
   this.flatten(obj)
   const visible=!clipped&&(!animation||Number(getComputedStyle(el).opacity)>.045)
   obj.visible=shade.visible=visible
   if(!visible)continue
   const pos=this.position(el)
   if(fan)pos.z-=this.height<800?56:40
   if(dealer&&this.top)pos.z+=13
   // Sliding an existing hand (e.g. on split) stays on the table.
   obj.position.copy(pos)
   obj.position.y=Math.max(1,1.3+depth*.85)+(shuffle?16:0)
   const reveal=animation?.id==='reveal'
   obj.rotation.set(0,angle,reveal||id<0?Math.PI:0,'YXZ')
   if(reveal)this.turn(obj,p)
   if(animation?.id==='deal')this.deliver(obj,p,angle,id<0)
   if(shuffle){
    const matrix=new DOMMatrix(getComputedStyle(el).transform)
    obj.rotation.y=-Math.atan2(matrix.b,matrix.a)
   }
   shade.position.set(obj.position.x,.62,obj.position.z)
   shade.material.opacity=.32*Math.exp(-obj.position.y/8)
   shade.rotation.order='YXZ';shade.rotation.y=obj.rotation.y
  }
  const now=performance.now()
  this.drops=this.drops.filter(({group,matrix,i,start})=>{
   const t=Math.min(1,(now-start)/210),m=matrix.clone()
   m.elements[13]+=26*(1-t)**2+3*Math.abs(Math.sin(2*Math.PI*t))*(1-t)
   group.setMatrixAt(i,m);group.instanceMatrix.needsUpdate=true
   return t<1
  })
  this.pack.visible=!this.felt.querySelector('.shuffle-scene')||Number(getComputedStyle(this.felt.querySelector('.shoe-pack')).opacity)>.5
  if(!this.pack.visible)this.feedCard.visible=false
  return running||this.drops.length>0
 }
 draw(){
  this.pending=0
  if(!this.felt.isConnected)return
  try{
   this.rect=this.felt.getBoundingClientRect()
   if(this.layoutDirty){this.layout();this.layoutDirty=false}
   if(this.dirty){this.rebuild();this.dirty=false}
   let moving=this.update()
   this.renderer.render(this.world,this.camera)
   if(moving)this.pending=requestAnimationFrame(this.frame)
  }catch(error){console.error('Table render failed',error);this.fallback()}
 }
}
let table
export function mount(felt,view,rules){
 if(!felt||view==='classic')return
 try{
  table??=new Table()
  table.mount(felt,view,rules)
 }catch(error){
  felt.dataset.graphics='unavailable'
  console.warn('Using classic table',error)
 }
}
export function collect(...args){return table?.collect(...args)}
export function pick(x,y){return table?.pick(x,y)}
export function drag(...args){return table?.drag(...args)}
