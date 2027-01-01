// MY評価から反映ダイアログ: 記録にポスターが無くても、IDからポスターを補完して表示する。
const assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const {chromium}=require('playwright');
const {waitForLocalServer}=require('./helpers/local-server.cjs');
(async()=>{
 const port=8793,server=spawn('python3',['-m','http.server',String(port)],{stdio:'ignore'});
 try{
  await waitForLocalServer(port);
  const opts=process.env.CINELVA_CHROMIUM_EXECUTABLE?{executablePath:process.env.CINELVA_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{};
  const browser=await chromium.launch(opts),page=await browser.newPage({viewport:{width:390,height:800}});
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64');
  await page.route(/image\.tmdb\.org/,r=>r.fulfill({status:200,contentType:'image/png',body:png}));
  await page.route(/workers\.dev\/api\/movie-detail/,r=>{const id=Number(new URL(r.request().url()).searchParams.get('id'));r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({movie:{id,tmdbId:id,title:'作品'+id,release_date:'2025-05-01',poster_path:'/p'+id+'.jpg'}})});});
  await page.route(/workers\.dev\/(?!api\/movie-detail)/,r=>r.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"movies":[],"external":[]}'}));
  // The dialog follows the year the poster picker opens on, which is last year until the new year's list exists.
  const year=JSON.parse(require('node:fs').readFileSync('data/best10-candidates.json','utf8')).default_year;
  await page.addInitScript(y=>{if(localStorage.getItem('seeded'))return;localStorage.setItem('seeded','1');
   const rec={};[[101,'作品101'],[102,'作品102']].forEach(([id,t],i)=>rec[id]={id,tmdbId:id,title:t,year:y,rating:4.9-i*.1,watched:true,watchedAt:y+'-03-01',poster:''});
   localStorage.setItem('cinelva-library-records-v2',JSON.stringify(rec));},year);
  await page.goto(`http://localhost:${port}/my-best10.html`);
  await page.locator('#applyTopRatings').evaluate(b=>{b.hidden=false;b.style.display='block'});
  await page.locator('#applyTopRatings').click({force:true});
  await page.waitForSelector('#topRatingsCandidates li');
  await page.waitForFunction(()=>document.querySelectorAll('#topRatingsCandidates img.trPoster').length===2,null,{timeout:8000});
  console.log('MY評価反映ダイアログ: ポスター補完OK');
  await browser.close();
 }finally{server.kill()}
})().catch(e=>{console.error(e);process.exit(1)});
