const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const code=fs.readFileSync(path.join(root,'js','cinelva-nav-timing.js'),'utf8');
function run(search,pathname,store={}){
 const listeners=[],added=[];
 const ctx={URLSearchParams,Number,Math,isNaN,
  location:{search,pathname},
  localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}},
  sessionStorage:{getItem:()=>null,setItem(){}},
  setInterval:()=>listeners.push('timer'),document:{getElementById:()=>null,addEventListener:(t)=>listeners.push(t),querySelector:()=>null,createElement:()=>({style:{},addEventListener(){}}),body:{appendChild:n=>added.push(n)}},
  performance:{now:()=>0,getEntriesByType:()=>[],getEntriesByName:()=>[]},
  MutationObserver:class{observe(){listeners.push('mutation')}disconnect(){}},addEventListener:t=>listeners.push('win:'+t)};
 vm.createContext(ctx);vm.runInContext(code,ctx);
 return {listeners,store};
}
test('the timing probe does nothing until it is switched on',()=>{
 for(const p of ['/index.html','/search.html','/']){const {listeners,store}=run('',p);assert.deepEqual(listeners,[]);assert.deepEqual(store,{})}
});
test('?perf=1 switches it on and ?perf=0 off, and the calendar then listens for taps',()=>{
 let r=run('?perf=1','/index.html');assert.equal(r.store['cinelva.perf'],'1');assert.deepEqual(r.listeners,['timer','pointerdown','click']);
 r=run('?perf=0','/index.html',{'cinelva.perf':'1'});assert.equal(r.store['cinelva.perf'],undefined);assert.deepEqual(r.listeners,[]);
});
test('the work page observes its own display and load only while switched on',()=>{
 const r=run('?id=1','/search.html',{'cinelva.perf':'1'});
 assert.deepEqual(r.listeners,['mutation','win:load']);
});
test('both pages load the probe deferred, so it never blocks the first paint',()=>{
 for(const f of ['index.html','search.html'])assert.match(fs.readFileSync(path.join(root,f),'utf8'),/<script src="js\/cinelva-nav-timing\.js\?v=[^"]+" defer><\/script>/);
});
