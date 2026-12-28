const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {layout,posterSize}=require('../js/cinelva-share-image.js');

test('every film gets its own place inside an image that iPhone can draw',()=>{
 for(const count of [1,2,3,4,7,12,40,128,300,900,3000]){
  const plan=layout(count),seen=new Set();
  assert.ok(plan.width*plan.height<=16777216,`${count}: ${plan.width}x${plan.height}`);
  for(let i=0;i<count;i++){const {x,y}=plan.cell(i);seen.add(Math.round(x)+','+Math.round(y));assert.ok(x>=79&&x+plan.w<=plan.width-79&&y+plan.h<=plan.height-100,`${count}/${i}`);}
  assert.equal(seen.size,count);
 }
 assert.ok(layout(80).w>=180&&layout(80).height<=3000);
 assert.equal(posterSize('https://image.tmdb.org/t/p/w500/a.jpg',150),'https://image.tmdb.org/t/p/w185/a.jpg');
});

test('changing the period while posters load never offers the earlier image',async()=>{
 const elements=Object.fromEntries(['art','period','imageSort','status','summary','savePreview','download','saveDialog','save','share','closeDialog'].map(id=>[id,{value:'',append(){},showModal(){},close(){}}]));
 elements.period.value='all';elements.imageSort.value='date';
 const images=[];let drawn=0,saved=0;
 const ctx=new Proxy({measureText:text=>({width:String(text).length*10}),drawImage(){drawn++}},{get:(target,key)=>target[key]||(()=>{})});
 elements.art.getContext=()=>ctx;elements.art.toBlob=done=>done({size:1});
 class Image{constructor(){this.naturalWidth=100;this.naturalHeight=150;images.push(this);}}
 const records=[{id:1,title:'Prior year',watchedAt:'2025-01-01',poster:'old'},{id:2,title:'This year',watchedAt:'2026-01-01',poster:'new'}];
 const sandbox={document:{getElementById:id=>elements[id],createElement:()=>({click(){saved++}})},CinelvaLibraryRecords:{all:()=>records},Image,URL:{createObjectURL:()=>'blob:test',revokeObjectURL(){}},navigator:{userAgent:'Desktop'},setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync('js/cinelva-share-image.js','utf8'),sandbox);
 const settle=async()=>{for(let i=0;i<5;i++)await new Promise(setImmediate)};
 assert.equal(images.length,2);assert.equal(elements.save.disabled,true);
 elements.period.value='2026';elements.period.onchange();assert.equal(images.length,3);
 images[0].onload();images[1].onload();await settle();
 assert.equal(drawn,0);await elements.save.onclick();assert.equal(saved,0,'nothing to save until the new image is complete');
 images[2].onload();await settle();
 assert.equal(drawn,1);assert.equal(elements.save.disabled,false);await elements.save.onclick();assert.equal(saved,1);
});
