const {test}=require('node:test');const assert=require('node:assert/strict');
let f;try{f=require('../backend/lib/feedback.cjs');}catch{}
test('feedback module provides private request handler',()=>assert.equal(typeof f?.createHandler,'function'));
test('public support guidance points to private feedback form, not public GitHub issues',()=>{
 const credits=require('node:fs').readFileSync(require('node:path').join(__dirname,'../credits.html'),'utf8');
 assert.match(credits,/<b>Q\. 不具合や改善要望を伝えたい。<\/b>[\s\S]*?<a href="(?:https:\/\/cinelva\.app\/)?feedback\.html"[^>]*>[^<]*ご意見・ご要望フォーム[^<]*<\/a>/);
 assert.match(credits,/個人情報、秘密情報、鑑賞履歴、バックアップ内容は記載しないでください/);
 assert.doesNotMatch(credits,/href="https:\/\/github\.com\/[^\"]+\/issues/);
});
test('reject invalid types, long/blank body and non-object input; legacy email is ignored',()=>{
 assert.ok(f);for(const v of [null,[],{}, {kind:'other',body:'abc'}, {kind:'bug',body:'  '}, {kind:'bug',body:'a'.repeat(4001)}])assert.throws(()=>f.validate(v));
 assert.deepEqual(f.validate({kind:'bug',body:' <img src=x>\u0000 ',email:'old@example.com'}),{kind:'bug',body:'<img src=x>',email:null});
});
const token='a'.repeat(40),origin='https://cinelva.app';
function setup(){const rows=[];return{rows,handle:f.createHandler({adminToken:token,rateSecret:'b'.repeat(40),origins:[origin],store:{submit:async(data,key)=>{rows.push({...data,id:'one',status:'new'});return true;},list:async()=>rows,update:async(id,status)=>{const r=rows.find(r=>r.id===id);if(!r)return false;r.status=status;return true;}}})};}
const req=(path,method='GET',body,auth)=>new Request('https://backend.test/api/'+path,{method,headers:{origin,'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},...(body?{body:JSON.stringify(body)}:{})});
test('anonymous submit -> private admin list -> status update; no public or invalid token read',async()=>{
 const {handle,rows}=setup();const r=await handle(req('feedback','POST',{kind:'idea',body:'改善お願いします'}));assert.equal(r.status,201);assert.equal(rows.length,1);
 for(const auth of [undefined,'wrong'])assert.equal((await handle(req('admin/feedback','GET',null,auth))).status,401);
 const listing=await handle(req('admin/feedback','GET',null,token));assert.equal(listing.headers.get('cache-control'),'no-store');assert.equal((await listing.json()).items[0].body,'改善お願いします');
 assert.equal((await handle(req('admin/feedback','PATCH',{id:'one',status:'done'},token))).status,200);assert.equal(rows[0].status,'done');
 assert.equal((await handle(req('admin/feedback','PATCH',{id:'one',status:'evil'},token))).status,400);
});
test('bad origins, honeypot, oversized and malformed bodies do not persist',async()=>{
 const {handle,rows}=setup();assert.equal((await handle(new Request('https://backend.test/api/feedback',{method:'POST',headers:{origin:'https://evil.test','content-type':'application/json'},body:'{}'}))).status,403);
 assert.equal((await handle(req('feedback','POST',{kind:'bug',body:'abc',website:'spam'}))).status,400);
 assert.equal((await handle(req('feedback','POST',{kind:'bug',body:'a'.repeat(17000)}))).status,413);
 assert.equal(rows.length,0);
});
test('database errors fail closed and rate denial returns 429 without echoing content',async()=>{
 const opts={adminToken:token,rateSecret:token,origins:[origin],store:{submit:async()=>false}};
 assert.equal((await f.createHandler(opts)(req('feedback','POST',{kind:'bug',body:'abc'}))).status,429);
 opts.store.submit=async()=>{throw new Error('private database details');};const r=await f.createHandler(opts)(req('feedback','POST',{kind:'bug',body:'abc'}));assert.equal(r.status,503);assert.doesNotMatch(await r.text(),/private database/);
});
test('Unicode minimum length agrees with PostgreSQL character count',()=>{assert.throws(()=>f.validate({kind:'bug',body:'😀a'}));assert.equal(f.validate({kind:'bug',body:'😀ab'}).body,'😀ab');});

test('reject non-string honeypot payloads and discard legacy contact emails',()=>{
 for(const website of [1,true,{},[],['spam']])assert.throws(()=>f.validate({kind:'bug',body:'valid report',website}));
 for(const email of ['a\u0000b@example.com','a\u007fb@example.com'])assert.equal(f.validate({kind:'bug',body:'valid report',email}).email,null);
 assert.equal(f.validate({kind:'bug',body:'valid report',website:''}).body,'valid report');
});

test('ntfy notice: secret topic only, short body, no contact data, and a failing notifier never blocks the submission',async()=>{
 assert.equal(f.createNtfyNotifier(undefined),null);assert.equal(f.createNtfyNotifier('short'),null);assert.equal(f.createNtfyNotifier('has space has space'),null);
 const calls=[];const topic='cinelva_Zx83kQ-private';
 const notify=f.createNtfyNotifier(topic,async(url,init)=>{calls.push({url,init});return new Response('ok');});
 const rows=[];const handle=f.createHandler({adminToken:token,rateSecret:'b'.repeat(40),origins:[origin],notify,store:{submit:async d=>{rows.push(d);return true;},list:async()=>[],update:async()=>true}});
 const long='あ'.repeat(150);
 assert.equal((await handle(req('feedback','POST',{kind:'bug',body:long,email:'me@example.com'}))).status,201);
 assert.equal(calls.length,1);assert.equal(calls[0].url,'https://ntfy.sh/'+topic);
 assert.match(calls[0].init.body,/^\[不具合\] あ{100}…$/);assert.doesNotMatch(calls[0].init.body,/example\.com/);
 const broken=f.createHandler({adminToken:token,rateSecret:'b'.repeat(40),origins:[origin],notify:f.createNtfyNotifier(topic,async()=>{throw new Error('down');}),store:{submit:async()=>true,list:async()=>[],update:async()=>true}});
 assert.equal((await broken(req('feedback','POST',{kind:'idea',body:'ありがとう'}))).status,201);
 const limited=f.createHandler({adminToken:token,rateSecret:'b'.repeat(40),origins:[origin],notify,store:{submit:async()=>false,list:async()=>[],update:async()=>true}});
 const before=calls.length;assert.equal((await limited(req('feedback','POST',{kind:'idea',body:'ありがとう'}))).status,429);assert.equal(calls.length,before,'rate-limited posts do not notify');
});

test('feedback form offers three kind chips (default 改善要望), a counter, and no self-link injected by the theme',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../feedback.html'),'utf8');
 assert.match(html,/<input type="radio" name="kind" value="idea" checked>/);
 for(const v of ['bug','comment'])assert.match(html,new RegExp('<input type="radio" name="kind" value="'+v+'">'));
 assert.match(html,/id="feedbackCount"/);assert.match(html,/<body class="feedbackPage">/);
 assert.match(require('node:fs').readFileSync(require('node:path').join(__dirname,'../js/theme.js'),'utf8'),/feedbackPage/);
});

test('feedback page wires its own drawer menu button like the other shared-header pages',()=>{
 const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../feedback.html'),'utf8');
 assert.match(html,/getElementById\("gMenuBtn"\)[\s\S]*b\.onclick=o/);
});
