const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const earlyScript=html.match(/<script>(\/\* Start the calendar data[\s\S]*?)<\/script>/)?.[1];

function run(search=''){
 const calls=[],timers=[];
 const window={};
 const context={window,location:{search},URLSearchParams,setTimeout:(fn,ms)=>{timers.push([fn,ms]);return timers.length},
  fetch:(url,options)=>{calls.push([url,options]);return Promise.resolve(new Response(JSON.stringify({url}),{status:200}));}};
 vm.createContext(context);vm.runInContext(earlyScript,context);
 return {window,calls,timers};
}

test('the calendar starts its data downloads in the head, before any blocking script',()=>{
 assert.ok(earlyScript,'early-fetch script exists');
 assert.ok(html.indexOf('cinelvaEarly={')<html.indexOf('<script src='),'runs before the first external script');
});

test('each early file is downloaded once and every reader gets its own copy',async()=>{
 const {window,calls}=run();
 const started=calls.map(([url])=>url);
 for(const name of ['movies-list','tv','events','release_history','special_screenings','revival_screenings','streaming-official-current','now_playing','availability-calendar'])assert.ok(started.includes(`data/${name}.json`),name);
 assert.equal(new Set(started).size,started.length,'no file is requested twice up front');
 const before=calls.length;
 const [a,b]=await Promise.all([window.cinelvaEarly.take('data/special_screenings.json',{cache:'no-cache'}),window.cinelvaEarly.take('data/special_screenings.json',{cache:'no-cache'})]);
 assert.notEqual(a,b);
 assert.deepEqual(await a.json(),await b.json());
 assert.equal(calls.length,before,'readers share the early download');
});

test('a file that was not started early is fetched normally with the caller options',async()=>{
 const {window,calls}=run();
 const options={cache:'no-cache'};
 await window.cinelvaEarly.take('data/availability-lite.json',options);
 const last=calls.at(-1);
 assert.equal(last[0],'data/availability-lite.json');assert.equal(last[1],options);
});

test('the early entries are dropped after 20 seconds',()=>{
 const {window,timers}=run();
 assert.ok(timers.length>0&&timers.every(([,ms])=>ms===20000));
 for(const [fn] of timers)fn();
 assert.deepEqual(Object.keys(window.cinelvaEarly.p),[]);
});

test('the calendar reads availability from the calendar copy, then the lite copy, then the full file',()=>{
 const loader=html.match(/async function loadCalendarAvailability\(\)\{[\s\S]*?\n\}/)?.[0];
 assert.ok(loader);
 const order=['data/availability-calendar.json','data/availability-lite.json','data/availability.json'].map(name=>loader.indexOf(name));
 assert.ok(order.every(i=>i>=0)&&order[0]<order[1]&&order[1]<order[2]);
 assert.match(html,/const getAvailability=loadCalendarAvailability;/);
 assert.doesNotMatch(html,/fetch\("data\/availability-lite\.json"/,'no direct lite fetch left');
});
