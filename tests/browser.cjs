// ブラウザでの通し確認(任意): playwright と Chromium がある環境で node tests/browser.cjs [画像の出力先]
const {chromium}=require('playwright');const path=require('node:path'),fs=require('node:fs');
const url='file://'+path.join(__dirname,'../index.html'),out=process.argv[2];
const ok=(c,m)=>{if(!c)throw new Error('NG: '+m);console.log('ok',m);};
(async()=>{
 const b=await chromium.launch(),errs=[];
 const open=async(w,h)=>{const p=await(await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:out?2:1})).newPage();p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});p.on('dialog',d=>d.accept());await p.goto(url);return p;};
 const wait=p=>p.waitForTimeout(250);
 const pick=(p,f,label)=>p.click(`.seg[data-f=${f}] button:text-is("${label}")`);
 const shown=p=>p.$$eval('.sp',e=>e.filter(x=>getComputedStyle(x).display!=='none').map(x=>x.dataset.step).join(','));
 // ---- 縦向き: 新規入力から保存まで ----
 let p=await open(800,1280);
 await p.click('[data-act=new]');await p.fill('[data-k=site]','東の門西の門城跡');await p.fill('[data-k=feature]','SI33');await p.fill('[data-k=no]','12');
 await p.click('.chips[data-pick=form] button[data-v="坏"]');await p.selectOption('[data-k=region]','s_n');
 await p.click('.sp button[data-step=obs]');ok(await shown(p)==='obs','②観察に移る');
 await p.click('.chips[data-pick=period] button[data-v="9-3"]');ok(await p.textContent('#pgc')==='9世紀第3四半期','時期の表示');
 await pick(p,'kiri','回転ヘラ切り');await pick(p,'katan','手持ちヘラケズリ');await pick(p,'kimi','大きめ');await pick(p,'unmo','なし');
 await p.click('.seg[data-f=tsume] button.xb');ok(await p.$eval('.seg[data-f=tsume] button.xb',e=>e.classList.contains('on')),'判断不可を選べる');
 ok((await p.textContent('#obsn'))==='(5)','入力数に判断不可を含む');
 ok((await p.$eval('#strip',e=>e.innerText)).includes('三和 有力'),'候補の要約');
 if(out)await p.screenshot({path:path.join(out,'v6_obs.png')});
 // 時期の根拠で循環を避ける
 await p.click('.chips[data-pick=pbasis] button[data-v="kiln"]');ok(!(await p.isChecked('#puse')),'産地の編年に依存→時期を使わない');
 await p.click('.chips[data-pick=pbasis] button[data-v="context"]');await p.check('#puse');
 await p.click('#strip');ok(await shown(p)==='res','③評価に移る');
 ok((await p.$eval('#cands details.kc',e=>e.innerText)).includes('この産地の基準'),'基準の件数を表示');
 ok((await p.$eval('#cands details.kc .gbs',e=>e.innerText)).includes('胎土'),'区分別の内訳');
 if(out)await p.screenshot({path:path.join(out,'v6_res.png')});
 await p.click('[data-act=setfinal][data-id=sanwa]');await p.click('.sp button[data-step=jdg]');ok(await shown(p)==='jdg','④判断に移る');
 ok(await p.inputValue('[data-k=final]')==='sanwa','候補から判断に入る');
 await p.selectOption('[data-k=conf]','ほぼ確実');await p.fill('[data-k=by]','遠藤');await p.fill('[data-k=memo]','黄味がかった白色粒子が顕著');
 await p.click('[data-act=save]');await wait(p);
 ok((await p.$eval('#hist',e=>e.innerText)).includes('判断(1件)')&&(await p.$eval('#hist',e=>e.innerText)).includes('評価(1件)'),'履歴に評価と判断が1件ずつ');
 if(out)await p.screenshot({path:path.join(out,'v6_jdg.png'),fullPage:true});
 // 判断を訂正 → 判断だけ増える。所見を変える → 評価が増える
 await p.selectOption('[data-k=conf]','確実');await p.click('[data-act=save]');await wait(p);
 ok((await p.$eval('#hist',e=>e.innerText)).includes('判断(2件)')&&(await p.$eval('#hist',e=>e.innerText)).includes('評価(1件)'),'判断の訂正は追記');
 await p.click('.steps button[data-step=obs]');await pick(p,'sakai','不明瞭');await p.click('[data-act=save]');await wait(p);
 await p.click('.steps button[data-step=jdg]');ok((await p.$eval('#hist',e=>e.innerText)).includes('評価(2件)'),'所見を変えると評価を追記');
 // 下書きの自動保存と復元
 await p.click('.steps button[data-step=info]');await p.fill('[data-k=part]','底部1/2');await p.waitForTimeout(1000);await p.reload();await wait(p);
 ok(await p.inputValue('[data-k=part]')==='底部1/2','入力途中の内容を復元');
 await p.click('[data-act=savenext]');await wait(p);
 ok(await p.inputValue('[data-k=site]')==='東の門西の門城跡'&&await p.inputValue('[data-k=no]')==='','次の資料へ引き継ぎ');
 await p.click('#nav [data-tab=list]');ok((await p.$$('.item')).length===1,'一覧に1件');
 // 基準の変更: 表示名の訂正と、基準更新後の再評価
 await p.click('#nav [data-tab=kb]');
 ok((await p.$eval('.srch',e=>e.innerText)).includes('遠藤知成'),'文献ごとの画面が最初に出る');
 const total=await p.$$eval('.erow .sw:not(.none)',e=>e.length);ok(total>50,'抽出要素を項目ごとに一覧 '+total+'件');
 await p.click('.erow .sw[data-act=ruletoggle]');await wait(p);
 ok(await p.$eval('.erow .sw[data-act=ruletoggle]',e=>e.textContent)==='オフ'&&(await p.$eval('.srch',e=>e.innerText)).includes('オン '+(total-1)),'要素を1件オフにできる');
 await p.click('.erow .sw[data-act=ruletoggle]');await wait(p);ok(await p.$eval('.erow .sw[data-act=ruletoggle]',e=>e.textContent)==='オン','オンに戻せる');
 if(out)await p.screenshot({path:path.join(out,'v7_bysrc.png')});
 await p.click('[data-act=srcall][data-on="0"]');await wait(p);ok((await p.$eval('.srch',e=>e.innerText)).includes('オン 0'),'文献単位ですべてオフ');
 await p.click('[data-act=srcall][data-on="1"]');await wait(p);ok((await p.$eval('.srch',e=>e.innerText)).includes('オン '+total),'文献単位ですべてオン');
 await p.click('[data-act=kbview][data-v=ref]');ok((await p.$$('tr[data-act=kbdist]')).length>10,'流通域・段階の画面');
 await p.click('[data-act=kbview][data-v=kilns]');ok((await p.$$('tr[data-act=kbsrc]')).length>5,'産地・出典の画面');
 await p.click('[data-act=kbview][data-v=matrix]');await p.click('.fr td[data-id=kimi]');await p.fill('#dlg [data-dk=t][data-di="0"]','大きめ(粗粒)');await p.click('[data-act=dsave]');await wait(p);
 await p.click('#nav [data-tab=list]');ok((await p.$eval('.fchips',e=>e.innerText)).includes('基準更新あり 1'),'基準更新ありの件数');
 await p.click('.item');ok(await p.$eval('.seg[data-f=kimi] button.on',e=>e.textContent)==='大きめ(粗粒)','表示名を直しても所見は残る');
 await p.click('#strip');ok((await p.$eval('#cands',e=>e.innerText)).includes('記録済みの評価は基準'),'基準が変わったことを知らせる');
 await p.click('[data-act=reeval]');await wait(p);await p.click('.steps button[data-step=jdg]');
 const hist=await p.$eval('#hist',e=>e.innerText);ok(hist.includes('評価(3件)')&&hist.includes('+編集'),'再評価を追記し、古い評価は残る');
 // 書き出しと読み込み
 await p.click('#nav [data-tab=io]');
 let [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-act=csv]')]);const csv=fs.readFileSync(await d.path(),'utf8').split('\r\n');
 const H=csv[0].split(','),V=csv[1].split(',');const col=k=>V[H.indexOf(k)];
 ok(col('爪形痕')==='判断不可'&&col('時期の根拠')==='共伴資料・層位'&&col('評価の候補(記録時)').includes('三和(有力)')&&col('判断')==='三和','CSVの内容');
 [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-act=bak]')]);const bak=JSON.parse(fs.readFileSync(await d.path(),'utf8'));
 ok(bak.schema===2&&bak.records.length===1&&bak.kbs.length===2&&bak.records[0].evals.length===3,'バックアップに記録と基準の版が入る');
 const p2=await open(800,1280);await p2.click('#nav [data-tab=io]');await p2.setInputFiles('#imp',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bak))});await wait(p2);
 await p2.click('#nav [data-tab=list]');ok((await p2.$$('.item')).length===1,'別の端末でバックアップを読み込める');
 // ---- 旧形式(v0.5系)からの読み替え ----
 const p3=await open(1280,800);
 await p3.evaluate(()=>new Promise((res,rej)=>{const r=indexedDB.open('sue_sanchi',1);r.onsuccess=()=>{const t=r.result.transaction('records','readwrite');
  t.objectStore('records').put({id:'old1',site:'旧遺跡',feature:'SD1',no:'3',form:'坏',period:'9b',obs:{kimi:'大きめ',unmo:'あり',kiri:'回転ヘラ切り'},final:'sanwa',conf:'確実',by:'遠藤',memo:'旧版の判定',photos:[],created:'2026-12-01T01:00:00.000Z',updated:'2026-12-01T02:00:00.000Z',kbVersion:'2026-12-03a'});
  t.oncomplete=res;t.onerror=()=>rej(t.error);};}));
 await p3.reload();await wait(p3);
 ok((await p3.$eval('.warn',e=>e.innerText)).includes('旧形式の記録が1件'),'旧形式の記録を知らせる');
 ok((await p3.$eval('.item',e=>e.innerText)).includes('三和'),'旧記録の判断を表示');
 await p3.click('.item');ok((await p3.$eval('#record-warning',e=>e.innerText)).includes('白雲母:あり'),'対応しない旧所見を元の値で表示');
 ok(await shown(p3)==='obs,res,jdg','横向きでは観察と評価・判断が並ぶ');
 ok((await p3.$eval('#hist',e=>e.innerText)).includes('移行時に作成'),'移行時の評価であることを明記');
 if(out)await p3.screenshot({path:path.join(out,'v6_land.png')});
 await p3.click('#nav [data-tab=list]');await p3.click('[data-act=migrate]');await wait(p3);await p3.reload();await wait(p3);
 ok(!(await p3.$('.warn')),'新形式で保存し直すと知らせが消える');
 const raw=await p3.evaluate(()=>new Promise(res=>{const r=indexedDB.open('sue_sanchi',1);r.onsuccess=()=>{const q=r.result.transaction('records').objectStore('records').get('old1');q.onsuccess=()=>res(q.result);};}));
 ok(raw.schema===2&&raw.obsLegacy.unmo==='あり'&&raw.obs.kimi.s==='v'&&raw.evals[0].migrated&&raw.judgments[0].migrated&&raw.period==='9b','保存された内容が新形式で、元の値を保っている');
 for(const [w,h] of [[390,800],[800,1280],[1280,800]]){await p3.setViewportSize({width:w,height:h});await p3.click('.item');ok(await p3.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'横にはみ出さない '+w);await p3.click('#nav [data-tab=list]');}
 ok(errs.length===0,'ページのエラーなし '+errs.join(' | '));
 await b.close();console.log('すべて成功');
})().catch(e=>{console.error(e.message);process.exit(1);});
