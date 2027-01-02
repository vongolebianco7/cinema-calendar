const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const features=JSON.parse(fs.readFileSync('data/discover-features.json','utf8')).features;
const html=fs.readFileSync('discover.html','utf8'),css=fs.readFileSync('assets/theme-picker.css','utf8');
// 作品数に上限がないテーマは50前後まで手選定、作品数が限られるものは全作品を載せる。
const MIN={twist:50,cry:50,binge:50,visual:45,night:45,crime:45,animeAdult:45,jpanime:50,korea:50,france:50,a24:50,xmas:40,eighties:50,horror:50,romance:50,classic:50,ghibli:23,pixar:27,laugh:45,cheer:45,heist:35,japan:45,hongkong:50,india:50,music:45,space:45,time:45,oneroom:40,road:45};
test('curated theme shelves are long enough and well formed',()=>{
 for(const [k,min] of Object.entries(MIN)){
  const list=features[k];assert.ok(Array.isArray(list),k);assert.ok(list.length>=min,`${k} has ${list.length}, wanted ${min}`);
  const ids=list.map(m=>String(m.tmdbId));assert.equal(new Set(ids).size,ids.length,`${k} has duplicate films`);
  for(const m of list){assert.ok(m.tmdbId&&m.title&&/^https:\/\/image\.tmdb\.org\/t\/p\/w\d+\//.test(m.poster),`${k}: incomplete entry ${m.title}`);}
 }
});
test('every theme button has a name, a thumbnail and is accepted by the shelf',()=>{
 const keys=[...html.matchAll(/class="preset(?: active)?" data-p="([A-Za-z0-9]+)">([^<]+)</g)];
 assert.equal(keys.length,36);assert.match(html,/<span class="ppCount">36種類</);
 const accepted=html.match(/CINELVA_RELIABLE_PRESETS=new Set\(\[([^\]]+)\]/)[1];
 for(const [,k,label] of keys){assert.ok(accepted.includes(`"${k}"`),k);assert.ok(html.includes(`${k}:"${label}"`),`${k} label`);assert.ok(css.includes(`data-p="${k}"]::before`),`${k} thumbnail`)}
});
test('a new shelf starts at its left end',()=>{
 assert.match(html,/renderSignature=signature;grid\.scrollLeft=0;/);
});
test('every theme shelf shows all its films with no expand button',()=>{
 assert.doesNotMatch(html,/ShelfMore/);
 assert.match(html,/function shelfVisibleMovies\(key,movies\)\{return movies\}/);
});
test('theme thumbnails use the chosen representative film',()=>{
 const want={twist:'4wQQo9RxnIWCrY9qXBJWjfefw5d',cry:'7ynN9QXuYOoT8hLGqB5PVDznWN7',visual:'auGxRPeTiC5p95sWktXJ4uIi6a4',night:'cYBXXi9Esd8BuOcPrpa2uGYXfTC',crime:'8IT4wjo8EH1DlgSfgXuyqz36z8Z',animeAdult:'43ZVm39EmBxru66yWzfQSnTf3Hc',xmas:'dbiDxg9XY6sWtVt5gjkWNVIwkqT',horror:'njWo2LDTRPbb7Rt0lHkksrl0VOk',romance:'xikRK3WkyjHlRRfw68l56wTniIN',a24:'h7xwpgVCxdImnUYmYMQPK6fbl6H',nineties:'aXDd5Nwwr9M8erJo3C7u0ehoeG5',twenty10s:'rHnrcYv51TfrBTtbcpwxsmPRNdu',twenty20s:'qw19Vqa16HlmKyxCADncAlb0SWg'};
 for(const [k,id] of Object.entries(want))assert.match(css,new RegExp(`data-p="${k}"\\]::before\\{background-image:url\\(https://image\\.tmdb\\.org/t/p/w185/${id}\\.jpg\\)`),k);
});
test('phones pick from three columns and the film row swipes from anywhere, with its position shown',()=>{
 assert.match(css,/@media\(max-width:599px\)\{\n#presetSheet \.presetGroup\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(html,/<a class="presetCard" href="search\.html\?/);
 assert.match(html,/\.popularShelves \.cinelva-rating-controls\.cinelva-rating-controls-no-gauge\{touch-action:auto!important\}/);
 assert.match(html,/function shelfBar\(grid,total\)/);
});
test('the time theme never gives away a film whose time twist is a surprise',()=>{
 // 君の名は。, インターステラー, エンドゲーム, トライアングル, ぼくは明日…, デジャヴ, 涼宮ハルヒの消失, ドニー・ダーコ
 const ids=features.time.map(m=>Number(m.tmdbId));for(const id of [372058,157336,299534,26466,428099,7551,36865,141])assert.ok(!ids.includes(id),String(id));
});
