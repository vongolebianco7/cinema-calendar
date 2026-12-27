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

test('the calendar availability copy holds exactly the films its data files list, unchanged',()=>{
 const {availabilityLite,availabilityForIds,idsInRows,CALENDAR_ID_FILES}=require('../scripts/build-lite-data.cjs');
 const lite=availabilityLite(read('availability.json'));
 const ids=new Set();
 for(const name of CALENDAR_ID_FILES)if(fs.existsSync(path.join(__dirname,'..','data',name)))for(const id of idsInRows(read(name)))ids.add(id);
 const slim=availabilityForIds(lite,ids);
 // Every film the calendar can list keeps its availability entry, byte for byte.
 for(const name of ['movies.json','tv.json','special_screenings.json','revival_screenings.json','streaming-official-current.json']){
  const file=path.join(__dirname,'..','data',name);if(!fs.existsSync(file))continue;
  for(const id of idsInRows(read(name)))if(lite.movies[id])assert.deepEqual(slim.movies[id],lite.movies[id],`${name} ${id}`);
 }
 for(const [id,entry] of Object.entries(slim.movies))assert.deepEqual(entry,lite.movies[id]);
 assert.ok(Object.keys(slim.movies).length<Object.keys(lite.movies).length*0.25,'a small fraction of the full file');
 assert.equal(slim.generated_at,lite.generated_at);
});

test('film ids are collected from every field the data files use',()=>{
 const {idsInRows}=require('../scripts/build-lite-data.cjs');
 const ids=idsInRows({movies:[{tmdbId:'12'},{tmdb_id:34},{id:'56'},{tmdb:{id:78}},{tmdb:90},{id:'live-1'},null],screenings:[{id:111}]});
 assert.deepEqual([...ids].sort(),['111','12','34','56','78','90']);
});

test('the static build writes the calendar copy',()=>{
 const out=fs.mkdtempSync(path.join(os.tmpdir(),'cinelva-lite-calendar-'));fs.mkdirSync(path.join(out,'data'));
 writeLiteData(path.join(__dirname,'..'),out);
 const calendar=JSON.parse(fs.readFileSync(path.join(out,'data','availability-calendar.json'),'utf8'));
 const lite=JSON.parse(fs.readFileSync(path.join(out,'data','availability-lite.json'),'utf8'));
 assert.ok(Object.keys(calendar.movies).length>0);
 assert.ok(fs.statSync(path.join(out,'data','availability-calendar.json')).size<fs.statSync(path.join(out,'data','availability-lite.json')).size/3);
 for(const [id,entry] of Object.entries(calendar.movies))assert.deepEqual(entry,lite.movies[id]);
});

test('the list copies keep every film in order and synopses return to the same film',()=>{
 const {moviesList,movieSynopses,theatricalRecent}=require('../scripts/build-lite-data.cjs');
 const full=read('movies.json'),list=moviesList(full),synopses=movieSynopses(full);
 assert.equal(list.movies.length,full.movies.length);assert.equal(synopses.synopses.length,full.movies.length);
 assert.equal(synopses.generated_at,list.generated_at,'the page only joins copies from the same deploy');
 full.movies.forEach((movie,i)=>{
  const row=list.movies[i];
  assert.equal(row.overview,undefined);assert.equal(Boolean(row.has_overview),Boolean(movie.overview));
  assert.equal(synopses.synopses[i]||'',movie.overview||'');
  for(const key of ['id','tmdbId','tmdb_id','title','date','event','service','poster','score','votes','cast','director','keywords','source_url'])assert.deepEqual(row[key],movie[key]);
 });
 // discover.html and the weekend pick read theatrical rows from the same list.
 const key=m=>[m.id,m.title,m.date].join('|');
 assert.deepEqual(list.movies.filter(m=>m.event==='theatrical').map(key).sort(),read('theatrical.json').movies.map(key).sort());
 const now=Date.parse('2026-12-27'),rows=[['2026-12-01',300],['2026-10-20',900],['2026-09-01',900],['2026-12-01',299]].map(([date,votes])=>({service:'劇場公開',date,votes}));
 assert.deepEqual(theatricalRecent({movies:rows},now).movies,rows.slice(0,2));
});
