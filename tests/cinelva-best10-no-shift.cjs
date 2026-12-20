// 1本でも選んだら紹介サムネ（完成イメージの例）は消える。スクロール中に消えても、見ている位置は動かない。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8798,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts);
  const open=async()=>{
   const page=await browser.newPage({viewport:{width:390,height:844}});
   await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
   await page.goto(`http://localhost:${port}/my-best10.html`);
   await page.locator('.qpItem').nth(3).waitFor({state:'attached',timeout:15000});
   await page.waitForTimeout(500);
   return page;
  };
  const hidden=p=>p.evaluate(()=>document.getElementById('best10Sample').hidden);
  // 1) 紹介サムネが見えている先頭では、1本目で消える
  let page=await open();
  assert.equal(await hidden(page),false,'sample is visible before picking');
  await page.locator('.qpItem').nth(0).click();
  await page.waitForTimeout(300);
  assert.equal(await hidden(page),true,'one pick is enough to hide the sample');
  await page.close();
  // 2) 少しスクロールしてから選ぶと、消えても見ている位置は動かない
  page=await open();
  await page.evaluate(()=>window.scrollTo(0,300));
  await page.waitForTimeout(200);
  const railTop=()=>page.evaluate(()=>Math.round(document.querySelector('.qpGrid').getBoundingClientRect().top));
  const before=await railTop();
  await page.locator('.qpItem').nth(0).click();
  await page.waitForTimeout(300);
  assert.equal(await hidden(page),true);
  const after=await railTop();
  assert.ok(Math.abs(after-before)<=2,'rail stays where it was on screen: '+before+' -> '+after);
  // 3) 保存済みの選択を開き直したときは、最初から出ない
  await page.reload();
  await page.locator('.qpItem').nth(3).waitFor({state:'attached',timeout:15000});
  await page.waitForTimeout(500);
  assert.equal(await hidden(page),true,'not shown when reopening with saved picks');
  console.log('紹介サムネ: 1本で消える・位置は保たれる・開き直しで出ないOK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
