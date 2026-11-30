'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),net=require('node:net');
const {spawn}=require('node:child_process'),{waitForLocalServer}=require('./helpers/local-server.cjs'),{assertTextContrast}=require('./helpers/text-contrast.cjs');
const engine=process.env.CINELVA_BROWSER||'chromium';
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 const movies=Array.from({length:17},(_,i)=>({id:990001+i,tmdbId:990001+i,title:i?'上映中テスト '+i:'スター・ウォーズ QA',year:2026,runtime:i===0?121:0,score:7.5,popularity:100-i,poster:i===16?null:'https://image.tmdb.org/t/p/w342/fixture.jpg'}));
 const fresh=()=>({schema_version:1,region:'JP',source:{id:'tmdb',endpoint:'/movie/now_playing'},complete:true,generated_at:new Date().toISOString(),movies});
 try{
  await waitForLocalServer(port);browser=await require('playwright')[engine].launch();fs.mkdirSync('artifacts/now-playing',{recursive:true});
  for(const theme of ['light','dark'])for(const route of ['discover.html','cinelva/discover.html']){
   const context=await browser.newContext({viewport:{width:390,height:844}});let payload=fresh(),fail=false;
   await context.addInitScript(t=>localStorage.setItem('cinelva-theme-v1',t),theme);
   await context.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.fulfill({status:503,headers:{'access-control-allow-origin':'*'},contentType:'application/json',body:'{}'}));
   await context.route('https://image.tmdb.org/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#555"/><text x="100" y="150" text-anchor="middle" fill="white">QA</text></svg>'}));
   // Keep unrelated recommendation shelves empty: rapid state navigations must not
   // cancel their background poster lookups and create WebKit CORS page errors.
   await context.route('**/data/{movies,theatrical,streaming}.json*',r=>r.fulfill({json:{movies:[]}}));
   await context.route('**/data/now_playing.json*',r=>r.fulfill({status:fail?503:200,json:payload}));
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(`http://127.0.0.1:${port}/${route}`,{waitUntil:'domcontentloaded'});
   const section=page.locator('#nowPlaying'),cards=section.locator('[data-now-playing-id]');await cards.first().waitFor();assert.equal(await cards.count(),12);
   assert.equal(await cards.first().locator('.presetCardMeta').count(),1,'discovery cards keep a single release metadata row');assert.match(await cards.first().locator('.presetCardMeta').innerText(),/2026/);assert.equal((await cards.first().locator('.presetCardMeta').innerText()).match(/121分/g)?.length,1,'runtime appears once');assert.equal(await cards.first().locator('.cinelvaMovieMetadata').count(),0,'shared card metadata does not duplicate the year');
   assert.match(await cards.nth(1).locator('.presetCardMeta').innerText(),/上映時間未確認/,'unavailable runtime is made explicit instead of silently omitted');
   assert.match(await section.locator('[data-now-status]').innerText(),/17作品/);
   assert.equal(await section.locator('[data-now-observed]').count(),0);
   assert.equal(await section.locator('.now-playing-note,.now-playing-source').count(),0);
   assert.equal(await section.locator('[data-now-status]').evaluate(el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width<=1&&r.height<=1&&s.position==='absolute'&&s.clip!=='auto';}),true,'status remains available to assistive technology without visual helper copy');
   await cards.first().scrollIntoViewIfNeeded();
   await page.waitForFunction(()=>document.querySelector('#nowPlaying img')?.naturalWidth>0);
   assert.equal(await section.locator('[data-now-grid]').evaluate(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length),3);
   const boxes=await cards.evaluateAll(nodes=>nodes.slice(0,4).map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width};}));
   assert.equal(boxes[0].y,boxes[2].y,'first three cards share a row');assert.ok(boxes[3].y>boxes[0].y,'fourth card wraps to the next row');assert.ok(boxes[1].x>boxes[0].x&&boxes[2].x>boxes[1].x);
   await section.locator('[data-now-more]').click();assert.equal(await cards.count(),17);assert.match(await section.innerText(),/画像未提供/);
   await section.locator('[data-now-search]').fill('スターウォーズ');assert.equal(await cards.count(),1);assert.equal(await section.locator('[data-now-more]').isVisible(),false);
   const wrap=section.locator('.cinelva-discover-review-wrap').first();await wrap.locator('.cinelva-bookmark-button').click();assert.equal(await wrap.locator('.cinelva-bookmark-button').getAttribute('aria-pressed'),'true');
   assert.equal(await page.evaluate(()=>CinelvaLibraryRecords.all().length),0,'bookmark does not create viewing records');
   await wrap.locator('.cinelva-rate-button').click();assert.equal(await page.getByRole('dialog').locator('#cinelvaRateTitle').innerText(),movies[0].title);
   await page.getByRole('dialog').locator('#cinelvaRateScore').fill('4.2');await page.getByRole('dialog').locator('#cinelvaRateScore').dispatchEvent('input');await page.getByRole('dialog').locator('#cinelvaRateComment').fill('上映中一覧から記録');await page.getByRole('dialog').locator('#cinelvaRateSave').click();
   await page.waitForFunction(()=>!document.querySelector('.cinelva-rate-dialog')?.open);
   await page.waitForLoadState('networkidle');await page.reload({waitUntil:'domcontentloaded'});await cards.first().waitFor();assert.equal(await wrap.locator('.cinelva-bookmark-button').getAttribute('aria-pressed'),'true');assert.match(await wrap.innerText(),/4\.2/);
   const overflow=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,elements:[...document.querySelectorAll('body *')].map(el=>({el,right:el.getBoundingClientRect().right,tag:el.tagName,id:el.id,cls:String(el.className||'')})).filter(x=>x.right>innerWidth+1).sort((a,b)=>b.right-a.right).slice(0,8).map(x=>({tag:x.tag,id:x.id,cls:x.cls,right:x.right}))}));assert.ok(overflow.width<=overflow.viewport,JSON.stringify(overflow));
   await assertTextContrast(page,['#nowPlaying h2','#nowPlaying .presetCardTitle','#nowPlaying label'],`${engine}/${theme}/${route}`);
   await section.screenshot({path:`artifacts/now-playing/${engine}-${theme}-${route.replaceAll('/','-')}.png`});
   await page.waitForLoadState('networkidle');await cards.first().click();await page.locator('#detail h2').waitFor();assert.equal(await page.locator('#detail h2').innerText(),movies[0].title);assert.equal(new URL(page.url()).searchParams.get('id'),String(movies[0].id));
   if(theme==='light'&&route==='discover.html'){
    for(const [value,message] of [[{...fresh(),movies:[]},'上映中の作品はありません'],[{...fresh(),generated_at:new Date(Date.now()-37*3600000).toISOString()},'上映情報はありません'],[{...fresh(),generated_at:new Date(Date.now()+3600000).toISOString()},'上映情報を取得できません'],[{...fresh(),region:'US'},'上映情報を取得できません'],[null,'上映情報を取得できません']]){
     payload=value;fail=value===null;await page.waitForLoadState('networkidle');await page.goto(`http://127.0.0.1:${port}/${route}`,{waitUntil:'domcontentloaded'});await page.waitForFunction(text=>document.querySelector('#nowPlaying [data-now-status]')?.textContent.includes(text),message);assert.equal(await cards.count(),0);assert.equal(await section.locator('[data-now-controls]').isVisible(),false);
    }
   }
   await page.waitForLoadState('networkidle');assert.deepEqual(errors,[]);await context.close();
  }
  console.log(`${engine}: nationwide now-playing root/prefix, light/dark,17-title expansion/search, shared review/bookmark persistence, offline detail and unavailable/stale/empty checks passed`);
 }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
