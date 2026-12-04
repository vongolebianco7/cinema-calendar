const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
// WebKit reports local data fetches cancelled by a deliberate page.goto() as pageerrors; they are not defects.
const NAV_ABORTED_FETCH=/^[^\n]*127\.0\.0\.1:\d+\/data\/[^\s]+\.json due to access control checks\.?$/;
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
  const pick=async film=>{current=film;await page.locator('#formatFilm').fill(film.title);await page.locator('[data-candidate-index="0"]').waitFor();await page.locator('[data-candidate-index="0"]').click();await page.locator('.formatBest').waitFor()};
  await page.goto(`http://127.0.0.1:${port}/experience.html`,{waitUntil:'domcontentloaded'});
  // 0) 初期表示から作品例を押して試せる。
  assert.equal(await page.locator('.formatTryChip').count(),4);
  await page.locator('.formatTryChip').first().click();
  assert.equal(await page.locator('#formatFilm').inputValue(),'インターステラー');
  await page.locator('[data-candidate-index="0"]').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'no horizontal overflow with the try chips');
  // 1) アニメは4DX/MX4Dが一押しにならず、結論カードが1つだけ出る。
  await pick(films.anime);
  assert.equal(await page.locator('.formatBest').count(),1);
  assert.match(await page.locator('.formatBestLabel').innerText(),/いちばんのおすすめ/);
  assert.doesNotMatch(await page.locator('.formatBestHead b').innerText(),/4DX|MX4D/);
  const motionRow=page.locator('.formatOthers .formatScore',{hasText:/4DX|MX4D/});
  assert.equal(await motionRow.count(),1);
  assert.ok((await motionRow.locator('strong').innerText()).split('★').length-1<=2,'anime motion score must be capped at 2 stars');
  // 1b) 公開を確認できていない方式は判定せず、名前だけを一行で示す。
  assert.equal(await page.locator('.formatOthers .formatScore',{hasText:/IMAX|ScreenX|Dolby/}).count(),0);
  assert.match(await page.locator('.formatUnconfirmed').innerText(),/IMAX、Dolby Cinema、ScreenX/);
  // 2) 劇場公式スケジュールで確認できた方式は「確認できた根拠」に出る。
  await pick(films.imax);
  await page.locator('.formatBest .formatEvidence').waitFor({timeout:15000}).catch(async e=>{console.error('DIAG',JSON.stringify({errors,current:current.title,state:await page.evaluate(()=>({input:document.getElementById('formatFilm').value,result:document.getElementById('formatResult').innerText.slice(0,600),candidates:document.getElementById('formatCandidates')?.innerText.slice(0,300)}))}));throw e});
  const evidence=await page.locator('.formatBest .formatEvidence').innerText();assert.match(evidence,/確認できた根拠/);assert.match(evidence,/IMAX/);
  assert.match(await page.locator('.formatBestHead b').innerText(),/IMAX/);
  assert.ok(await page.locator('.formatBest a.screenLink[href*="theaters.html?format=IMAX"]').count()>=1);
  // 2b) IMAXで上映されていても、撮影・拡張画角の根拠がなければ点数なし・一押しにならない。
  await pick(films.dmr);
  assert.doesNotMatch(await page.locator('.formatBestHead b').innerText(),/IMAX/);
  const dmrRow=page.locator('.formatOthers .formatScore',{hasText:'IMAX'});
  await page.locator('.formatOthers summary').click();
  assert.match(await dmrRow.locator('strong').innerText(),/点数なし/);
  assert.match(await dmrRow.innerText(),/点数をつけません/);
  await pick(films.imax);
  // 3) 詳細タブへ遷移でき、?tab= のディープリンクが効く。
  await page.locator('.formatBest [data-go-tab]').first().click();assert.equal(await page.locator('#aspect').isVisible(),true);
  await page.goto(`http://127.0.0.1:${port}/experience.html?tab=special`,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#aspect').isVisible(),true);assert.equal(await page.locator('#ratioSliderName').innerText(),'4DX');assert.equal(await page.locator('#formatFinder').isVisible(),true);
  await page.goto(`http://127.0.0.1:${port}/experience.html?tab=unknown`,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#formatFinder').isVisible(),true);
  // 4) 390px幅でページ全体が横にはみ出さない。
  await pick(films.imax);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual(errors,[]);await context.close();
  console.log('Experience recommendation (shared screening model): passed');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
