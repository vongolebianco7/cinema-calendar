const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const {assertTextContrast}=require('./helpers/text-contrast.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 const movie={id:587,tmdbId:587,title:'ビッグ・フィッシュ',year:2003,poster:'https://image.tmdb.org/t/p/w500/fiPam4cMjYqYqJEWGdDX7dkNaB9.jpg',vote_average:8,vote_count:100};
 try{await waitForLocalServer(port);browser=await (process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch();for(const width of [375,390,768])for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:844}});await mockBackendApi(context);await context.addInitScript(t=>localStorage.setItem('cinelva-theme-v1',t),theme);
  await context.route('https://image.tmdb.org/**',r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYl8AAAAASUVORK5CYII=','base64')}));
  await context.route('**/api/calendar*',r=>r.fulfill({json:{movies:[{...movie,event:'theatrical',date:'2026-10-23'}]}}));
  await context.route('**/data/movies.json*',r=>r.fulfill({json:{movies:[{...movie,event:'theatrical',date:'2026-10-23'}]}}));
  await context.route('**/api/movies?*',r=>r.fulfill({json:{movies:[{...movie,tmdbId:undefined}],external:[]}}));await context.route('**/api/movie-detail?*',r=>r.fulfill({json:{movie}}));
  await context.route('https://backend-one-gray-94.vercel.app/api/watch-providers**',r=>r.fulfill({json:{providers:[]}}));
  await context.route('**/data/revival_screenings.json',r=>r.fulfill({json:{generated_at:'2026-10-20',screenings:[{...movie,date:'2026-10-23',venue:'確認済み劇場',source_url:'https://www.ttcg.jp/'},{id:550,title:'ID未確認の上映',date:'2026-10-23',source_url:'https://www.ttcg.jp/'}]}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{if(!/^[^\n]*(?:127\.0\.0\.1:\d+\/data\/[^\s]+\.json|cinelva-api\.vongole-bianco-7\.workers\.dev\/api\/[^\s]+) due to access control checks\.?$/.test(e.message))errors.push(e.message)});await page.goto(`http://127.0.0.1:${port}/revivals.html`,{waitUntil:'domcontentloaded'});
  const card=page.locator('[data-revival-index="0"]');await card.locator('.cinelva-rate-button').waitFor();await card.locator('.poster > img').waitFor();await page.waitForFunction(()=>document.querySelector('[data-revival-index="0"] .poster > img')?.naturalWidth>0);assert.equal(await page.locator('#grid').evaluate(x=>getComputedStyle(x).gridTemplateColumns.split(' ').length),2,'revivals are a two-column list');
  assert.equal(new URL(await card.locator('.revival-detail').getAttribute('href'),'http://local').searchParams.get('id'),'587');
  assert.equal(await page.locator('[data-revival-index="1"] .cinelva-rate-button').count(),0);assert.equal(new URL(await page.locator('[data-revival-index="1"] .revival-detail').getAttribute('href'),'http://local').searchParams.has('id'),false);
  await card.locator('.cinelva-rate-button').click();assert.equal(await page.locator('#cinelvaRateTitle').innerText(),movie.title);await page.locator('#cinelvaRateX').click();await card.locator('.cinelva-bookmark-button').click();assert.equal(await card.locator('.cinelva-bookmark-button').getAttribute('aria-pressed'),'true');
  await page.goto(`http://127.0.0.1:${port}/experience.html`,{waitUntil:'domcontentloaded'});await page.locator('#formatFilm').fill(movie.title);await page.locator('[data-candidate-index="0"]').waitFor();await page.locator('[data-candidate-index="0"]').click();const selected=page.locator('#formatSelectedMovie');await selected.locator('.cinelva-rate-button').waitFor();assert.equal(await selected.locator('a').count(),2);for(const href of await selected.locator('a').evaluateAll(xs=>xs.map(x=>x.href)))assert.equal(new URL(href).searchParams.get('id'),'587');
  await context.route('**/api/people?*',r=>r.fulfill({json:{ids:[movie.id]}}));
  await context.route('**/api/discover?*',r=>r.fulfill({json:{movies:[movie,{id:141052,tmdbId:141052,title:'Justice League',year:2017},{id:57729,tmdbId:57729,title:'The Cobol Job',year:2010}],total_pages:1,total_results:3}}));
  await page.goto(`http://127.0.0.1:${port}/discover.html?person=525&role=${encodeURIComponent('監督')}&name=Nolan`,{waitUntil:'domcontentloaded'});
  await page.locator('#grid .card').waitFor();assert.equal(await page.locator('#grid .card').count(),1);await page.locator('#grid .title').filter({hasText:movie.title}).waitFor();
  assert.equal(await page.locator('#grid .title').innerText(),movie.title);
  await page.locator('#grid .cinelva-rate-button').waitFor();for(let attempt=0;attempt<3;attempt++){await page.locator('#grid .cinelva-rate-button').click();try{await page.waitForFunction(t=>document.getElementById('cinelvaRateTitle')?.textContent===t,movie.title,{timeout:3000});break}catch(error){if(attempt===2)throw error;await page.waitForTimeout(300)}}assert.equal(await page.locator('#cinelvaRateTitle').innerText(),movie.title);await page.locator('#cinelvaRateX').click();
  // Let independent discovery shelves settle before replacing the document.
  // WebKit otherwise reports outgoing same-origin fetch cancellation as a pageerror.
  await page.waitForLoadState('networkidle');
  // An older backend returns people rather than ids: verify the real published snapshot path.
  await context.route('**/api/people?*',r=>r.fulfill({json:{people:[]}}));
  await context.route('**/api/discover?*',r=>r.fulfill({json:{movies:[{id:27205,tmdbId:27205,title:'インセプション',year:2010},{id:141052,tmdbId:141052,title:'Justice League',year:2017},{id:57729,tmdbId:57729,title:'The Cobol Job',year:2010}],total_pages:1,total_results:3}}));
  await page.reload({waitUntil:'domcontentloaded'});await page.locator('#grid .card').waitFor();
  assert.equal(await page.locator('#grid .card').count(),1);assert.equal(await page.locator('#grid .title').innerText(),'インセプション');
  assert.match(await page.locator('#status').innerText(),/収録/);
  await page.waitForLoadState('networkidle');
  const event={id:'qa-outdoor',date:'2026-10-23',start_date:'2026-10-23',end_date:'2026-10-23',name:'QA上映イベント',area:'東京',place:'確認済み会場',url:'https://www.ttcg.jp/',movie:movie.title,tmdbId:movie.id,poster_url:movie.poster,time:'18:30'};
  await context.route('**/data/outdoor-events.json',r=>r.fulfill({json:{events:[event]}}));
  await context.route('**/data/events.json',r=>r.fulfill({json:{events:[]}}));
  await page.goto(`http://127.0.0.1:${port}/events.html`,{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{view=new Date(2026,9,1);render();});
  await page.locator('.eventGroup .filmTitle').filter({hasText:movie.title}).waitFor();
  await assertTextContrast(page,['.tabs a[aria-current="page"]','.eventGroup .filmTitle','.eventGroup .filmMeta','.eventGroup .date','.eventGroup a.source','.notice'],`outdoor event ${width}px ${theme}`);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.deepEqual(errors,[]);await context.close();
 }console.log('Secondary revival and selected experience cards: 6 viewport/theme combinations passed');}finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
