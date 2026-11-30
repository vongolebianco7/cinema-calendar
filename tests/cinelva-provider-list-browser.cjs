'use strict';
const assert=require('node:assert/strict'),net=require('node:net'),{spawn}=require('node:child_process');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{
  await waitForLocalServer(port);
  const launch=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--no-zygote']}:{};
  browser=await require('playwright')[process.env.CINELVA_BROWSER||'chromium'].launch(launch);
  const visibilityContext=await browser.newContext({viewport:{width:390,height:844}}),visibilityPage=await visibilityContext.newPage();
  let metadataRequests=0;await visibilityContext.route('https://fixture.test/api/watch-providers',r=>{metadataRequests++;return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{providers:[{provider_id:99,provider_name:'New service'}]}});});
  await visibilityPage.setContent('<div style="height:2400px"></div><div id="providerChecks"><label><input type="checkbox" value="8">Netflix</label></div>');
  await visibilityPage.addScriptTag({path:'js/cinelva-watch-providers.js'});
  await visibilityPage.evaluate(()=>{CinelvaWatchProviders.mount({container:document.getElementById('providerChecks'),api:'https://fixture.test'});});
  await visibilityPage.waitForTimeout(150);assert.equal(metadataRequests,0,'offscreen provider controls must not add startup network traffic');
  await visibilityPage.locator('#providerChecks').scrollIntoViewIfNeeded();await visibilityPage.locator('#providerChecks input[value="99"]').waitFor();assert.equal(metadataRequests,1);await visibilityContext.close();
  for(const path of ['discover.html','cinelva/discover.html'])for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width:390,height:844}});await context.addInitScript(t=>localStorage.setItem('cinelva-theme-v1',t),theme);
   await context.route('https://**/*',r=>r.fulfill({status:503,headers:{'access-control-allow-origin':'*'},json:{}}));
   let release;const gate=new Promise(r=>release=r);
   const providers=Array.from({length:40},(_,i)=>({provider_id:i+1,provider_name:i===7?'Netflix':i===39?'新しいサービス'+'長い名前'.repeat(40):'Service '+i}));
   let providerRequests=0,offline=false;
   await context.route('**/api/watch-providers',async r=>{
    providerRequests++;
    if(offline)return r.fulfill({status:503,headers:{'access-control-allow-origin':'*'},json:{error:'unavailable'}});
    await gate;return r.fulfill({headers:{'access-control-allow-origin':'*'},json:{providers}});
   });
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(`http://127.0.0.1:${port}/${path}`,{waitUntil:'domcontentloaded'});
   const early=page.locator('#providerChecks input[value="8"]');await early.waitFor({state:'attached'});await early.evaluate(el=>{el.focus();el.checked=true;el.dispatchEvent(new Event('change',{bubbles:true}));});release();
   await page.waitForFunction(()=>document.querySelectorAll('#providerChecks input').length===40);assert.equal(providerRequests,1,'provider metadata should load once after the control enters view');
   assert.equal(await page.locator('#providerChecks input[value="8"]').isChecked(),true);
   assert.equal(await page.evaluate(()=>document.activeElement?.value),'8','metadata refresh must preserve keyboard focus');
   await page.locator('#providerChecks input[value="40"]').check();
   assert.deepEqual(await page.evaluate(()=>build().get('provider').split('|').map(Number).sort((a,b)=>a-b)),[8,40]);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   assert.equal(await page.locator('#providerChecks').evaluate(e=>e.scrollHeight>e.clientHeight),true);
   offline=true;
   await page.reload({waitUntil:'domcontentloaded'});
   // Reuse one route handler and switch its response mode before reload. A second matching
   // route is ordered differently by browser engines and can leave a deferred route ahead.
   await page.waitForFunction(()=>typeof window.CinelvaWatchProviders?.mount==='function');
   await page.locator('#providerChecks').scrollIntoViewIfNeeded();
   const failureStatus=page.locator('#providerChecks + .status');
   await page.waitForFunction(()=>document.querySelector('#providerChecks + .status')?.textContent==='サービス一覧を更新できませんでした。表示中のサービスは検索できます。',null,{timeout:15000});
   assert.equal(providerRequests,2,'offline reload should make exactly one second provider request');
   await failureStatus.scrollIntoViewIfNeeded();
   assert.equal(await failureStatus.isVisible(),true,'offline provider status remains visible in the browser');
   assert.equal(await page.locator('#providerChecks input').count(),6);
   await page.locator('#providerChecks input[value="8"]').check();assert.equal(await page.evaluate(()=>build().get('provider')),'8');
   assert.deepEqual(errors,[]);await context.close();
  }
  console.log('PASS JP provider list:40 choices,selection during loading,new-provider query,390px light/dark root/prefix,offline fallback and no page errors');
 }finally{await browser?.close();server.kill();}
})().catch(error=>{console.error(error);process.exitCode=1;});
