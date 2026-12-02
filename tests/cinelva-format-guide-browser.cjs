const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
// 上映方式ガイド: 上映中・診断・劇場/座席・料金・用語タブと、判定結果の共有ボタン。
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{await waitForLocalServer(port);const isWebkit=process.env.CINELVA_BROWSER==='webkit';browser=await (isWebkit?webkit:chromium).launch(!isWebkit&&process.env.CINELVA_LOCAL_CHROME?{executablePath:process.env.CINELVA_LOCAL_CHROME,args:['--no-sandbox']}:{});
  const context=await browser.newContext({viewport:{width:390,height:844}});await mockBackendApi(context);
  await context.route('**/data/now_playing.json',r=>r.fulfill({json:{generated_at:'2026-12-02T00:00:00Z',movies:[
   {id:9002,tmdbId:9002,title:'テスト作品',overview:'宇宙を舞台にした大規模な戦争',popularity:5},
   {id:9003,tmdbId:9003,title:'拡大上映作品',overview:'都市の戦い',popularity:9},
   {id:9004,tmdbId:9004,title:'未確認作品',overview:'日常',popularity:1}]}}));
  await context.route('**/data/screening_live_formats.json',r=>r.fulfill({json:{titles:{'テスト作品':{formats:['imax'],theaters:3},'拡大上映作品':{formats:['imax'],theaters:3},'未確認作品':{formats:['imax','4dx'],theaters:2}}}}));
  await context.route('**/data/screening_format_evidence.json',r=>r.fulfill({json:{version:5,default:{},title_fixtures:{},films:{
   '9002':{imax_camera:'imax_film',imax_expanded_ratio:'mixed',filmed_for_imax:true,imax_dmr_only:false,sources:[{label:'IMAX',url:'https://www.imax.com/movie/test',formats:['imax']}]},
   '9003':{imax_camera:'none',imax_dmr_only:true,filmed_for_imax:false}}}}));
  await context.route('**/api/movies?*',r=>r.fulfill({json:{movies:[{id:9002,tmdbId:9002,title:'テスト作品',year:2026,genres:['Science Fiction','Action'],overview:'宇宙を舞台にした大規模な戦争と追跡。'}],external:[]}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const base=`http://127.0.0.1:${port}/experience.html`;
  const noOverflow=async label=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,label+': no horizontal overflow');
  await page.goto(base,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('[data-exp-tab]').count(),10);
  // 上映中: IMAX撮影と拡大上映・未確認を分けて表示する。
  await page.locator('[data-exp-tab="now"]').click();
  await page.locator('#fgNow .fgGroup').first().waitFor();
  const now=await page.locator('#fgNow').innerText();
  assert.match(now,/IMAXで観る価値あり[\s\S]*テスト作品/);
  assert.match(now,/画面は通常と同じ[\s\S]*拡大上映作品/);
  assert.match(now,/IMAX撮影は未確認[\s\S]*未確認作品/);
  assert.match(await page.locator('#now-playing-formats .fgHowTo').innerText(),/拡大上映/);
  await noOverflow('now');
  // 診断: 4つ答えると結論が1つ出る。アニメに4DXは出ない。
  await page.locator('[data-exp-tab="quiz"]').click();
  for(const [q,v] of [['genre','anime'],['want','body'],['imax','no'],['sick','no']])await page.locator(`.fgQ[data-q="${q}"] .fgOpt[data-v="${v}"]`).click();
  assert.equal(await page.locator('.fgBest').count(),1);
  assert.doesNotMatch(await page.locator('.fgBest b').innerText(),/4DX|MX4D/);
  assert.match(await page.locator('#fgQuizResult').innerText(),/アニメに4DX/);
  await noOverflow('quiz');
  // 劇場・座席
  await page.locator('[data-exp-tab="theater"]').click();
  await page.locator('.fgSeat').first().waitFor();
  assert.equal(await page.locator('.fgSeat').count(),5);
  assert.ok(await page.locator('#fgTheater a[href*="theaters.html?format=IMAX%20GT"]').count()>=1);
  await noOverflow('theater');
  // 料金: 割引＋追加料金の合計
  await page.locator('[data-exp-tab="price"]').click();
  await page.selectOption('#fgBase','service');await page.selectOption('#fgFmt','imax');
  assert.match(await page.locator('#fgTotal strong').innerText(),/1,800円〜2,200円/);
  await noOverflow('price');
  // 用語: 絞り込み
  await page.locator('[data-exp-tab="glossary"]').click();
  await page.locator('#fgFilter').fill('ULTIRA');
  assert.equal(await page.locator('.fgTerm:visible').count(),1);
  await page.locator('#fgFilter').fill('該当しない語');
  assert.equal(await page.locator('#fgNoTerm').isVisible(),true);
  // ?tab= ディープリンク
  await page.goto(base+'?tab=price',{waitUntil:'domcontentloaded'});
  await page.locator('#fgTotal strong').waitFor();
  assert.equal(await page.locator('#formatFinder').isVisible(),false);
  // ライト表示でも、暗いカード上の見出し（画角タブ）が読める明るい色になる。
  await page.goto(base+'?tab=aspect',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});
  const headLum=await page.locator('.ratioExactHead b').first().evaluate(el=>{const [r,g,b]=getComputedStyle(el).color.match(/[\d.]+/g).map(Number);return (0.2126*r+0.7152*g+0.0722*b)/255});
  assert.ok(headLum>0.7,'light theme: card heading on dark card must be light ('+headLum+')');
  // 海中シーンの動き: 画角の3枚と映像の3枚すべてに、画像と同じ位置・大きさで効果レイヤーが重なる。
  assert.equal(await page.locator('.ratioViewport .seaFx').count(),3);
  assert.equal(await page.locator('.qScreen .seaFx').count(),3);
  const fxFit=await page.locator('.gtExact .ratioViewport').evaluate(el=>{const r=el.getBoundingClientRect(),f=el.querySelector('.seaFx').getBoundingClientRect();return Math.abs(r.width/r.height-f.width/f.height)<0.03&&Math.abs(r.top-f.top)<2});
  assert.equal(fxFit,true,'IMAX GT: effect layer matches the 1.43:1 image');
  // おすすめの判定結果: 注釈は「判定のしくみ」にまとめ、共有ボタンを出す。
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('#formatFilm').fill('テスト作品');await page.locator('[data-candidate-index="0"]').click();
  await page.locator('.formatBest .fgShare').waitFor();
  assert.equal(await page.locator('#formatResult .fgHow').count(),1);
  assert.equal(await page.locator('#formatResult > .decisionNote',{hasText:'※'}).count(),0);
  await noOverflow('recommend');
  assert.deepEqual(errors,[]);await context.close();
  console.log('Format guide tabs: passed');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
