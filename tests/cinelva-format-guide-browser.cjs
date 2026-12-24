const {chromium,webkit}=require('playwright'),{spawn}=require('child_process'),net=require('net'),assert=require('assert/strict'),{waitForLocalServer}=require('./helpers/local-server.cjs');
const mockBackendApi=require('./helpers/mock-backend-api.cjs');
// WebKit reports local data fetches cancelled by a deliberate page.goto() as pageerrors; they are not defects.
const NAV_ABORTED_FETCH=/^[^\n]*(?:127\.0\.0\.1:\d+\/data\/[^\s]+\.json|cinelva-api\.vongole-bianco-7\.workers\.dev\/api\/[^\s]+) due to access control checks\.?$/;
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
  assert.equal(await page.locator('[data-exp-tab]').count(),0,'タブは置かず1画面にまとめる');
  assert.equal(await page.locator('[data-exp-tab="now"]').count(),0,'上映中タブは置かない');
  assert.equal(await page.locator('[data-exp-tab="glossary"]').count(),0,'用語タブは置かない');
  assert.equal(await page.locator('[data-exp-tab="quiz"]').count(),0,'診断タブは置かない');
  // 拡大上映・額縁上映の説明は画角タブにある。
  assert.equal(await page.locator('#imax-upscale button').count(),2,'拡大上映は大きな画面の切り替えで見せる');
  await noOverflow('aspect');
  // 劇場・座席
  await page.waitForFunction(()=>/対応の劇場 \d+館/.test(document.querySelector('#fmtLinks a[data-fmt="IMAX GT"]')?.textContent||''));
  assert.equal(await page.locator('.fgSeat').count(),0,'個別方式に席があるので単独の座席エリアは置かない');
  assert.ok(await page.locator('#fmtLinks a[href*="theaters.html?format=IMAX"]').count()>=1);
  await noOverflow('theater');
  // 料金: 割引＋追加料金の合計
  await page.evaluate(()=>{document.getElementById('priceAll').open=true});
  assert.equal(await page.locator('.fgRule').count(),8);
  const imax=async b=>page.locator('.fgRule[data-key="imax"] .fgLine[data-base="'+b+'"] .fgNum').innerText();
  assert.match(await imax('general'),/2,500〜3,000円/);
  assert.match(await imax('service'),/1,800〜2,200円/);
  assert.match(await imax('late'),/2,000〜2,400円/);
  await noOverflow('price');
  // 旧タブへのリンクは比較タブで該当方式を選んだ状態になる。
  for(const [tab,label] of [['special','4DX'],['screenx','ScreenX']]){await page.goto(base+'?tab='+tab,{waitUntil:'domcontentloaded'});assert.equal(await page.locator('#ratioSliderName').innerText(),label);await noOverflow(tab)}
  await page.goto(base+'?tab=visual',{waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#aspect').isVisible(),true);
  // ?tab= ディープリンク
  await page.goto(base+'?tab=price',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{document.getElementById('priceAll').open=true});
  await page.locator('.fgRule').first().waitFor();
  assert.equal(await page.locator('#format-prices').isVisible(),true);
  // ライト表示でも、暗いカード上の見出し（画角タブ）が読める明るい色になる。
  await page.goto(base+'?tab=aspect',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});
  await page.locator('.ratioPresets button[data-v="1"]').click();
  assert.equal(await page.locator('#ratioSliderName').innerText(),'Dolby Cinema');
  const tops=await page.locator('.ratioPresets button').evaluateAll(b=>b.slice(0,5).map(x=>Math.round(x.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size,1,'the normal, Dolby and three IMAX buttons share one row ('+tops+')');
  await noOverflow('aspect');
  // おすすめの判定結果: 作品詳細と同じカードに共有ボタンだけを足す。
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('#formatFilm').fill('テスト作品');await page.locator('[data-candidate-index="0"]').click();
  await page.locator('#formatResult .sfx .fgShare').waitFor();
  assert.equal(await page.locator('#formatResult .fgHow, #formatResult .decisionNote').count(),0);
  await noOverflow('recommend');
  // 拡大上映: IMAXを選んだときだけ切り替えが出て、選ぶと解説に黒い縁の説明が加わる。
  await page.goto(base+'?tab=imax-upscale',{waitUntil:'load'});
  await page.waitForFunction(()=>document.querySelector('#imax-upscale [data-blow="1"]')?.getAttribute('aria-pressed')==='true');
  assert.match(await page.locator('.fmtGuide').innerText(),/上下は黒い縁/);
  assert.equal(await page.locator('#ratioSliderName').innerText(),'IMAX(デジタル)');
  assert.doesNotMatch(await page.locator('.ratioStage').innerText(),/undefined/);
  // 同じページのままハッシュだけが変わっても、拡大上映の画面になる。
  await page.goto(base,{waitUntil:'load'});
  await page.evaluate(()=>{window.showFormat(0);location.hash='imax-upscale';});
  await page.waitForFunction(()=>document.querySelector('#ratioSliderName')?.textContent==='IMAX(デジタル)'&&document.querySelector('#imax-upscale [data-blow="1"]')?.getAttribute('aria-pressed')==='true');
  await page.evaluate(()=>window.showFormat(1));
  await page.locator('#imax-upscale').waitFor({state:'hidden'});
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>window.showFormat(1));
  const stage3d=page.locator('.f3dBox');
  await page.waitForFunction(()=>document.querySelector('.f3dBox').dataset.speakers==='23');
  await page.waitForFunction(()=>Number(document.querySelector('.f3dBox').dataset.lit)>=1,null,{timeout:8000});
  assert.match(await page.locator('.spkHead').innerText(),/Dolby Atmos 最大64系統\s+壁と天井から鳴る/);
  assert.equal(await page.locator('.sndPlay').count(),0,'音は鳴らさない');
  await page.evaluate(()=>window.showFormat(0));
  await page.waitForFunction(()=>document.querySelector('.f3dBox').dataset.speakers==='13');
  assert.match(await page.locator('.spkHead').innerText(),/5\.1 \/ 7\.1ch\s+壁から鳴る/);
  await page.evaluate(()=>window.showFormat(5));
  await page.locator('.ratioStage .fxChips button').first().waitFor();
  assert.equal(await page.locator('.ratioStage .barTop, .ratioFrame').count(),0,'黒帯や白枠で画角を表さない');
  await noOverflow('sound');
  assert.deepEqual(errors,[]);await context.close();
  console.log('Format guide tabs: passed');
 }finally{await browser?.close();server.kill()}
})().catch(e=>{console.error(e);process.exitCode=1});
