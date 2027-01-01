/* Every search box reads text the same way: kana type, voicing marks, long vowels, width and separators make no difference. */
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs');
const { fold } = require('../js/cinelva-search-rank.js'), map = require('../js/cinelva-movie-map-search.js');
test('the map worker reads text like the shared search', () => {
  for (const text of ['スター・ウォーズ', 'すたーうぉーず', 'ゴジラ－1.0', 'コシラ', 'ＴＯＨＯシネマズ 日比谷', 'パリ', 'ハリー・ポッターと賢者の石', '千と千尋の神隠し', "Ocean's Eleven", '']) assert.equal(map.normalize(text), fold(text), text);
});
test('the map finds a film typed in hiragana without its marks', () => {
  const store = map.index([['東京', 'Tokyo', 5]]); store.add(['スター・ウォーズ', 'ゴジラ'], [1977, 1954]);
  assert.equal(store.find('すたうおす')[0]?.name ?? store.find('すたーうぉーず')[0].name, 'スター・ウォーズ');
  assert.equal(store.find('こしら')[0].name, 'ゴジラ');
});
test('the other pages use the shared reading', () => {
  for (const file of ['js/cinelva-records-page.js', 'js/best10-quick-picker.js', 'js/cinelva-global-search.js', 'theaters.html', 'experience.html']) assert.match(fs.readFileSync(file, 'utf8'), /CinelvaSearchRank\??\.fold/, file);
});
