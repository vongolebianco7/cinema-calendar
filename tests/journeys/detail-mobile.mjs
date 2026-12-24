import {chromium,webkit} from 'playwright';
import {assertNoPageOverflow,attachPageErrorCollector,metricOutputPath,recordMetric,writeMetrics} from '../product/helpers/metric-harness.mjs';

const base=process.env.CINEMAP_BASE_URL||'http://127.0.0.1:4173';
const browserName=process.env.CINEMAP_BROWSER||'chromium';
const browserType={chromium,webkit}[browserName];
if(!browserType)throw new Error(`Unsupported browser ${browserName}`);
const emptyDna={directors:[],writers:[],cinematography:[],music:[],editing:[],production:[]};
const movie={id:'mobile-fixture',tmdbId:'mobile-fixture',title:'ゴジラ-0.0',original_title:'Godzilla Minus Zero',year:2026,date:'2026-11-03',score:8.0,runtime:135,genres:['アクション','SF'],cast:[],countries:['日本'],director:'Director',overview:'detail fixture',availability:{},dna:emptyDna,related:[],director_works:[],_currentlyPlaying:true};
const browser=await browserType.launch();const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3});
await context.route('**/api/movie-detail?*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({movie})}));
const rows=[];
async function score(id,points,url,ready){const page=await context.newPage(),errors=attachPageErrorCollector(page);let loaded=false,overflow={pass:false,overflow:9999};try{const r=await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await ready(page);if(id==='DETAIL-12'){const runtime=await page.locator('#movieInformation').locator('.infoRow').filter({hasText:'上映時間'}).textContent();if(!runtime?.includes('135分'))throw Error('movie detail runtime missing');if(await page.locator('#detail a[href*="filmarks.com/search/movies?q="]').count()!==1)throw Error('movie detail Filmarks link missing');await page.locator('#detail .formatCompact.recommended[data-format-key="imax"]').waitFor({timeout:8000});const order=await page.locator('#detail').evaluate(el=>({timeline:el.querySelector('#movieInformation')?.nextElementSibling?.querySelector('h3')?.textContent,relatedLast:el.lastElementChild?.id==='relatedWorks'}));if(order.timeline!=='公開・視聴タイムライン'||!order.relatedLast)throw Error('movie detail section order incorrect: '+JSON.stringify(order));}loaded=Boolean(r&&r.status()<400);overflow=await assertNoPageOverflow(page);}catch(e){errors.push(String(e));}const pass=loaded&&errors.length===0&&overflow.pass;recordMetric(rows,{id,status:pass?'pass':'fail',earned:pass?points:0,browser:browserName,details:JSON.stringify({loaded,errors,overflowPx:overflow.overflow})});await page.close();}
await score('DETAIL-12',2,`${base}/search.html?id=mobile-fixture&search=Mobile%20Fixture%20Film`,async p=>{await p.waitForSelector('#detail h2',{timeout:8000});});
writeMetrics(metricOutputPath('detail-mobile',browserName),rows);await browser.close();console.log(`Wrote ${rows.length} detail mobile metrics for ${browserName}`);
