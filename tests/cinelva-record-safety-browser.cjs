const {waitForLocalServer}=require('./helpers/local-server.cjs');const mock=require('./helpers/mock-backend-api.cjs');
const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),fs=require('fs');
(async()=>{
 const socket=net.createServer();await new Promise(r=>socket.listen(0,'127.0.0.1',r));const port=socket.address().port;await new Promise(r=>socket.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{
  await waitForLocalServer(port);browser=await(process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch();
  const url=`http://127.0.0.1:${port}/my-cinelva/index.html`,errors=[];
  const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await mock(page);
  await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('.record-safety').count(),0,'no prompt without records');
  await page.evaluate(()=>{for(let i=1;i<=6;i++)CinelvaLibraryRecords.save({id:i,tmdbId:i,title:'作品'+i,year:2000+i},4,'2026-01-0'+i);
   localStorage.setItem('cinelva-want-to-watch-v1',JSON.stringify({77:{id:'77',title:'見たい作品'}}));
   localStorage.setItem('cinemap-viewing-records-v1',JSON.stringify({99:{title:'旧記録',watched:true,rating:3}}));});
  await page.reload({waitUntil:'domcontentloaded'});
  const card=page.locator('.record-safety');await card.waitFor();assert.match(await card.innerText(),/記録が7本/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  fs.mkdirSync('artifacts/record-safety',{recursive:true});
  for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.screenshot({path:`artifacts/record-safety/${theme}-390.png`});}
  const wait=page.waitForEvent('download');await card.getByRole('button',{name:'ファイルに保存'}).click();const stream=await(await wait).createReadStream();let text='';for await(const c of stream)text+=c;
  assert.equal(await card.count(),0,'saving a backup closes the prompt');
  await page.reload({waitUntil:'domcontentloaded'});await page.waitForFunction(()=>window.CinelvaRecordSafety);assert.equal(await card.count(),0);
  // The site data disappears; the same file brings back current records, legacy records and the watchlist.
  await page.evaluate(()=>localStorage.clear());await page.reload({waitUntil:'domcontentloaded'});
  await page.getByText('バックアップから復元').waitFor();
  page.on('dialog',d=>d.accept());await page.setInputFiles('#importFile',{name:'b.json',mimeType:'application/json',buffer:Buffer.from(text)});
  await page.waitForFunction(()=>CinelvaLibraryRecords.all().length===7);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cinelva-want-to-watch-v1'))['77'].title),'見たい作品');
  assert.equal(await page.evaluate(()=>CinelvaLibraryRecords.all().find(r=>r.id==='99').rating),3);
  // WebKit reports the page's own data files as access control errors when a reload cuts them off; nothing else is dropped.
  const cutOff=/^\/127\.0\.0\.1:\d+\/data\/[\w-]+\.json due to access control checks\.$/;
  assert.deepEqual(errors.filter(e=>!cutOff.test(e)),[]);console.log('Backup prompt, full export, wipe and restore passed');
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
