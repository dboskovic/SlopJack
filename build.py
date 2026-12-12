from pathlib import Path
import base64, sqlite3, json, re
def read(f):return Path(f).read_text()
db=sqlite3.connect(':memory:')
db.executescript('PRAGMA page_size=4096; CREATE TABLE snapshot(data TEXT NOT NULL);')
for name,fields in dict(rounds='id session created rules dealer running',hands='round_id position seat cards bet net',decisions='round_id step seat cards situation up running true_count guided action book target odds',simulations='id created rules results').items():
    columns=', '.join(f"json_extract(value,'$.{f}') AS {f}" for f in fields.split())
    key='sims' if name=='simulations' else name
    db.execute(f"CREATE VIEW {name} AS SELECT {columns} FROM snapshot,json_each(snapshot.data,'$.{key}')")
assert len(db.serialize())==8192
page=base64.b64encode(db.serialize()[:4096]).decode()
engine=read('engine.mjs').replace('export ','')
worker=engine+'\nself.'+read('worker.mjs').split('\n',1)[1]
app=read('app.mjs').split('\n',1)[1].replace("location.protocol==='file:'","true").replace("new Worker('./worker.mjs',{type:'module'})","new Worker(workerURL)").replace("offline?'Stored in this browser'","offline?'SQLite · This browser'").replace("offline?'':'<a href=",'''offline?\x60<a href="${download()}" download="practice.sqlite">Download SQLite ↓</a>\x60:'<a href=''')
app=app.replace("const bustSoundURL='./bust.mp3'",'const bustSoundURL='+json.dumps('data:audio/mpeg;base64,'+base64.b64encode(Path('bust.mp3').read_bytes()).decode()))
bank=read('bank.mjs').replace('export ','')
app=re.sub(r"^import .*\n",'',app,flags=re.M)
performance=read('performance.mjs').replace('export ','')
coach=read('coach.mjs').replace('export ','')
presentation=read('presentation.mjs').replace('export ','')
js=bank+'\n'+presentation+'\n'+coach+'\n'+performance+'\n'+engine+'\nconst workerURL=URL.createObjectURL(new Blob(['+json.dumps(worker)+'],{type:"text/javascript"}))\n'+read('offline.js').replace('BASEPAGE',page)+'\n'+app
scene='/*'+read('THREE-LICENSE.txt')+'*/'+read('table3d.js').replace('</script','<\\/script')
Path('SlopJack.html').write_text(read('index.html').replace('<script src=table3d.js></script>','<script>'+scene+'</script>').replace('<link rel=stylesheet href=style.css>','<style>'+read('style.css')+'</style>').replace('<script type=module src=app.mjs></script>','<script type=module>'+js+'</script>'))
