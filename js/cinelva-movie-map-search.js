/* Search of the 映画の舞台マップ. It runs as a worker, so reading and comparing 80,000 titles never holds up the globe.
   Only titles and years are read, the best-known films first; answers appear while the rest is still arriving. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else api.listen(root);
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';
  /* The same reading as in every other search box (fold in cinelva-search-rank.js, which a worker cannot reach):
     separators, voicing marks, long vowels and hiragana/katakana make no difference. */
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/[\s\p{P}\p{S}]+/gu, '').normalize('NFD').replace(/[\u3099\u309a]/g, '').normalize('NFC').replace(/ー/g, '');
  /* 0 the very name, 1 begins with it, 2 contains it, 9 no match. */
  const near = (name, q) => (name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : 9);

  /* Places are [name, en, number of films]; titles are added in order of popularity. `label` gives a title's English name. */
  function index(places, label = null) {
    const spots = places.map(p => [normalize(p[0]), normalize(p[1])]), names = [], years = [], keys = [], others = [];
    return {
      add(titles, when) { titles.forEach((title, i) => { const other = label && label(title); names.push(title); years.push(when[i]); keys.push(normalize(title)); others.push(other ? normalize(other) : ''); }); },
      find(query, limit = 8) {
        const q = normalize(query);
        if (!q) return [];
        const cities = [];
        spots.forEach(([a, b], i) => { const r = Math.min(near(a, q), near(b, q)); if (r < 9) cities.push({ kind: 'place', index: i, name: places[i][0], count: places[i][2], r }); });
        cities.sort((a, b) => a.r - b.r || b.count - a.count).splice(3);
        // The titles are already in order of popularity, so the first few of each kind are the ones to show.
        const works = [[], [], []];
        for (let i = 0; i < keys.length; i++) {
          const r = others[i] ? Math.min(near(keys[i], q), near(others[i], q)) : near(keys[i], q);
          if (r < 9 && works[r].length < limit) works[r].push({ kind: 'film', index: i, name: names[i], year: years[i], r });
        }
        // Both kinds stay visible: "パリ" should offer the city and the films named after it.
        return [...cities, ...works.flat().slice(0, limit - cities.length)].sort((a, b) => a.r - b.r || (a.kind === 'film') - (b.kind === 'film'));
      },
    };
  }

  function listen(root) {
    let store = null, asked = null, complete = false;
    const json = async url => { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };
    const answer = () => { if (asked && store) root.postMessage({ turn: asked.turn, hits: store.find(asked.query), done: complete }); };
    async function read({ places, files, names }) {
      let label = null;
      if (names.length) {
        const known = new Map();
        for (const list of await Promise.all(names.map(url => json(url).catch(() => ({}))))) for (const [ja, en] of Object.entries(list.names || {})) if (!known.has(ja)) known.set(ja, en);
        label = title => known.get(title);
      }
      store = index(places, label); answer();
      const rest = files.map(url => json(url).catch(() => null));
      // In order: a film is known by its position among all of them.
      for (const part of rest) { const d = await part; if (!d) break; store.add(d.titles, d.years); answer(); }
      complete = true; answer();
    }
    root.onmessage = ({ data }) => { if (data.files) read(data); else { asked = data; answer(); } };
  }
  return { normalize, index, listen };
});
