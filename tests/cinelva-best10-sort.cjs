// 公開作から選ぶ一覧の並び順: 話題順（既定）/ 公開日順 / MY評価順（評価がある端末のみ）。
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8797,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const index=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','best10-candidates.json'),'utf8'));
  const year=index.default_year||index.years[0].year;
  const films=JSON.parse(fs.readFileSync(path.join(__dirname,'..','data','best10-candidates',year+'.json'),'utf8')).films;
  const dateOf=f=>String(f.date||'');
  const undated=f=>!f.date;
  const byDate=sign=>[...films].map((f,i)=>[f,i]).sort((a,b)=>(undated(a[0])-undated(b[0]))||sign*dateOf(a[0]).localeCompare(dateOf(b[0]))||a[1]-b[1]).map(x=>x[0].title);
  const oldest=byDate(1),newest=byDate(-1);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts);
  const open=async seed=>{
   const page=await browser.newPage({viewport:{width:390,height:844}});
   if(seed)await page.addInitScript(r=>{try{localStorage.setItem('cinelva-library-records-v2',JSON.stringify(r))}catch(e){}},seed);
   await page.route(/workers\.dev|image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'application/json',body:'{"movies":[]}'}));
   await page.goto(`http://localhost:${port}/my-best10.html`);
   await page.waitForSelector('.qpItem',{timeout:15000});
   return page;
  };
  const firstTitles=(page,n)=>page.$$eval('.qpItem',(els,n)=>els.slice(0,n).map(e=>e.title),n);
  // 評価なし: MY評価順は出ず、既定は話題順（ファイル順）。
  let page=await open(null);
  assert.equal(await page.locator('.qpSort [data-sort=mine]').isHidden(),true,'MY rating sort is hidden without ratings');
  assert.equal(await page.locator('.qpSort [data-sort=pop]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(await firstTitles(page,3),films.slice(0,3).map(f=>f.title));
  await page.click('.qpSort [data-sort=old]');
  assert.deepEqual(await firstTitles(page,5),oldest.slice(0,5),'oldest release first');
  assert.equal(await page.locator('.qpSort [data-sort=old]').getAttribute('aria-pressed'),'true');
  await page.click('.qpSort [data-sort=new]');
  assert.deepEqual(await firstTitles(page,5),newest.slice(0,5),'newest release first');
  // 公開日のない作品（年だけ分かる作品）は、どちらの順でも先頭に来ない。
  const undatedTitles=new Set(films.filter(f=>!f.date).map(f=>f.title));
  assert.ok(undatedTitles.size>0,'fixture year has undated films');
  // Early in January the new year's list is short: no more films can lead it than have a date.
  const leading=Math.min(20,films.length-films.filter(undated).length);
  assert.equal((await firstTitles(page,leading)).some(x=>undatedTitles.has(x)),false,'undated films are not among the newest');
  await page.click('.qpSort [data-sort=old]');
  assert.equal((await firstTitles(page,leading)).some(x=>undatedTitles.has(x)),false,'undated films are not among the oldest');
  await page.click('.qpSort [data-sort=new]');
  assert.equal(await page.locator('.qpSort [data-sort=old]').getAttribute('aria-pressed'),'false');
  await page.click('.qpSort [data-sort=pop]');
  assert.deepEqual(await firstTitles(page,3),films.slice(0,3).map(f=>f.title),'popularity order comes back');
  // 選んだ作品の番号バッジは楕円ではなく円（10番も同じ幅と高さ）。
  for(let i=0;i<10;i++)await page.locator('.qpItem').nth(i).click();
  const badge=await page.$$eval('.qpItem.on',els=>els.map(e=>{const c=getComputedStyle(e,'::after');return [c.width,c.height,c.borderTopLeftRadius]}));
  assert.equal(badge.length,10,'ten films selected');
  badge.forEach(([w,h,r])=>{assert.equal(w,h,'rank badge is a circle');assert.equal(r,'50%')});
  await page.close();
  // 評価あり: MY評価順が出て、評価の高い順に並ぶ。
  const rec={};[[4,5],[20,4.5],[2,3]].forEach(([i,r])=>{const id=films[i].tmdbId;rec[id]={id:Number(id),tmdbId:Number(id),title:films[i].title,year:Number(year),rating:r,watched:true,watchedAt:year+'-02-01'}});
  page=await open(rec);
  await page.locator('.qpSort [data-sort=mine]').waitFor({state:'visible',timeout:3000});
  await page.click('.qpSort [data-sort=mine]');
  assert.deepEqual(await firstTitles(page,3),[4,20,2].map(i=>films[i].title),'rated films come first, highest first');
  console.log('並び順: 話題順/新しい順/古い順/MY評価順OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
