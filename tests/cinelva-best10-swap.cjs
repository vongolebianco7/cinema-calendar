// 10作品がそろった状態で11本目をタップすると、小さなモーダルで入れ替え先を選べる。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8797,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
  await page.goto(`http://localhost:${port}/my-best10.html`);
  const items=page.locator('.qpItem');
  await items.nth(11).waitFor({state:'attached',timeout:15000});
  for(let i=0;i<10;i++)await items.nth(i).click();
  assert.equal(await page.evaluate(()=>picks.length),10);
  const before=await page.evaluate(()=>picks.map(p=>p.title));
  const newTitle=await items.nth(10).getAttribute('title');
  assert.ok(newTitle&&!before.includes(newTitle),'11th film is not already picked');
  await items.nth(10).click();
  const dlg=page.locator('#qpSwap');
  await dlg.waitFor({state:'visible',timeout:3000});
  assert.equal(await page.locator('#qpSwap .qpSwapRow').count(),10,'one tile per current pick');
  assert.ok((await dlg.innerText()).includes(newTitle),'modal names the film being added');
  const box=await dlg.boundingBox();
  assert.ok(box.width<=302&&box.width>=200,'small modal, not a full-width sheet: '+box.width);
  // cancel keeps everything as is
  await page.locator('#qpSwap .qpSwapCancel').click();
  await dlg.waitFor({state:'detached',timeout:3000});
  assert.deepEqual(await page.evaluate(()=>picks.map(p=>p.title)),before,'cancel changes nothing');
  // swapping puts the new film in the tapped rank and drops the old one
  await items.nth(10).click();
  await dlg.waitFor({state:'visible',timeout:3000});
  await page.locator('#qpSwap .qpSwapRow').nth(2).click();
  const after=await page.evaluate(()=>picks.map(p=>p.title));
  assert.equal(after.length,10,'still ten');
  assert.equal(after[2],newTitle,'new film takes the tapped rank');
  assert.ok(!after.includes(before[2]),'replaced film is gone');
  assert.deepEqual(after.filter((_,i)=>i!==2),before.filter((_,i)=>i!==2),'other ranks unchanged');
  await dlg.waitFor({state:'detached',timeout:3000});
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('cinemap-my-list')).map(p=>p.title));
  assert.deepEqual(saved,after,'swap is persisted');
  console.log('入れ替え: モーダル→キャンセル/入れ替えOK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
