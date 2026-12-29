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
      const half = spot.half || 40, box = spot.box || [spot.x - half, spot.y - 10, spot.x + half, spot.y + 10];
      if (taken.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box); chosen.push(spot);
    }
    return chosen;
  }

  /* The globe on screen: its radius, the radius of its visible edge, and how far round it can be seen (degrees). */
  function globe(zoom, lat, height) {
    const radius = 512 * 2 ** zoom / (2 * Math.PI) / Math.cos(lat * Math.PI / 180), camera = 1.5 * height;
    return { radius, edge: camera * radius / Math.sqrt((radius + camera) ** 2 - radius ** 2), reach: Math.acos(radius / (radius + camera)) * 180 / Math.PI };
  }
  /* How far from the middle a place may be before the Earth hides it, a little short of the very edge. */
  const horizon = reach => reach * 0.985;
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
    let map, lib, data, films = [], selected = null, frame = 0, fine = false;

    const say = text => { const box = $('#mapState'); box.hidden = !text; box.textContent = text || ''; };
    const json = async path => { const r = await fetch(at(path)); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); };
    /* Films come in files ordered by popularity; only those with a film on screen are fetched. Search and the saved lists need all. */
    const parts = new Map();
    const loadPart = k => { if (!parts.has(k)) parts.set(k, json(`data/movie-map-films/${k}.json?v=${encodeURIComponent(data.generated_at)}`).then(d => d.films.forEach((f, i) => { films[k * data.part + i] = f; })).catch(e => { parts.delete(k); throw e; })); return parts.get(k); };
    const need = list => Promise.all([...new Set(list.filter(n => !films[n]).map(n => Math.floor(n / data.part)))].map(loadPart));
    const loadFilms = () => Promise.all(Array.from({ length: Math.ceil(data.count / data.part) }, (_, k) => loadPart(k)));
    async function findFilm(id) {
      for (let k = 0; k * data.part < data.count; k++) { await loadPart(k); const n = films.findIndex((f, i) => i >= k * data.part && f && f[0] === id); if (n >= 0) return n; }
      return -1;
    }
    const poster = (path, size) => (/^\/[\w-]+\.(jpg|png|webp)$/.test(path || '') ? `https://image.tmdb.org/t/p/${size}${path}` : '');

    const sharp = () => Math.min(root.devicePixelRatio || 1, 3);

    /* 観た・観たい come from the records on this device only. */
    function savedIds(kind) {
      try {
        if (kind === 'seen') return new Set((root.CinelvaLibraryRecords?.all() || []).filter(r => !r.legacy || r.watched || r.rating != null).map(r => Number(r.tmdbId || r.tmdb_id || r.id)));
        return new Set(Object.entries(JSON.parse(root.localStorage.getItem('cinelva-want-to-watch-v1') || '{}')).map(([id, r]) => Number(r?.tmdbId || id)));
      } catch { return new Set(); }
    }
    function allowed() {
      if (state.film !== null) return new Set([state.film]);
      if (state.kind === 'all') return null;
      const ids = savedIds(state.kind);
      return new Set(films.flatMap((f, n) => (f && ids.has(f[0]) ? [n] : [])));
    }

    /* ---------- 地図 ---------- */
    const feature = geometry => ({ type: 'Feature', properties: {}, geometry });
    const collection = part => ({ type: 'FeatureCollection', features: (part?.geometries || []).map(feature) });
    const empty = { type: 'FeatureCollection', features: [] };
    /* One bright map in both themes and at every distance: NASA's Blue Marble with mountains and the sea floor.
       The finest level exists only around places on the map; elsewhere the level above it stays on screen. */
    const TILES = 'assets/map/globe/', EDITION = '5';
    const CLEAR = Uint8Array.from(root.atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));
    function serveNear(list) {
      const near = new Set(list);
      lib.addProtocol('near', async ({ url }, abort) => {
        const tile = url.slice('near://'.length);
        if (!near.has(tile)) return { data: CLEAR.slice().buffer };
        const r = await fetch(at(`${TILES}6/${tile}.webp?v=${EDITION}`), { signal: abort.signal });
        if (!r.ok) throw new Error('tile ' + r.status);
        return { data: await r.arrayBuffer() };
      });
    }
    const sky = () => ({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 6, 0] });
    function style(base) {
      const geo = d => ({ type: 'geojson', data: d, tolerance: 0.2 }), fade = { 'raster-fade-duration': 200 };
      return { version: 8, projection: { type: 'globe' }, sky: sky(), light: { anchor: 'viewport', position: [1.5, 0, 0] },
        sources: { photo: { type: 'raster', tiles: [at(TILES) + `{z}/{x}/{y}.webp?v=${EDITION}`], tileSize: 256, maxzoom: 5 }, near: { type: 'raster', tiles: ['near://{x}/{y}'], tileSize: 256, minzoom: 6, maxzoom: 6 },
          borders: geo(collection(base.borders)), states: geo(empty) },
        layers: [
          { id: 'sea', type: 'background', paint: { 'background-color': '#4c93cf' } },
          { id: 'photo', type: 'raster', source: 'photo', paint: fade },
          { id: 'near', type: 'raster', source: 'near', minzoom: 5, paint: fade },
          { id: 'states', type: 'line', source: 'states', minzoom: 3.5, paint: { 'line-color': '#ffffff', 'line-opacity': 0.4, 'line-width': 0.8 } },
          { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': '#ffffff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 2, 0.35, 5, 0.8], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.4] } },
        ] };
    }
    /* A quiet star field behind the dark globe, the same on every visit. */
    function stars() {
      const canvas = $('#mapStars'), box = main.getBoundingClientRect(), ratio = sharp();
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

    /* Finer borders are only fetched by people who zoom in. */
    async function refine() {
      if (fine || map.getZoom() < 3.4) return;
      fine = true;
      try {
        const d = await json('assets/map/world-fine.json?v=20261229b');
        map.getSource('borders').setData(collection(d.borders)); map.getSource('states').setData(collection(d.states));
      } catch { fine = false; }
    }

    /* ---------- 街のしるし ----------
       A town is marked by the poster of a film set there, with the town's name and the number of films under it. Towns
       without room for a poster are dots. All of it is painted on one canvas in step with the map; the named ones also
       get an invisible button, for keyboards and screen readers. */
    const TINT = { all: '#e5383b', seen: '#c98a00', want: '#1f6fe0' };
    const tint = () => TINT[state.film === null ? state.kind : 'all'];
    const FONT = '-apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif';
    const signs = new Map(), prints = new Map();
    const print = path => {
      if (!prints.has(path)) {
        const image = new Image(); image.referrerPolicy = 'no-referrer'; image.onload = () => { image.ready = true; animate(); }; image.src = poster(path, 'w342'); prints.set(path, image);
      }
      return prints.get(path);
    };
    const coversOf = row => row.films.slice(0, 8).map(n => films[n]?.[3] || data.covers[n]).filter(Boolean);
    const POLE = 8;
    const signSize = s => { const w = Math.round(((wide.matches ? 52 : 46) + 10 * Math.min(1, Math.log10(s.row.films.length + 1) / 3)) * (s.row.index === selected ? 1.2 : 1)); return { w, h: Math.round(w * 1.5) }; };
    function signAt(s) {
      const { w, h } = signSize(s), half = Math.max(w / 2 + 4, s.half || 0);
      return { w, h, cx: s.bx, cy: s.by - POLE - h / 2, box: [s.bx - half, s.by - POLE - h - 6, s.bx + half, s.by + 36] };
    }
    let ticking = 0;
    function animate() { if (!ticking) ticking = root.requestAnimationFrame(() => { ticking = 0; paint(); if ([...signs.values()].some(g => performance.now() - g.up < 260)) animate(); }); }
    const dotSize = s => 1.5 + 1.5 * Math.min(1, Math.log10(s.row.films.length + 1) / 2);
    function paintDots(pen, order) {
      pen.fillStyle = tint(); pen.strokeStyle = '#fff'; pen.lineWidth = 1.4;
      for (const s of order) { pen.beginPath(); pen.arc(s.bx, s.by, dotSize(s) + (s.row.index === selected ? 3 : 0), 0, 7); pen.stroke(); pen.fill(); }
    }
    function paintSign(pen, s, sign) {
      const { w, h } = signSize(s), image = print(sign.path), dots = sharp(), x = Math.round(s.bx - w / 2), y = Math.round(s.by - POLE - h), on = s.row.index === selected;
      const card = (grow, r) => { pen.beginPath(); if (pen.roundRect) pen.roundRect(x - grow, y - grow, w + grow * 2, h + grow * 2, r); else pen.rect(x - grow, y - grow, w + grow * 2, h + grow * 2); };
      pen.save(); pen.globalAlpha = calm ? 1 : Math.min(1, (performance.now() - sign.up) / 240);
      pen.fillStyle = on ? tint() : '#fff';
      pen.shadowColor = 'rgba(15,30,50,.4)'; pen.shadowBlur = 8 * dots; pen.shadowOffsetY = 2 * dots;
      card(2, 7); pen.moveTo(s.bx - 7, y + h + 1); pen.lineTo(s.bx + 7, y + h + 1); pen.lineTo(s.bx, s.by); pen.closePath(); pen.fill();
      pen.shadowColor = 'transparent';
      card(0, 5); pen.clip();
      pen.fillStyle = '#2a2e35'; pen.fillRect(x, y, w, h);
      if (image.ready) { pen.imageSmoothingQuality = 'high'; pen.drawImage(image, x, y, w, h); }
      pen.restore();
    }
    let spots = [], named = new Set(), view = null;
    function measure() {
      const box = map.getContainer(), w = box.clientWidth, h = box.clientHeight, zoom = map.getZoom(), centre = map.getCenter(), c = map.project(centre), g = globe(zoom, centre.lat, h), seen = horizon(g.reach), list = [];
      for (const row of state.rows) {
        const [, , lat, lng, level] = row.place, country = level === COUNTRY;
        // A country is an area, not a spot: its name steps aside once single towns fill the screen.
        if (country && zoom > 6 && row.index !== selected) continue;
        const away = angle(centre.lng, centre.lat, lng, lat);
        // Close up as well: a town on the far side projects onto the same screen, straight through the Earth.
        if (away > seen) continue;
        const p = map.project([lng, lat]);
        if (p.x < -40 || p.y < -10 || p.x > w + 40 || p.y > h + 50) continue;
        list.push({ row, country, away: zoom < 6 ? away : 0, bx: p.x, by: p.y });
      }
      return { w, h, zoom, c, g, list };
    }
    function paint() {
      if (!map) return;
      const canvas = $('#mapPins'), ratio = sharp();
      view = measure(); spots = view.list;
      const { w, h, zoom, c, g } = view;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
      const pen = canvas.getContext('2d'); pen.setTransform(ratio, 0, 0, ratio, 0, 0); pen.clearRect(0, 0, w, h);
      const far = Math.max(0, Math.min(1, (4.4 - zoom) / 1.2));
      if (far) {
        // Sunlight from the upper left, a little shade on the other side, and a thin blue atmosphere.
        pen.globalAlpha = far;
        const night = pen.createRadialGradient(c.x - g.edge * 0.45, c.y - g.edge * 0.5, g.edge * 0.5, c.x - g.edge * 0.2, c.y - g.edge * 0.22, g.edge * 1.32);
        night.addColorStop(0, 'rgba(2,6,16,0)'); night.addColorStop(0.6, 'rgba(8,30,70,.04)'); night.addColorStop(1, 'rgba(8,30,70,.26)');
        pen.fillStyle = night; pen.beginPath(); pen.arc(c.x, c.y, g.edge, 0, 7); pen.fill();
        const air = pen.createRadialGradient(c.x, c.y, g.edge * 0.94, c.x, c.y, g.edge * 1.09);
        air.addColorStop(0, 'rgba(110,175,255,0)'); air.addColorStop(0.38, 'rgba(130,190,255,.5)'); air.addColorStop(0.46, 'rgba(110,175,255,.3)'); air.addColorStop(1, 'rgba(80,140,255,0)');
        pen.fillStyle = air; pen.beginPath(); pen.arc(c.x, c.y, g.edge * 1.09, 0, Math.PI * 2); pen.moveTo(c.x + g.edge * 0.94, c.y); pen.arc(c.x, c.y, g.edge * 0.94, 0, Math.PI * 2, true); pen.fill();
        pen.globalAlpha = 1;
      }
      // From afar only towns with several films get a dot, and none is drawn under a poster or its name.
      const cards = spots.filter(s => signs.has(s.row.index)).map(s => signAt(s).box), few = state.film !== null || state.kind !== 'all' ? 1 : zoom < 2.6 ? 10 : zoom < 3.6 ? 4 : 1;
      const order = spots.filter(s => !s.country && !signs.has(s.row.index) && (s.row.index === selected || s.row.films.length >= few && !cards.some(b => s.bx > b[0] + 2 && s.bx < b[2] - 2 && s.by > b[1] && s.by < b[3]))).sort((a, b) => a.by - b.by || a.row.index - b.row.index);
      const on = order.findIndex(s => s.row.index === selected); if (on >= 0) order.push(...order.splice(on, 1));
      paintDots(pen, order);
      const standing = spots.filter(s => signs.has(s.row.index)).sort((a, b) => (a.row.index === selected) - (b.row.index === selected) || a.by - b.by);
      for (const s of standing) paintSign(pen, s, signs.get(s.row.index));
      pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round'; pen.strokeStyle = 'rgba(255,255,255,.95)'; pen.lineWidth = 3.5;
      const write = (text, x, y, font, colour) => { pen.font = `${font} ${FONT}`; pen.strokeText(text, x, y); pen.fillStyle = colour; pen.fillText(text, x, y); };
      for (const s of spots) {
        if (!named.has(s.row.index)) continue;
        const at = labelAt(s), name = placeName(s.row.place);
        if (s.country) { write(name, at.x, at.y, '600 12px', '#4b5563'); continue; }
        write(name, at.x, at.y, '700 13px', '#14181d');
        if (signs.has(s.row.index) && state.film === null) write(works(s.row.films.length), at.x, at.y + 15, '600 11px', '#3d4752');
      }
    }
    const labelAt = s => (s.country ? { x: s.bx, y: s.by } : signs.has(s.row.index) ? { x: s.bx, y: s.by + 11 } : { x: s.bx, y: s.by - 15 });
    function buttonFor(row) {
      const name = placeName(row.place), key = `${row.index}|${row.films.length}`;
      let pin = pins.get(row.index);
      if (pin && pin.key === key) return;
      if (pin) pin.marker.remove();
      const button = doc.createElement('button');
      button.type = 'button'; button.className = 'mapPin'; button.setAttribute('aria-label', `${name} ${works(row.films.length)}`);
      button.innerHTML = `<span class="pinName">${E(name)}</span>`;
      button.addEventListener('click', e => { e.stopPropagation(); openPlace(row.index); });
      const marker = new lib.Marker({ element: button, anchor: 'center', offset: [0, row.place[4] === COUNTRY ? 0 : -16], opacityWhenCovered: '0' }).setLngLat([row.place[3], row.place[2]]).addTo(map);
      pins.set(row.index, { key, marker });
    }
    /* Chooses which places are named; runs a few times a second, not on every frame. */
    function draw() {
      frame = 0;
      if (!map) return;
      main.classList.toggle('isFar', map.getZoom() < 4.6);
      const now = measure(), wideName = s => Math.min(150, [...placeName(s.row.place)].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 13 : 7.5), 0)) / 2 + 6;
      const front = rows => { const at = rows.findIndex(s => s.row.index === selected); if (at > 0) rows.unshift(...rows.splice(at, 1)); return rows; };
      const controls = [0, -999, wide.matches ? 424 : now.w, wide.matches ? 112 : 60], floor = now.h - covered();
      // Signs first, for the fullest towns with room around them; then names for as many of the others as fit.
      const least = state.film !== null || state.kind !== 'all' ? 1 : now.zoom < 3 ? 12 : now.zoom < 5 ? 4 : 1;
      const board = front(now.list.filter(s => !s.country && coversOf(s.row).length && s.by > 60 && s.bx > 12 && s.bx < now.w - 12 && s.by < floor - 30 && s.row.films.length >= least).map(s => { const b = signAt({ ...s, half: wideName(s) }).box; return { ...s, box: [b[0] - 8, b[1] - 6, b[2] + 8, b[3] + 6] }; }));
      const whole = board.filter(s => s.row.index === selected || s.box[0] > -10 && s.box[2] < now.w + 10);
      const raised = declutter(whole, state.film !== null ? 40 : wide.matches ? 16 : 8, [controls]), up = new Set(raised.map(s => s.row.index)), used = new Set();
      for (const index of [...signs.keys()]) if (!up.has(index)) signs.delete(index);
      for (const { row } of raised) {
        const covers = coversOf(row), old = signs.get(row.index), path = old && covers.includes(old.path) ? old.path : covers.find(c => !used.has(c)) || covers[0];
        used.add(path);
        if (old?.path !== path) { print(path); signs.set(row.index, { path, up: performance.now() }); }
      }
      // Countries are named once the view is close enough to tell them apart, small towns only once there is room for them.
      const rest = front(now.list.filter(s => labelAt(s).y < floor - 12 && !up.has(s.row.index) && (now.zoom > 4 || s.away < 55 || s.row.index === selected) && (s.row.index === selected || state.film !== null || state.kind !== 'all' || (s.country ? now.zoom > 3.2 : s.row.films.length >= (now.zoom < 4.5 ? 40 : now.zoom < 6.5 ? 5 : 1)))).map(s => ({ ...labelAt(s), half: wideName(s) + 6, row: s.row })));
      named = new Set([...up, ...declutter(rest, wide.matches ? 14 : 5, [controls, ...raised.map(s => s.box)]).map(s => s.row.index)]);
      for (const row of state.rows) if (named.has(row.index)) buttonFor(row);
      for (const [index, pin] of pins) if (!named.has(index)) { pin.marker.remove(); pins.delete(index); }
      animate();
    }
    const queue = () => { if (!frame) frame = root.requestAnimationFrame(draw); };
    function refresh() {
      state.rows = visiblePlaces(data.places, allowed());
      if (map) {
        queue();
      }
      say('');
    }

    /* The strip covers the foot of the map, so the target sits in what is left,
       low enough for its poster to stand clear of the search box. */
    const covered = () => ($('#mapSheet').hidden || !map ? 0 : $('#mapSheet').offsetHeight);
    const padding = () => ({ top: wide.matches ? 0 : state.place !== null ? 144 : 120, left: 0, right: 0, bottom: covered() });
    const fly = options => (calm ? map.jumpTo({ ...options }) : map.flyTo({ duration: 1400, essential: false, ...options }));
    function goTo(place) {
      if (!map) return;
      const least = place[4] === COUNTRY ? 3.4 : place[4] === 1 ? 4.6 : 5.6;
      fly({ center: [place[3], place[2]], zoom: Math.max(map.getZoom(), least), padding: padding() });
    }

    /* Shows all the given places at once; when they span the globe, the first one faces the viewer. */
    function overview(points) {
      if (points.length === 1) { goTo(points[0]); return; }
      const lngs = points.map(p => p[3]), lats = points.map(p => p[2]), west = Math.min(...lngs), east = Math.max(...lngs), south = Math.min(...lats), north = Math.max(...lats);
      if (east - west > 100 || north - south > 80) { fly({ center: [points[0][3], points[0][2]], zoom: 1.6, padding: padding() }); return; }
      const view = map.cameraForBounds([[west, south], [east, north]], { padding: 72, maxZoom: 7 });
      fly({ center: view?.center || [points[0][3], points[0][2]], zoom: Math.max(1.2, (view?.zoom || 3) - (wide.matches ? 0 : 0.8)), padding: padding() });
    }

    /* ---------- 一覧 ---------- */
    /* The strip closes with × or a swipe down and stays closed while the globe turns; a town, a search or the button at the foot
       brings it back. */
    let open = true;
    function hideList() {
      if (!map || !open) return;
      open = false; stripKey = '';
      $('#mapSheet').hidden = true; $('#mapList').hidden = false;
      if (state.place !== null) { selected = null; state.place = null; remember(); }
      queue();
    }
    /* The map now has the whole screen: the globe glides to its middle, while a close view keeps the ground where it is. */
    function resettle() {
      if (map.getZoom() < 4) { map.easeTo({ padding: padding(), duration: calm ? 0 : 300 }); return; }
      const box = map.getContainer(), pad = padding();
      map.jumpTo({ center: map.unproject([box.clientWidth / 2, (pad.top + box.clientHeight - pad.bottom) / 2]), padding: pad });
    }
    function shut() {
      if (!map) { close(); return; }
      if (state.film !== null) clearFilm();
      hideList(); resettle();
    }
    /* The strip follows the finger down and closes when let go far enough or fast enough. Sideways moves scroll the films. */
    function swipeDown() {
      const box = $('#mapSheet');
      let from = null, down = 0, moved = false;
      box.addEventListener('pointerdown', e => { moved = false; if (map && e.isPrimary && e.pointerType !== 'mouse') { from = { x: e.clientX, y: e.clientY, at: e.timeStamp }; down = 0; } });
      box.addEventListener('pointermove', e => {
        if (!from) return;
        const dy = e.clientY - from.y;
        if (!moved) {
          if (Math.hypot(e.clientX - from.x, dy) < 8) return;
          if (dy <= Math.abs(e.clientX - from.x)) { from = null; return; }
          moved = true; box.style.transition = 'none';
          try { box.setPointerCapture(e.pointerId); } catch { /* the finger has already left */ }
        }
        down = Math.max(0, dy); box.style.transform = `translateY(${down}px)`;
      });
      const end = e => {
        if (!from) return;
        const speed = down / Math.max(1, e.timeStamp - from.at), leave = moved && e.type === 'pointerup' && (down > box.offsetHeight * 0.25 || down > 24 && speed > 0.5);
        from = null;
        if (!moved) return;
        const done = () => { box.style.transition = ''; box.style.transform = ''; if (leave) shut(); };
        if (calm) { done(); return; }
        box.style.transition = 'transform .2s ease-out'; box.style.transform = leave ? 'translateY(100%)' : 'none'; setTimeout(done, 200);
      };
      box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
      box.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    }
    function showList() {
      if (state.film !== null) { openFilm(state.film); return; }
      open = true; stripKey = ''; browse();
    }
    function sheet(title, note, html) {
      const box = $('#mapSheet');
      box.hidden = false; open = true; $('#mapList').hidden = true;
      $('#sheetName').textContent = title; $('#sheetNote').textContent = note; $('#sheetNote').hidden = !note;
      $('#sheetClose').hidden = !map && state.place === null && state.film === null;
      $('#sheetBody').innerHTML = html;
    }
    /* Every card says where its film is set; the place is a button that flies there. */
    function card(n) {
      const [id, title, , path] = films[n], name = T(title), href = at('search.html') + '?' + new URLSearchParams({ id, search: title });
      const image = poster(path, 'w342'), places = placesOf(n), here = places.includes(state.place) ? state.place : places.find(i => inView.has(i)) ?? places[0];
      const text = (english ? 'Set in ' : '舞台 ') + placeName(data.places[here]) + (places.length > 1 ? (english ? ` +${places.length - 1}` : 'ほか') : '');
      return `<article class="mapFilm" data-film="${n}"><a class="filmArt" href="${E(href)}" tabindex="-1" aria-hidden="true">${image ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${E(image)}" alt="">` : ''}</a><a href="${E(href)}"><h3>${E(name)}</h3></a>`
        + (state.film === null ? `<button type="button" class="filmPlaces" data-places="${n}">${E(text)}</button>` : '') + '<div class="filmReview cinelva-review-slot"></div></article>';
    }
    function mountReviews() {
      for (const node of doc.querySelectorAll('#sheetBody .mapFilm:not([data-on])')) {
        node.dataset.on = '';
        const [id, title, year, path] = films[node.dataset.film];
        root.CinelvaQuickRate?.mountInline(node.querySelector('.filmReview'), { id, tmdbId: id, title, year: Number(year) || null, poster: poster(path, 'w500') });
        node.querySelector('img')?.addEventListener('error', e => { e.target.replaceWith(e.target.alt); }, { once: true });
      }
    }
    let settings = null;
    const placesOf = n => { if (!settings) { settings = new Map(); data.places.forEach((p, i) => { for (const f of p[5]) { if (settings.has(f)) settings.get(f).push(i); else settings.set(f, [i]); } }); } return settings.get(n) || []; };
    const LEGAL = $('.sheetLegal').outerHTML;
    let inView = new Set(), strip = [], stripKey = '';
    /* One row of films, scrolled sideways; more are added as the end comes near. */
    function lay(list, before = '') {
      strip = list; state.shown = 0;
      $('#sheetBody').innerHTML = `${before}<div class="mapFilms" id="mapFilms">${LEGAL}</div>`;
      const row = $('#mapFilms');
      row.addEventListener('scroll', () => { if (row.scrollLeft + row.clientWidth * 5 > row.scrollWidth) more(); }, { passive: true });
      more();
    }
    let adding = null;
    async function more() {
      if (state.shown >= strip.length || adding === strip) return;
      const list = strip, next = list.slice(state.shown, state.shown + PAGE), late = next.some(n => !films[n]);
      if (late) { adding = list; try { await need(next); } catch { return; } finally { if (adding === list) adding = null; } }
      if (list !== strip || !$('#mapFilms')) return;
      $('#mapFilms > .sheetLegal').insertAdjacentHTML('beforebegin', next.map(card).join(''));
      state.shown += PAGE; mountReviews();
    }
    /* With nothing chosen the strip lists films set in whatever part of the world is on screen, a few from each town. */
    async function browse() {
      if (!map || !open || state.place !== null || state.film !== null) return;
      const floor = map.getContainer().clientHeight - covered();
      const rows = measure().list.filter(s => !s.country && s.bx > 0 && s.bx < map.getContainer().clientWidth && s.by > 56 && s.by < floor).map(s => s.row).sort((a, b) => signs.has(b.index) - signs.has(a.index) || b.films.length - a.films.length);
      inView = new Set(rows.map(r => r.index));
      const list = [], seen = new Set();
      for (let turn = 0; turn < 8 && list.length < 120; turn++) for (const r of rows) { const n = r.films[turn]; if (n !== undefined && !seen.has(n)) { seen.add(n); list.push(n); } }
      const key = list.join(); if (key === stripKey && $('#mapFilms')) return; stripKey = key;
      // The strip on screen stays until the films of the new one are here.
      try { await need(list.slice(0, PAGE)); } catch { if (stripKey === key) stripKey = ''; return; }
      if (!open || stripKey !== key || state.place !== null || state.film !== null) return;
      queue();
      const title = state.kind === 'seen' ? (english ? 'Films you have seen, set here' : 'いま見えている場所が舞台の鑑賞済み作品') : state.kind === 'want' ? (english ? 'Bookmarked films set here' : 'いま見えている場所が舞台のブックマーク') : (english ? 'Films set in this part of the map' : 'いま見えている場所が舞台の映画');
      sheet(title, '', list.length ? '' : `<p class="stripNone">${state.rows.length ? (english ? 'No films are set here. Move the map.' : 'この範囲が舞台の映画はありません。地図を動かしてください。') : T(state.kind === 'seen' ? '舞台が分かる鑑賞済みの作品はまだありません。' : '舞台が分かるブックマークはまだありません。')}</p>`);
      if (list.length) lay(list);
    }
    const remember = (key, value) => { const u = new URL(root.location.href); u.searchParams.delete('place'); u.searchParams.delete('film'); if (key) u.searchParams.set(key, value); root.history.replaceState(null, '', u); };
    async function withFilms(title, list) {
      if (list.every(n => films[n])) return true;
      sheet(title, '', `<p>${T('読み込み中…')}</p>`);
      try { await need(list); return true; } catch { sheet(title, '', `<p>${T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')}</p>`); return false; }
    }
    async function openPlace(index, move = true) {
      const place = data.places[index], name = placeName(place), title = english ? `Films set in ${name}` : `${name}が舞台の映画`;
      selected = index; state.place = index; stripKey = ''; queue();
      const list = (state.rows.find(r => r.index === index)?.films || place[5]);
      if (!(await withFilms(title, list.slice(0, PAGE))) || state.place !== index) return;
      sheet(title, works(list.length) + (place[4] === COUNTRY ? (english ? ' (city unknown)' : '（街は不明）') : ''), '');
      lay(list);
      if (move) goTo(place);
      if (state.film === null) remember('place', place[0]);
    }
    async function openFilm(n) {
      if (!(await withFilms(T('読み込み中…'), [n]))) return;
      const film = films[n], spots = placesOf(n), name = T(film[1]);
      state.film = n; state.place = null; selected = null; stripKey = '';
      $('#mapQuery').value = name; $('#mapClear').hidden = false;
      refresh();
      sheet(english ? `Where “${name}” is set` : `「${name}」の舞台`, '', '');
      lay([n], `<div class="sheetPlaces">${spots.map(i => `<button type="button" data-spot="${i}">${E(placeName(data.places[i]))}</button>`).join('')}</div>`);
      remember('film', film[0]);
      if (map) overview(spots.map(i => data.places[i]));
    }
    function close() {
      selected = null; state.place = null; remember();
      if (state.film !== null) clearFilm(); else queue();
      browse();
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
      open = true; close(); refresh(); stripKey = ''; browse();
      if (kind !== 'all' && state.rows.length && map) overview(state.rows.map(r => r.place));
    }
    function controls() {
      if (english) $('#mapList').textContent = 'Show films';
      const input = $('#mapQuery');
      input.addEventListener('focus', () => loadFilms().catch(() => {}));
      input.addEventListener('input', async () => {
        const q = input.value; $('#mapClear').hidden = !q;
        if (!q.trim()) { hits([]); return; }
        try { await loadFilms(); } catch { /* places can still be found */ }
        if (input.value === q) hits(search(q, data.places, films, 8, T), true);
      });
      input.addEventListener('keydown', e => { if (e.key === 'Escape') hits([]); });
      $('#mapFind').addEventListener('submit', e => { e.preventDefault(); $('#mapHits button')?.click(); });
      $('#mapHits').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.kind, Number(b.dataset.index)); });
      $('#mapClear').addEventListener('click', () => { input.value = ''; $('#mapClear').hidden = true; hits([]); close(); });
      $('#mapKinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.kind); });
      $('#sheetClose').addEventListener('click', shut);
      swipeDown();
      $('#mapList').addEventListener('click', showList);
      $('#sheetBody').addEventListener('click', e => {
        const spot = e.target.closest('[data-spot]'), more = e.target.closest('[data-places]');
        if (spot) { selected = Number(spot.dataset.spot); queue(); goTo(data.places[selected]); }
        if (more) openFilm(Number(more.dataset.places));
      });
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !doc.querySelector('dialog[open]')) $('#sheetClose').click(); });
      for (const name of ['cinelva-record-updated', 'cinelva-bookmarks-updated']) root.addEventListener(name, () => { if (state.kind !== 'all') { refresh(); stripKey = ''; browse(); } });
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
        const [module, base, near] = await Promise.all([import(at('js/vendor/maplibre/maplibre-gl.mjs')), json('assets/map/world-base.json?v=20261229b'), json(`${TILES}near.json?v=${EDITION}`)]);
        lib = module; serveNear(near);
        const small = !wide.matches;
        map = new lib.Map({ container: $('#mapCanvas'), style: style(base), center: [128, 30], zoom: small ? 1.2 : 2, minZoom: 0.8, maxZoom: 9, attributionControl: false,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 0, maxPitch: 0 });
        map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
        await new Promise((resolve, reject) => { map.once('load', resolve); setTimeout(() => reject(new Error('map timeout')), 20000); });
      } catch (error) { console.warn('Map unavailable:', error); say(''); try { map?.remove(); } catch { /* already gone */ } listOnly(); openWanted(); return; }
      refresh();
      let last = 0;
      map.on('move', () => { const now = Date.now(); if (now - last > 140) { last = now; queue(); } });
      map.on('render', paint);
      map.on('moveend', () => { queue(); refine(); browse(); });
      map.on('resize', () => { queue(); stars(); });
      stars();
      map.on('click', e => {
        hits([]);
        const sign = spots.filter(s => signs.has(s.row.index)).sort((a, b) => b.by - a.by).find(s => { const g = signAt(s); return Math.abs(e.point.x - g.cx) < g.w / 2 + 6 && e.point.y > g.cy - g.h / 2 - 8 && e.point.y < s.by + 32; });
        if (sign) { openPlace(sign.row.index); return; }
        const closest = spots.filter(p => !p.country || named.has(p.row.index)).map(p => { const n = labelAt(p); return named.has(p.row.index) && Math.abs(n.y - e.point.y) < 12 && Math.abs(n.x - e.point.x) < 40 ? { ...p, on: true } : p; }).filter(p => p.on || !p.country).map(p => p.on ? [Math.hypot((labelAt(p).x - e.point.x) / 4, labelAt(p).y - e.point.y), p.row.index] : [Math.hypot(p.bx - e.point.x, p.by - e.point.y), p.row.index]).filter(p => p[0] < 24).sort((a, b) => a[0] - b[0])[0];
        if (closest) openPlace(closest[1]);
      });
      main.dataset.ready = 'true';
      if (!(await openWanted())) { draw(); await browse(); map.easeTo({ padding: padding(), duration: calm ? 0 : 400 }); }
    }
    /* Links to one film or place: /movie-map?film=<TMDB id>, /movie-map?place=<name>. */
    async function openWanted() {
      const wanted = new URL(root.location.href).searchParams, film = Number(wanted.get('film')), place = wanted.get('place');
      if (film) {
        let n; try { n = await findFilm(film); } catch { return false; }
        if (n >= 0) openFilm(n);
        return n >= 0;
      }
      const index = place ? data.places.findIndex(p => p[0] === place || p[1] === place) : -1;
      if (index >= 0) openPlace(index);
      return index >= 0;
    }
    start();
  }
  return { angle, globe, horizon, declutter, visiblePlaces, search, normalize, boot };
});
