const test=require('node:test'),assert=require('node:assert/strict');
const {japaneseName,localize}=require('../js/cinelva-person-name-ja.js');
test('picks a kana alias and ignores Chinese or Korean ones',()=>{
 assert.equal(japaneseName({also_known_as:['로웰 간즈','洛威尔·甘茨','ローウェル・ガンツ']}),'ローウェル・ガンツ');
 assert.equal(japaneseName({also_known_as:['洛威尔·甘茨','Lowell Ganz']}),'');
 assert.equal(japaneseName({also_known_as:['ダニエル・P・ハンリー']}),'ダニエル・P・ハンリー');
});
test('prefers kanji for people born in Japan',()=>{
 assert.equal(japaneseName({place_of_birth:'Nagano, Japan',also_known_as:['ヒサイシ ジョウ','久石譲']}),'久石譲');
});
test('replaces Latin names only and survives failed lookups',async()=>{
 const people=[{id:1,name:'A B'},{id:2,name:'C D'},{id:3,name:'山田太郎'}],asked=[];
 await localize(people,async id=>{asked.push(id);if(id===2)throw Error('down');return {also_known_as:['エー・ビー']};});
 assert.deepEqual(people.map(p=>p.name),['エー・ビー','C D','山田太郎']);
 assert.deepEqual(asked.sort(),[1,2]);
});
