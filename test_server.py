import os, json, tempfile, io, sqlite3
with tempfile.TemporaryDirectory() as tmp:
    os.environ['SLOPJACK_DB']=tmp+'/db'
    from server import Handler
    h=Handler.__new__(Handler)
    replies=[]
    h.reply=lambda data,*args:replies.append(data)
    def post(path,p):
        b=json.dumps(p).encode()
        h.headers={'Host':'localhost','Origin':'http://localhost','Content-Type':'application/json','Content-Length':str(len(b))}
        h.path=path
        h.rfile=io.BytesIO(b)
        h.do_POST()
    p=dict(id='a',session='s',r={},dealer=[6,9],count=0,hands=[dict(seat=1,cards=[9,8],bet=1,net=1)],log=[dict(seat=1,cards=[9,8],label='Hard 19',d=7,count=0,tc=0,guided=False,action='Stand',book='Stand',best='Stand',odds=[])])
    post('/round',p)
    post('/round',p)
    post('/simulation',dict(id='test',r={},results={}))
    h.path='/history'
    h.do_GET()
    assert replies[-1]['summary']['hands']==1 and replies[-1]['accuracy'][0]['correct']==1
    p['id']='cash-round'
    p['r']={'wager':25}
    p['hands'][0]['net']=1.5
    post('/round',p)
    post('/round',p)
    h.path='/history'
    h.do_GET()
    assert replies[-1]['summary']['hands']==2
    assert replies[-1]['summary']['cash_net']==3750
    account=dict(chips=1250,balance=5000,debt=10000,committed=2500)
    post('/settings',dict(bank=account,minBet=25,maxBet=1000,wager=50))
    h.path='/settings'
    h.do_GET()
    assert replies[-1]['bank']==account and replies[-1]['wager']==50
    p['id']='checkpoint-round'
    p['log'][0].update(hiLo={'available':True,'best':'Stand','rows':[{'move':'Stand','ev':0.1}],'trials':30000},grade='count',moves=['Hit','Stand'])
    p['hands'][0]['net']=-1
    checkpoint=dict(bank=account,game={'session':'s','shoe':{'cards':[1,2,3],'count':2},'round':{'done':True}},pendingRounds=[p])
    post('/settings',checkpoint)
    post('/settings',checkpoint)
    h.path='/history'
    h.do_GET()
    assert replies[-1]['summary']['hands']==3
    assert replies[-1]['summary']['cash_net']==1250
    analysis=json.loads(next(d for d in replies[-1]['decisions'] if d['round_id']=='checkpoint-round')['odds'])
    assert analysis['hiLo']['best']=='Stand' and analysis['grade']=='count'
    h.path='/settings'
    h.do_GET()
    assert replies[-1]['game']==checkpoint['game']
    # Preferences and the settled-round outbox must commit or roll back together.
    h.send_error=lambda code,*args:replies.append({'error':code})
    post('/settings',dict(bank={'chips':999999},pendingRounds=[dict(id='invalid',session='s',r={},dealer=[],count=0)]))
    assert replies[-1]['error']==400
    h.path='/settings'
    h.do_GET()
    assert replies[-1]['bank']==account
    h.path='/bank.mjs'
    h.do_GET()
    assert b'export function buyChips' in replies[-1]
    h.path='/practice.sqlite'
    h.do_GET()
    con=sqlite3.connect(':memory:')
    con.deserialize(replies[-1])
    assert con.execute('pragma integrity_check').fetchone()[0]=='ok'
    # The strip is capped by hands, rather than by rounds; a round can split across the boundary.
    for i in range(205):
        p['id']=f'history-{i}'
        p['hands']=[dict(seat=1,cards=[9,8],bet=1,net=1)]
        if i==6: p['hands']*=4
        p['r']={'wager':25,'handDecisions':[[0]]*len(p['hands'])}
        post('/round',p)
    h.path='/recent'
    h.do_GET()
    recent=replies[-1]
    assert len(recent['hands'])==200 and len(recent['rounds'])==199
    assert recent['hands'][0]['round_id']=='history-6' and recent['hands'][0]['position']==2
    assert recent['hands'][-1]['round_id']=='history-204'
    assert len(recent['decisions'])==199
    assert json.loads(recent['rounds'][-1]['rules'])['handDecisions']==[[0]]*4
    h.path='/performance.mjs'
    h.do_GET()
    assert b'performanceSummary' in replies[-1]
    print('SQL history, last 200 hands and export passed')
