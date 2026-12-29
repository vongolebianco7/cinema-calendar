import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium, webkit } from 'playwright';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const mockBackendApi = require('./helpers/mock-backend-api.cjs');
const name=process.env.CINEMAP_BROWSER||'chromium';
const browser=await ({chromium,webkit}[name]).launch();
const base=process.env.CINELVA_TEST_BASE||'http://127.0.0.1:4173';
const pages=fs.readdirSync('.').filter(file=>file.endsWith('.html'));
const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'light',reducedMotion:'reduce'});
await mockBackendApi(context);
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.stack||error.message));
// Pages go on reading ratings and films after load; leaving mid-request makes WebKit report the cancelled request as an error.
const settled=async file=>{
 if(file==='movie-map.html')await page.locator('.mapFilm,[data-list]').first().waitFor({timeout:20000}).catch(()=>{});
 await page.waitForLoadState('networkidle',{timeout:3000}).catch(()=>{});
};
fs.mkdirSync('artifacts/mobile-smoke',{recursive:true});
try {
 for (const prefix of ['']) for (const file of pages) {
  if(!fs.existsSync(prefix+file))continue;
  console.log(`${name}: theme checking ${prefix}${file}`);
  await page.goto(`${base}/${prefix}${file}`,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>Boolean(document.querySelector('.cinelvaTheme select')));
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light',prefix+file+' system theme');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(255, 255, 255)',prefix+file+' light body');
  const overflow=await page.evaluate(()=>({width:innerWidth,offenders:[...document.body.children].filter(el=>{const r=el.getBoundingClientRect();return el.getClientRects().length>0&&!(el.matches('.gDrawer')&&!el.classList.contains('show'))&&(r.left < -2 || r.right > innerWidth + 2)}).map(el=>({tag:el.tagName,id:el.id,cls:String(el.className||''),left:Math.round(el.getBoundingClientRect().left),right:Math.round(el.getBoundingClientRect().right),html:el.outerHTML.slice(0,400)}))}));assert.equal(overflow.offenders.length,0,prefix+file+' light overflow '+JSON.stringify(overflow));
  const contrasts=await page.locator('.heroAction,.legend>span,.gDrawerClose').evaluateAll(elements=>{
   const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
   const lum=value=>rgb(value).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
   return elements.filter(el=>el.isConnected&&el.getClientRects().length>0).map(el=>{const c=getComputedStyle(el);if(!c.color||!c.backgroundColor)throw new Error(`Missing computed colors for ${el.className}: ${c.color} / ${c.backgroundColor}`);const fg=lum(c.color),bg=lum(c.backgroundColor);return {name:el.className||el.textContent,backgroundLuminance:bg,ratio:(Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05)}});
  });
  for(const check of contrasts) {
   assert.ok(check.ratio>=4.5,`${prefix}${file} light text contrast ${check.name}: ${check.ratio}`);
  }

  const menu=page.locator('#gMenuBtn');
  if(await menu.count())await menu.click();
  const select=page.getByLabel('表示テーマ',{exact:true});
  await page.emulateMedia({colorScheme:'dark'});
  await select.selectOption('light');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'light',prefix+file+' light override on dark OS');
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(255, 255, 255)',prefix+file+' explicit light body on dark OS');
  await page.emulateMedia({colorScheme:'light'});
  await select.selectOption('dark');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await settled(file);
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark',prefix+file+' reload persistence');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)<=2,prefix+file+' dark overflow');
  if(await menu.count())await menu.click();
  await select.selectOption('system');
  await page.emulateMedia({colorScheme:'dark'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.emulateMedia({colorScheme:'light'});
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await settled(file);
  if(['index.html','my-cinemap.html','discover.html'].includes(file)&&!prefix) {
   if(await menu.count())await page.locator('#gDrawerClose').click();
   await page.screenshot({path:`artifacts/mobile-smoke/${name}-theme-light-${file}.png`,fullPage:true});
  }
 }
 // WebKit reports the background poster hydration (movie-detail) as a CORS failure even with the shared mock; ignore only that exact message.
const unexpectedErrors=errors.filter(e=>!/cinelva-api\.vongole-bianco-7\.workers\.dev\/api\/movie-detail\?[^ ]*view=poster due to access control checks/.test(e)
 // WebKit reports the globe's photo tiles this way when the next page opens mid-load; cinelva-movie-map-browser.cjs proves they are drawn.
 &&!(/^(?:Cannot load blob:|Fetch API cannot load http:\/\/127\.0\.0\.1:\d+\/assets\/map\/globe\/)\S+ due to access control checks/.test(e)&&/vendor\/maplibre/.test(e)));
assert.deepEqual(unexpectedErrors,[],'No page errors during theme journeys');
 console.log(`Theme browser checks passed in ${name}: ${pages.length*2} routes, 390px, OS preference, override and reload.`);
} finally {await browser.close();}
