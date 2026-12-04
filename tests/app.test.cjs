// 単体テスト: node --test tests/*.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
new vm.Script(script);
// 起動処理(boot)の手前までを読み込み、保存領域は差し替える
function app(){
 const c=vm.createContext({console,setTimeout,clearTimeout,URL,Blob,document:{addEventListener(){},visibilityState:'visible'},addEventListener(){},localStorage:{getItem(){return ''},setItem(){}}});
 vm.runInContext(script.slice(0,script.indexOf('\nboot();')),c);
 const run=x=>vm.runInContext(x,c);
 run("setKB(KB_DEFAULT,false);toast=()=>{};var __db={records:{},meta:{}},__fail=false;tx=async(store,mode,fn)=>{if(__fail&&store==='records'&&mode==='readwrite')throw Error('quota');const m=__db[store],c=v=>JSON.parse(JSON.stringify(v));const q=fn({getAll:()=>({result:Object.values(m).map(c)}),get:k=>({result:m[k]===undefined?undefined:c(m[k])}),put:(v,k)=>{m[k??v.id]=c(v);return{};},delete:k=>{delete m[k];return{};}});return q&&q.result;};");
 return run;
}
const pick="const pick=(r,fid,label)=>{const f=feat(fid);r.obs[fid]={s:'v',v:f.opts.find(o=>o.label===label).id};};";

test('標準の基準は検証を通り、参照に欠けがない',()=>{const run=app();
 assert.equal(run('validKB(KB_DEFAULT)'),true);
 assert.equal(run("KB.rules.every(r=>r.id&&r.k.length===1)"),true);
 assert.equal(run("new Set(KB.rules.map(r=>r.id)).size"),run('KB.rules.length'));
 assert.equal(run("KB.features.every(f=>new Set(f.opts.map(o=>o.id)).size===f.opts.length)"),true);
});
test('破損・参照切れ・危険な値の基準を拒否する',()=>{const run=app();
 for(const change of ["k.regions=null","k.schema=1","k.kilns[0].id='__proto__'","k.kilns[0].id='x\" onclick=alert(1)'","k.sources[0].u='javascript:alert(1)'","k.rules[0].src=[]","k.rules[0].src=[999]","k.rules[0].k=['missing']","k.rules[0].w='constructor'","k.rules[0].v='nope'","k.dist[0].regions=['missing']","k.phases[0].from='700'","k.features[0].opts[1].id=k.features[0].opts[0].id","k.features[0].opts[1].label=k.features[0].opts[0].label","k.features[0].opts=['a','b']"]){
  assert.equal(run('(()=>{const k=clone(KB);'+change+';return validKB(k);})()'),false,change);}
});
test('旧形式の基準は、標準と同じ名前の選択肢に同じIDが振られる',()=>{const run=app();
 run("var old=clone(KB_DEFAULT);delete old.schema;delete old.regions;delete old.dist;delete old.phases;old.features.forEach(f=>f.opts=f.opts.map(o=>o.label));old.rules.forEach(r=>{delete r.id;if(r.f!=='_form')r.v=KB_DEFAULT.features.find(f=>f.id===r.f).opts.find(o=>o.id===r.v).label;});old.features[0].opts.push('新しい所見');var up=normalizeKB(old);");
 assert.equal(run('validKB(up)'),true);
 assert.equal(run("up.features.every((f,i)=>KB_DEFAULT.features[i].opts.every((o,j)=>f.opts[j].id===o.id&&f.opts[j].label===o.label))"),true);
 assert.match(run("up.features[0].opts.at(-1).id"),/^c\d+$/);
 assert.equal(run("up.rules.every((r,i)=>r.v===KB_DEFAULT.rules[i].v)"),true);
});
test('判定の区分と、器種による制限',()=>{const run=app();
 run("setKB({version:'t',schema:2,kilns:[{id:'a',name:'A',status:'整備',src:[]}],features:[{id:'f',name:'F',group:'ⅳ 胎土:含有物',opts:[{id:'y',label:'yes'},{id:'n',label:'no'}],forms:['坏']}],rules:[],regions:[],dist:[],phases:[],sources:[{no:1,t:'s'}]},true)");
 for(const [weights,cls] of [[[],'none'],[['sup'],'cand'],[['key'],'strong'],[['weak'],'low'],[['sup','con'],'mixed'],[['sup','weak'],'mixed'],[['key','weak'],'strong']]){
  run('KB.rules='+JSON.stringify(weights.map((w,i)=>({id:'r'+i,f:'f',v:'y',k:['a'],w,src:[1]}))));
  assert.equal(run("evaluate({form:'坏',obs:{f:{s:'v',v:'y'}}})[0].cls"),cls,weights.join());
  assert.equal(run("evaluate({form:'甕',obs:{f:{s:'v',v:'y'}}})[0].cls"),'none');
  assert.equal(run("evaluate({form:'坏',obs:{f:{s:'x'}}})[0].cls"),'none');
  assert.equal(run("JSON.stringify(evaluate({form:'坏',obs:{f:{s:'v',v:'y'}}}))"),run("JSON.stringify(evaluate({form:'坏',region:'h_n',obs:{f:{s:'v',v:'y'}}}))"));}
});
test('判断不可は評価に使わず、次に見る項目からも外す',()=>{const run=app();run(pick);
 run("var r=newRec();r.form='坏';pick(r,'kimi','大きめ');");
 assert.equal(run("nextLooks(r,evaluate(r)).some(n=>n.f.id==='tomei')"),true);
 run("pick(r,'tomei','含む')");
 assert.equal(run("evaluate(r).find(x=>x.kiln.id==='sanwa').hits.some(h=>h.text.startsWith('透明粒子'))"),true);
 run("r.obs.tomei={s:'x'}");
 assert.equal(run("nextLooks(r,evaluate(r)).some(n=>n.f.id==='tomei')"),false);
 assert.equal(run("evaluate(r).find(x=>x.kiln.id==='sanwa').hits.some(h=>h.text.startsWith('透明粒子'))"),false);
 assert.equal(run("evalInput(r).obs.tomei.s"),'x');
});
test('時期を評価に使わない設定では、操業年の矛盾と年代条件を外す',()=>{const run=app();run(pick);
 run("var r=newRec();r.form='坏';r.period='10-4';pick(r,'unmo','多量');");
 assert.equal(run("evaluate(r).find(x=>x.kiln.id==='niihari').cls"),'mixed');
 assert.equal(run("evaluate(r).find(x=>x.kiln.id==='niihari').hits.some(h=>h.g==='時期')"),true);
 run("r.puse=false");
 assert.equal(run("evaluate(r).find(x=>x.kiln.id==='niihari').cls"),'strong');
 assert.equal(run("evaluate(r).some(x=>x.hits.some(h=>h.g==='時期'))"),false);
});
test('旧年代は半世紀の幅を保持し、境界は重複しない',()=>{const run=app();
 assert.equal(run("period('9b').from"),850);assert.equal(run("period('9b').to"),900);assert.equal(run('overlap(800,825,825,850)'),false);
});
test('旧形式の記録は読み替え、対応しない所見は元の値で残す',()=>{const run=app();
 run("var n=loadRecord({id:'r1',form:'坏',period:'9b',obs:{unmo:'あり',kiri:'回転ヘラ切り'},final:'sanwa',conf:'確実',memo:'m',by:'遠藤',updated:'2026-12-01T00:00:00.000Z'})");
 assert.equal(run("n.schema"),2);
 assert.equal(run("n.obs.kiri.s+n.obs.kiri.v"),'v'+run("KB.features.find(f=>f.id==='kiri').opts.find(o=>o.label==='回転ヘラ切り').id"));
 assert.equal(run("n.obs.unmo"),undefined);assert.equal(run("n.obsLegacy.unmo"),'あり');
 assert.equal(run("n.judgments.length+':'+n.judgments[0].finalName+':'+n.judgments[0].migrated"),'1:三和:true');
 assert.equal(run("n.evals.length+':'+n.evals[0].migrated+':'+(n.judgments[0].evalId===n.evals[0].id)"),'1:true:true');
 assert.equal(run("S.v1.has('r1')"),true);
 assert.equal(run("recordWarnings(n).includes('旧版の所見')&&recordWarnings(n).includes('入れ直して')"),true);
 assert.equal(run("JSON.stringify(loadRecord(JSON.parse(JSON.stringify(n))))===JSON.stringify(n)"),true,'新形式は読み直しても変わらない');
});
test('危険な写真や壊れた記録を拒否する',()=>{const run=app();
 assert.throws(()=>run('normalizeRecord({id:"r",photos:["x\\" onerror=alert(1)"]})'));
 assert.throws(()=>run('normalizeRecord({id:"r",schema:2,obs:{unmo:"あり"}})'));
 assert.throws(()=>run('normalizeRecord({id:"r",schema:2,obs:{"__proto__x y":{s:"x"}}})'));
 assert.throws(()=>run('normalizeRecord({id:"r",schema:2,obs:{},evals:[{id:"e"}]})'));
 assert.equal(run("safeURL('javascript:alert(1)')"),'');assert.equal(run("safePhoto('https://example.org/a.jpg')"),'');
});
test('保存のたびに評価と判断を追記し、過去の分は書き換えない',async()=>{const run=app();run(pick);
 run("S.cur=newRec();S.cur.form='坏';pick(S.cur,'kimi','大きめ');markClean();S.cur.site='東の門';");
 assert.equal(await run('save()'),true);
 assert.equal(run("S.cur.evals.length+':'+S.cur.judgments.length+':'+isDirty()"),'1:0:false');
 assert.equal(run("S.cur.evals[0].results[0].name+S.cur.evals[0].results[0].cls"),'三和strong');
 assert.equal(run("S.cur.evals[0].results[0].hits[0].note.length>0&&S.cur.evals[0].input.obs.kimi.label"),'大きめ');
 assert.equal(await run("metaGet('kbv:'+KBID).then(k=>k.version)"),run('KB.version'));
 // 入力が同じなら評価は増えない。判断を入れると判断だけ増える
 run("S.cur.final='sanwa';S.cur.conf='確実';");assert.equal(await run('save()'),true);
 assert.equal(run("S.cur.evals.length+':'+S.cur.judgments.length+':'+S.cur.judgments[0].finalName+':'+(S.cur.judgments[0].evalId===S.cur.evals[0].id)"),'1:1:三和:true');
 assert.equal(await run('save()'),true);assert.equal(run("S.cur.judgments.length"),1);
 // 所見を変えると評価が増え、判断を変えると判断が増える。1件目はそのまま
 run("var first=JSON.stringify(S.cur.evals[0]);S.cur.obs.unmo={s:'x'};S.cur.final='niihari';");assert.equal(await run('save()'),true);
 assert.equal(run("S.cur.evals.length+':'+S.cur.judgments.length+':'+(JSON.stringify(S.cur.evals[0])===first)+':'+S.cur.judgments[0].final+S.cur.judgments[1].final"),'2:2:true:sanwaniihari');
 assert.equal(run("mismatch(S.cur)"),true);
 // 基準を変えても、保存だけでは評価を足さない。再評価を指示したときに足す
 run("var k=clone(KB);k.rules=k.rules.filter(r=>!(r.f==='kimi'));k.version='t2';setKB(k,true);");
 assert.equal(run("kbStale(S.cur)"),true);
 assert.equal(await run('save()'),true);assert.equal(run("S.cur.evals.length"),2);
 run("S.reeval=true");assert.equal(await run('save()'),true);
 assert.equal(run("S.cur.evals.length+':'+S.cur.evals[2].kb.version+':'+S.cur.evals[1].kb.version+':'+kbStale(S.cur)"),'3:t2:2026-12-04a:false');
 assert.equal(run("S.cur.evals[1].results.some(x=>x.k==='sanwa')+':'+S.cur.evals[2].results.some(x=>x.k==='sanwa'&&x.cls==='strong')"),'true:false');
});
test('保存に失敗したら未保存のまま残す。表示名の訂正では評価を足さない',async()=>{const run=app();run(pick);
 run("S.cur=newRec();S.cur.form='坏';pick(S.cur,'kimi','大きめ');markClean();S.cur.site='a';");
 assert.equal(await run('save()'),true);
 run("S.cur.site='b';__fail=true");
 assert.equal(await run('save()'),false);assert.equal(run("S.list[0].site+':'+isDirty()+':'+S.cur.evals.length"),'a:true:1');
 run("__fail=false;var k=clone(KB);k.features.find(f=>f.id==='kimi').opts[0].label='大きい';k.version='t3';setKB(k,true);");
 assert.equal(await run('save()'),true);assert.equal(run("S.cur.evals.length"),1);
});
test('流通域の解体を流通確認と誤表示しない',()=>{const run=app();
 run("KB=clone(KB);KB.dist=[{k:'niihari',from:800,to:900,level:'end',regions:['h_n'],src:[]}]");
 assert.equal(run("distEval('niihari',{period:'9-1',region:'h_n'}).s"),'end');assert.equal(run("distEval('niihari',{period:'10-1',region:'h_n'}).s"),'noperiod');assert.equal(run("distEval('sanwa',{}).s"),'nodata');
});
