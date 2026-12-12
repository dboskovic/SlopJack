// Stage only game assets. Never package the checkout or a player's saves.
import {build} from 'esbuild'
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises'
const output='dist/ui'
await mkdir(output,{recursive:true})
for(const file of ['bust.mp3','table3d.js','style.css','THREE-LICENSE.txt']){
 await copyFile(file,output+'/'+file)
}
const html=await readFile('index.html','utf8')
await writeFile(output+'/index.html',html.replace('<header>', '<link rel=stylesheet href=window.css><header>').replace('src=app.mjs','src=desktop.js'))
// Blob workers work on both system webviews, including custom URL schemes.
const worker=await build({entryPoints:['worker.mjs'],bundle:true,minify:true,write:false})
await build({entryPoints:['desktop/window.mjs'],bundle:true,minify:true,format:'esm',
 target:['safari17','chrome115'],outfile:output+'/desktop.js',
 define:{SLOPJACK_WORKER:JSON.stringify(worker.outputFiles[0].text)}})
await copyFile('desktop/window.css',output+'/window.css')
