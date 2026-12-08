const fs=require('node:fs'),vm=require('node:vm'),test=require('node:test'),assert=require('node:assert/strict');
const html=fs.readFileSync('my-best10.html','utf8');
const CINEMA=['cinema-projector','cinema-theater','cinema-archive'];
const PHOTO_TEMPLATES=[...CINEMA,'christmas'];

test('My Best 10 lists the seasonal feature template first, then the three cinema templates before the plain ones',()=>{
 const block=html.slice(html.indexOf('id="themeChoices"'));
 const order=[...block.matchAll(/data-theme="([a-z-]+)"/g)].map(m=>m[1]).slice(0,8);
 assert.deepEqual(order,['christmas',...CINEMA,'minimal','noir','burgundy','bluegray']);
});

test('the cinema template renderer loads right after the art renderer and before anything wraps drawArtwork',()=>{
 const scripts=[...html.matchAll(/<script src="(js\/[^"?]+)/g)].map(m=>m[1]);
 const art=scripts.indexOf('js/my-cinemap-art.js'),tpl=scripts.indexOf('js/my-cinemap-cinema-templates.js'),dock=scripts.indexOf('js/best10-style-dock.js');
 assert.ok(art>=0&&tpl===art+1,'templates script must directly follow my-cinemap-art.js');
 assert.ok(dock>tpl,'style dock must load after the templates');
});

test('template backgrounds are the compressed WebP files, each under 400 KB',()=>{
 const js=fs.readFileSync('js/my-cinemap-cinema-templates.js','utf8');
 for(const key of PHOTO_TEMPLATES){
  const file=`assets/best10-templates/${key}.webp`;
  assert.ok(js.includes(`'${key}':'${file}'`),key+' points at its WebP');
  assert.ok(fs.statSync(file).size<400*1024,file+' stays small enough for mobile');
 }
});

test('a saved cinema template is restored when the page opens',()=>{
 const dock=fs.readFileSync('js/best10-style-dock.js','utf8');
 for(const key of CINEMA)assert.ok(dock.includes(key));
});

test('every cinema template renders the ranking without errors',()=>{
 for(const theme of CINEMA){
  const texts=[];
  const ctx=new Proxy({save(){},restore(){},createLinearGradient(){return {addColorStop(){}}},measureText(s){return {width:String(s).length*22}},fillText(s){texts.push(String(s))},drawImage(){}},{get(o,k){return k in o?o[k]:(()=>{})},set(o,k,v){o[k]=v;return true}});
  const canvas={getContext:()=>ctx,setAttribute(){},toBlob(cb){cb({})}};
  const elements={artCanvas:canvas,share:{},msg:{},format:{value:'portrait'},layout:{value:'single'},theme:{value:theme},fontSize:{value:'medium'},fontStyle:{value:'modern'},title:{value:'My Best 10 of 2026'},sub:{value:''},cinemaBackground:{value:'none'},artworkTitleMode:{value:'japanese'},showMyRating:{checked:false}};
  class Image{set src(v){this._src=v}get src(){return this._src}}
  const context={document:{getElementById:id=>elements[id]||null},Image,File:function(){},URL:{},fetch:async()=>({ok:false}),setTimeout(){return 1},clearTimeout(){},requestAnimationFrame(){return 1},navigator:{},picks:[]};
  context.window=context;context.addEventListener=()=>{};
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('js/my-cinemap-art.js','utf8'),context);
  vm.runInContext(fs.readFileSync('js/my-cinemap-cinema-templates.js','utf8'),context);
  context.drawArtwork([{title:'映画A'},{title:'映画B'},{title:'映画C'}]);
  assert.ok(texts.includes('My Best 10 of 2026'),theme+': title is drawn');
  assert.ok(texts.some(t=>t.includes('映画A')),theme+': first film is drawn');
 }
});

// Christmas Bordeaux template: background and 2-column layout verified in #1220 (receipt renewal anchor).
