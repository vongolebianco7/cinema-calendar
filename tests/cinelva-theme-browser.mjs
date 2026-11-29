import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, webkit } from 'playwright';
const name=process.env.CINEMAP_BROWSER||'chromium';
const browser=await ({chromium,webkit}[name]).launch();
const base=process.env.CINELVA_TEST_BASE||'http://127.0.0.1:4173';
const pages=fs.readdirSync('.').filter(file=>file.endsWith('.html'));
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,colorScheme:'light',reducedMotion:'reduce',serviceWorkers:'block'});
await context.route('https://**/*',async route=>{const request=route.request(),url=new URL(request.url());if(url.hostname==='image.tmdb.org')return route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQXcAAAAASUVORK5CYII=','base64')});const origin=request.headers().origin||'http://127.0.0.1:4173',headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':request.headers()['access-control-request-headers']||'content-type, authorization'};if(url.hostname==='cinelva-api.vongole-bianco-7.workers.dev'&&url.pathname.startsWith('/api/'))return route.fulfill({status:request.method()==='OPTIONS'?204:200,headers:{...headers,'content-type':'application/json'},body:request.method()==='OPTIONS'?'':'{"results":[],"movies":[],"theaters":[],"schedules":[]}'});return route.fulfill({status:503,headers:{...headers,'content-type':'application/json'},body:'{}'});});
await context.route('**/data/backend.json*',route=>route.fulfill({json:{enabled:false,base_url:''}}));
await context.route('**/api/movies*',route=>{const request=route.request(),options=request.method()==='OPTIONS',origin=request.headers().origin||'http://127.0.0.1:4173';return route.fulfill({status:options?204:200,contentType:'application/json',headers:{'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':request.headers()['access-control-request-headers']||'content-type, authorization'},body:options?'':'{"movies":[],"results":[]}'});});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.stack||error.message));
fs.mkdirSync('artifacts/mobile-smoke',{recursive:true});
try {
 for (const prefix of ['', 'cinelva/']) for (const file of pages) {
  if(!fs.existsSync(prefix+file))continue;
  console.log(`${name}: theme checking ${prefix}${file}`);
  await page.goto(`${base}/${prefix}${file}`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(document.querySelector('.cinelvaTheme select')));
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light',prefix+file+' system theme');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(248, 246, 241)',prefix+file+' light body');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,prefix+file+' light overflow');
  const contrasts=await page.locator('.heroAction,.legend>span,.gDrawerClose').evaluateAll(elements=>{
   const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
   const lum=value=>rgb(value).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   return elements.filter(el=>el.isConnected&&el.getClientRects().length>0).map(el=>{const c=getComputedStyle(el);if(!c.color||!c.backgroundColor)throw new Error(`Missing computed colors for ${el.className}: ${c.color} / ${c.backgroundColor}`);const fg=lum(c.color),bg=lum(c.backgroundColor);return {name:el.className||el.textContent,backgroundLuminance:bg,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)}});
  });
  for(const check of contrasts) {
   assert.ok(check.ratio>=4.5,`${prefix}${file} light text contrast ${check.name}: ${check.ratio}`);
  }

  if(file==='discover.html') {
   const cardContrast=await page.locator('.personExploreIntro').evaluate(el=>{
    const lum=value=>{const c=value.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return c.reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);};
    const bg=lum(getComputedStyle(el).backgroundColor);
    return [...el.querySelectorAll('h2,p')].map(child=>{const fg=lum(getComputedStyle(child).color);return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);});
   });
   for(const ratio of cardContrast)assert.ok(ratio>=4.5,`Discover people card text contrast: ${ratio}`);
  }

  const menu=page.locator('#gMenuBtn');
  if(await menu.count())await menu.click();
  const select=page.getByLabel('表示テーマ',{exact:true});
  await page.emulateMedia({colorScheme:'dark'});
  await select.selectOption('light');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light',prefix+file+' light override on dark OS');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(248, 246, 241)',prefix+file+' explicit light body on dark OS');
  await page.emulateMedia({colorScheme:'light'});
  await select.selectOption('dark');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark',prefix+file+' reload persistence');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,prefix+file+' dark overflow');
  if(await menu.count())await menu.click();
  await select.selectOption('system');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  if(['index.html','my-cinemap.html','discover.html'].includes(file)&&!prefix) {
   if(await menu.count())await page.locator('#gDrawerClose').click();
   await page.screenshot({path:`artifacts/mobile-smoke/${name}-theme-light-${file}.png`,fullPage:true});
  }
 }
 assert.deepEqual(errors,[],'No page errors during theme journeys');
 console.log(`Theme browser checks passed in ${name}: ${pages.length*2} routes, 390px, OS preference, override and reload.`);
} finally {await browser.close();}
