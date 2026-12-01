const {waitForLocalServer}=require('./helpers/local-server.cjs');
const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict');
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{
  await waitForLocalServer(port);browser=await(process.env.CINELVA_BROWSER==='webkit'?webkit:chromium).launch();
  const context=await browser.newContext({viewport:{width:390,height:844}});
  const emptyMovies={movies:[],external:[],results:[]};
  await context.route('https://cinelva-api.vongole-bianco-7.workers.dev/api/**',route=>{
   const pathname=new URL(route.request().url()).pathname;
   return route.fulfill({
    status:200,
    headers:{'access-control-allow-origin':`http://127.0.0.1:${port}`},
    json:pathname==='/api/movie-detail'?{movie:null}:emptyMovies,
   });
  });
  // Artwork recovery has its own browser tests. Keep this provenance fixture
  // independent of poster lookups that can outlive the calendar document.
  await context.route('**/js/cinelva-movie-identity.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:''}));
  // The record page only needs a non-empty catalog to initialize. Keep large
  // published director snapshots out of this source-status smoke test so
  // WebKit does not turn an unrelated local JSON transfer into a page error.
  await context.route('**/data/directors-mobile.json*',route=>route.fulfill({json:{directors:{1:{id:1,name:'Fixture',works:[]}}}}));
  await context.route('**/data/directors.json*',route=>route.fulfill({json:{directors:{1:{id:1,name:'Fixture',works:[]}}}}));
  const page=await context.newPage(),errors=[];
  // WebKit occasionally fails its initial local navigation internally on CI.
  // Retry only that engine-level error once; assertions and real page failures remain fatal.
  async function navigate(url){
   try{await page.goto(url);}
   catch(error){
    if(process.env.CINELVA_BROWSER!=='webkit'||!/WebKit encountered an internal error/.test(String(error)))throw error;
    console.warn('WebKit internal navigation error; retrying once:',url);
    await page.goto(url);
   }
  }
  page.on('pageerror',e=>{if(!/(?:cinelva-api\.vongole-bianco-7\.workers\.dev|cinelva-api\.vongole-bianco-7\.workers\.dev)\/api\/(?:movies.*|movie-detail\?.*view=poster).*due to access control checks/.test(e.message))errors.push(e.message);});
  const wordmarkStyle=()=>[...document.querySelectorAll('.gBrand>span')].map(el=>{const s=getComputedStyle(el);return {color:s.color,backgroundImage:s.backgroundImage,textFill:s.webkitTextFillColor}});
  for(const theme of ['light','dark']){
   await navigate(`http://127.0.0.1:${port}/index.html`);
   await page.locator('#gMenuBtn').click();
   await page.getByLabel('表示テーマ',{exact:true}).selectOption(theme);
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   const expected=await page.evaluate(wordmarkStyle);
   await navigate(`http://127.0.0.1:${port}/credits.html`);
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   assert.deepEqual(await page.evaluate(wordmarkStyle),expected,`credits header and drawer wordmarks match calendar in ${theme}`);
  }
  await navigate(`http://127.0.0.1:${port}/my-cinelva/`);
  await page.locator('#gMenuBtn').click();
  const link=page.getByRole('link',{name:'情報源と収録日時',exact:true});
  assert.match(await link.getAttribute('href'),/\/credits.html#data-status$/);
  await link.click();await page.waitForURL('**/credits.html#data-status');
  await page.locator('[data-source-category="editorial-features"]').waitFor();
  const expectedSourceCount=require('../quality/external-data-registry.json').categories.length;
  assert.equal(await page.locator('.source-status-item').count(),expectedSourceCount);
  assert.match(await page.locator('[data-source-category="theater-directory"]').innerText(),/取得範囲を見直すまで自動更新停止中[\s\S]*営業状況は未確認/);
  const tvStatus=await page.locator('[data-source-category="television-schedules"]').innerText();
  const tvRecordCount=require('../data/source-status.json').sources.find(source=>source.id==='television-schedules').record_count;
  assert.match(tvStatus,/人が公式出典を確認して登録[\s\S]*TMDB作品情報の照合[\s\S]*全国全局の網羅を保証しない/);
  assert.ok(tvStatus.includes(`収録件数：${tvRecordCount}件`),'TV source status count matches its registry record');
  const showtimes=await page.locator('[data-source-category="theater-showtimes"]').innerText();
  const showtimeCount=require('../data/source-status.json').sources.find(source=>source.id==='theater-showtimes').record_count;
  assert.match(showtimes,/劇場の公式上映スケジュールから自動取得[\s\S]*daily 05:25 JST[\s\S]*109シネマズ20館/);
  assert.ok(showtimes.includes(`収録件数：${showtimeCount}件`),'showtime count matches the collected snapshot');
  const nowPlaying=await page.locator('[data-source-category="now-playing"]').innerText();
  const expectedNowPlayingCount=require('../data/now_playing.json').movies.length;
  assert.ok(nowPlaying.includes(`収録件数：${expectedNowPlayingCount}件`),'source status count matches the collected TMDB snapshot');
  assert.match(nowPlaying,/公式APIから自動取得[\s\S]*TMDBで公開中として返る作品/);
  const animeFilmTv=await page.locator('[data-source-category="anime-film-tv-broadcasts"]').innerText();
  assert.match(animeFilmTv,/しょぼいカレンダー公開番組表 API[\s\S]*アニメ・関連番組のうち映画カテゴリ[\s\S]*全国の全局・全映画放送の網羅ではありません/);
  assert.match(await page.locator('[data-source-category="streaming-availability"]').innerText(),/一覧生成時点[\s\S]*未観測の作品もあります/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('cinelva-library-records-v2')),null);
  await page.locator('#gMenuBtn').click();
  await page.locator('#gDrawer').getByRole('link',{name:'My Cinelva',exact:true}).click();
  await page.waitForURL('**/my-cinelva/');
  await navigate(`http://127.0.0.1:${port}/index.html`);
  await page.locator('[data-mode="tv"]').click();
  assert.equal(await page.locator('#calendarCoverage').count(),0,'calendar no longer displays the coverage disclaimer');
  await page.locator('[data-mode="festival"]').click();
  assert.equal(await page.locator('#calendarCoverage').count(),0);
  await page.locator('[data-mode="theatrical"]').click();
  assert.equal(await page.locator('#calendarCoverage').count(),0);
  await page.locator('[data-mode="festival"]').click();
  assert.equal(await page.locator('.modeTab').count(),4);
  assert.equal(await page.locator('[data-mode="events"]').count(),0);
  await page.getByRole('button',{name:'屋外上映',exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await navigate(`http://127.0.0.1:${port}/credits.html#data-status`);
  await page.waitForLoadState('networkidle');
  await context.route('**/data/source-status.json',r=>r.fulfill({status:503,body:'unavailable'}));
  await page.reload();await page.getByText('収録状態を取得できませんでした。以下の個別の出典をご確認ください。',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Source provenance link,category coverage/update status,unknown/disabled/observation states and fetch failure pass at390px without record writes');
 }finally{await browser?.close();server.kill('SIGTERM');}
})().catch(error=>{console.error(error);process.exitCode=1;});
