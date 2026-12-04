const {chromium}=require('playwright');
const fs=require('node:fs/promises'),http=require('node:http'),assert=require('node:assert/strict');
(async()=>{
const root=require('node:path').join(__dirname,'..');
const server=http.createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost');const path=url.pathname==='/'?'/index.html':url.pathname;res.setHeader('Content-Type',path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.js')?'application/javascript':path.endsWith('.json')?'application/json':'image/png');res.end(await fs.readFile(root+path));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true});
try{
const context=await browser.newContext({viewport:{width:800,height:1100}}),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
await page.goto('http://127.0.0.1:'+server.address().port);
await page.locator('[data-act=new]').click();await page.locator('[data-k=site]').fill('試験遺跡');
await page.locator('.chips[data-pick=form] button').filter({hasText:/^坏$/}).click();
await page.locator('[data-act=save]').click();await page.waitForFunction(()=>S.list.length===1);
assert.equal(await page.evaluate(()=>isDirty()),false);
await page.locator('[data-k=site]').fill('未保存');assert.equal(await page.evaluate(()=>S.list[0].site),'試験遺跡');
await page.locator('button[data-step=obs]').first().click();
await page.locator('.seg[data-f=unmo] button').filter({hasText:'多量'}).click();
await page.locator('button[data-step=res]').first().click();
await page.locator('[data-act=save]').click();await page.waitForFunction(()=>!isDirty());
await page.reload();await page.locator('[data-act=open]').click();assert.equal(await page.evaluate(()=>S.cur.obs.unmo),'多量');
await page.locator('#nav [data-tab=io]').click();
const old=await page.evaluate(()=>({app:'sue_sanchi',ver:'0.2.0',records:[{...S.list[0],id:'legacy',period:'9b',obs:{unmo:'あり'}}]}));
await page.locator('#imp').setInputFiles({name:'old.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(old))});await page.waitForFunction(()=>S.list.length===2);
await page.locator('#nav [data-tab=list]').click();await page.locator('[data-id=legacy]').click();await page.locator('button[data-step=info]').first().click();assert.match(await page.locator('#app').innerText(),/9世紀後半/);
await page.locator('#nav [data-tab=kb]').click();assert.equal(await page.evaluate(()=>validKB(KB)),true);

await page.evaluate(async()=>{await navigator.serviceWorker.register('sw.js');await navigator.serviceWorker.ready;});await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller);
await context.setOffline(true);await page.reload();assert.match(await page.title(),/須恵器/);await context.setOffline(false);
await page.setViewportSize({width:1280,height:900});await page.locator('#nav [data-tab=list]').click();await page.locator('[data-id=legacy]').click();
const timing=await page.evaluate(async()=>{const records=Array.from({length:1000},(_,i)=>({...newRec(),id:'load'+i,site:'負荷試験',no:String(i)}));const t=performance.now();await importRecords(records);S.list=await dbAll();go('list');return {records:S.list.length,ms:Math.round(performance.now()-t)};});console.log('写真なし1000件の保存・読込・描画:',timing);
assert.deepEqual(errors,[]);console.log('PASS: 保存・未保存分離・段階切替・再読込・旧版復元・基準表示・オフライン');
await context.close();
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
