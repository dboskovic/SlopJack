import * as T from 'three'
import {paint,chipArt,cardArt,fabric,lounge} from './art.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const half=Math.PI/2,up=new T.Vector3(0,1,0),floor=new T.Plane(up,0)
const colors={ivory:'#efe4c8',red:'#bd2527',green:'#128052',black:'#24232d',purple:'#78459e',gold:'#bf8421',blue:'#3163aa',bronze:'#a76136',silver:'#9aadb8',gray:'#67647a',copper:'#ad5933'}
const v=(x,y,z)=>new T.Vector3(x,y,z)
const mat=(color,opts)=>new T.MeshPhongMaterial({color,...opts})
const flat=opts=>new T.MeshBasicMaterial(opts)
function texture(canvas){
 const tex=new T.CanvasTexture(canvas)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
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
function shadowMap(){
 return paint(256,256,c=>{
  const g=c.createRadialGradient(128,128,4,128,128,128)
  for(let [p,a] of [[0,.95],[.53,.84],[.7,.52],[.9,.08],[1,0]])g.addColorStop(p,'rgba(0,8,6,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,256,256)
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
  this.renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'})
  this.renderer.shadowMap.enabled=true
  this.renderer.shadowMap.type=T.PCFSoftShadowMap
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
  key.shadow.bias=-.00012;key.shadow.normalBias=.9
  this.world.add(key)
  const light=new T.PointLight(0xfff7e3,435000,2300)
  light.position.set(80,610,170);this.world.add(light)
  this.maps=new Map()
  this.shadow=shared(texture(shadowMap()))
  this.paper=shared(mat(0xede6cf,{shininess:12}))
  this.cardBody=shared(new RoundedBoxGeometry(1,.006,1.42,1,.003))
  let cardPlane=new T.PlaneGeometry(1,1.42,12,16)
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
  renderer.setPixelRatio(Math.min(2,devicePixelRatio,2400/w))
  renderer.setSize(w,h,false)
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
  const center=this.point(w/2,h*(w<701 ? .365:top ? .347:.341)),printWidth=Math.min(top?556:745,width*1.45)
  if(felt.classList.contains('live'))decal(room,texture(imprint(this.rules)),printWidth,printWidth*.154,0,.5,center.z,felt.querySelector('.result-slot') ? .23:.86)
  else decal(room,texture(imprint(this.rules)),printWidth*.8,printWidth*.123,0,.5,this.point(w/2,h*.485).z,.85)
  const line=paint(2048,256,(c,W,H)=>{
   c.strokeStyle='#d9bf82'
   for(let y of [235,247]){
    c.lineWidth=y===235?4:2;c.beginPath();c.moveTo(0,y-195);c.quadraticCurveTo(W/2,y+195,W,y-195);c.stroke()
   }
  })
  decal(room,texture(line),width*2,102,0,.4,this.point(w/2,h*.743).z-45,.71)
  this.unit=Math.min(top?72:96,Math.max(68,2*width/10))
  if(w>980&&felt.classList.contains('live')&&!felt.querySelector('.seat:nth-child(2)')){
   const medallion=texture(paint(384,384,c=>{
    c.translate(192,192);c.strokeStyle=c.fillStyle='#d4b67e'
    for(let r of [155,165]){
     c.lineWidth=r===155?3:5;c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke()
    }
    c.font='130px Georgia';c.fillText('♠',0,-12)
    c.font='bold 30px Georgia';c.fillText('F E L T',0,83)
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
  let rect=el.getBoundingClientRect()
  return this.point(rect.x+rect.width/2-this.rect.x,rect.y+rect.height/2-this.rect.y)
 }
 shoe(){
  let el=this.felt.querySelector('.shoe'),{unit,pieces}=this
  const rem=Number(el.dataset.remaining),cut=Number(el.dataset.cutRemaining)
  let center=this.position(el),size=Math.min(unit,el.offsetWidth*800/this.height*1.1)
  if(!this.top)center.z+=this.width<700?20:36
  if(this.width>=700)center=this.point(this.width*.138,this.height*(this.top ? .34:.355))
  let pack=new T.Group()
  pack.position.copy(center);pack.rotation.y=.25;pack.scale.setScalar(size);pieces.add(pack)
  if(this.width>=700){
   size=Math.min(size,114/(.65+this.rules.decks*52*.00476*.85))
   pack.scale.setScalar(size)
  }
  let height=rem*.00476
  decal(pack,this.shadow,2.2,2.65,.12,.65/size,.15,.85)
  box(pack,1.21,.085,1.63,mat(0x161b1b),0,.053,0,.04)
  box(pack,1.19,.018,1.61,mat(0xc9a265),0,.08,0)
  let leaves=new T.InstancedMesh(new T.BoxGeometry(1,.0045,1.42),mat(0xf8efdc),rem)
  let matrix=new T.Matrix4()
  for(let i=0;i<rem;i++){
   matrix.makeTranslation(0,.1+i*.00476,0)
   leaves.setMatrixAt(i,matrix)
   leaves.setColorAt(i,new T.Color(i%3?'#f3efe5':'#cfc9b8'))
  }
  leaves.castShadow=true;pack.add(leaves)
  if(rem){
   box(pack,1.05,.019,1.48,mat(0xffb20d),0,.102+Math.min(cut,rem)*.00476,0)
   if(rem>cut)this.card(pack,-1,1).position.y=height+.109
  }
  let glass=mat(0xb0f5ff,{transparent:true,opacity:.102,shininess:90,specular:0xffffff,depthWrite:false,side:T.DoubleSide})
  let rim=flat({color:0xcbf6ff,opacity:.59,transparent:true})
  const wall=Math.max(.56,this.rules.decks*52*.00476+.1)
  for(let side of [-1,1]){
   box(pack,.044,wall,1.55,glass,side*.56,.09+wall/2,0)
   box(pack,.043,.014,1.55,rim,side*.56,.09+wall,0)
   box(pack,.018,wall,.018,rim,side*.56,.085+wall/2,.78)
  }
  box(pack,1.14,wall,.035,glass,0,.09+wall/2,-.77)
  box(pack,1.14,.015,.025,rim,0,.09+wall,-.77)
  box(pack,1.14,.24,.04,glass,0,.21,.77)
  box(pack,1.14,.012,.04,rim,0,.33,.77)
  this.pack=pack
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
    const height=Math.max(1,count)*size*.085
    if(!empty){
     decal(pieces,this.shadow,size*1.65,size*1.65,base.x+size*.06,.72,base.z+size*.06,.86)
     decal(pieces,this.shadow,size*1.41,size*1.4,base.x+height*.26,.78,base.z+height*.34,.55)
    }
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
  clear(pieces)
  this.shoe();this.chips()
  this.cards=[]
  for(const el of felt.querySelectorAll('[data-card],.intro .fan>.card,.shuffle-scene>.card')){
   const fan=el.closest('.fan'),shuffle=el.closest('.shuffle-scene')
   const id=el.dataset.face!=null?Number(el.dataset.face):el.classList.contains('back')?-1:0
   const index=[...el.parentElement.children].indexOf(el)
   const dealer=el.dataset.owner==='dealer'
   const depth=dealer&&index>=2?10-index:dealer?10+index:fan&&index===1?3:index
   let size=Math.min(unit,el.offsetWidth*800/this.height*(dealer?1.44:1.25))
   if(fan)size=unit*(this.top?1.06:1.09)
   const obj=this.card(pieces,id,size)
   if(el.classList.contains('shuffle-cut'))obj.children[0].material=this.cached('cut',()=>mat(0xffc327))
   const shade=decal(pieces,this.shadow,size*1.53,size*1.96,0,.65,0,.79)
   const angle=fan?(1-index)*.43:-parseFloat(el.style.getPropertyValue('--card-angle')||0)*Math.PI/180
   this.cards.push({el,obj,shade,angle,depth,shuffle,fan,dealer})
  }
 }
 update(){
  // Follow the deal timeline used for sounds, flips and control locking.
  let running=false
  for(const {el,obj,shade,depth,angle,shuffle,fan,dealer} of this.cards){
   let animation=el.getAnimations()[0],p=animation?.effect.getComputedTiming().progress??1
   if(animation?.playState==='running')running=true
   const flip=el.querySelector('.dealer-hole-back')
   const seats=el.closest('.seats')?.getBoundingClientRect()
   const bounds=el.getBoundingClientRect()
   const clipped=seats&&!animation&&(bounds.right<=seats.left||bounds.left>=seats.right)
   const visible=!clipped&&(!animation||Number(getComputedStyle(el).opacity)>.045)
   obj.visible=shade.visible=visible
   if(!visible)continue
   let pos=this.position(el)
   if(fan)pos.z-=this.height<800?56:40
   if(dealer&&this.top)pos.z+=13
   const lift=flip?Math.sin(p*Math.PI)*obj.scale.x*.56:shuffle?16:Math.sin(p*Math.PI)*20
   obj.position.copy(pos);obj.position.y=1.3+depth*1.17+lift
   obj.rotation.set(0,angle,flip?Math.PI*(1-p):0,'YXZ')
   if(shuffle){
    const matrix=new DOMMatrix(getComputedStyle(el).transform)
    obj.rotation.y=-Math.atan2(matrix.b,matrix.a)
   }
   if(dealer&&depth<0)obj.position.y=1
   shade.position.set(pos.x+4+lift*.26,.62,pos.z+6+lift*.3)
   shade.material.opacity=.8-lift*.008;shade.rotation.order='YXZ';shade.rotation.y=obj.rotation.y
  }
  const now=performance.now()
  this.drops=this.drops.filter(({group,matrix,i,start})=>{
   const t=Math.min(1,(now-start)/210),m=matrix.clone()
   m.elements[13]+=26*(1-t)**2+3*Math.abs(Math.sin(2*Math.PI*t))*(1-t)
   group.setMatrixAt(i,m);group.instanceMatrix.needsUpdate=true
   return t<1
  })
  if(this.felt.querySelector('.shuffle-scene'))this.pack.visible=Number(getComputedStyle(this.felt.querySelector('.shoe-pack')).opacity)>.5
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
export function pick(x,y){return table?.pick(x,y)}
export function drag(...args){return table?.drag(...args)}
