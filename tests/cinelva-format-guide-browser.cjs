const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
// WebKit reports local data fetches cancelled by a deliberate page.goto() as pageerrors; they are not defects.
const NAV_ABORTED_FETCH=/^[^\n]*127\.0\.0\.1:\d+\/data\/[^\s]+\.json due to access control checks\.?$/;
// 上映方式ガイド: 上映中・劇場/座席・料金タブ、判定結果の共有ボタン、海中シーンの動き。
(async()=>{
 const listener=net.createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
 const server=spawn('python',['-m','http.server',String(port),'--bind','127.0.0.1'],{stdio:'ignore'});let browser;
 try{await waitForLocalServer(port);const isWebkit=process.env.CINELVA_BROWSER==='webkit';browser=await (isWebkit?webkit:chromium).launch(!isWebkit&&process.env.CINELVA_LOCAL_CHROME?{executablePath:process.env.CINELVA_LOCAL_CHROME,args:['--no-sandbox']}:{});
  const context=await browser.newContext({viewport:{width:390,height:844}});await mockBackendApi(context);
  await context.route('**/data/screening_live_formats.json',r=>r.fulfill({json:{titles:{'テスト作品':{formats:['imax'],theaters:3},'拡大上映作品':{formats:['imax'],theaters:3},'未確認作品':{formats:['imax','4dx'],theaters:2}}}}));
  await context.route('**/data/screening_format_evidence.json',r=>r.fulfill({json:{version:5,default:{},title_fixtures:{},films:{
   '9002':{imax_camera:'imax_film',imax_expanded_ratio:'mixed',filmed_for_imax:true,imax_dmr_only:false,sources:[{label:'IMAX',url:'https://www.imax.com/movie/test',formats:['imax']}]},
   '9003':{imax_camera:'none',imax_dmr_only:true,filmed_for_imax:false}}}}));
  await context.route('**/api/movies?*',r=>r.fulfill({json:{movies:[{id:9002,tmdbId:9002,title:'テスト作品',year:2026,genres:['Science Fiction','Action'],overview:'宇宙を舞台にした大規模な戦争と追跡。'}],external:[]}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{if(!NAV_ABORTED_FETCH.test(e.message))errors.push(e.message)});
  const base=`http://127.0.0.1:${port}/experience.html`;
  const noOverflow=async label=>assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,label+': no horizontal overflow');
  await page.goto(base,{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('[data-exp-tab]').count(),2);
  assert.equal(await page.locator('[data-exp-tab="now"]').count(),0,'上映中タブは置かない');
  assert.equal(await page.locator('[data-exp-tab="glossary"]').count(),0,'用語タブは置かない');
  assert.equal(await page.locator('[data-exp-tab="quiz"]').count(),0,'診断タブは置かない');
  // 拡大上映の見分け方は画角タブにある。
  assert.match(await page.locator('#aspect .fgHowTo').innerText(),/拡大上映/);
  await noOverflow('aspect');
  // 劇場・座席
  await page.locator('[data-exp-tab="theater"]').click();
  await page.locator('.fgSeat').first().waitFor();
  assert.equal(await page.locator('.fgSeat').count(),5);
  assert.ok(await page.locator('#fgTheater a[href*="theaters.html?format=IMAX"]').count()>=1);
  // 座席の図が先、方式ごとの映画館は一番下。IMAXの種類の話は画角タブにあるので置かない。
  const order=await page.locator('#fgTheater .fgH3').allInnerTexts();
  assert.deepEqual(order,['どの席がいい？','方式ごとの映画館']);
  await noOverflow('theater');
  // 料金: 割引＋追加料金の合計
  assert.equal(await page.locator('.fgRule').count(),8);
  assert.match(await page.locator('.fgRule[data-key="imax"] .off').innerText(),/1,800〜2,200円/);
  await page.locator('[data-discount="late"]').click();
  assert.match(await page.locator('.fgRule[data-key="imax"] .off').innerText(),/2,000〜2,400円/);
  await noOverflow('price');
  // 旧タブへのリンクは比較タブで該当方式を選んだ状態になる。
  for(const [tab,label] of [['special','4DX'],['screenx','ScreenX']]){await page.goto(base+'?tab='+tab,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#ratioSliderName').innerText(),label);await noOverflow(tab)}
  await page.goto(base+'?tab=visual',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#aspect').isVisible(),true);
  // ?tab= ディープリンク
  await page.goto(base+'?tab=price',{waitUntil:'domcontentloaded'});
  await page.locator('.fgRule').first().waitFor();
  assert.equal(await page.locator('#formatFinder').isVisible(),false);
  // ライト表示でも、暗いカード上の見出し（画角タブ）が読める明るい色になる。
  await page.goto(base+'?tab=aspect',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});
  await page.locator('.ratioPresets button[data-v="1"]').click();
  assert.equal(await page.locator('#ratioSliderName').innerText(),'Dolby Cinema');
  await page.locator('.fmtModes [data-mode="list"]').click();
  assert.equal(await page.locator('#ratioSlider').isVisible(),false);
  await noOverflow('aspect list');
  const headLum=await page.locator('.ratioExactHead b').first().evaluate(el=>{const [r,g,b]=getComputedStyle(el).color.match(/[\d.]+/g).map(Number);return (0.2126*r+0.7152*g+0.0722*b)/255});
  assert.ok(headLum>0.7,'light theme: card heading on dark card must be light ('+headLum+')');
  // 海中シーンの動き: 方式比較の5枚すべてに、画像と同じ位置・大きさで効果レイヤーが重なる。
  assert.equal(await page.locator('.ratioViewport .seaFx').count(),5);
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
