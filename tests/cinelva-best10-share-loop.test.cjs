const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
function renderer(){
 const calls={text:[],shares:[],opened:[]};
 const ctx=new Proxy({save(){},restore(){},createLinearGradient(){return {addColorStop(){}}},measureText(s){return {width:String(s).length*22}},fillText(s){calls.text.push(String(s))},drawImage(){}},{get(o,k){return k in o?o[k]:(()=>{})},set(o,k,v){o[k]=v;return true}});
 const canvas={getContext:()=>ctx,setAttribute(){},toBlob(cb){cb({})}};
 const elements={artCanvas:canvas,share:{},msg:{},format:{value:'portrait'},layout:{value:'double'},theme:{value:'minimal'},fontSize:{value:'medium'},fontStyle:{value:'modern'},title:{value:'私の2026年ベスト10'},sub:{value:''},cinemaBackground:{value:'none'},artworkTitleMode:{value:'japanese'},showMyRating:{checked:false}};
 class Image{set src(v){this._src=v}get src(){return this._src}}
 const context={document:{getElementById:id=>elements[id]||null},Image,File:function(parts,name){this.name=name},URL:{},fetch:async()=>({ok:false}),setTimeout(){return 1},clearTimeout(){},requestAnimationFrame(){return 1},
  navigator:{canShare:()=>true,share:async data=>{calls.shares.push(data)}},picks:[]};
 context.window=context;context.addEventListener=()=>{};context.open=(url)=>calls.opened.push(url);
 vm.createContext(context);vm.runInContext(fs.readFileSync('js/my-cinemap-art.js','utf8'),context);
 return {calls,elements,context};
}
test('export image credits TMDB posters without a "made with" URL line',()=>{
 const r=renderer();r.context.drawArtwork([{title:'映画A'}]);
 assert.ok(!r.calls.text.some(t=>/cinelva\.app|で作成/.test(t)),'no URL or "made with" line on the image');
 assert.ok(r.calls.text.includes('Poster images: TMDB'),'poster credit is drawn');
});
test('sharing carries text, hashtags and the best10 URL, not only the image',async()=>{
 const r=renderer();r.context.drawArtwork([{title:'映画A'},{title:'映画B'}]);
 vm.runInContext('artworkFile={name:"my-cinelva.png"};artworkReady=()=>true;',r.context);
 await r.context.shareToSocial('other');
 const data=r.calls.shares[0];
 assert.ok(data&&data.files,'image is shared');
 assert.match(data.text,/^2026年の映画 My Best 10\n/);assert.doesNotMatch(data.text,/1位は/);assert.match(data.text,/#2026年映画ベスト10/);assert.match(data.text,/https:\/\/cinelva\.app\/best10/);
 r.context.openXPost();
 assert.match(r.calls.opened[0],/^https:\/\/x\.com\/intent\/post\?text=.+&url=https%3A%2F%2Fcinelva\.app%2Fbest10$/);
});
test('the post headline follows the title field',()=>{
 const r=renderer();
 r.elements.title.value='My Best 10 of 2024';assert.match(r.context.best10ShortShareText(),/^2024年の映画 My Best 10\n/);
 r.elements.title.value='ALL-TIME BEST 10';assert.match(r.context.best10ShortShareText(),/^映画 All-Time Best 10\n/);
 r.elements.title.value='夏に観た10本';assert.match(r.context.best10ShortShareText(),/^夏に観た10本\n/);
});
test('X and Instagram buttons always attach the image',async()=>{
 const r=renderer();r.context.drawArtwork([{title:'映画A'}]);
 const copies=[];r.context.navigator.clipboard={writeText:async t=>{copies.push(t)}};
 vm.runInContext('artworkFile={name:"my-cinelva.png"};artworkReady=()=>true;',r.context);
 await r.context.shareToSocial('x');
 assert.equal(r.calls.shares[0].files[0].name,'my-cinelva.png','X share carries the PNG');assert.match(r.calls.shares[0].text,/cinelva\.app\/best10/);
 await r.context.shareToSocial('instagram');
 assert.equal(r.calls.shares[1].files[0].name,'my-cinelva.png','Instagram share carries the PNG');
 assert.match(copies[0],/#2026年映画ベスト10/,'Instagram caption is copied for pasting');
 /* No share sheet: the image is saved before opening the X composer. */
 const saved=[];r.context.navigator.canShare=()=>false;vm.runInContext('downloadArtwork=f=>window.__saved=(window.__saved||[]).concat(f.name)',r.context);
 let shown=0;r.elements.artCanvas.toDataURL=()=>'data:';for(const id of ['xAttachHow','xAttachPreview','xAttachOpen','xAttachClose'])r.elements[id]={};r.elements.xAttachDialog={showModal(){shown++},close(){}};
 await r.context.shareToSocial('x');
 assert.deepEqual([...r.context.__saved],['my-cinelva.png']);assert.equal(shown,1);assert.equal(r.calls.opened.length,0,'X never opens before the visitor is told to attach the image');
 r.elements.xAttachOpen.onclick();assert.equal(r.calls.opened.length,1);
 /* A computer gets the image on its clipboard, ready to paste. */
 r.context.ClipboardItem=function(items){this.items=items};let pasted=0;r.context.navigator.clipboard.write=async()=>{pasted++};
 await r.context.shareToSocial('x');assert.equal(pasted,1);assert.equal(r.context.__saved.length,1,'no second download');assert.match(r.elements.xAttachHow.textContent,/貼り付け/);void saved;
 const html=fs.readFileSync('my-best10.html','utf8');assert.match(html,/id="postInsta"/);assert.match(html,/shareToSocial\("instagram"\)/);assert.match(html,/id="share"[^>]*>その他のSNSに投稿/);assert.match(html,/shareToSocial\("other"\)/);
});
test('the other-SNS button shares the image and never opens the X composer',async()=>{
 const r=renderer();r.context.drawArtwork([{title:'映画A'}]);
 r.context.navigator.clipboard={writeText:async()=>{}};
 vm.runInContext('artworkFile={name:"my-cinelva.png"};artworkReady=()=>true;downloadArtwork=f=>window.__saved=(window.__saved||[]).concat(f.name)',r.context);
 await r.context.shareToSocial('other');
 assert.equal(r.calls.shares[0].files[0].name,'my-cinelva.png');assert.match(r.calls.shares[0].text,/cinelva\.app\/best10/);
 r.context.navigator.canShare=()=>false;
 await r.context.shareToSocial('other');
 assert.deepEqual([...r.context.__saved],['my-cinelva.png']);assert.equal(r.calls.opened.length,0,'no X composer for other SNS');
});
test('the page is reachable at /best10 with a large link preview',()=>{
 const redirects=fs.readFileSync('_redirects','utf8'),html=fs.readFileSync('my-best10.html','utf8');
 assert.match(redirects,/^\/best10 \/my-best10 302$/m);
 assert.ok(redirects.indexOf('/best10 ')<redirects.indexOf('/cinelva/*'),'rewrite precedes wildcard rules');
 const firstOg=html.match(/property="og:image" content="([^"]+)"/)[1];
 assert.equal(firstOg,'https://cinelva.app/assets/og-best10-card.jpg');
 assert.match(html,/name="twitter:card" content="summary_large_image"/);
 assert.ok(fs.statSync('assets/og-best10-card.jpg').size>1000);
 assert.match(html,/id="postX"/);assert.doesNotMatch(html,/id="copy"/,'text-only copy button stays removed so shares carry the image');
 assert.match(html,/js\/best10-quick-picker\.js\?v=/);assert.match(html,/id="quickPicker"/);
});
test('quick-pick candidates are per-year TMDB lists with an index for the year switcher',()=>{
 const index=JSON.parse(fs.readFileSync('data/best10-candidates.json','utf8'));
 assert.ok(index.years.length>=20,'many years are switchable');assert.ok(index.years.slice(0,2).some(y=>y.year===index.default_year),'opens on the newest year, or on last year while the new list is short');
 for(const {year,count} of index.years){
  const d=JSON.parse(fs.readFileSync(`data/best10-candidates/${year}.json`,'utf8'));
  assert.equal(d.films.length,count);assert.ok(count>=20);
  for(const f of d.films){assert.equal(f.year,String(year),f.title);assert.ok(!f.poster||/^https:\/\/image\.tmdb\.org\/t\/p\/w342\//.test(f.poster),f.poster);}
  assert.equal(new Set(d.films.map(f=>f.id||f.title)).size,d.films.length,'no duplicates in '+year);
 }
 const current=JSON.parse(fs.readFileSync(`data/best10-candidates/${index.default_year}.json`,'utf8'));
 assert.ok(current.films.every(f=>!f.date||f.date<=index.generated_at),'only films already released');
});
test('quick picker toggles picks through the shared page state and caps at ten',async()=>{
 const html='<div id="quickPicker"></div>';void html;
 const els={},make=(cls)=>{const el={className:cls,children:[],hidden:false,textContent:'',dataset:{},classList:{add(c){el.className+=' '+c}},append(...c){el.children.push(...c)},replaceChildren(){el.children=[]},setAttribute(k,v){el[k]=v},addEventListener(t,f){el['on'+t]=f},querySelector:()=>null};return el};
 const grid=make('qpGrid'),filter=make('qpFilter'),more=make('qpMore'),status=make('qpStatus'),year=make('qpYear');filter.value='';year.replaceChildren=(...o)=>{year.options=o};
 const root={querySelector:s=>({'.qpGrid':grid,'.qpFilter':filter,'.qpMore':more,'.qpStatus':status,'.qpYear':year})[s],querySelectorAll:()=>[]};
 const films=Array.from({length:12},(_,i)=>({id:String(i),tmdbId:String(i),title:'作品'+i,year:'2026',poster:'',votes:12-i}));
 let persisted=0;const swapModals=[];
 const context={document:{getElementById:id=>id==='quickPicker'?root:id==='msg'?els.msg||(els.msg={textContent:''}):null,head:{append(){}},body:{append(el){swapModals.push(el)}},createElement:()=>Object.assign(make(''),{addEventListener(){},showModal(){},close(){},remove(){}})},
  Option:function(t,v){this.text=t;this.value=v},fetch:async url=>({ok:true,json:async()=>String(url).includes('/2026.json')?{year:2026,films}:{default_year:2026,years:[{year:2026,count:12}]}}),picks:[],persist(){persisted++}};
 context.window=context;vm.createContext(context);
 vm.runInContext('var picks=[];function persist(){window.persistCount=(window.persistCount||0)+1}',context);
 vm.runInContext(fs.readFileSync('js/best10-quick-picker.js','utf8'),context);
 for(let k=0;k<6;k++)await new Promise(r=>setImmediate(r));
 assert.equal(year.value,'2026','the default year is selected');assert.equal(year.options.length,1);
 for(let i=0;i<11;i++){grid.children[i].onclick()}
 const picks=vm.runInContext('picks',context);
 assert.equal(picks.length,10,'capped at ten');
 assert.equal(swapModals.length,1,'the 11th tap opens the swap modal instead of adding');
 assert.equal(picks[0].title,'作品0');assert.ok(!('votes' in picks[0]),'internal fields are not stored');
 grid.children[0].onclick();
 assert.equal(vm.runInContext('picks.length',context),9,'tapping a picked film removes it');
 void persisted;
});
test('rating import can use the watched year and release_date-only records',()=>{
 const scope={window:{}};vm.runInNewContext(fs.readFileSync('js/my-best10-rating-import.js','utf8'),scope);
 const api=scope.window.CinelvaBest10RatingImport;
 const records=[{id:'1',title:'旧作',year:'1999',rating:5,watched:true,watchedAt:'2026-02-01'},{id:'2',title:'公開日のみ',release_date:'2026-03-01',rating:4.8,watched:true,watchedAt:'2025-12-30'},{id:'3',title:'鑑賞日なし',year:'2026',rating:4,watched:true}];
 assert.equal(api.filterCandidates(records,'2026','watched').map(x=>x.id).join(','),'1');
 assert.equal(api.filterCandidates(records,'2026','release').map(x=>x.id).join(','),'2,3');
 assert.equal(api.filterCandidates(records,'2026').map(x=>x.id).join(','),'2,3','release basis stays the default for existing callers');
});
test('rank editor is a vertical list with drag handles and the retired edit panel hidden',()=>{
 const html=fs.readFileSync('my-best10.html','utf8');
 assert.match(html,/class=\\"rkHandle\\"|class="rkHandle"/);assert.match(html,/js\/best10-rank-editor\.js\?v=/);
 assert.match(html,/#list\.list\{display:flex!important;flex-direction:column/);
 assert.match(html,/\[data-edit\],#list\.list>\.item \.movieEditPanel\{display:none!important\}/);
 assert.match(html,/id="topRatingsBasis"/);
 const picker=fs.readFileSync('js/best10-quick-picker.js','utf8');
 assert.match(picker,/grid\.addEventListener\('scroll'/,'the poster rail loads more sideways instead of lengthening the page');
});
test('preview image records slot geometry for long-press drag in both template families',()=>{
 const art=fs.readFileSync('js/my-cinemap-art.js','utf8'),cinema=fs.readFileSync('js/my-cinemap-cinema-templates.js','utf8'),drag=fs.readFileSync('js/best10-canvas-drag.js','utf8'),html=fs.readFileSync('my-best10.html','utf8');
 assert.match(art,/window\.artworkCells\.push\(\{x,y,w:cellW,h:rowH\}\)/);
 assert.match(cinema,/window\.artworkCells\.push\(\{x,y,w:cellW,h:rowH\}\)/);
 assert.match(drag,/HOLD=300/,'a long press is required so a normal swipe still scrolls');
 assert.match(drag,/touchmove',e=>\{if\(drag\)e\.preventDefault\(\)\},\{passive:false\}/);
 assert.match(html,/js\/best10-canvas-drag\.js\?v=/);
 assert.match(drag,/ここで離すと削除/);assert.match(drag,/remove&&from<picks\.length\)\{\s*const \[gone\]=picks\.splice\(from,1\);persist\(\)/);
});
test('tapping the image header edits the title and note, remembered on this device',()=>{
 const html=fs.readFileSync('my-best10.html','utf8'),js=fs.readFileSync('js/best10-title-edit.js','utf8'),art=fs.readFileSync('js/my-cinemap-art.js','utf8'),cinema=fs.readFileSync('js/my-cinemap-cinema-templates.js','utf8');
 assert.match(html,/js\/best10-title-edit\.js\?v=/);
 assert.match(art,/window\.artworkHeaderBottom=listTop/);assert.match(cinema,/window\.artworkHeaderBottom=listTop/);
 assert.match(js,/cinelva-best10-heading-v1/);assert.match(js,/cvLastDragEnd/,'a drag release does not open the editor');
 assert.match(html,/window\.CinelvaBest10Heading\?\.save\(\)/,'rating import keeps the generated title');
});
test('style dock under the preview replaces the scattered design controls',()=>{
 const html=fs.readFileSync('my-best10.html','utf8'),js=fs.readFileSync('js/best10-style-dock.js','utf8');
 assert.match(html,/js\/best10-style-dock\.js\?v=/);
 assert.match(html,/\.previewPanel \.exportOptions,\.previewPanel \.best10RatingToggle,\.previewPanel \.designPicker,\.previewPanel \.exportLegal\{display:none!important\}/);
 for(const tab of ['テンプレート','フォント','レイアウト','表示'])assert.ok(js.includes(tab),tab);
 assert.match(js,/real\.id='artCanvasReal';work\.id='artCanvas'/,'thumbnails render the user ranking off-screen');
 assert.match(js,/finally\{work\.remove\(\);work\.id='';real\.id='artCanvas'/,'the real canvas is always restored');
 assert.match(js,/'Aa 映画'/,'fonts are chosen by a sample in the actual typeface');
});
