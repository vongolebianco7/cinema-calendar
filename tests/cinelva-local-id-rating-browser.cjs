require('./helpers/local-server.cjs');
const {chromium,webkit}=require('playwright');
const {spawn}=require('node:child_process');
const net=require('node:net');
const path=require('node:path');
const assert=require('node:assert/strict');

async function getPort(){
 const server=net.createServer();
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const port=server.address().port;
 await new Promise(resolve=>server.close(resolve));
 return port;
}
// A broadcast row whose TMDB identity cannot be verified must still be ratable: the rating is stored
// as a local record (id far above TMDB's range, no tmdbId) and survives a reload.
(async()=>{
 const port=await getPort(),root=path.resolve(__dirname,'..');
 const server=spawn(process.env.PYTHON||'python',['-m','http.server',String(port),'--bind','127.0.0.1'],{cwd:root,stdio:'ignore'});
 let browser;
 try{
  const base='http://127.0.0.1:'+port;
  for(let i=0;i<80;i++){
   const ready=await new Promise(resolve=>{
    const socket=net.connect(port,'127.0.0.1');
    socket.once('connect',()=>{socket.destroy();resolve(true);});
    socket.once('error',()=>resolve(false));
   });
   if(ready)break;
   if(i===79)throw Error('server unavailable');
   await new Promise(resolve=>setTimeout(resolve,100));
  }
  browser=await (process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch({headless:true});
  const context=await browser.newContext({viewport:{width:390,height:844}});
  // External lookups stay offline, so the id lookup ends without a verified match.
  await context.route(url=>!url.hostname.match(/^(127\.0\.0\.1|localhost)$/),route=>route.abort());
  const page=await context.newPage();
  const today=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
  const title='ローカルID検証作品';
  await page.route('**/data/tv.json*',route=>route.fulfill({json:{movies:[
   {title,date:today,time:'21:00',event:'tv',service:'日本テレビ',program:'金曜ロードショー',release_year:2001,poster:''}
  ]}}));
  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(window.CinelvaQuickRate)&&typeof setMode==='function');
  await page.evaluate(()=>setMode('tv'));
  const card=page.locator('.tvMovie',{hasText:title});
  await card.waitFor();
  const rate=card.locator('.cinelva-rate-button');
  await rate.waitFor({timeout:15000});
  assert.equal(await card.locator('.cinelva-rating-controls').count(),1,'a card without a verified TMDB id must still get a rating bar');
  await rate.click();
  await page.locator('#cinelvaRateScore').evaluate(el=>{el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.locator('#cinelvaRateSave').click();
  await page.waitForFunction(()=>Object.keys(JSON.parse(localStorage.getItem('cinelva-library-records-v2')||'{}')).length===1);
  const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('cinelva-library-records-v2')));
  const [record]=Object.values(records);
  assert.ok(Number(record.id)>=1e12&&Number.isSafeInteger(Number(record.id)),'local id must sit far above the TMDB id range: '+record.id);
  assert.equal(record.title,title);
  assert.equal(record.rating,4);
  assert.ok(record.tmdbId==null&&record.tmdb_id==null,'a local record must not claim a TMDB identity');
  const my=card.locator('.cinelva-rating-personal');
  await my.waitFor({state:'visible'});
  assert.match(await my.innerText(),/4\.0/,'the card must show the saved rating');
  // Reload: the same title + year resolves to the same local id and the rating is still shown.
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(window.CinelvaQuickRate)&&typeof setMode==='function');
  await page.evaluate(()=>setMode('tv'));
  const again=page.locator('.tvMovie',{hasText:title}).locator('.cinelva-rating-personal');
  await again.waitFor({state:'visible',timeout:15000});
  assert.match(await again.innerText(),/4\.0/,'the rating must persist across reloads');
  assert.equal(await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('cinelva-library-records-v2'))).length),1,'no duplicate record may be created');
  console.log('local id rating ok');
 }finally{
  if(browser)await browser.close();
  server.kill();
 }
})().catch(error=>{console.error(error);process.exit(1);});
