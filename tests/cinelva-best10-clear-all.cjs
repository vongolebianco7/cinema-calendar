// 1〜10位を一括クリアするボタン: 確認ダイアログでキャンセル/削除を確認する。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8796,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
  await page.goto(`http://localhost:${port}/my-best10.html`);
  await page.evaluate(()=>{picks=[1,2,3].map(i=>({id:i,tmdbId:i,title:'作品'+i,year:'2025'}));persist()});
  const button=page.locator('#best10ClearAll');
  await button.waitFor({state:'visible',timeout:5000});
  await button.click();
  assert.match(await page.locator('#best10ClearDialog').innerText(),/3作品.*元に戻せません/s);
  await page.locator('#best10ClearDialog [data-act=cancel]').click();
  assert.equal(await page.evaluate(()=>picks.length),3,'cancel keeps the picks');
  await button.click();
  await page.locator('#best10ClearDialog [data-act=ok]').click();
  assert.equal(await page.evaluate(()=>picks.length),0,'confirm clears every pick');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cinemap-my-list')).length),0);
  await page.waitForFunction(()=>document.getElementById('best10ClearRow').hidden,null,{timeout:3000});
  console.log('一括クリア: 確認→削除OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
