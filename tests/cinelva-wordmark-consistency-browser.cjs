// Every page renders the Cinelva wordmark with the same font and the same metallic-gold gradient
// in both themes (owner choice 2026-12-05). No per-page variation. Run with a static server on :8765.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const EXPECTED={dark:'rgb(177, 142, 96)',light:'rgb(177, 142, 96)'};
const GOLD='linear-gradient(105deg, rgb(170, 129, 76) 0%, rgb(203, 176, 139) 52%, rgb(177, 142, 96) 100%)';
const routes=[...fs.readdirSync('.').filter(f=>f.endsWith('.html')),...fs.readdirSync('my-cinelva').filter(f=>f.endsWith('.html')).map(f=>'my-cinelva/'+f)].sort();
const measure=()=>[...document.querySelectorAll('body *')].filter(e=>{
  const own=[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
  const a=e.closest('a');return own==='Cinelva'&&a&&a.querySelector('img');
}).map(e=>{const s=getComputedStyle(e);return {tag:e.tagName+'.'+(typeof e.className==='string'?e.className:''),color:s.color,fill:s.webkitTextFillColor,bg:s.backgroundImage,clip:s.webkitBackgroundClip,font:s.fontFamily.split(',')[0].replace(/"/g,''),weight:s.fontWeight,size:s.fontSize,ls:s.letterSpacing}});
// The shared stylesheet can arrive late on a busy runner, and WebKit sometimes drops a navigation. Wait for the stylesheet and
// load the page once more if it never came; the checks below still decide, so a wordmark that is really wrong fails as before.
const styled=()=>[...document.querySelectorAll('link[rel="stylesheet"]')].some(l=>{
  if(!/\/assets\/theme\.css/.test(l.href)||!l.sheet)return false;try{return l.sheet.cssRules.length>0}catch{return false}
});
async function openStyled(page,url){
  for(let attempt=1;attempt<=2;attempt++){
    try{
      await page.goto(url,{waitUntil:'domcontentloaded'});
      await page.waitForFunction(styled,null,{timeout:10000});
      break;
    }catch(error){if(attempt===2)throw error;console.log('retry '+url+': '+String(error.message).split('\n')[0])}
  }
  await page.waitForTimeout(500);
}
(async()=>{
  for(const [name,engine] of [['chromium',chromium],['webkit',webkit]]){
    const browser=await engine.launch({headless:true});
    try{
      for(const theme of ['dark','light']){
        const ctx=await browser.newContext({viewport:{width:390,height:844}});
        await ctx.addInitScript(`try{localStorage.setItem('cinelva-theme-v1','${theme}')}catch(e){}`);
        let seen=0;
        for(const route of routes){
          const page=await ctx.newPage();
          await openStyled(page,'http://127.0.0.1:8765/'+route);
          const items=await page.evaluate(measure);
          assert.ok(items.length>0,`${name} ${theme} ${route}: wordmark not found`);
          for(const it of items){
            const where=`${name} ${theme} ${route} ${it.tag}`;
            assert.equal(it.color,EXPECTED[theme],where+' color');
            assert.equal(it.fill,'rgba(0, 0, 0, 0)',where+' text fill');
            assert.equal(it.bg,GOLD,where+' gold gradient');
            assert.equal(it.clip,'text',where+' gradient clipped to the letters');
            assert.equal(it.font,'Georgia',where+' font');
            assert.equal(it.weight,'600',where+' weight');
            assert.equal(it.size,'22px',where+' size');
            assert.ok(Math.abs(parseFloat(it.ls)+0.99)<0.01,where+' letter-spacing '+it.ls);
            seen++;
          }
          await page.close();
        }
        console.log(`${name} ${theme}: ${seen} wordmarks on ${routes.length} pages identical`);
        await ctx.close();
      }
    }finally{await browser.close()}
  }
})().catch(e=>{console.error(e);process.exitCode=1});
