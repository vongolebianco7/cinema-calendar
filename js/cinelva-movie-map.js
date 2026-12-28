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
  /* Head of a pin stuck into the ground at x, y: it leans away from the middle of the globe and always stands up a little. */
  function pinHead(x, y, cx, cy, away, count) {
    const size = Math.min(1, Math.log10(count + 1) / 3), height = 11 + 25 * size, far = Math.hypot(x - cx, y - cy) || 1, lean = Math.sin(Math.min(90, away) * Math.PI / 180) * height;
    return { x: x + (x - cx) / far * lean, y: y + (y - cy) / far * lean - height * 0.7, r: 2.6 + 4.6 * size, height };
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
    let map, lib, data, films = null, filmsReady, selected = null, frame = 0, fine = false;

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
      ? { water: '#b9dcf2', land: '#fbf9f4', border: '#b9b3a6', state: '#e4dfd4', dot: '#1c1d1f', ring: '#ffffff', sky: '#ffffff' }
      : { water: '#13202e', land: '#2b323b', border: '#56606b', state: '#3a4149', dot: '#f2f2f2', ring: '#101418', sky: '#0a0a0a' });
    const feature = geometry => ({ type: 'Feature', properties: {}, geometry });
    const collection = part => ({ type: 'FeatureCollection', features: (part?.geometries || []).map(feature) });
    const empty = { type: 'FeatureCollection', features: [] };
    /* From afar the globe is NASA's Blue Marble photograph; on the way in the drawn map takes over and only a tint of terrain stays. */
    const PHOTO_LAYER = { id: 'photo', type: 'raster', source: 'photo', paint: { 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 3.6, 1, 4.6, 0.55, 5.4, 0.12, 7, 0], 'raster-fade-duration': 200 } };
    const photo = () => ({ type: 'raster', tiles: [at('assets/map/globe/') + '{z}/{x}/{y}.webp?v=2'], tileSize: 256, maxzoom: 3 });
    const sky = () => ({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 4, 0.8, 6, 0] });
    function style(base) {
      const c = palette(), geo = d => ({ type: 'geojson', data: d, tolerance: 0.2 });
      return { version: 8, projection: { type: 'globe' }, sky: sky(), light: { anchor: 'viewport', position: [1.5, 0, 0] },
        sources: { photo: photo(), land: geo(collection(base.land)), borders: geo(collection(base.borders)), lakes: geo(collection(base.lakes)), states: geo(empty) },
        layers: [
          { id: 'water', type: 'background', paint: { 'background-color': c.water } },
          { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': c.land, 'fill-antialias': true } },
          { id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': c.water } },
          { id: 'states', type: 'line', source: 'states', minzoom: 3.5, paint: { 'line-color': c.state, 'line-width': 0.8 } },
          PHOTO_LAYER,
          { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': c.border, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.45, 5, 1], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.5, 6, 1.2] } },
        ] };
    }
    function recolour() {
      if (!map?.isStyleLoaded()) return;
      const c = palette();
      map.setPaintProperty('water', 'background-color', c.water); map.setPaintProperty('land', 'fill-color', c.land); map.setPaintProperty('lakes', 'fill-color', c.water);
      map.setPaintProperty('states', 'line-color', c.state); map.setPaintProperty('borders', 'line-color', c.border);
      paint();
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

    /* ---------- ピン ----------
       Every pin is painted on one canvas in step with the map, so hundreds can stand on the globe at once.
       The named ones also get an invisible button, for keyboards and screen readers. */
    const GLOW = { all: '255,138,31', seen: '240,176,0', want: '30,140,255' };
    const hue = () => GLOW[state.film === null ? state.kind : 'all'];
    const lamps = {};
    /* A lamp has to read on a sunlit Earth: a white heart, a full-coloured body and a wide soft glow. */
    function lamp() {
      const rgb = hue(); if (lamps[rgb]) return lamps[rgb];
      const c = doc.createElement('canvas'), pen = c.getContext('2d'), g = pen.createRadialGradient(64, 64, 0, 64, 64, 64); c.width = c.height = 128;
      g.addColorStop(0, '#fff'); g.addColorStop(0.13, '#fffbe9'); g.addColorStop(0.2, `rgba(${rgb},1)`); g.addColorStop(0.27, `rgba(${rgb},.5)`); g.addColorStop(0.5, `rgba(${rgb},.12)`); g.addColorStop(1, `rgba(${rgb},0)`);
      pen.fillStyle = g; pen.fillRect(0, 0, 128, 128);
      return (lamps[rgb] = c);
    }
    /* ---------- ポスターの看板 ----------
       The fullest towns in view carry a poster on their pin. It stands on the globe, turns with the ground it is
       planted in, and now and then spins round to show another film set there. */
    const signs = new Map(), prints = new Map();
    const print = path => {
      if (!prints.has(path)) {
        const image = new Image(); image.referrerPolicy = 'no-referrer'; image.onload = () => { image.ready = true; animate(); }; image.src = poster(path, 'w154'); prints.set(path, image);
      }
      return prints.get(path);
    };
    const filmsOn = row => row.films.slice(0, films ? 8 : 3).map(n => (films ? films[n][3] : data.covers[n])).filter(Boolean);
    const signSize = s => { const w = (wide.matches ? 50 : 44) + 12 * Math.min(1, Math.log10(s.row.films.length + 1) / 3); return { w, h: w * 1.5 }; };
    /* Where the sign stands: the foot is the town, the pole leans with the pin, the card hangs from its head. */
    function signAt(s) {
      const { w, h } = signSize(s), dx = s.head.x - s.bx, dy = s.head.y - s.by, tilt = 0.45 * Math.max(-0.5, Math.min(0.5, Math.atan2(dx, -dy)));
      const pole = 22, cx = s.bx + Math.sin(tilt) * (pole + h / 2), cy = s.by - Math.cos(tilt) * (pole + h / 2);
      return { w, h, tilt, cx, cy, box: [Math.min(cx - w / 2 - 5, s.bx - (s.half || 0)), cy - h / 2 - 8, Math.max(cx + w / 2 + 5, s.bx + (s.half || 0)), s.by + 22] };
    }
    const moving = () => { const now = performance.now(); return [...signs.values()].some(g => now - g.up < 520 || g.turn && now - g.turn < 700); };
    let ticking = 0;
    function animate() { if (!ticking) ticking = root.requestAnimationFrame(() => { ticking = 0; paint(); if (moving()) animate(); }); }
    function spinOne() {
      if (calm || doc.hidden || !map || map.isMoving() || state.film !== null) return;
      const ready = [...signs.entries()].filter(([index, g]) => g.reel.length > 1 && index !== selected);
      if (!ready.length) return;
      const g = ready[Math.floor(Math.random() * ready.length)][1], shown = new Set([...signs.values()].map(x => x.reel[x.at]));
      let next = (g.at + 1) % g.reel.length;
      while (next !== g.at && shown.has(g.reel[next])) next = (next + 1) % g.reel.length;
      if (next === g.at) return;
      const go = () => { g.from = g.at; g.at = next; g.turn = performance.now(); animate(); }, image = print(g.reel[next]);
      if (image.ready) go(); else image.addEventListener('load', go, { once: true });
    }
    const grown = (s, g) => { const t = calm ? 1 : Math.min(1, (performance.now() - g.up) / 500); return 1 - (1 - t) ** 3; };
    function paintLights(pen, order) {
      const glow = lamp();
      for (const s of order) { const size = (4.5 + 15 * Math.min(1, Math.log10(s.row.films.length + 1) / 3) ** 1.6) * (s.row.index === selected ? 1.8 : 1), flat = 1 - 0.35 * Math.min(1, s.away / 80); pen.globalAlpha = s.row.index === selected ? 1 : 0.75 + 0.25 * Math.min(1, s.row.films.length / 12); pen.drawImage(glow, s.bx - size, s.by - size * flat, size * 2, size * 2 * flat); }
      pen.globalAlpha = 1;
    }
    function paintBeam(pen, s, g) {
      const rise = grown(s, g), { w, h, tilt } = signAt(s), gap = 22, t = performance.now(), big = s.row.index === selected ? 1.18 : 1;
      const phase = g.turn && t - g.turn < 700 ? (t - g.turn) / 700 : 1, path = g.reel[phase < 0.5 ? g.from : g.at], image = print(path);
      pen.save(); pen.translate(s.bx, s.by); pen.rotate(tilt); pen.scale(big, big);
      const top = -(gap + h) * rise - 26 * rise;
      const beam = pen.createLinearGradient(0, 0, 0, top), warm = view.zoom > 4.6 && doc.documentElement.dataset.theme === 'light' ? '255,176,74' : '255,246,214';
      beam.addColorStop(0, 'rgba(255,255,255,.95)'); beam.addColorStop(0.25, `rgba(${warm},.62)`); beam.addColorStop(1, `rgba(${warm},0)`);
      pen.drawImage(lamp(), -22, -17, 44, 34);
      pen.fillStyle = beam; pen.beginPath(); pen.moveTo(-1.5, 0); pen.lineTo(1.5, 0); pen.lineTo(w * 0.62, top); pen.lineTo(-w * 0.62, top); pen.fill();
      const y = -(gap + h) * rise;
      pen.globalAlpha = rise * (phase < 1 ? Math.abs(1 - 2 * phase) : 1);
      const dots = Math.min(root.devicePixelRatio || 1, 2), corner = (x, top1, wide1, tall, r) => { pen.beginPath(); pen.roundRect ? pen.roundRect(x, top1, wide1, tall, r) : pen.rect(x, top1, wide1, tall); };
      pen.shadowColor = 'rgba(10,25,50,.38)'; pen.shadowBlur = 12 * dots; pen.shadowOffsetY = 4 * dots;
      pen.fillStyle = '#fff'; corner(-w / 2 - 1.5, y - 1.5, w + 3, h + 3, 6.5); pen.fill();
      pen.shadowColor = 'transparent'; pen.shadowBlur = 0; pen.shadowOffsetY = 0;
      corner(-w / 2, y, w, h, 5); pen.clip();
      pen.fillStyle = '#23262c'; pen.fillRect(-w / 2, y, w, h);
      if (image.ready) pen.drawImage(image, -w / 2, y, w, h);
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
        list.push({ row, country, away: zoom < 6 ? away : 0, bx: p.x, by: p.y, head: country ? { x: p.x, y: p.y, r: 0 } : pinHead(p.x, p.y, c.x, c.y, zoom < 6 ? away : 0, row.films.length) });
      }
      return { w, h, zoom, c, g, list };
    }
    function paint() {
      if (!map) return;
      const canvas = $('#mapPins'), ratio = Math.min(root.devicePixelRatio || 1, 2);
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
      const order = spots.filter(s => !s.country && !signs.has(s.row.index)).sort((a, b) => a.by - b.by || a.row.index - b.row.index);
      const on = order.findIndex(s => s.row.index === selected); if (on >= 0) order.push(...order.splice(on, 1));
      paintLights(pen, order);
      const standing = spots.filter(s => signs.has(s.row.index)).sort((a, b) => a.by - b.by);
      for (const s of standing) paintBeam(pen, s, signs.get(s.row.index));
      pen.textAlign = 'center'; pen.textBaseline = 'middle'; pen.lineJoin = 'round';
      const light = doc.documentElement.dataset.theme === 'light';
      for (const s of spots) {
        if (!named.has(s.row.index)) continue;
        const at = labelAt(s), text = placeName(s.row.place);
        pen.font = s.country ? '600 12px -apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif' : '700 13px -apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif';
        pen.strokeStyle = light ? 'rgba(255,255,255,.92)' : 'rgba(0,6,18,.78)'; pen.lineWidth = 3; pen.strokeText(text, at.x, at.y);
        pen.fillStyle = light ? (s.country ? '#3d4650' : '#1c1d1f') : (s.country ? '#c9d6e6' : '#ffffff'); pen.fillText(text, at.x, at.y);
      }
    }
    const labelAt = s => (s.country ? { x: s.bx, y: s.by } : signs.has(s.row.index) ? { x: s.bx, y: s.by + 12 } : { x: s.head.x, y: s.head.y - s.head.r * (s.row.index === selected ? 1.7 : 1) - (s.row.index === selected ? 24 : 10) });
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
      const controls = [0, -999, wide.matches ? 424 : now.w, 112];
      // Signs first, for the fullest towns with room around them; then names for as many of the others as fit.
      const least = state.film !== null || state.kind !== 'all' ? 1 : now.zoom < 3 ? 12 : now.zoom < 5 ? 4 : 1;
      const board = front(now.list.filter(s => !s.country && filmsOn(s.row).length && s.by > 60 && s.bx > 12 && s.bx < now.w - 12 && s.row.films.length >= least).map(s => { const b = signAt({ ...s, half: wideName(s) }).box; return { ...s, box: [b[0] - 8, b[1] - 6, b[2] + 8, b[3] + 6] }; }));
      const whole = board.filter(s => s.row.index === selected || s.box[0] > -10 && s.box[2] < now.w + 10);
      const raised = declutter(whole, state.film !== null ? 40 : wide.matches ? 14 : 6, [controls]), up = new Set(raised.map(s => s.row.index)), used = new Set();
      for (const index of [...signs.keys()]) if (!up.has(index)) signs.delete(index);
      for (const { row } of raised) {
        const reel = filmsOn(row), key = row.films.slice(0, 8).join(), old = signs.get(row.index);
        if (old && old.key === key) { if (reel.length > old.reel.length) { const now1 = old.reel[old.at]; old.reel = reel; old.at = Math.max(0, reel.indexOf(now1)); } used.add(old.reel[old.at]); continue; }
        const at = state.film !== null ? 0 : Math.max(0, reel.findIndex(c => !used.has(c)));
        used.add(reel[at]); print(reel[at]); signs.set(row.index, { key, reel, at, from: at, turn: 0, up: performance.now() });
      }
      // Countries are named once the view is close enough to tell them apart, small towns only once there is room for them.
      const rest = front(now.list.filter(s => !up.has(s.row.index) && (now.zoom > 4 || s.away < 55 || s.row.index === selected) && (s.row.index === selected || state.film !== null || state.kind !== 'all' || (s.country ? now.zoom > 3.2 : s.row.films.length >= (now.zoom < 4.5 ? 40 : now.zoom < 6.5 ? 5 : 1)))).map(s => ({ ...labelAt(s), half: wideName(s) + 6, row: s.row })));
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
      const total = new Set(state.rows.flatMap(r => r.films)).size;
      if (state.kind !== 'all' && state.film === null && total) say(english ? `${works(total)} in ${state.rows.length} place${state.rows.length === 1 ? '' : 's'}` : `${works(total)}・${state.rows.length}か所`);
      else say(state.rows.length || state.kind === 'all' ? '' : T(state.kind === 'seen' ? '舞台が分かる「観た」作品はまだありません。' : '舞台が分かる「観たい」作品はまだありません。'));
    }

    /* The sheet covers part of the map, so the target sits in what is left. */
    const padding = open => (wide.matches ? { top: 0, left: 0, bottom: 0, right: open ? 400 : 0 } : { top: open ? 104 : 0, left: 0, right: 0, bottom: open ? map.getContainer().clientHeight * 0.6 : 0 });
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
    /* ---------- 小さな映画館 ----------
       The chosen place's films play on a screen above the list; the auditorium is lit by the poster itself. */
    let reel = [], showing = 0, timer = 0;
    /* One row of seat backs with a head or two in it, seen from behind and lit along the top by the screen. */
    const seats = (n, step, people) => Array.from({ length: n }, (_, i) => { const x = i * step - step * 0.5, w = step * 0.86; return (people.includes(i) ? `<path class="who" d="M${x + w * 0.08} 34q2-13 ${w * 0.25}-15a${w * 0.21} ${w * 0.25} 0 1 1 ${w * 0.34} 0q${w * 0.23} 2 ${w * 0.25} 15z"/>` : '') + `<path d="M${x} 70V34q0-10 12-10h${w - 24}q12 0 12 10v36z"/>`; }).join('');
    const theater = () => `<div class="theater" id="theater"><div class="thGlow" aria-hidden="true"></div><a class="thScreen" id="thScreen"></a><svg class="thSeats" viewBox="0 0 400 72" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="thRow1" gradientUnits="userSpaceOnUse" y1="24" x2="0" y2="62"><stop stop-color="#8a2a33"/><stop offset=".22" stop-color="#4c1219"/><stop offset="1" stop-color="#12060a"/></linearGradient><linearGradient id="thRow2" gradientUnits="userSpaceOnUse" y1="24" x2="0" y2="56"><stop stop-color="#4e181f"/><stop offset=".2" stop-color="#22090d"/><stop offset="1" stop-color="#060304"/></linearGradient><linearGradient id="thWho" gradientUnits="userSpaceOnUse" y1="2" x2="0" y2="20"><stop stop-color="#4a4448"/><stop offset=".35" stop-color="#121012"/><stop offset="1" stop-color="#080708"/></linearGradient></defs><g class="back">${seats(12, 36, [3, 4, 8])}</g><g class="front" transform="translate(0 20)">${seats(9, 50, [2, 6])}</g></svg>`
      + (reel.length > 1 ? `<button type="button" class="thTurn thPrev" data-turn="-1" aria-label="${T('前の作品')}">‹</button><button type="button" class="thTurn thNext" data-turn="1" aria-label="${T('次の作品')}">›</button>` : '') + '</div>';
    const wrap = i => (i + reel.length) % reel.length;
    function frameOf(i) {
      const [, title, year, path] = films[reel[i]], image = poster(path, 'w342');
      return `<span class="thFrame"><span class="thBack"${image ? ` style="background-image:url('${E(image)}')"` : ''}></span><span class="thPoster"${image ? ` style="background-image:url('${E(image)}')"` : ''}></span><span class="thText"><b>${E(T(title))}</b><small>${E(year)}</small></span></span>`;
    }
    function settle(i) {
      const box = $('#thScreen'); if (!box) return;
      showing = wrap(i); leaf = null;
      const [id, title, , path] = films[reel[showing]], glow = $('.thGlow'), image = poster(path, 'w342');
      box.href = at('search.html') + '?' + new URLSearchParams({ id, search: title }); box.setAttribute('aria-label', T(title));
      box.innerHTML = frameOf(showing);
      if (glow) glow.style.backgroundImage = image ? `url("${image}")` : '';
      if (reel.length > 1) for (const n of [1, -1]) { const next = poster(films[reel[wrap(showing + n)]][3], 'w342'); if (next) new Image().src = next; }
    }
    /* The screen is an open book: the page in hand shows this film on its face and the next one on its back. */
    let leaf = null;
    function lift(way) {
      const box = $('#thScreen'), to = wrap(showing + way), [here, there] = [frameOf(showing), frameOf(to)];
      box.innerHTML = `<span class="pgHalf pgLeft">${way > 0 ? here : there}</span><span class="pgHalf pgRight">${way > 0 ? there : here}</span><span class="pgShade"></span>`
        + `<span class="pgLeaf"><span class="pgFace ${way > 0 ? 'pgRight' : 'pgLeft'}">${here}<i></i></span><span class="pgFace pgBack ${way > 0 ? 'pgLeft' : 'pgRight'}">${there}<i></i></span></span>`;
      leaf = { way, to, at: 0, page: box.querySelector('.pgLeaf'), shade: box.querySelector('.pgShade'), dims: box.querySelectorAll('.pgLeaf i') };
      bend(0);
    }
    function bend(p) {
      leaf.at = p;
      leaf.page.style.transform = `rotateY(${-leaf.way * 180 * p}deg)`;
      const edge = Math.sin(Math.PI * p);
      leaf.dims.forEach(d => { d.style.opacity = edge * 0.55; });
      leaf.shade.style.opacity = edge * 0.5; leaf.shade.style.transform = `scaleX(${(p < 0.5 ? leaf.way : -leaf.way)})`;
    }
    function release(done) {
      const mine = leaf, from = mine.at, goal = done ? 1 : 0, start = performance.now(), time = 120 + 420 * Math.abs(goal - from);
      mine.busy = true;
      const run = now => {
        if (leaf !== mine) return;
        const t = Math.min(1, (now - start) / time), e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
        bend(from + (goal - from) * e);
        if (t < 1) root.requestAnimationFrame(run); else settle(done ? mine.to : showing);
      };
      root.requestAnimationFrame(run);
    }
    function project(step = 0) {
      if (!$('#thScreen') || !reel.length) return;
      if (!step || calm || reel.length < 2) { settle(showing + step); return; }
      if (leaf) return;
      lift(step > 0 ? 1 : -1); release(true);
    }
    function swipeable() {
      const box = $('#thScreen'); if (!box || reel.length < 2) return;
      let start = null, moved = false;
      box.addEventListener('pointerdown', e => { if (e.button || leaf?.busy) return; start = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = false; });
      box.addEventListener('pointermove', e => {
        if (!start) return;
        const dx = e.clientX - start.x, way = dx < 0 ? 1 : -1;
        if (!moved) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - start.y)) return; moved = true; clearInterval(timer); try { box.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } }
        if (!leaf || leaf.way !== way) lift(way);
        bend(Math.min(1, Math.abs(dx) / (box.clientWidth * 0.8)));
      });
      const end = e => {
        if (!start) return;
        const quick = Math.abs(e.clientX - start.x) / Math.max(1, performance.now() - start.t) > 0.35; start = null;
        if (moved && leaf) release(e.type === 'pointerup' && (leaf.at > 0.35 || quick && leaf.at > 0.06));
      };
      box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
      box.addEventListener('click', e => { if (moved) { e.preventDefault(); moved = false; } });
      box.addEventListener('dragstart', e => e.preventDefault());
    }
    function play() {
      clearInterval(timer); showing = 0; settle(0); swipeable();
      if (reel.length > 1 && !calm) timer = setInterval(() => { if (!doc.hidden && $('#thScreen') && !$('#mapSheet').hidden) project(1); }, 5000);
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
      reel = list.slice(0, 20);
      $('#sheetBody').innerHTML = theater() + '<div id="filmList"></div>'; play();
      const fill = () => { $('#filmList').innerHTML = filmGrid(list); mountReviews(); $('#mapMore')?.addEventListener('click', () => { state.shown += PAGE; const y = $('#sheetBody').scrollTop; fill(); $('#sheetBody').scrollTop = y; }); };
      fill();
      if (state.film === null) remember('place', place[0]);
    }
    async function openFilm(n) {
      if (!(await withFilms(T('読み込み中…')))) return;
      const film = films[n], spots = placesOf(n);
      state.film = n; state.place = null; selected = null;
      $('#mapQuery').value = T(film[1]); $('#mapClear').hidden = false;
      refresh();
      sheet(T(film[1]), T('物語の舞台'), `${(reel = [n], theater())}<div class="sheetPlaces">${spots.map(i => `<button type="button" data-spot="${i}">${E(placeName(data.places[i]))}</button>`).join('')}</div><div class="mapFilms">${card(n)}</div>`);
      play(); mountReviews(); remember('film', film[0]);
      if (!map) return;
      overview(spots.map(i => data.places[i]), true);
    }
    function close() {
      clearInterval(timer); $('#mapSheet').hidden = true; doc.body.classList.remove('hasSheet'); selected = null; state.place = null; remember();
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
        const turn = e.target.closest('[data-turn]'); if (turn) { clearInterval(timer); project(Number(turn.dataset.turn)); return; }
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
        map = new lib.Map({ container: $('#mapCanvas'), style: style(base), center: [128, 30], zoom: small ? 1.5 : 2.4, minZoom: 0.8, maxZoom: 10, attributionControl: false,
          dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 0, maxPitch: 0 });
        map.touchZoomRotate.disableRotation(); map.keyboard.disableRotation();
        await new Promise((resolve, reject) => { map.once('load', resolve); setTimeout(() => reject(new Error('map timeout')), 20000); });
      } catch (error) { console.warn('Map unavailable:', error); say(''); try { map?.remove(); } catch { /* already gone */ } listOnly(); openWanted(); return; }
      refresh();
      let last = 0;
      map.on('move', () => { const now = Date.now(); if (now - last > 140) { last = now; queue(); } });
      map.on('render', paint);
      map.on('moveend', () => { queue(); refine(); });
      map.on('resize', () => { queue(); stars(); });
      stars();
      setInterval(spinOne, 2200);
      map.on('click', e => {
        hits([]);
        const sign = spots.filter(s => signs.has(s.row.index)).sort((a, b) => b.by - a.by).find(s => { const g = signAt(s); return Math.abs(e.point.x - g.cx) < g.w / 2 + 6 && e.point.y > g.cy - g.h / 2 - 8 && e.point.y < s.by + 20; });
        if (sign) { openPlace(sign.row.index); return; }
        const closest = spots.filter(p => !p.country || named.has(p.row.index)).map(p => { const n = labelAt(p); return named.has(p.row.index) && Math.abs(n.y - e.point.y) < 12 && Math.abs(n.x - e.point.x) < 40 ? { ...p, on: true } : p; }).filter(p => p.on || !p.country).map(p => p.on ? [Math.hypot((labelAt(p).x - e.point.x) / 4, labelAt(p).y - e.point.y), p.row.index] : [Math.min(Math.hypot(p.head.x - e.point.x, p.head.y - e.point.y), Math.hypot(p.bx - e.point.x, p.by - e.point.y)), p.row.index]).filter(p => p[0] < 24).sort((a, b) => a[0] - b[0])[0];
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
  return { angle, globe, horizon, pinHead, declutter, visiblePlaces, search, normalize, boot };
});
