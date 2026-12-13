import { chromium, webkit } from 'playwright';
import fs from 'node:fs';
const base='http://127.0.0.1:4173';
const candidates=['index.html','discover.html','poster-quiz.html','my-cinemap.html'];
const browserName=process.env.CINEMAP_BROWSER||'chromium';
const browserType={chromium,webkit}[browserName];
if(!browserType)throw new Error(`Unsupported CINEMAP_BROWSER: ${browserName}`);
const browser=await browserType.launch();
const watchdog=setTimeout(()=>{console.error(`${browserName}: mobile smoke exceeded 150 seconds; terminating hung browser`);process.exit(124)},150000);
watchdog.unref();
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:3});
await context.addInitScript(()=>{const nativeFetch=window.fetch.bind(window);window.fetch=(resource,options)=>{const address=typeof resource==='string'?resource:resource?.url;if(address&&new URL(address,location.href).pathname.includes('/api/'))return Promise.resolve(new Response('{"results":[],"movies":[],"theaters":[],"schedules":[]}',{status:200,headers:{'content-type':'application/json'}}));return nativeFetch(resource,options)}});
await context.route('**/*',route=>{const request=route.request(),url=new URL(request.url());if(!url.pathname.includes('/api/'))return route.continue();const requestHeaders=request.headers(),method=requestHeaders['access-control-request-method']||'GET';return route.fulfill({status:request.method()==='OPTIONS'?204:200,contentType:'application/json',headers:{'access-control-allow-origin':'http://127.0.0.1:4173','access-control-allow-methods':`${method}, OPTIONS`,'access-control-allow-headers':requestHeaders['access-control-request-headers']||'content-type,authorization'},body:request.method()==='OPTIONS'?'':'{"results":[],"movies":[],"theaters":[],"schedules":[]}'});});
await context.route('https://image.tmdb.org/t/p/**',route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aQXcAAAAASUVORK5CYII=','base64')}));
const page=await context.newPage();
const errors=[];
const optionalMovieBackendError=/(?:cinelva-api\.vongole-bianco-7\.workers\.dev|cinelva-api\.vongole-bianco-7\.workers\.dev)\/api\/movies.*access control checks|127\.0\.0\.1:4173\/data\/streaming-official-current\.json.*access control checks/i;
page.on('pageerror',e=>{if(!optionalMovieBackendError.test(e.message))errors.push('pageerror: '+e.message)});
fs.mkdirSync('artifacts/mobile-smoke',{recursive:true});
async function navigate(path){
 let lastError;
 for(let attempt=1;attempt<=2;attempt++){
  try{return await page.goto(`${base}/${path}`,{waitUntil:'domcontentloaded',timeout:30000})}
  catch(err){lastError=err;if(browserName!=='webkit'||attempt===2)throw err;await page.waitForTimeout(500)}
 }
 throw lastError;
}
for(const path of candidates){
 console.log(`${browserName}: checking ${path}`);
 const res=await navigate(path);
 console.log(`${browserName}: navigated ${path} HTTP ${res?.status()}`);
 if(!res||res.status()>=400){if(path==='index.html')errors.push(`${path}: HTTP ${res?.status()??'no response'}`);continue}
 if(path==='index.html')await page.waitForLoadState('networkidle',{timeout:5000}).catch(()=>console.warn('Index remained network-active; proceeding with DOM-ready smoke checks'));
 if(path==='poster-quiz.html'){
  await page.locator('.posterFrame').waitFor();
  const frame=page.locator('.posterFrame');
  if(await page.locator('.posterQuizCounter').innerText()!=='1 / 10 問')errors.push('poster-quiz.html: should start a 10-question game');
  if(!['mosaic','zoom','tiles'].includes(await frame.getAttribute('data-mode')))errors.push('poster-quiz.html: a reveal style should be chosen');
  if(await frame.getAttribute('data-level')!=='0')errors.push('poster-quiz.html: should start with no hints used');
  const skip=page.locator('.skipButton');
  const skipStyle=await skip.evaluate(button=>({background:getComputedStyle(button).backgroundColor,border:getComputedStyle(button).borderTopColor}));
  if(!await skip.isVisible()||skipStyle.border==='rgba(0, 0, 0, 0)')errors.push('poster-quiz.html: unknown answer action must look like a button');
  for(let expected=2;expected<=10;expected++){
   await page.locator('.revealButton').click();
   if(await frame.getAttribute('data-level')!==String(expected-1))errors.push(`poster-quiz.html: hint ${expected-1} should open more of the poster`);
  }
  if(!(await page.locator('.posterPotentialScore').innerText()).includes('+1 点'))errors.push('poster-quiz.html: nine hints should leave one possible point');
  if(!await page.locator('.revealButton').isDisabled())errors.push('poster-quiz.html: reveal button should stop after nine hints');
  const input=page.locator('.answerInput');
  if(!await page.locator('.answerButton').isDisabled())errors.push('poster-quiz.html: answering needs a picked suggestion');
  const pick=async title=>{
   await input.fill(title);
   await page.locator('.posterAnswerSuggestion').filter({has:page.getByText(title,{exact:true})}).first().click();
  };
  const otherTitle=await page.evaluate(async poster=>{
   const catalog=await fetch('/data/poster-quiz-catalog.json').then(response=>response.json());
   const path=new URL(poster,location.href).pathname;
   return catalog.questions.find(movie=>new URL(movie.poster).pathname!==path).title;
  },await page.locator('.posterImage').getAttribute('src'));
  await pick(otherTitle);
  await page.locator('.answerButton').click();
  const feedback=await page.locator('.posterFeedback').innerText();
  if(!feedback.includes('不正解'))errors.push('poster-quiz.html: wrong answer feedback missing');
  if(!feedback.includes('0点')||!await page.locator('.posterAnswerReveal').isVisible()||await input.isVisible())errors.push('poster-quiz.html: missing with no points left should end the question and show the film');
  await page.locator('.nextButton').click();
  const currentPoster=await page.locator('.posterImage').getAttribute('src');
  const expectedTitle=await page.evaluate(async poster=>{
   const catalog=await fetch('/data/poster-quiz-catalog.json').then(response=>response.json());
   const path=new URL(poster,location.href).pathname;
   return catalog.questions.find(movie=>new URL(movie.poster).pathname===path)?.title||'';
  },currentPoster);
  await pick(await page.evaluate(async title=>{
   const catalog=await fetch('/data/poster-quiz-catalog.json').then(response=>response.json());
   return catalog.questions.find(movie=>movie.title!==title).title;
  },expectedTitle));
  await page.locator('.answerButton').click();
  if(!(await page.locator('.posterFeedback').innerText()).includes('残り7点')||!await input.isVisible())errors.push('poster-quiz.html: a miss should cost 3 points and allow another answer');
  await pick(expectedTitle);
  await page.locator('.answerButton').click();
  if(!expectedTitle||!await page.locator('.posterAnswerReveal').isVisible()||await page.locator('.posterAnswerRevealTitle').innerText()!==expectedTitle)errors.push('poster-quiz.html: correct answer should show the film title prominently');
  await page.locator('.nextButton').click();
  const skippedPoster=await page.locator('.posterImage').getAttribute('src');
  const skippedTitle=await page.evaluate(async poster=>{
   const catalog=await fetch('/data/poster-quiz-catalog.json').then(response=>response.json());
   const path=new URL(poster,location.href).pathname;
   return catalog.questions.find(movie=>new URL(movie.poster).pathname===path)?.title||'';
  },skippedPoster);
  await skip.click();
  if(!(await page.locator('.posterFeedback').innerText()).includes('0点')||!await page.locator('.posterAnswerReveal').isVisible()||await page.locator('.posterAnswerRevealTitle').innerText()!==skippedTitle)errors.push('poster-quiz.html: skip should show the answer and award zero points');
 }
 await page.waitForTimeout(250);
 console.log(`${browserName}: DOM ready ${path}`);
 console.log(`${browserName}: measuring overflow ${path}`);
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
 if(overflow>2)errors.push(`${path}: page-level horizontal overflow ${overflow}px`);
 const safeName=path.replace(/\.html$/,'').replaceAll('/','-');
 // WebKit rejects any screenshot dimension beyond 32767 device pixels.
 // Preserve a genuine viewport screenshot for tall pages instead of
 // silently treating screenshot infrastructure limits as layout failures.
 const docHeight=await page.evaluate(()=>Math.max(document.documentElement.scrollHeight,document.body?.scrollHeight||0));
 const fullPage=docHeight*3<=30000;
 if(!fullPage)console.warn(`${browserName} ${path}: document ${docHeight}px is too tall for a full-page screenshot at DPR 3; preserving viewport evidence`);
 console.log(`${browserName}: capturing ${path}`);
 const captureOptions={path:`artifacts/mobile-smoke/${browserName}-${safeName}.png`,fullPage,timeout:20000,animations:'disabled'};
 try{await page.screenshot(captureOptions)}
 catch(error){
  // Content can grow between measurement and capture; only this documented
  // image-size limit may fall back. Browser failures still fail the gate.
  if(!fullPage||!/Cannot take screenshot larger than 32767 pixels/.test(String(error?.message)))throw error;
  console.warn(`${browserName} ${path}: screenshot grew beyond WebKit's image limit; preserving viewport evidence`);
  await page.screenshot({...captureOptions,fullPage:false});
 }
}
await browser.close();
clearTimeout(watchdog);
if(errors.length){console.error(errors.join('\n'));process.exit(1)}
console.log(`Mobile smoke checks passed in ${browserName} at 390x844, DPR 3.`);
