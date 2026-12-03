// プレビュー上の作品エリアに「編集」ヒント(点線の点滅枠)が出て、ドラッグ後も残ることを確認する。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8794,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
  await page.goto(`http://localhost:${port}/my-best10.html`);
  await page.evaluate(()=>{picks=[1,2,3,4].map(i=>({id:i,tmdbId:i,title:'作品'+i,year:'2025'}));persist();render()});
  await page.waitForFunction(()=>document.querySelectorAll('.cvEditHint i').length===4,null,{timeout:5000});
  assert.match(await page.locator('.cvEditHint b').innerText(),/編集/);
  assert.equal(await page.locator('.cvEditHint').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  await page.evaluate(()=>document.getElementById('artCanvas').classList.add('cvDragging'));
  await page.waitForTimeout(700);
  assert.equal(await page.locator('.cvEditHint').evaluate(e=>e.style.visibility),'hidden','frames hidden while dragging');
  await page.evaluate(()=>document.getElementById('artCanvas').classList.remove('cvDragging'));
  assert.equal(await page.locator('.cvEditHint').evaluate(e=>e.style.visibility),'','frames come back after a finished drag');
  assert.equal(await page.locator('.cvEditHint i').count(),4,'a finished drag keeps the hint');
  await page.reload();await page.evaluate(()=>{picks=[1,2].map(i=>({id:i,tmdbId:i,title:'作品'+i,year:'2025'}));persist();render()});
  await page.waitForFunction(()=>document.querySelectorAll('.cvEditHint i').length===2,null,{timeout:5000});
  // Another script wiping #art's children must not lose the hint.
  await page.evaluate(()=>{document.querySelector('.cvEditHint').remove()});
  await page.waitForFunction(()=>document.querySelectorAll('.cvEditHint i').length===2,null,{timeout:5000});
  // A transient empty state keeps the frames.
  await page.evaluate(()=>{window.__cells=window.artworkCells;window.artworkCells=[]});
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.cvEditHint i').count(),2,'frames survive a transient empty state');
  // A heading saved with the retired all-time default migrates to the new title.
  await page.evaluate(()=>localStorage.setItem('cinelva-best10-heading-v1',JSON.stringify({title:'私のオールタイムベストベスト10',sub:''})));
  await page.reload();
  assert.equal(await page.locator('#title').inputValue(),'My All-Time Best 10');
  console.log('編集ヒント: 表示・復元・消去OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
