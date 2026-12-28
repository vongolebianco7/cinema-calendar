/* 映画の舞台マップ: story settings (Wikidata P840) on a self-hosted globe. No tile server or key is contacted. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.CinelvaMovieMap = api; api.boot(root); }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const COUNTRY = 0;
  const PAGE = 30;
  const normalize = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

  /* Degrees between two points on the globe. */
  function angle(aLng, aLat, bLng, bLat) {
    const r = Math.PI / 180, s = Math.sin(aLat * r) * Math.sin(bLat * r) + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.cos((aLng - bLng) * r);
    return Math.acos(Math.max(-1, Math.min(1, s))) / r;
  }

  /* Greedy placement: the places with most films first, nothing overlapping. `spots` must already be in that order. */
  function declutter(spots, limit, reserved = []) {
    const taken = [...reserved], chosen = [];
    for (const spot of spots) {
      if (chosen.length >= limit) break;
      const box = spot.country ? [spot.x - 56, spot.y - 16, spot.x + 56, spot.y + 16] : [spot.x - 40, spot.y - 76, spot.x + 40, spot.y + 24];
      if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box); chosen.push(spot);
    }
    return chosen;
  }

  /* Places that match the chosen kind, each with the films to show, fullest first. */
  function visiblePlaces(places, allowed) {
    const rows = [];
    places.forEach((place, index) => {
      const films = allowed ? place[5].filter(n => allowed.has(n)) : place[5];
      if (films.length) rows.push({ index, place, films });
    });
    return rows.sort((a, b) => b.films.length - a.films.length || a.index - b.index);
  }

  function search(query, places, films, limit = 8, label = x => x) {
    const q = normalize(query);
    if (!q) return [];
    const rank = names => Math.min(...names.map(n => { const v = normalize(n); return v === q ? 0 : v.startsWith(q) ? 1 : v.includes(q) ? 2 : 9; }));
    const hits = [];
    places.forEach((p, index) => { const r = rank([p[0], p[1]]); if (r < 9) hits.push({ kind: 'place', index, name: p[0], en: p[1], count: p[5].length, r, w: -p[5].length - 1e6 * (r === 0) }); });
    films.forEach((f, index) => { const r = rank([f[1], label(f[1])]); if (r < 9) hits.push({ kind: 'film', index, name: f[1], year: f[2], r, w: index }); });
    const order = (a, b) => a.r - b.r || a.w - b.w;
    // Both kinds stay visible: "パリ" should offer the city and the films named after it.
    const cities = hits.filter(h => h.kind === 'place').sort(order).slice(0, 3), works = hits.filter(h => h.kind === 'film').sort(order);
    return [...cities, ...works.slice(0, limit - cities.length)].sort((a, b) => a.r - b.r || (a.kind === 'film') - (b.kind === 'film'));
  }

  function boot(root) {
    const doc = root.document, $ = s => doc.querySelector(s);
    const main = $('#movieMap');
    if (!main) return;
    const script = doc.currentScript?.src || new URL('js/cinelva-movie-map.js', root.location.href).href;
    const home = new URL('../', script).href, at = p => new URL(p, home).href;
    const english = doc.documentElement.lang === 'en', T = v => (english && root.CinelvaEn ? root.CinelvaEn.translate(v) : v);
    const placeName = p => (english ? p[1] : p[0]);
    const works = n => (english ? `${n} film${n === 1 ? '' : 's'}` : `${n}作品`);
    const E = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const calm = root.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const wide = root.matchMedia('(min-width:900px)');
    const state = { kind: 'all', film: null, place: null, rows: [], shown: PAGE };
    const pins = new Map();
    let map, lib, data, films = null, filmsReady, selected = null, frame = 0, fine = false, dotless = '';

    const say = text => { const box = $('#mapState'); box.hidden = !text; box.textContent = text || ''; };
    const json = async path => { const r = await fetch(at(path)); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); };
    const loadFilms = () => filmsReady || (filmsReady = json('data/movie-map-films.json').then(d => (films = d.films)).catch(e => { filmsReady = null; throw e; }));
    const poster = (path, size) => (/^\/[\w-]+\.(jpg|png|webp)$/.test(path || '') ? `https://image.tmdb.org/t/p/${size}${path}` : '');

    /* 観た・観たい come from the records on this device only. */
    function savedIds(kind) {
      try {
        if (kind === 'seen') return new Set((root.CinelvaLibraryRecords?.all() || []).filter(r => !r.legacy || r.watched || r.rating != null).map(r => Number(r.tmdbId || r.tmdb_id || r.id)));
        return new Set(Object.entries(JSON.parse(root.localStorage.getItem('cinelva-want-to-watch-v1') || '{}')).map(([id, r]) => Number(r?.tmdbId || id)));
      } catch { return new Set(); }
    }
    function allowed() {
      if (state.film !== null) return new Set([state.film]);
      if (state.kind === 'all' || !films) return null;
      const ids = savedIds(state.kind);
      return new Set(films.flatMap((f, n) => (ids.has(f[0]) ? [n] : [])));
    }

    /* ---------- 地図 ---------- */
    const palette = () => (doc.documentElement.dataset.theme === 'light'
      ? { water: '#d3dce3', land: '#ffffff', border: '#b4bcc4', state: '#d8dde2', dot: '#1c1d1f', ring: '#ffffff', sky: '#ffffff' }
      : { water: '#101418', land: '#2a2f36', border: '#56606b', state: '#3a4149', dot: '#f2f2f2', ring: '#101418', sky: '#0a0a0a' });
    const feature = geometry => ({ type: 'Feature', properties: {}, geometry });
    const collection = part => ({ type: 'FeatureCollection', features: (part?.geometries || []).map(feature) });
    const empty = { type: 'FeatureCollection', features: [] };
    /* From afar the globe is NASA's Blue Marble photograph; on the way in the drawn map takes over and only a tint of terrain stays. */
    const PHOTO_LAYER = { id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 3.8, 1, 5, 0.6, 6, 0.25, 7.5, 0], 'raster-fade-duration': 200 } };
    const photo = () => ({ type: 'raster', tiles: [at('assets/map/globe/') + '{z}/{x}/{y}.webp?v=1'], tileSize: 256, maxzoom: 3 });
    const sky = () => ({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 6, 0] });
    function style(base) {
      const c = palette(), geo = d => ({ type: 'geojson', data: d, tolerance: 0.2 });
      return { version: 8, projection: { type: 'globe' }, sky: sky(), light: { anchor: 'viewport', position: [1.5, 0, 0] },
        sources: { photo: photo(), land: geo(collection(base.land)), borders: geo(collection(base.borders)), lakes: geo(collection(base.lakes)), states: geo(empty), dots: geo(empty) },
        layers: [
          { id: 'water', type: 'background', paint: { 'background-color': c.water } },
          { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land, 'fill-antialias': true } },
          { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': c.water } },
          { id: 'states', type: 'line', source: 'states', minzoom: 3.5, paint: { 'line-color': c.state, 'line-width': 0.8 } },
          PHOTO_LAYER,
          { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': c.border, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.45, 5, 1], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.2] } },
          { id: 'dots', type: 'circle', source: 'dots', paint: { 'circle-color': c.dot, 'circle-opacity': 0.85, 'circle-stroke-color': c.ring, 'circle-stroke-width': 1,
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2, 5, 4, 9, 6], 'circle-pitch-alignment': 'map' } },
        ] };
    }
    function recolour() {
      if (!map?.isStyleLoaded()) return;
      const c = palette();
      map.setPaintProperty('water', 'background-color', c.water); map.setPaintProperty('land', 'fill-color', c.land); map.setPaintProperty('lakes', 'fill-color', c.water);
      map.setPaintProperty('states', 'line-color', c.state); map.setPaintProperty('borders', 'line-color', c.border);
      map.setPaintProperty('dots', 'circle-color', c.dot); map.setPaintProperty('dots', 'circle-stroke-color', c.ring);
    }
    /* A quiet star field behind the dark globe, the same on every visit. */
    function stars() {
      const canvas = $('#mapStars'), box = main.getBoundingClientRect(), ratio = Math.min(root.devicePixelRatio || 1, 2);
      canvas.width = box.width * ratio; canvas.height = box.height * ratio;
      const pen = canvas.getContext('2d');
      let seed = 7;
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = box.width * box.height / 1400; i > 0; i--) {
        const size = 0.3 + next() ** 6 * 1.1;
        pen.globalAlpha = 0.25 + next() * 0.6; pen.fillStyle = next() > 0.8 ? '#cfdcff' : '#ffffff';
        pen.beginPath(); pen.arc(next() * canvas.width, next() * canvas.height, size * ratio, 0, 7); pen.fill();
      }
    }

    /* Finer coastlines are only fetched by people who zoom in. */
    async function refine() {
      if (fine || map.getZoom() < 4.5) return;
      fine = true;
      try {
        const d = await json('assets/map/world-fine.json?v=20261228');
        map.getSource('land').setData(collection(d.land)); map.getSource('borders').setData(collection(d.borders)); map.getSource('states').setData(collection(d.states));
      } catch { fine = false; }
    }

    function pinFor(row, cover) {
      const country = row.place[4] === COUNTRY, name = placeName(row.place), key = `${row.index}|${row.films.length}|${cover}`;
      let pin = pins.get(row.index);
      if (pin && pin.key === key) return pin;
      if (pin) pin.marker.remove();
      const button = doc.createElement('button');
      button.type = 'button'; button.className = 'mapPin' + (country ? ' isCountry' : '');
      button.setAttribute('aria-label', `${name} ${works(row.films.length)}`);
      button.innerHTML = (country ? '' : `<span class="pinPoster">${cover ? `<img alt="" width="40" height="62" decoding="async" referrerpolicy="no-referrer" src="${E(poster(cover, 'w92'))}">` : ''}</span>`)
        + `<span class="pinName">${E(name)}${state.film === null ? `<span class="pinCount">${row.films.length}</span>` : ''}</span>`;
      button.querySelector('img')?.addEventListener('error', e => e.target.remove());
      button.addEventListener('click', e => { e.stopPropagation(); openPlace(row.index); });
      const marker = new lib.Marker({ element: button, anchor: country ? 'center' : 'bottom', offset: country ? [0, 0] : [0, 24], opacityWhenCovered: '0', subpixelPositioning: false }).setLngLat([row.place[3], row.place[2]]).addTo(map);
      pin = { key, marker, button };
      pins.set(row.index, pin);
      return pin;
    }
    function draw() {
      frame = 0;
      if (!map) return;
      main.classList.toggle('isFar', map.getZoom() < 4.6);
      const box = map.getContainer(), w = box.clientWidth, h = box.clientHeight, zoom = map.getZoom(), centre = map.getCenter();
      const reach = zoom < 5 ? 68 : 180, spots = [];
      for (const row of state.rows) {
        const [, , lat, lng, level] = row.place;
        // A country is an area, not a spot: its label steps aside once single towns fill the screen.
        if (level === COUNTRY && zoom > 6 && row.index !== selected) continue;
        if (angle(centre.lng, centre.lat, lng, lat) > reach) continue;
        const p = map.project([lng, lat]);
        if (p.x < -20 || p.y < -10 || p.x > w + 20 || p.y > h + 76) continue;
        spots.push({ x: p.x, y: p.y, country: level === COUNTRY, row });
      }
      const first = spots.findIndex(s => s.row.index === selected);
      if (first > 0) spots.unshift(...spots.splice(first, 1));
      const chosen = declutter(spots, wide.matches ? 60 : 24, [[0, -999, wide.matches ? 424 : w, 112]]), keep = new Set(), used = new Set();
      for (const { row } of chosen) {
        const covers = row.films.slice(0, 3).map(n => (films ? films[n][3] : data.covers[n])).filter(Boolean);
        const cover = covers.find(c => !used.has(c)) || covers[0] || '';
        used.add(cover); keep.add(row.index);
        pinFor(row, cover).button.classList.toggle('isOn', row.index === selected);
      }
      for (const [index, pin] of pins) if (!keep.has(index)) { pin.marker.remove(); pins.delete(index); }
      // A pinned place needs no dot of its own under its name.
      const pinned = [...keep].sort((a, b) => a - b).join();
      if (pinned !== dotless && map.getLayer('dots')) { dotless = pinned; map.setFilter('dots', ['!', ['in', ['get', 'index'], ['literal', [...keep]]]]); }
    }
    const queue = () => { if (!frame) frame = root.requestAnimationFrame(draw); };
    function refresh() {
      state.rows = visiblePlaces(data.places, allowed());
      if (map) {
        map.getSource('dots')?.setData({ type: 'FeatureCollection', features: state.rows.filter(r => r.place[4] !== COUNTRY).map(r => ({ type: 'Feature', properties: { index: r.index }, geometry: { type: 'Point', coordinates: [r.place[3], r.place[2]] } })) });
        queue();
      }
      const total = new Set(state.rows.flatMap(r => r.films)).size;
      if (state.kind !== 'all' && state.film === null && total) say(english ? `${works(total)} in ${state.rows.length} place${state.rows.length === 1 ? '' : 's'}` : `${works(total)}・${state.rows.length}か所`);
      else say(state.rows.length || state.kind === 'all' ? '' : T(state.kind === 'seen' ? '舞台が分かる「観た」作品はまだありません。' : '舞台が分かる「観たい」作品はまだありません。'));
    }

    /* The sheet covers part of the map, so the target sits in what is left. */
    const padding = open => (wide.matches ? { top: 0, left: 0, bottom: 0, right: open ? 400 : 0 } : { top: open ? 104 : 0, left: 0, right: 0, bottom: open ? map.getContainer().clientHeight * 0.56 : 0 });
    const fly = options => (calm ? map.jumpTo({ ...options }) : map.flyTo({ duration: 1400, essential: false, ...options }));
    function goTo(place) {
      if (!map) return;
      const least = place[4] === COUNTRY ? 3.4 : place[4] === 1 ? 4.6 : 5.6;
      fly({ center: [place[3], place[2]], zoom: Math.max(map.getZoom(), least), padding: padding(true) });
    }

    /* Shows all the given places at once; when they span the globe, the first one faces the viewer. */
    function overview(points, open = false) {
      if (points.length === 1) { if (open) goTo(points[0]); else fly({ center: [points[0][3], points[0][2]], zoom: 4.6, padding: padding(false) }); return; }
      const lngs = points.map(p => p[3]), lats = points.map(p => p[2]), west = Math.min(...lngs), east = Math.max(...lngs), south = Math.min(...lats), north = Math.max(...lats);
      if (east - west > 100 || north - south > 80) { fly({ center: [points[0][3], points[0][2]], zoom: 1.6, padding: padding(open) }); return; }
      const view = map.cameraForBounds([[west, south], [east, north]], { padding: 72, maxZoom: 7 });
      fly({ center: view?.center || [points[0][3], points[0][2]], zoom: Math.max(1.2, (view?.zoom || 3) - (wide.matches ? 0 : 0.8)), padding: padding(open) });
    }

    /* ---------- 一覧 ---------- */
    function sheet(title, note, html) {
      const box = $('#mapSheet');
      box.hidden = false; doc.body.classList.add('hasSheet');
      $('#sheetName').textContent = title; $('#sheetNote').textContent = note; $('#sheetNote').hidden = !note;
      $('#sheetBody').innerHTML = html; $('#sheetBody').scrollTop = 0;
    }
    function card(n) {
      const [id, title, year, path] = films[n], name = T(title), href = at('search.html') + '?' + new URLSearchParams({ id, search: title });
      const image = poster(path, 'w342'), others = placesOf(n).length;
      return `<article class="mapFilm" data-film="${n}"><a href="${E(href)}"><div class="filmArt">${image ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${E(image)}" alt="${E(name)}">` : ''}</div><h3>${E(name)}</h3></a><span class="filmYear">${E(year)}</span>`
        + (others > 1 && state.film === null ? `<button type="button" class="filmPlaces" data-places="${n}">${english ? `${others} settings` : `舞台は${others}か所`}</button>` : '') + '<div class="filmReview cinelva-review-slot"></div></article>';
    }
    function mountReviews() {
      for (const node of doc.querySelectorAll('#sheetBody .mapFilm')) {
        const [id, title, year, path] = films[node.dataset.film];
        root.CinelvaQuickRate?.mountInline(node.querySelector('.filmReview'), { id, tmdbId: id, title, year: Number(year) || null, poster: poster(path, 'w500') });
        node.querySelector('img')?.addEventListener('error', e => { e.target.replaceWith(e.target.alt); }, { once: true });
      }
    }
    const placesOf = n => data.places.reduce((list, p, i) => (p[5].includes(n) ? [...list, i] : list), []);
    function filmGrid(list) {
      const rest = list.length - state.shown;
      return `<div class="mapFilms">${list.slice(0, state.shown).map(card).join('')}</div>` + (rest > 0 ? `<button type="button" class="mapMore" id="mapMore">${T('もっと見る')}</button>` : '');
    }
    const remember = (key, value) => { const u = new URL(root.location.href); u.searchParams.delete('place'); u.searchParams.delete('film'); if (key) u.searchParams.set(key, value); root.history.replaceState(null, '', u); };
    async function withFilms(title) {
      if (films) return true;
      sheet(title, '', `<p>${T('読み込み中…')}</p>`);
      try { await loadFilms(); return true; } catch { sheet(title, '', `<p>${T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')}</p>`); return false; }
    }
    async function openPlace(index, move = true) {
      const place = data.places[index], name = placeName(place);
      selected = index; state.place = index; state.shown = PAGE; queue();
      if (move) goTo(place);
      if (!(await withFilms(name)) || state.place !== index) return;
      const list = (state.rows.find(r => r.index === index)?.films || place[5]);
      sheet(name, place[4] === COUNTRY ? T('国までしか分かっていない作品') : works(list.length), '');
      const paint = () => { $('#sheetBody').innerHTML = filmGrid(list); mountReviews(); $('#mapMore')?.addEventListener('click', () => { state.shown += PAGE; const y = $('#sheetBody').scrollTop; paint(); $('#sheetBody').scrollTop = y; }); };
      paint();
      if (state.film === null) remember('place', place[0]);
    }
    async function openFilm(n) {
      if (!(await withFilms(T('読み込み中…')))) return;
      const film = films[n], spots = placesOf(n);
      state.film = n; state.place = null; selected = null;
      $('#mapQuery').value = T(film[1]); $('#mapClear').hidden = false;
      refresh();
      sheet(T(film[1]), T('物語の舞台'), `<div class="sheetPlaces">${spots.map(i => `<button type="button" data-spot="${i}">${E(placeName(data.places[i]))}</button>`).join('')}</div><div class="mapFilms">${card(n)}</div>`);
      mountReviews(); remember('film', film[0]);
      if (!map) return;
      overview(spots.map(i => data.places[i]), true);
    }
    function close() {
      $('#mapSheet').hidden = true; doc.body.classList.remove('hasSheet'); selected = null; state.place = null; remember();
      if (state.film !== null) clearFilm(); else queue();
      map?.easeTo({ padding: padding(false), duration: calm ? 0 : 240 });
    }
    function clearFilm() { state.film = null; $('#mapQuery').value = ''; $('#mapClear').hidden = true; hits([]); refresh(); }

    /* ---------- 検索・絞り込み ---------- */
    function hits(list, asked) {
      const box = $('#mapHits');
      box.hidden = !list.length && !asked;
      box.innerHTML = list.map(h => `<li><button type="button" data-kind="${h.kind}" data-index="${h.index}"><span class="hitName">${E(h.kind === 'place' ? placeName(data.places[h.index]) : T(h.name))}</span><span class="hitNote">${h.kind === 'place' ? works(h.count) : E(h.year)}</span></button></li>`).join('')
        || (asked ? `<li class="hitNone">${T('舞台が分かる作品・場所は見つかりませんでした。')}</li>` : '');
    }
    function pick(kind, index) {
      hits([]); $('#mapQuery').blur();
      if (kind === 'film') { openFilm(index); return; }
      if (state.film !== null) clearFilm();
      if (state.kind !== 'all') setKind('all');
      $('#mapQuery').value = placeName(data.places[index]); $('#mapClear').hidden = false;
      openPlace(index);
    }
    async function setKind(kind) {
      state.kind = kind;
      doc.querySelectorAll('#mapKinds button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === kind)));
      if (state.film !== null) clearFilm();
      if (kind !== 'all') { try { await loadFilms(); } catch { say(T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; } }
      if (!$('#mapSheet').hidden) close();
      refresh();
      if (kind !== 'all' && state.rows.length && map) overview(state.rows.map(r => r.place));
    }
    function controls() {
      const input = $('#mapQuery');
      input.addEventListener('focus', () => loadFilms().catch(() => {}));
      input.addEventListener('input', async () => {
        const q = input.value; $('#mapClear').hidden = !q;
        if (!q.trim()) { hits([]); return; }
        try { await loadFilms(); } catch { /* places can still be found */ }
        if (input.value === q) hits(search(q, data.places, films || [], 8, T), true);
      });
      input.addEventListener('keydown', e => { if (e.key === 'Escape') hits([]); });
      $('#mapFind').addEventListener('submit', e => { e.preventDefault(); $('#mapHits button')?.click(); });
      $('#mapHits').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.kind, Number(b.dataset.index)); });
      $('#mapClear').addEventListener('click', () => { input.value = ''; $('#mapClear').hidden = true; hits([]); if (!$('#mapSheet').hidden) close(); });
      $('#mapKinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.kind); });
      $('#sheetClose').addEventListener('click', close);
      $('#sheetBody').addEventListener('click', e => {
        const spot = e.target.closest('[data-spot]'), more = e.target.closest('[data-places]');
        if (spot) { selected = Number(spot.dataset.spot); queue(); goTo(data.places[selected]); }
        if (more) openFilm(Number(more.dataset.places));
      });
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#mapSheet').hidden && !doc.querySelector('dialog[open]')) close(); });
      for (const name of ['cinelva-record-updated', 'cinelva-bookmarks-updated']) root.addEventListener(name, () => { if (state.kind !== 'all') refresh(); });
      new MutationObserver(recolour).observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    }

    /* Without WebGL the same places are still reachable as a list. */
    function listOnly() {
      map = null; doc.body.classList.add('noMap');
      sheet(T('この端末では地図を表示できません'), T('場所の一覧から選べます'), `<div class="sheetPlaces">${data.places.slice(0, 120).map((p, i) => `<button type="button" data-list="${i}">${E(placeName(p))} ${p[5].length}</button>`).join('')}</div>`);
      $('#sheetBody').addEventListener('click', e => { const b = e.target.closest('[data-list]'); if (b) openPlace(Number(b.dataset.list)); });
      $('#sheetClose').addEventListener('click', listOnlyAgain);
    }
    const listOnlyAgain = () => { $('#sheetClose').removeEventListener('click', listOnlyAgain); listOnly(); };

    async function start() {
      say(T('読み込み中…'));
      try { data = await json('data/movie-map.json'); } catch { say(T('地図を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; }
      controls(); refresh(); say(T('読み込み中…'));
      try {
        const [module, base] = await Promise.all([import(at('js/vendor/maplibre/maplibre-gl.mjs')), json('assets/map/world-base.json?v=20261228')]);
        lib = module;
        const small = !wide.matches;
        map = new lib.Map({ container: $('#mapCanvas'), style: style(base), center: [128, 30], zoom: small ? 1.7 : 2.4, minZoom: 0.8, maxZoom: 10, attributionControl: false,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 0, maxPitch: 0 });
        map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
        await new Promise((resolve, reject) => { map.once('load', resolve); setTimeout(() => reject(new Error('map timeout')), 20000); });
      } catch (error) { console.warn('Map unavailable:', error); say(''); try { map?.remove(); } catch { /* already gone */ } listOnly(); openWanted(); return; }
      refresh();
      let last = 0;
      map.on('move', () => { const now = Date.now(); if (now - last > 140) { last = now; queue(); } });
      map.on('moveend', () => { queue(); refine(); });
      map.on('resize', () => { queue(); stars(); });
      stars();
      map.on('click', e => {
        hits([]);
        const near = map.queryRenderedFeatures([[e.point.x - 14, e.point.y - 14], [e.point.x + 14, e.point.y + 14]], { layers: ['dots'] });
        const closest = near.map(f => { const p = data.places[f.properties.index], q = map.project([p[3], p[2]]); return [Math.hypot(q.x - e.point.x, q.y - e.point.y), f.properties.index]; }).sort((a, b) => a[0] - b[0])[0];
        if (closest) openPlace(closest[1]);
      });
      main.dataset.ready = 'true';
      if (!(await openWanted())) (root.requestIdleCallback || setTimeout)(() => loadFilms().then(queue).catch(() => {}));
    }
    /* Links to one film or place: /movie-map?film=<TMDB id>, /movie-map?place=<name>. */
    async function openWanted() {
      const wanted = new URL(root.location.href).searchParams, film = Number(wanted.get('film')), place = wanted.get('place');
      if (film) {
        try { await loadFilms(); } catch { return false; }
        const n = films.findIndex(f => f[0] === film);
        if (n >= 0) openFilm(n);
        return n >= 0;
      }
      const index = place ? data.places.findIndex(p => p[0] === place || p[1] === place) : -1;
      if (index >= 0) openPlace(index);
      return index >= 0;
    }
    start();
  }
  return { angle, declutter, visiblePlaces, search, normalize, boot };
});
