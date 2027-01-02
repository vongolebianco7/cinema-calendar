const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const load=lang=>{const store={getItem(){return null},setItem(){}},window={localStorage:store,addEventListener(){}},document={documentElement:{lang},currentScript:null,addEventListener(){},querySelector(){return null},querySelectorAll(){return []}};
 window.window=window;window.document=document;const context=vm.createContext({window,document,localStorage:store,console,Intl,URL,setTimeout,clearTimeout});vm.runInContext(fs.readFileSync('js/cinelva-movie-identity.js','utf8'),context);return countries=>[...window.CinelvaMovieIdentity.countryNames({countries})]};
test('the countries of a film are named in Japanese, in their everyday form',()=>{
 const names=load('ja');
 assert.deepEqual(names(['United States of America','South Korea','Hong Kong','Czech Republic','Soviet Union','Japan']),['アメリカ','韓国','香港','チェコ','ソビエト連邦','日本']);
 assert.deepEqual(names([{iso_3166_1:'FR',name:'France'},'France']),['フランス']);
 assert.deepEqual(names(['Atlantis']),['Atlantis'],'an unknown name stays as it came');assert.deepEqual(names(undefined),[]);
});
test('the English pages keep the English names',()=>assert.deepEqual(load('en')(['United States of America','Japan']),['United States','Japan']));
test('the page of a film shows them beside the year and among the facts',()=>{
 const page=fs.readFileSync('search.html','utf8');assert.match(page,/公開年未確認",\(window\.CinelvaMovieIdentity\?\.countryNames/);assert.match(page,/row\('製作国',join\(\(window\.CinelvaMovieIdentity\?\.countryNames/);
});
