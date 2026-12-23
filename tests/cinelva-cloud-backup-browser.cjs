const {waitForLocalServer}=require('./helpers/local-server.cjs'),{createBackupApi}=require('./helpers/backup-api.cjs'),mock=require('./helpers/mock-backend-api.cjs');
const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),fs=require('fs');
// WebKit reports requests cancelled by leaving a page as page errors.
const NAV_ABORTED_FETCH=/^[^\n]*(?:127\.0\.0\.1:\d+\/data\/[^\s]+\.json|cinelva-api\.vongole-bianco-7\.workers\.dev\/api\/[^\s]+) due to access control checks\.?$/;
(async()=>{
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{
  await waitForLocalServer(port);browser=await(process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch();
  const origin=`http://127.0.0.1:${port}`,url=origin+'/my-cinelva/index.html',api=await createBackupApi(origin),errors=[];let calls=0;
  // Each context is one device: the real server code answers, with the cookie kept outside page scripts.
  const device=async()=>{const context=await browser.newContext({viewport:{width:390,height:844}}),page=await context.newPage(),send=api.device();page.on('pageerror',e=>{if(!NAV_ABORTED_FETCH.test(e.message))errors.push(e.message)});page.on('dialog',d=>d.accept());await mock(page);
   await page.route('**/api/record-backup*',async route=>{calls++;const q=route.request(),h=q.headers(),keep={};for(const k of ['content-type','x-backup-rev','x-backup-items','x-backup-consent'])if(h[k])keep[k]=h[k];const r=await send(q.method(),q.postDataBuffer(),keep,new URL(q.url()).search),out={};r.headers.forEach((v,k)=>{if(k!=='set-cookie')out[k]=v});await route.fulfill({status:r.status,headers:out,body:Buffer.from(await r.arrayBuffer())});});return page;};
  const total=page=>page.evaluate(()=>CinelvaLibraryRecords.all().length),ready=page=>page.waitForFunction(()=>window.CinelvaRecordSafety&&document.querySelector('#cloudBackup')?.onclick);
  const a=await device();await a.goto(url,{waitUntil:'domcontentloaded'});await ready(a);
  await a.evaluate(()=>{for(let i=1;i<=6;i++)CinelvaLibraryRecords.save({id:i,tmdbId:i,title:'作品'+i,year:2000+i,comment:'感想'+i},4,'2026-01-0'+i);localStorage.setItem('cinelva-want-to-watch-v1',JSON.stringify({77:{id:'77',title:'見たい作品'}}));});
  await a.reload({waitUntil:'domcontentloaded'});await a.getByRole('button',{name:'自動バックアップを使う'}).click();
  assert.equal(api.rows().length,0,'nothing is sent before consent');
  fs.mkdirSync('artifacts/cloud-backup',{recursive:true});await a.screenshot({path:'artifacts/cloud-backup/consent-390.png'});
  await a.getByRole('button',{name:'同意してオンにする'}).click();await a.locator('.cloud-backup-code code').filter({hasText:/-/}).waitFor();
  const code=await a.locator('.cloud-backup-code code').innerText();assert.match(code,/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);assert.equal(api.rows().length,1);assert.equal(await a.locator('.record-safety').count(),0);
  assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await a.screenshot({path:'artifacts/cloud-backup/on-light-390.png'});await a.evaluate(()=>document.documentElement.dataset.theme='dark');await a.screenshot({path:'artifacts/cloud-backup/on-dark-390.png'});
  assert.ok(!(await a.evaluate(()=>JSON.stringify(localStorage)+document.cookie)).includes(code.replaceAll('-','')),'page scripts never keep the code');
  // Safari clears script storage; the cookie survives and the records return without any action.
  await a.evaluate(()=>{localStorage.clear();sessionStorage.clear();});await a.goto(url,{waitUntil:'domcontentloaded'});
  await a.waitForFunction(()=>window.CinelvaLibraryRecords?.all().length===6&&/戻しました/.test(document.getElementById('status')?.textContent||''));
  assert.equal(await a.evaluate(()=>JSON.parse(localStorage.getItem('cinelva-want-to-watch-v1'))['77'].title),'見たい作品');
  // A second device with its own record restores by code; neither side loses anything.
  const b=await device();await b.goto(url,{waitUntil:'domcontentloaded'});await ready(b);await b.evaluate(()=>CinelvaLibraryRecords.save({id:50,tmdbId:50,title:'B作品',year:2020},3,null));
  await b.evaluate(()=>CinelvaRecordSafety.openCloud());await b.getByText('復元コードを持っている場合').click();await b.locator('#cloudBackupCode').fill(code);await b.getByRole('button',{name:'記録を戻す'}).click();
  await b.waitForFunction(()=>window.CinelvaCloudBackup?.enabled()&&CinelvaLibraryRecords.all().length===7);
  for(let i=0;i<100&&api.rows()[0].rev<2;i++)await b.waitForTimeout(100);assert.equal(api.rows()[0].rev,2,'second device has saved');
  await a.evaluate(()=>{CinelvaLibraryRecords.save({id:51,tmdbId:51,title:'A作品',year:2021},5,null);return CinelvaCloudBackup.sync();});assert.equal(await total(a),8,'stale device merges before saving');
  // Emptied storage with the switch still on must not overwrite the backup.
  const size=api.rows()[0].items;await a.evaluate(()=>{localStorage.removeItem('cinelva-library-records-v2');localStorage.removeItem('cinelva-want-to-watch-v1');return CinelvaCloudBackup.sync();});assert.equal(api.rows()[0].items,size);
  // Other pages load the backup only for visitors who turned it on.
  await b.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});await b.waitForFunction(()=>window.CinelvaCloudBackup?.enabled());
  const c=await device(),before=calls;await c.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});await c.waitForFunction(()=>window.CinelvaQuickRate);assert.equal(await c.evaluate(()=>typeof CinelvaCloudBackup),'undefined');assert.equal(calls,before);
  await b.goto(url,{waitUntil:'domcontentloaded'});await ready(b);await b.evaluate(()=>CinelvaRecordSafety.openCloud());await b.getByRole('button',{name:'オフにしてサーバーの記録を削除'}).click();await b.getByText('サーバーの記録を削除しました').waitFor();assert.equal(api.rows().length,0);assert.equal(await total(b),7,'records on the device stay');
  assert.deepEqual(errors,[]);console.log('Consent, automatic recovery, recovery code, conflict merge, empty guard and deletion passed');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
