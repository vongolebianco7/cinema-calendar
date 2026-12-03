// プレビュー上の作品エリアに「編集」ヒント(点線の点滅枠)が出て、ドラッグ操作後に消えることを確認する。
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
  assert.equal(await page.locator('.cvEditHint i').count(),4,'an accidental long press keeps the hint');
  await page.evaluate(()=>document.getElementById('artCanvas').classList.remove('cvDragging'));
  await page.waitForFunction(()=>!document.querySelector('.cvEditHint'));
  assert.equal(await page.evaluate(()=>localStorage.getItem('cinelva-best10-edit-hint-done')),'1');
  await page.reload();await page.evaluate(()=>{picks=[1,2].map(i=>({id:i,tmdbId:i,title:'作品'+i,year:'2025'}));persist();render()});
  await page.waitForTimeout(900);
  assert.equal(await page.locator('.cvEditHint').count(),0,'stays dismissed on later visits');
  console.log('編集ヒント: 表示・消去・再訪OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
