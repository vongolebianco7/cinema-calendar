/* 映画作品を探す: each テーマ gives the whole "テーマで探す" area its own mood (accent colour, glow, border).
   Colours only: nothing here changes size or position, so the page cannot shift when the theme changes.
   Reads the active button of the theme sheet (the page marks it .active), so it follows picks, restored picks and links alike. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root.document){
  const start=()=>api.mount(root.document);
  if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',start,{once:true});else start();
 }
})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 /* [main colour, second colour, mood strength 0-100]: the second colour tints the lower half. */
 const MOODS={
  twist:['#8b7bff','#3a2a8c',24],cry:['#5aa9e6','#1f3f66',24],binge:['#ff8a4c','#7a2b12',24],visual:['#22d3ee','#0a3d5c',26],
  night:['#5b6fd6','#0b1030',34],crime:['#c0303a','#2a0508',30],romance:['#f472a8','#6b1740',26],
  animeAdult:['#e99bc0','#5a2a4a',24],jpanime:['#ff6b6b','#5c1a2a',24],ghibli:['#7cc46f','#1f5a3a',26],pixar:['#46aaff','#12408a',26],
  korea:['#e8506a','#5a1424',24],france:['#d4b47a','#4a3a1f',24],
  history:['#b8945f','#4a3820',26],short:['#9bd84f','#2f4a12',22],classic:['#e0b93a','#4a3a08',26],horror:['#a01818','#050000',38],a24:['#d9d9d9','#2a2a2a',16],
  xmas:['#3fae5f','#8a1c1c',26],seventies:['#dd8f2e','#5a2c0a',26],eighties:['#ff55d8','#3a0a6b',28],nineties:['#5a86ff','#1a2a6b',24],
  twoThousands:['#7fd3ff','#1d4a6b',22],twenty10s:['#f2b72f','#5a3a06',22],twenty20s:['#5eead4','#0b4a44',24],
  laugh:['#ffc21a','#6b3f06',24],
  cheer:['#ff9f6b','#7a3a1f',24],
  heist:['#3fb8a0','#0c3b38',24],
  japan:['#d8434f','#3d1016',24],
  hongkong:['#ff5c8a','#123f3a',26],
  india:['#ff8f00','#7a1244',28],
  music:['#b46bff','#3b1466',26],
  space:['#4f7dff','#060a2a',32],
  time:['#2fc7e8','#2a1a5c',26],
  oneroom:['#9aa4b2','#1c222b',24],
  road:['#e0a15a','#274a5c',24]
 };
 const DEFAULT=['#b59a52','#3a300f',16];
 const CSS='@property --mood{syntax:"<color>";inherits:true;initial-value:#b59a52}'
  +'@property --mood2{syntax:"<color>";inherits:true;initial-value:#3a300f}'
  +'.themeBlock{--mood:#b59a52;--mood2:#3a300f;--moodPct:16%;transition:--mood .7s ease,--mood2 .7s ease;border-color:var(--mood);'
  +'background:radial-gradient(130% 80% at 0% 0%,color-mix(in srgb,var(--mood) var(--moodPct),transparent),transparent 62%),'
  +'linear-gradient(180deg,transparent 30%,color-mix(in srgb,var(--mood2) calc(var(--moodPct) * 1.4),transparent))}'
  +'.themeBlock .ppField{border-color:var(--mood);transition:border-color .7s ease,box-shadow .7s ease;box-shadow:0 0 18px -6px var(--mood)}'
  +'.themeBlock .ppLead{color:var(--mood);transition:color .7s ease}'
  +'.themeBlock .presetShelfHead .more,.themeBlock .presetShelfHead a{color:var(--mood)}'
  +'@media(prefers-reduced-motion:reduce){.themeBlock,.themeBlock .ppField,.themeBlock .ppLead{transition:none}}';
 function apply(block,key){
  const m=MOODS[key]||DEFAULT;
  block.style.setProperty('--mood',m[0]);block.style.setProperty('--mood2',m[1]);block.style.setProperty('--moodPct',m[2]+'%');
  if(MOODS[key])block.dataset.mood=key;else delete block.dataset.mood;
 }
 function mount(doc){
  const block=doc.querySelector('.themeBlock'),sheet=doc.getElementById('presetSheet');
  if(!block||!sheet)return;
  const style=doc.createElement('style');style.id='cinelva-theme-mood';style.textContent=CSS;doc.head.append(style);
  const sync=()=>{const on=sheet.querySelector('.preset.active');apply(block,on?on.dataset.p:'')};
  new MutationObserver(sync).observe(sheet,{attributes:true,attributeFilter:['class'],subtree:true});
  sheet.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.preset');if(b)apply(block,b.dataset.p)});
  sync();
 }
 return {MOODS,DEFAULT,CSS,apply,mount};
});
