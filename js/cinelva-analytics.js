/* Hobby pageviews plus optional first-party aggregate counters. No identifiers or payloads. */
(()=>{'use strict';const w=window,counts={search:0,record_saved:0,bookmark:0};
const consentKey='cinelva-anonymous-metrics-v1';let consent=false,sent=0;
try{consent=w.localStorage?.getItem(consentKey)==='yes';}catch{}
const eligible=w.location.hostname==='cinelva.app'&&!/feedback/.test(w.location.pathname)&&w.navigator.doNotTrack!=='1'&&!w.navigator.globalPrivacyControl;
function collect(name,term){try{consent=w.localStorage?.getItem(consentKey)==='yes';}catch{consent=false;}if(!consent||!eligible||sent>=20)return;sent++;try{w.fetch('https://cinelva-api.vongole-bianco-7.workers.dev/api/metrics',{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(term===undefined?{event:name}:{event:name,term}),keepalive:true}).catch(()=>{});}catch{}}
w.CinelvaAnalytics={miss(term){const t=typeof term==='string'?term.trim():'';if(t.length>=2&&t.length<=40&&!/[@:\/\\]|\d{6,}/.test(t))collect('search_miss',t);},count(name){if(Object.prototype.hasOwnProperty.call(counts,name)){counts[name]++;collect(name);}},counts(){return{...counts};}};
for(const name of (w.CinelvaAnalyticsQueue||[]).slice(-100))w.CinelvaAnalytics.count(name);
w.CinelvaAnalyticsQueue=[];
function mountConsent(){const box=document.getElementById?.('anonymousMetrics');if(!box)return;box.checked=consent;box.disabled=w.navigator.doNotTrack==='1'||Boolean(w.navigator.globalPrivacyControl);box.addEventListener('change',()=>{consent=box.checked;try{w.localStorage.setItem(consentKey,consent?'yes':'no');}catch{}});}
w.addEventListener?.('storage',event=>{if(event.key!==consentKey&&event.key!==null)return;try{consent=w.localStorage?.getItem(consentKey)==='yes';}catch{consent=false;}const box=document.getElementById?.('anonymousMetrics');if(box)box.checked=consent;});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountConsent);else mountConsent();
})();
