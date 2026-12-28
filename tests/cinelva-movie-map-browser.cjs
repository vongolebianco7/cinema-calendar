/* 映画の舞台マップ on a phone: the globe draws, a pin opens its films, search flies to a film. Posters are stubbed. */
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const name=process.env.CINELVA_BROWSER||'chromium',engine=require('playwright')[name],root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const csp=fs.readFileSync(path.join(root,'_headers'),'utf8').match(/Content-Security-Policy: (.*)/)[1].replace('; upgrade-insecure-requests','');
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
(async()=>{
 const server=http.createServer((q,s)=>{const file=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp});fs.createReadStream(file).pipe(s)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const browser=await engine.launch(name==='chromium'?{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}:{});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  await context.route(u=>u.hostname!=='127.0.0.1',r=>r.request().url().includes('image.tmdb.org')?r.fulfill({contentType:'image/png',body:pixel}):r.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});page.on('console',m=>{if(/Map unavailable|Content Security Policy/.test(m.text()))console.log(name,m.text().slice(0,300))});
  await page.goto(base+'/movie-map.html');
  await page.locator('#movieMap[data-ready],body.noMap').first().waitFor({timeout:60000});
  const drawn=await page.locator('#movieMap[data-ready]').count()===1;
  if(name==='chromium')assert.ok(drawn,'the globe draws');
  if(drawn){
   const pin=page.locator('.mapPin[aria-label^="東京 "]');await pin.waitFor();await pin.click();
   assert.equal(await page.locator('#sheetName').innerText(),'東京');
  }else await page.locator('[data-list]',{hasText:'東京'}).click();
  await page.locator('.mapFilm .cinelva-rate-button').first().waitFor();
  assert.equal(await page.locator('.mapFilm').count(),30);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390,'no sideways overflow');
  await page.locator('#mapQuery').fill('ローマの休日');await page.locator('#mapHits button').first().click();
  await page.locator('.sheetPlaces button',{hasText:'ローマ'}).waitFor();
  assert.match(page.url(),/film=\d+/);
  if(drawn)assert.deepEqual(await page.locator('.mapPin .pinName').allInnerTexts(),['ローマ']);
  await page.reload();await page.locator('.sheetPlaces button',{hasText:'ローマ'}).waitFor({timeout:60000});
  assert.deepEqual(errors,[]);
  console.log(`${name}: movie map passed at 390px (${drawn?'globe':'list fallback, no WebGL here'})`);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
