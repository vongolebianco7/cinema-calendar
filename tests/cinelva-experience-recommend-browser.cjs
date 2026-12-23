const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
// WebKit reports local data fetches cancelled by a deliberate page.goto() as pageerrors; they are not defects.
const NAV_ABORTED_FETCH=/^[^\n]*(?:127\.0\.0\.1:\d+\/data\/[^\s]+\.json|cinelva-api\.vongole-bianco-7\.workers\.dev\/api\/[^\s]+) due to access control checks\.?$/;
// 上映方式ページ: 共通モデル(screening-model-v7)による「いちばんのおすすめ」判定の回帰テスト。
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 const films={
  anime:{id:9001,tmdbId:9001,title:'アニメ冒険譚',year:2026,genres:['Animation','Adventure','Family'],overview:'空を飛ぶ少年の冒険。レース。'},
  imax:{id:9002,tmdbId:9002,title:'テスト作品',year:2026,genres:['Science Fiction','Action','Adventure'],overview:'宇宙を舞台にした大規模な戦争と追跡。'},
  dmr:{id:9003,tmdbId:9003,title:'拡大上映作品',year:2026,genres:['Science Fiction','Action','Adventure'],overview:'都市を破壊する大規模な戦争と追跡、爆発、重低音。'}
 };
 try{await waitForLocalServer(port);const isWebkit=process.env.CINELVA_BROWSER==='webkit';browser=await (isWebkit?webkit:chromium).launch(!isWebkit&&process.env.CINELVA_LOCAL_CHROME?{executablePath:process.env.CINELVA_LOCAL_CHROME,args:['--no-sandbox']}:{});
  const context=await browser.newContext({viewport:{width:390,height:844}});await mockBackendApi(context);
  await context.route('**/data/screening_live_formats.json',r=>r.fulfill({json:{titles:{'アニメ冒険譚':{formats:['4dx'],theaters:2,last_seen:'2026-12-02'},'テスト作品':{formats:['imax'],theaters:3,last_seen:'2026-12-02'},'拡大上映作品':{formats:['imax'],theaters:3,last_seen:'2026-12-02'}}}}));
  await context.route('**/data/screening_format_evidence.json',r=>r.fulfill({json:{version:5,default:{},title_fixtures:{},films:{'9002':{imax_camera:'imax_film',imax_expanded_ratio:'mixed',filmed_for_imax:true,imax_dmr_only:false,sources:[{label:'IMAX — テスト作品',url:'https://www.imax.com/movie/test',formats:['imax']}]}}}}));
  let current=films.anime;
  await context.route('**/api/movies?*',r=>r.fulfill({json:{movies:[current],external:[]}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{if(!NAV_ABORTED_FETCH.test(e.message))errors.push(e.message)});
  const pick=async film=>{current=film;await page.locator('#formatFilm').fill(film.title);await page.locator('[data-candidate-index="0"]').waitFor();await page.locator('[data-candidate-index="0"]').click();await page.locator('#formatResult .sfx').waitFor()};
  const card=key=>page.locator(`#formatResult .sfxCard[data-format-key="${key}"]`),best=page.locator('#formatResult .sfxCard.recommended');
  await page.goto(`http://127.0.0.1:${port}/experience.html`,{waitUntil:'domcontentloaded'});
  // 0) 初期表示から作品例を押して試せる。
  assert.equal(await page.locator('.formatTryChip').count(),3);
  await page.locator('.formatTryChip').first().click();
  assert.equal(await page.locator('#formatFilm').inputValue(),'デューン 砂の惑星PART3');
  await page.locator('[data-candidate-index="0"]').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'no horizontal overflow with the try chips');
  // 1) 作品詳細と同じ図入りカードが全6方式出て、アニメは4DX/MX4Dが一押しにならない。
  await pick(films.anime);
  assert.equal(await page.locator('#formatResult .sfxCard[data-format-key]').count(),6);
  assert.equal(await page.locator('#formatResult .sfxCard .sfxPair svg').first().isVisible(),true);
  assert.equal(await best.count(),1);
  assert.doesNotMatch(await best.locator('.sfxHead b').innerText(),/4DX|MX4D/);
  assert.ok((await card('4dx').locator('.sfxStars').innerText()).split('★').length-1<=2,'anime motion score must be capped at 2 stars');
  // 1b) 公開を確認できていない方式は判定せず、グレーのカードにする。
  for(const key of ['imax','dolby_cinema','screenx'])assert.equal(await card(key).getAttribute('data-released'),'false');
  // 2) 公開を確認できた方式は公式情報へのリンクが出る。
  await pick(films.imax);
  assert.match(await best.locator('.sfxHead b').innerText(),/IMAX/);
  assert.ok(await page.locator('#formatResult .sfxLinks a[href="https://www.imax.com/movie/test"]').count()===1);
  assert.doesNotMatch(await page.locator('#formatResult .sfxLinks a[href="https://www.imax.com/movie/test"]').innerText(),/公式情報/,'出典リンクは出典の実際の名前で出す(ニュース記事を公式と呼ばない)');
  // 2b) IMAXで上映されていても、撮影・拡張画角の根拠がなければ★3にとどまり、一押しにならない。
  await pick(films.dmr);
  assert.doesNotMatch(await best.locator('.sfxHead b').innerText(),/IMAX/);
  assert.match(await card('imax').locator('.sfxStars').innerText(),/★★★☆☆/);
  // 各カードのリンクで、その方式を選んだ状態の比較位置へ移動する。
  assert.equal(await page.locator('#formatResult a.sfxGuide').count(),6);
  await card('screenx').locator('.sfxGuide').click();
  assert.equal(await page.locator('#ratioSliderName').innerText(),'ScreenX');
  await card('imax').locator('.sfxMore').click();
  await page.waitForFunction(()=>document.querySelector('#imax-upscale [data-blow="1"]')?.getAttribute('aria-pressed')==='true');
  await pick(films.imax);
  // 2c) 作品名を打ち替えた直後は、前の候補を残さない(フォーカスが戻っても古い候補を選べない)。
  await page.locator('#formatFilm').fill('別の作品');
  assert.equal(await page.evaluate(()=>{const i=document.getElementById('formatFilm');i.dispatchEvent(new Event('focus'));return document.querySelectorAll('[data-candidate-index]').length}),0);
  await pick(films.imax);
  // 3) 詳細タブへ遷移でき、?tab= のディープリンクが効く。
  await page.locator('#formatResult .sfxLinks a[href="#aspect"]').click();assert.equal(await page.locator('#aspect').isVisible(),true);
  await page.goto(`http://127.0.0.1:${port}/experience.html?tab=special`,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#aspect').isVisible(),true);assert.equal(await page.locator('#ratioSliderName').innerText(),'4DX');assert.equal(await page.locator('#formatFinder').isVisible(),true);
  await page.goto(`http://127.0.0.1:${port}/experience.html?format=mx4d#aspect`,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#ratioSliderName').innerText(),'MX4D');
  await page.goto(`http://127.0.0.1:${port}/experience.html?tab=unknown`,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#formatFinder').isVisible(),true);
  // 4) 390px幅でページ全体が横にはみ出さない。
  await pick(films.imax);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual(errors,[]);await context.close();
  console.log('Experience recommendation (shared screening model): passed');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
