/* 映画の地球儀 on a phone: the globe draws, a pin opens its films, search flies to a film. Posters are stubbed. */
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const name=process.env.CINELVA_BROWSER||'chromium',engine=require('playwright')[name],root=path.resolve(__dirname,'..');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const csp=fs.readFileSync(path.join(root,'_headers'),'utf8').match(/Content-Security-Policy: (.*)/)[1].replace('; upgrade-insecure-requests','');
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
(async()=>{
 const server=http.createServer((q,s)=>{const file=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(!file.startsWith(root)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){s.writeHead(404);return s.end()}s.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':csp});fs.createReadStream(file).pipe(s)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${server.address().port}`;
 const browser=await engine.launch(name==='chromium'?{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}:{});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  await context.route(u=>u.hostname!=='127.0.0.1',r=>r.request().url().includes('image.tmdb.org')?r.fulfill({contentType:'image/png',body:pixel}):r.abort());
  const map=JSON.parse(require('node:fs').readFileSync('data/movie-map.json','utf8'));
  // The deploy step makes this file; here one fresh answer and one that is too old to show.
  const hour=ago=>new Date(Date.now()-ago*36e5).toISOString().slice(0,13);
  await context.route(u=>u.pathname==='/data/availability-tags.json',r=>r.fulfill({json:{names:['Netflix','U-NEXT','FOD'],times:[hour(5),hour(24*9)],movies:{372058:[0,[0,2,1]],153:[1,[0]]}}}));
  await context.route(u=>u.pathname==='/data/movie-map-services.json',r=>r.fulfill({json:{generated_at:hour(30)+':00:00Z',names:['Hulu'],films:{616:[0],153:[0]},order:map.generated_at,scores:String.fromCharCode(35+42).repeat(map.count)}}));
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>{if(!/access control checks/.test(e.message))errors.push(e.message)});page.on('console',m=>{if(/Map unavailable|Content Security Policy/.test(m.text()))console.log(name,m.text().slice(0,300))});
  await page.goto(base+'/movie-map.html');
  await page.locator('#movieMap[data-ready],body.noMap').first().waitFor({timeout:60000});
  const drawn=await page.locator('#movieMap[data-ready]').count()===1;
  if(name==='chromium')assert.ok(drawn,'the globe draws');
  if(drawn){
   // Blue is also the colour behind the photo, so land has to show as well: that proves the tiles reach the screen.
   await page.waitForTimeout(3000);
   const shot=(await page.screenshot({path:process.env.CINELVA_SHOT})).toString('base64');
   const [blue,land]=await page.evaluate(async data=>{const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const g=c.getContext('2d');g.drawImage(image,0,0);const d=g.getImageData(0,0,c.width,c.height).data;let n=0,m=0;for(let i=0;i<d.length;i+=4){if(d[i+2]>d[i]+40)n++;if(d[i+1]>d[i+2]+25&&d[i]>d[i+2]+10)m++}return [n/(d.length/4),m/(d.length/4)]},shot);
   console.log(name,'blue share',blue.toFixed(3),'land share',land.toFixed(3));
   assert.ok(blue>.1,'the globe is on screen, blue share '+blue);assert.ok(land>.02,'the photo of the land is on screen, share '+land);
   // The page starts with the globe alone; the list comes when asked for.
   assert.equal(await page.locator('#mapSheet').isVisible(),false,'the list is closed at first');
   assert.notEqual(...await page.locator('#mapKinds button').evaluateAll(all=>all.slice(0,2).map(b=>getComputedStyle(b).backgroundColor)),'the chosen filter is filled');
   await page.locator('#mapList').click();await page.locator('.filmPlaces').first().waitFor();
   assert.match(await page.locator('#sheetName').innerText(),/舞台の映画/);assert.match(await page.locator('.filmPlaces').first().getAttribute('aria-label'),/^舞台 /);
   const pin=page.locator('.mapPin[aria-label^="東京 "]');await pin.waitFor();await pin.press('Enter');
   assert.equal(await page.locator('#sheetName').innerText(),'東京が舞台の映画');
   await page.waitForTimeout(700);
   const [spot,list]=await Promise.all([pin.boundingBox(),page.locator('#mapSheet').boundingBox()]);assert.ok(spot.y+spot.height<list.y,'the chosen town is in view above the list');
  }else await page.locator('[data-list]',{hasText:'東京'}).click();
  await page.locator('.mapFilm').first().waitFor();
  assert.equal(await page.locator('.mapFilm').count(),12);
  // The cards carry what the cards of the other screens carry: subscriptions and the rating box.
  await page.locator('.mapFilm .cinelva-rate-button').nth(11).waitFor();
  assert.deepEqual([...new Set(await page.locator('.mapFilm .rating-value').filter({hasText:/\d/}).allInnerTexts())],['4.2'],'scores come with the page');
  {
   const tagged=title=>page.locator('.mapFilm',{has:page.locator('h3',{hasText:title})}).locator('.svcTag');
   await tagged('君の名は。').first().waitFor();assert.deepEqual(await tagged('君の名は。').allInnerTexts(),['Netflix','U-NEXT']);assert.equal(await tagged('ロスト・イン・トランスレーション').count(),0,'an answer older than a week is not shown');
   assert.deepEqual(await tagged('ラスト・サムライ').allInnerTexts(),['Hulu'],'films outside the daily list have tags too');
  }
  await page.locator('#mapFilms').evaluate(row=>{row.scrollLeft=row.scrollWidth});await page.waitForFunction(()=>document.querySelectorAll('.mapFilm').length>12);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390,'no sideways overflow');
  if(drawn){
   // iPhone Safari with its bars: the chosen town stands between the buttons and the list.
   await page.setViewportSize({width:390,height:664});await page.goto(base+'/movie-map.html?place='+encodeURIComponent('東京'));
   const town=page.locator('.mapPin[aria-label^="東京 "]');await town.waitFor({timeout:60000});await page.locator('.mapFilm .svcTag').first().waitFor();await page.waitForTimeout(500);
   const [low,top]=await Promise.all([town.boundingBox(),page.locator('#mapSheet').boundingBox()]);assert.ok(low.y>170&&low.y+low.height<top.y+32,`town at ${low.y}, list at ${top.y}`);
   await page.setViewportSize({width:390,height:844});
  }
  if(drawn){
   // 映画館: many bubbles with the formats, already where all of Japan is in view; they may overlap in part.
   await page.goto(base+'/movie-map.html?layer=cinema');
   await page.waitForFunction(()=>[...document.querySelectorAll('.mapPin')].filter(b=>/IMAX|Dolby|4DX|MX4D|ScreenX|ULTIRA/.test(b.getAttribute('aria-label')||b.textContent)).length>=30,null,{timeout:60000});
  }
  {
   // 話題順 first, as on the other screens; the choice is kept for the next visit.
   await page.goto(base+'/movie-map.html?place='+encodeURIComponent('東京'));const names=()=>page.locator('.mapFilm h3').allInnerTexts();
   await page.locator('.mapFilm .svcTag').first().waitFor({timeout:60000});assert.equal(await page.locator('#sheetSort').inputValue(),'popular');
   const town=map.places.findIndex(p=>p[0]==='東京'),list=JSON.parse(fs.readFileSync(`data/movie-map-places/${town}.json`,'utf8'));
   assert.deepEqual((await names()).slice(0,12),list.films.slice(0,12).map(f=>f[2]));
   await page.locator('#sheetSort').selectOption('old');await page.waitForFunction(first=>document.querySelector('.mapFilm h3').innerText!==first,list.films[0][2]);
   assert.equal(await page.locator('#sortName').innerText(),'古い順');
   await page.locator('#sheetSort').selectOption('home');await page.waitForFunction(()=>document.querySelector('.mapFilm h3').innerText==='君の名は。');
   await page.reload();await page.locator('.mapFilm').first().waitFor({timeout:60000});assert.equal(await page.locator('#sheetSort').inputValue(),'home');
   await page.locator('#sheetSort').selectOption('popular');
  }
  if(drawn){
   // The cards are on a canvas, so nothing tells when they have been dealt; drawing in software can take seconds.
   const tapUntil=async(pin,x,y,done)=>{for(let i=0;i<9;i++){const at=await pin.boundingBox({timeout:2000}).catch(()=>null);if(at)await page.mouse.click(at.x+x,at.y+y);if(await page.waitForFunction(done,null,{timeout:10000}).then(()=>true,()=>false))return;}throw Error('no card under the finger');};
   // The chosen town holds its films like a hand of cards, on a tall and on a short screen; towns too close to tell apart are listed by name.
   for(const height of [844,664]){
    await page.setViewportSize({width:390,height});await page.goto(base+'/movie-map.html?place='+encodeURIComponent('ニューヨーク'));
    const pin=page.locator('.mapPin[aria-label^="ニューヨーク "]');await pin.waitFor({timeout:60000});await page.locator('.mapFilm').first().waitFor();await page.waitForTimeout(1200);
    await tapUntil(pin,22+50,38-54,()=>/^「.+」の舞台$/.test(document.querySelector('#sheetName').innerText));
    assert.equal(await page.locator('#sheetNear').isVisible(),false,'one film has its own list of places');
    // Without anything chosen the hand is there as well, only smaller; a tap on it opens the town, not one film.
    await page.goto(base+'/movie-map.html?place='+encodeURIComponent('ニューヨーク'));await page.locator('.mapFilm').first().waitFor({timeout:60000});await page.locator('#sheetClose').click();await page.waitForTimeout(1500);
    await tapUntil(pin,22+34,38-37,()=>document.querySelector('#sheetName').innerText.startsWith('ニューヨーク')&&!document.querySelector('#mapSheet').hidden);
    await page.goto(base+'/movie-map.html?place='+encodeURIComponent('ニューヨーク'));await page.locator('#sheetNear button',{hasText:'マンハッタン'}).click({timeout:60000});
    await page.waitForFunction(()=>document.querySelector('#sheetName').innerText.startsWith('マンハッタン'));
   }
   assert.equal(await page.locator('.gTop .gSearchForm').isVisible(),true,'the search of the site is there as on every page');
   await page.setViewportSize({width:390,height:844});
  }
  if(drawn){
   // What stands stays while a finger moves the globe to and fro: a name that goes and comes back is a flicker.
   await page.goto(base+'/movie-map.html?place='+encodeURIComponent('パリ'));await page.locator('.mapFilm').first().waitFor({timeout:60000});await page.locator('#sheetClose').click();await page.waitForTimeout(2500);
   await page.evaluate(()=>{
    const gone=new Set();window.cameBack=[];
    window.nameWatch=new MutationObserver(all=>{for(const m of all){for(const n of m.removedNodes)gone.add(n.ariaLabel);for(const n of m.addedNodes)if(gone.has(n.ariaLabel))window.cameBack.push(n.ariaLabel)}});window.nameWatch.observe(document.querySelector('#mapButtons'),{childList:true});
   });
   await page.mouse.move(195,480);await page.mouse.down();
   for(let t0=Date.now(),q=0;q<1;){q=Math.min(1,(Date.now()-t0)/6000);await page.mouse.move(195+36*Math.sin(q*Math.PI*6),480+24*Math.sin(q*Math.PI*4));await page.waitForTimeout(16)}
   await page.mouse.up();
   // One swipe after another: letting go must not deal the posters anew each time.
   for(const by of [40,-40,40,-40]){await page.mouse.move(195,480);await page.mouse.down();await page.mouse.move(195+by,480,{steps:5});await page.mouse.up();await page.waitForTimeout(150)}
   const back=await page.evaluate(()=>{window.nameWatch.disconnect();return window.cameBack});
   assert.ok(back.length<=1,'names do not flicker while the globe moves: '+back.join(', '));
  }
  // On a short screen the suggestions reach over the strip: every one of them has to stay on top.
  await page.setViewportSize({width:390,height:600});await page.locator('#mapQuery').fill('パリ');await page.locator('#mapHits button').nth(5).waitFor();
  assert.ok(await page.locator('#mapHits').evaluate(list=>{const r=list.getBoundingClientRect();return list.contains(document.elementFromPoint(r.left+40,r.bottom-12))}),'suggestions lie above the list of films');
  await page.setViewportSize({width:390,height:844});
  await page.locator('#mapQuery').fill('ローマの休日');await page.locator('#mapHits li:first-child button',{hasText:'ローマの休日'}).click();
  await page.locator('.sheetPlaces button',{hasText:'ローマ'}).waitFor();
  await page.locator('.mapFilm .cinelva-rate-button').first().waitFor();
  assert.match(page.url(),/film=\d+/);
  assert.match(await page.locator('#sheetName').innerText(),/ローマの休日/);
  if(drawn)assert.deepEqual(await page.locator('.mapPin .pinName').allTextContents(),['ローマ']);
  if(drawn){
   await page.waitForTimeout(1800);
   await page.locator('#sheetClose').click();assert.equal(await page.locator('#mapSheet').isVisible(),false,'x closes the list');
   await page.locator('#mapList').click();await page.locator('.mapFilm').first().waitFor();
   {const box=await page.locator('#mapSheet').boundingBox();await page.mouse.click(195,box.y+10);assert.equal(await page.locator('#mapSheet').isVisible(),false,'the bar closes the list');}
   await page.locator('#mapList').click();await page.locator('.mapFilm').first().waitFor();
   await page.mouse.move(195,200);await page.mouse.down();await page.mouse.move(120,210,{steps:6});await page.mouse.up();await page.waitForTimeout(800);
   assert.equal(await page.locator('#mapSheet').isVisible(),true,'the list stays while the globe turns');
   const swipe=by=>page.evaluate(async by=>{
    const box=document.querySelector('#mapSheet'),r=box.getBoundingClientRect(),send=(type,y)=>box.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:7,pointerType:'touch',isPrimary:true,clientX:100,clientY:r.top+20+y}));
    send('pointerdown',0);for(let k=1;k<=8;k++){send('pointermove',by*k/8);await new Promise(d=>setTimeout(d,40))}send('pointerup',by);await new Promise(d=>setTimeout(d,500));
   },by);
   await swipe(30);assert.equal(await page.locator('#mapSheet').isVisible(),true,'a short pull springs back');
   await swipe(200);assert.equal(await page.locator('#mapSheet').isVisible(),false,'a swipe down closes the list');
   await page.mouse.move(195,300);await page.mouse.down();await page.mouse.move(150,305,{steps:6});await page.mouse.up();await page.waitForTimeout(800);
   assert.equal(await page.locator('#mapSheet').isVisible(),false,'it stays closed while the globe turns');
   await page.locator('#mapQuery').fill('ローマの休日');await page.locator('#mapHits li:first-child button',{hasText:'ローマの休日'}).click();await page.locator('.sheetPlaces button',{hasText:'ローマ'}).waitFor();
  }
  await page.reload();await page.locator('.sheetPlaces button',{hasText:'ローマ'}).waitFor({timeout:60000});
  // The film's own page says where it is set and leads back here.
  await context.route(u=>u.pathname==='/api/movie-detail',r=>r.fulfill({json:{movie:{id:804,tmdbId:804,title:'ローマの休日',release_date:'1953-08-27'}},headers:{'access-control-allow-origin':'*'}}));
  const film=await context.newPage();await film.goto(base+'/search.html?id=804');const link=film.locator('.detailPlaces');await link.waitFor();
  assert.match(await link.innerText(),/舞台\s*ローマ/);assert.equal(await link.getAttribute('href'),'movie-map.html?film=804');assert.equal(await film.evaluate(()=>document.documentElement.scrollWidth),390);
  await film.close();
  // Places of films one has seen are marked in gold; with nothing recorded, the list of film ids is not fetched for it.
  for(const seen of [false,true]){
   const own=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),tab=await own.newPage();let asked=0;
   await own.route(u=>!u.href.startsWith(base),r=>r.abort());tab.on('request',r=>{if(r.url().includes('movie-map-ids.json'))asked++});
   if(seen)await own.addInitScript(()=>localStorage.setItem('cinelva-library-records-v2',JSON.stringify({804:{id:'804',tmdbId:804,title:'ローマの休日',rating:4,watched:true}})));
   await tab.goto(base+'/movie-map.html');
   if(seen){await tab.locator('.hasGold').waitFor({timeout:60000});await tab.locator('[data-kind="seen"]').click();await tab.waitForFunction(()=>/^1作品・\d+か所$/.test(document.querySelector('#sheetNote').textContent)||document.querySelector('.stripNone,.mapFilm'));}
   else{await tab.waitForTimeout(4000);assert.equal(await tab.locator('.hasGold').count(),0);assert.equal(asked,0,'nothing extra is downloaded')}
   await own.close();
  }
  // 年代: map and list follow the chosen decade, the address keeps it, and a town without such films opens with all of them.
  {
   const own=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'}),tab=await own.newPage();
   await own.route(u=>!u.href.startsWith(base),r=>r.abort());await tab.goto(base+'/movie-map.html?place='+encodeURIComponent('東京'));
   const note=()=>tab.evaluate(()=>parseInt(document.querySelector('#sheetNote').textContent));
   await tab.locator('.mapFilm').first().waitFor({timeout:60000});const all=await note();
   await tab.locator('#mapEra').click();await tab.locator('[data-era="1990"]').click();await tab.waitForFunction(n=>{const now=parseInt(document.querySelector('#sheetNote').textContent);return now>0&&now<n},all);
   assert.equal(new URL(tab.url()).searchParams.get('era'),'1990');assert.equal(await tab.locator('#eraName').textContent(),'1990年代');
   const nineties=await note();await tab.goto(base+'/movie-map.html?era=1990&place='+encodeURIComponent('東京'));await tab.waitForFunction(n=>parseInt(document.querySelector('#sheetNote').textContent)===n,nineties,{timeout:60000});
   // Several decades add up, whichever is touched first; the list stays open until a touch elsewhere.
   const shows=n=>tab.waitForFunction(n=>parseInt(document.querySelector('#sheetNote').textContent)===n,n);
   await tab.goto(base+'/movie-map.html?era=1970&place='+encodeURIComponent('東京'));await tab.waitForFunction(()=>parseInt(document.querySelector('#sheetNote').textContent)>0,null,{timeout:60000});const seventies=await note();
   await tab.locator('#mapEra').click();await tab.locator('[data-era="1990"]').click();await shows(nineties+seventies);assert.equal(await tab.locator('#eraName').textContent(),'1970・1990年代');
   assert.equal(new URL(tab.url()).searchParams.get('era'),'1990-1970');await tab.locator('[data-era="1980"]').click();await tab.waitForFunction(()=>document.querySelector('#eraName').textContent==='1970〜1990年代');
   await tab.locator('[data-era="1980"]').click();await shows(nineties+seventies);
   await tab.locator('[data-era="1970"]').click();await shows(nineties);await tab.locator('[data-era=""]').click();await shows(all);assert.equal(new URL(tab.url()).searchParams.get('era'),null);
   // On a short screen the last row lies over the films and can still be touched.
   await tab.setViewportSize({width:375,height:600});for(const b of await tab.locator('#eraList button').all())assert.ok(await b.evaluate(n=>{const r=n.getBoundingClientRect();return r.bottom<=innerHeight&&n.scrollWidth<=n.clientWidth&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===n}),await b.textContent());
   await tab.mouse.click(195,500);assert.equal(await tab.locator('#eraList').isVisible(),false);
   await own.close();
  }
  // From the globe down to a town about 100 pictures are fetched (170 once, when layers were swapped on the way).
  {
   const own=await browser.newContext({viewport:{width:390,height:664},reducedMotion:'reduce'}),tab=await own.newPage();let pictures=0,large=0;
   await own.route(u=>!u.href.startsWith(base),r=>r.abort());tab.on('request',r=>{if(/globe\/\d/.test(r.url()))pictures++;if(/globe\/[79]/.test(r.url()))large++});
   await tab.goto(base+'/movie-map.html');await tab.locator('#movieMap[data-ready]').waitFor({timeout:60000});await tab.waitForTimeout(2500);
   await tab.mouse.move(195,300);for(let i=0;i<40;i++){await tab.mouse.wheel(0,-70);await tab.waitForTimeout(40)}await tab.waitForTimeout(2000);
   // The large ones weigh ten times as much; how many small ones are passed on the way depends on the speed of the machine.
   assert.ok(pictures>10&&pictures<160,pictures+' pictures');assert.ok(large<45,large+' large pictures');console.log('pictures',pictures,'large',large);await own.close();
  }
  // Someone who once chose another order gets a list on opening the map and in a town: 評価順 used to wait for scores that waited for the list.
  for(const order of ['score','new'])for(const place of ['','?place='+encodeURIComponent('ワルシャワ')]){
   const own=await browser.newContext({viewport:{width:390,height:664},reducedMotion:'reduce'}),tab=await own.newPage();
   await own.addInitScript(key=>localStorage.setItem('cinelva.mapSort',key),order);await own.route(u=>!u.href.startsWith(base),r=>r.abort());
   await tab.goto(base+'/movie-map.html'+place);if(!place)await tab.locator('#mapList').click({timeout:60000});await tab.locator('.mapFilm').first().waitFor({timeout:30000});await tab.locator('.mapFilm .filmServices > *').first().waitFor({timeout:30000});
   await own.close();
  }
  assert.deepEqual(errors,[]);
  console.log(`${name}: movie map passed at 390px (${drawn?'globe':'list fallback, no WebGL here'})`);
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
