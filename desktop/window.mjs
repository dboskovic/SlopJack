const {core,window:windows}=window.__TAURI__
const win=windows.getCurrentWindow()
const mac=navigator.platform.startsWith('Mac')
document.documentElement.classList.add('desktop',mac?'mac':'windows')
const bar=document.createElement('div')
bar.className='window-chrome'
bar.innerHTML='<div class="grip" data-tauri-drag-region></div>'
if(!mac){
 for(const [name,glyph,action] of [['Minimize','─','minimize'],['Maximize or restore','□','toggleMaximize'],['Close','×','close']]){
  const button=document.createElement('button')
  button.type='button'
  button.setAttribute('aria-label',name)
  button.title=name
  button.textContent=glyph
  button.onclick=()=>win[action]()
  bar.append(button)
 }
}
document.body.prepend(bar)
const workerURL=URL.createObjectURL(new Blob([SLOPJACK_WORKER],{type:'text/javascript'}))
window.slopJackDesktop={
 worker:()=>new Worker(workerURL),
 request:(path,payload)=>core.invoke('practice',{path,payload:payload??null})
}
document.addEventListener('click',async event=>{
 if(!event.target.closest('a[download]'))return
 event.preventDefault()
 try{await core.invoke('export_database')}
 catch{document.querySelector('#alert').textContent='Could not save the SQLite copy.'}
})
try{
 await import('../app.mjs')
}catch(error){
 console.error(error)
 document.querySelector('#alert').textContent='SlopJack could not load. Check local storage and reopen the app.'
}
