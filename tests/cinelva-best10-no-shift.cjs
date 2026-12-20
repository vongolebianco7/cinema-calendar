// 作品を選んでも、タップした付近の画面がずれない: 完成イメージの例は、画面から出てから消え、その分スクロールを補正する。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8798,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
  await page.goto(`http://localhost:${port}/my-best10.html`);
  const items=page.locator('.qpItem');
  await items.nth(3).waitFor({state:'attached',timeout:15000});
  await page.waitForTimeout(500);
  const absTop=()=>page.evaluate(()=>Math.round(document.querySelector('.qpGrid').getBoundingClientRect().top+scrollY));
  const before=await absTop();
  assert.equal(await page.evaluate(()=>document.getElementById('best10Sample').hidden),false,'sample is visible before picking');
  await items.nth(0).click();
  await page.waitForTimeout(300);
  assert.equal(await absTop(),before,'first pick does not move the poster rail');
  assert.equal(await page.evaluate(()=>document.getElementById('best10Sample').hidden),false,'sample stays while it is still on screen');
  // scrolling it out of view hides it without moving what the viewer is looking at
  await page.evaluate(()=>window.scrollTo(0,520));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>document.getElementById('best10Sample').hidden),true,'sample goes away once off screen');
  const viewportTop=await page.evaluate(()=>Math.round(document.querySelector('.qpGrid').getBoundingClientRect().top));
  assert.ok(Math.abs(viewportTop-(before-520))<=2,'rail stays where it was on screen: '+viewportTop+' vs '+(before-520));
  console.log('ずれ防止: 1本目で動かず、画面外で消えても位置が保たれるOK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
