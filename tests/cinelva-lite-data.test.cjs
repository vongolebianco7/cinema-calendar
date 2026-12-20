const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {directorFiles,moviesLite,writeLiteData,workUrl}=require('../scripts/build-lite-data.cjs');
const read=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','data',name),'utf8'));

test('core and extras together restore every sourced director field',()=>{
 const full=read('directors-mobile.json'),{core,extras}=directorFiles(full);
 for(const [key,director] of Object.entries(core.directors)){
  if(key in extras.biographies)director.biography_ja=extras.biographies[key];
  for(const work of director.works){
   if(work.u){work.source_url=workUrl(work.id);delete work.u;}
   assert.equal(work.p===1,Boolean(extras.posters[key]?.[work.id]));delete work.p;
   const poster=extras.posters[key]?.[work.id];if(poster!==undefined)work.poster=poster;
  }
 }
 assert.deepEqual(core.directors,full.directors);
});

test('the movie copy drops only synopses',()=>{
 const full=read('movies.json'),lite=moviesLite(full);
 assert.equal(lite.movies.length,full.movies.length);
 lite.movies.forEach((movie,i)=>{const {overview,...rest}=full.movies[i];assert.deepEqual(movie,rest);});
});

test('the static build writes the derived files from the sources',()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'cinelva-lite-'));fs.mkdirSync(path.join(out,'data'));
 writeLiteData(path.join(__dirname,'..'),out);
 for(const name of ['directors-core.json','directors-extras.json','movies-lite.json'])assert.ok(fs.statSync(path.join(out,'data',name)).size>0);
 assert.match(fs.readFileSync(path.join(__dirname,'..','scripts/build-static.cjs'),'utf8'),/writeLiteData\(root, output\)/);
});

test('the Pages build command writes the copies beside the served sources',()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'cinelva-lite-cli-'));fs.mkdirSync(path.join(out,'data'));
 require('node:child_process').execFileSync(process.execPath,[path.join(__dirname,'..','scripts/build-lite-data.cjs'),out]);
 assert.ok(fs.statSync(path.join(out,'data','directors-core.json')).size>0);
});

test('the lighter availability copy keeps every title and every field discovery reads',()=>{
 const {availabilityLite}=require('../scripts/build-lite-data.cjs');
 const full=JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname,'../data/availability.json'),'utf8'));
 const lite=availabilityLite(full);
 assert.deepEqual(Object.keys(lite.movies),Object.keys(full.movies));
 for(const [id,entry] of Object.entries(full.movies)){
  const slim=lite.movies[id];
  for(const key of ['title','poster','flatrate','rent','buy','free','ads'])assert.deepEqual(slim[key],entry[key]);
  assert.equal(Date.parse(slim.checked_at),Math.floor(Date.parse(entry.checked_at)/1000)*1000,'checked_at keeps the same second');
  assert.equal(slim.source_url,entry.source_url.replace(/(\/movie\/\d+)-[^/?#]*(?=\/)/,'$1'),'source_url keeps the same movie id, only the slug may go');
  assert.deepEqual(slim.flatrate||slim.services,entry.flatrate||entry.services);
 }
});
