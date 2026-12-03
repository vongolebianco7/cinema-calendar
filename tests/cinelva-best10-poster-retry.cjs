// 1回目のポスター取得が失敗しても、再試行で出力画像にポスターが描かれることを確認する。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
(async()=>{
 const port=8795,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:844}});
  const seen=[];
  await page.route(/workers\.dev/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
  await page.route(/image\.tmdb\.org/,r=>{const url=r.request().url();seen.push(url);if(!/cinelva-art/.test(url))return r.abort();r.fulfill({status:200,contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:png})});
  await page.goto(`http://localhost:${port}/my-best10.html`);
  await page.evaluate(()=>{picks=[{id:1,tmdbId:1,title:'作品1',year:'2025',poster:'https://image.tmdb.org/t/p/w342/abc.jpg'}];persist();render()});
  await page.waitForFunction(()=>[...artworkImages.values()].some(i=>i.complete&&i.naturalWidth>0),null,{timeout:8000});
  assert.ok(seen.some(u=>/cinelva-art=1/.test(u)),'the poster is retried under another cache key');
  console.log('ポスター再試行OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
