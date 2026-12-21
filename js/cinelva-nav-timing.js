/* Diagnostic only, and silent unless switched on: open the site once with ?perf=1 (?perf=0 turns it off).
   While on, tapping a work link on the calendar is timed, and the work page shows where the time went
   (tap to open, redirect, connect, first byte, download, first paint, work shown). Nothing is sent anywhere. */
(function(){
 var FLAG='cinelva.perf',TAP='cinelva.tapAt',on=false;
 try{
  var q=new URLSearchParams(location.search);
  if(q.has('perf')){if(q.get('perf')==='0')localStorage.removeItem(FLAG);else localStorage.setItem(FLAG,'1')}
  on=localStorage.getItem(FLAG)==='1';
 }catch(e){return}
 if(!on)return;
 var onWork=/\/search(\.html)?$/.test(location.pathname);
 if(!onWork){
  /* Calendar side: how long the page took to react to a finger, and how long the sheet took to open. */
  var last=null,sheetMs=null,maxDelay=0,stall=[],prev=Date.now();
  setInterval(function(){var n=Date.now();stall.push([n,n-prev-50]);prev=n;while(stall.length&&n-stall[0][0]>10000)stall.shift()},50);
  document.addEventListener('pointerdown',function(e){
   var d=performance.now()-e.timeStamp;if(d>maxDelay)maxDelay=d;
   last={down:performance.timeOrigin+e.timeStamp,delay:d,at:performance.now()};
  },true);
  var modal=document.getElementById('modal');
  if(modal)new MutationObserver(function(){
   if(modal.classList.contains('show')&&last&&sheetMs==null){sheetMs=performance.now()-(last.at-last.delay)}
   if(!modal.classList.contains('show'))sheetMs=null;
  }).observe(modal,{attributes:true,attributeFilter:['class']});
  document.addEventListener('click',function(e){
   var a=e.target&&e.target.closest&&e.target.closest('a[href]');
   if(!a||!/(^|\/)search(\.html)?\?/.test(a.getAttribute('href')||''))return;
   var now=Date.now(),worst=0;stall.forEach(function(x){if(x[1]>worst)worst=x[1]});
   try{sessionStorage.setItem(TAP,JSON.stringify({down:last?last.down:now,click:now,inputDelay:last?last.delay:null,clickDelay:performance.now()-e.timeStamp,sheetMs:sheetMs,stall10s:worst}))}catch(_){}
  },true);
  return;
 }
 var shownAt=null,mo=new MutationObserver(function(){if(shownAt==null&&document.querySelector('#detail .detailTop')){shownAt=performance.now();mo.disconnect()}});
 mo.observe(document,{childList:true,subtree:true});
 var box;
 function ms(n){return n==null||isNaN(n)?'-':Math.round(n)+'ms'}
 function render(){
  var nav=(performance.getEntriesByType('navigation')||[])[0]||{},fcp=(performance.getEntriesByName('first-contentful-paint')||[])[0];
  var origin=performance.timeOrigin||(performance.timing&&performance.timing.navigationStart)||0;var t={};try{t=JSON.parse(sessionStorage.getItem(TAP)||'{}')||{}}catch(_){}var tap=t.down||0;
  var slow=(performance.getEntriesByType('resource')||[]).slice().sort(function(a,b){return b.responseEnd-a.responseEnd}).slice(0,4);
  var lines=[
   'card tap -> sheet  '+ms(t.sheetMs),
   'busy before tap   '+ms(t.stall10s)+' (worst 10s stall)',
   'finger->handler   '+ms(t.inputDelay)+' / click '+ms(t.clickDelay),
   'tap -> page start  '+(tap?ms(origin-tap):'(no tap)'),
   'redirects         '+(nav.redirectCount||0)+' ('+ms(nav.redirectEnd-nav.redirectStart)+')',
   'connect+request   '+ms(nav.requestStart-nav.fetchStart)+'  '+(nav.nextHopProtocol||''),
   'first byte        '+ms(nav.responseStart-nav.requestStart),
   'html download     '+ms(nav.responseEnd-nav.responseStart),
   'first paint       '+ms(fcp&&fcp.startTime)+(tap&&fcp?'  (tap->paint '+ms(origin+fcp.startTime-tap)+')':''),
   'work shown        '+ms(shownAt)+(tap&&shownAt?'  (tap->shown '+ms(origin+shownAt-tap)+')':''),
   'loaded            '+ms(nav.loadEventEnd)
  ].concat(slow.map(function(r){return 'last: '+r.name.replace(/^https?:\/\/[^/]+\//,'').slice(0,34)+' '+ms(r.responseEnd)}));
  if(!box){box=document.createElement('pre');box.id='cinelvaPerf';
   box.style.cssText='position:fixed;left:6px;right:6px;bottom:6px;z-index:2147483647;margin:0;max-height:45vh;overflow:auto;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.88);color:#9f9;font:11px/1.45 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-all';
   box.addEventListener('click',function(){box.remove()});document.body.appendChild(box)}
  box.textContent=lines.join('\n')+'\n(tap to close)';
 }
 addEventListener('load',function(){setTimeout(render,600);setTimeout(render,3500)});
})();
