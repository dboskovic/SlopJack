import json, sqlite3, sys, webbrowser, os, threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from contextlib import closing

root = Path(__file__).resolve().parent
db = os.getenv('FELT_DB', str(root / 'practice.sqlite'))
with closing(sqlite3.connect(db)) as c:
    c.executescript("""
    CREATE TABLE IF NOT EXISTS rounds(id TEXT PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, session TEXT, rules TEXT, dealer TEXT, running INTEGER);
    CREATE TABLE IF NOT EXISTS hands(round_id TEXT, position INTEGER, seat INTEGER, cards TEXT, bet REAL, net REAL, PRIMARY KEY(round_id, position));
    CREATE TABLE IF NOT EXISTS decisions(round_id TEXT, step INTEGER, seat INTEGER, cards TEXT, situation TEXT, up INTEGER, running INTEGER, true_count REAL, guided INTEGER, action TEXT, book TEXT, target TEXT, odds TEXT, PRIMARY KEY(round_id, step));
    CREATE TABLE IF NOT EXISTS simulations(id TEXT PRIMARY KEY, created TEXT DEFAULT CURRENT_TIMESTAMP, rules TEXT, results TEXT);
    CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY, data TEXT);
    """)

def history(c):
    def rows(sql):
        return [dict(x) for x in c.execute(sql)]
    return dict(summary=rows("SELECT count(*) hands, sum(net) net,sum(net>0) wins,sum(net<0) losses, (SELECT sum(round(h.net * coalesce(json_extract(r.rules, '$.wager'),0) * 100)) FROM hands h JOIN rounds r ON r.id=h.round_id) cash_net FROM hands")[0],
        accuracy=rows('SELECT guided,count(*) n,sum(action=target) correct,sum(action=book) standard FROM decisions GROUP BY guided'),
        mistakes=rows('SELECT situation,up,action,target,count(*) n FROM decisions WHERE action!=target GROUP BY situation,up,action,target ORDER BY n DESC LIMIT 6'),
        rounds=rows('SELECT rowid, * FROM rounds ORDER BY rowid DESC LIMIT 100'),
        hands=rows('SELECT * FROM hands WHERE round_id IN (SELECT id FROM rounds ORDER BY rowid DESC LIMIT 100) ORDER BY position'),
        decisions=rows('SELECT * FROM decisions WHERE round_id IN (SELECT id FROM rounds ORDER BY rowid DESC LIMIT 100) ORDER BY step'),
        sims=rows('SELECT * FROM simulations ORDER BY rowid DESC LIMIT 20'))

def recent(c):
    hands=[dict(x) for x in c.execute('SELECT h.* FROM hands h JOIN rounds r ON r.id=h.round_id ORDER BY r.rowid DESC,h.position DESC LIMIT 200')][::-1]
    ids=list(dict.fromkeys(h['round_id'] for h in hands))
    if not ids: return dict(rounds=[],hands=[],decisions=[])
    marks=','.join('?' for _ in ids)
    return dict(hands=hands,
        rounds=[dict(x) for x in c.execute(f'SELECT * FROM rounds WHERE id IN ({marks}) ORDER BY rowid DESC',ids)],
        decisions=[dict(x) for x in c.execute(f'SELECT * FROM decisions WHERE round_id IN ({marks}) ORDER BY step',ids)])

def store_round(c,p):
    k=p['id']
    if c.execute('INSERT OR IGNORE INTO rounds(id,session,rules,dealer,running,created) VALUES(?,?,?,?,?,coalesce(?,CURRENT_TIMESTAMP))',(k,p['session'],json.dumps(p['r']),json.dumps(p['dealer']),p['count'],p.get('created'))).rowcount:
        for i,h in enumerate(p['hands']):
            c.execute('INSERT INTO hands VALUES(?,?,?,?,?,?)',(k,i,h['seat'],json.dumps(h['cards']),h['bet'],h['net']))
        for i,d in enumerate(p['log']):
            analysis=dict(rows=d['odds'],hiLo=d.get('hiLo'),grade=d.get('grade'),moves=d.get('moves'))
            c.execute('INSERT INTO decisions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',(k,i,d['seat'],json.dumps(d['cards']),d['label'],d['d'],d['count'],d['tc'],d['guided'],d['action'],d['book'],d['best'],json.dumps(analysis)))

class Handler(BaseHTTPRequestHandler):
    def reply(self, data, mime='application/json'):
        if not isinstance(data,bytes):
            data=json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Content-Type',mime)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(data)
    def do_GET(self):
        if self.path in ('/','/Felt.html','/app.mjs','/table3d.js','/worker.mjs','/engine.mjs','/bank.mjs','/performance.mjs','/coach.mjs','/presentation.mjs','/style.css','/bust.mp3'):
            f=root/('index.html' if self.path=='/' else self.path[1:])
            return self.reply(f.read_bytes(),{'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.mp3':'audio/mpeg'}[f.suffix]+'; charset=utf-8')
        with closing(sqlite3.connect(db)) as c:
            c.row_factory=sqlite3.Row
            if self.path=='/recent': return self.reply(recent(c))
            if self.path=='/history': return self.reply(history(c))
            if self.path=='/settings':
                p=c.execute('SELECT data FROM preferences').fetchone()
                return self.reply(json.loads(p[0]) if p else {})
            if self.path=='/practice.sqlite':
                return self.reply(c.serialize(),'application/octet-stream')
        self.send_error(404)
    def do_POST(self):
        if self.headers.get('Content-Type')!='application/json' or self.headers.get('Origin')!='http://'+self.headers['Host']:
            return self.send_error(403)
        try:
            p=json.loads(self.rfile.read(min(5000000,int(self.headers['Content-Length']))))
            j=json.dumps
            with closing(sqlite3.connect(db)) as c, c:
                if self.path=='/settings':
                    c.execute('INSERT OR REPLACE INTO preferences VALUES(1,?)',(j(p),))
                    for record in p.get('pendingRounds',[]): store_round(c,record)
                elif self.path=='/simulation':
                    c.execute('INSERT OR IGNORE INTO simulations(id,rules,results) VALUES(?,?,?)',(p['id'],j(p['r']),j(p['results'])))
                elif self.path=='/round':
                    store_round(c,p)
                else: return self.send_error(404)
            self.reply(True)
        except Exception as e:
            self.send_error(400,str(e))

if __name__=='__main__':
    server=ThreadingHTTPServer(('127.0.0.1',int(sys.argv[1]) if len(sys.argv)>1 else 8765),Handler)
    url='http://127.0.0.1:'+str(server.server_port)
    print('Felt is running at',url,flush=True)
    if '--open' in sys.argv: threading.Timer(.3,webbrowser.open,args=[url]).start()
    server.serve_forever()
