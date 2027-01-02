/* 映画の地球儀: story settings (Wikidata P840) on a self-hosted globe. No tile server or key is contacted. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.CinelvaMovieMap = api; api.boot(root); }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  const COUNTRY = 0;
  const PAGE = 12;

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
    // The library measures its zoom at the edge of the flat map, 85 degrees, for anything nearer to a pole.
    const radius = 512 * 2 ** zoom / (2 * Math.PI) / Math.cos(Math.min(85.051129, Math.abs(lat)) * Math.PI / 180), camera = 1.5 * height;
    return { radius, edge: camera * radius / Math.sqrt((radius + camera) ** 2 - radius ** 2), reach: Math.acos(radius / (radius + camera)) * 180 / Math.PI };
  }
  /* How far from the middle a place may be before the Earth hides it, a little short of the very edge. */
  const horizon = reach => reach * 0.985;
  /* The cosine of the widest angle at which a place can still be on the screen, whose far corner is `corner` pixels from the middle. Close up this
     passes over nearly the whole world at the cost of one multiplication per place. */
  function within({ radius, reach }, height, corner) {
    const rim = horizon(reach), distance = 1.5 * height, offset = a => radius * Math.sin(a) * distance / (distance + radius * (1 - Math.cos(a)));
    let angle = Math.min(1, corner / radius);
    while (angle * 180 / Math.PI < rim && offset(angle) < corner) angle *= 1.15;
    return Math.cos(Math.min(rim * Math.PI / 180, angle));
  }
  /* A place is [name, en, lat, lng, level, number of films, its most popular films]; a film ends with the places it is set in.
     Without a filter every place shows; with one, only places of the picked films: [[film, places], ...]. Fullest first. */
  function visiblePlaces(places, picked) {
    let rows;
    if (picked) {
      const by = new Map();
      for (const [film, spots] of picked) for (const index of spots) { if (by.has(index)) by.get(index).push(film); else by.set(index, [film]); }
      rows = [...by].map(([index, films]) => ({ index, place: places[index], films: films.sort((a, b) => a - b), count: films.length }));
    } else rows = places.map((place, index) => ({ index, place, films: place[6], more: place[7] || [], count: place[5] }));
    return rows.sort((a, b) => b.count - a.count || a.index - b.index);
  }
  /* Where a place points from the middle of the Earth. */
  function arrow(lat, lng) { const r = Math.PI / 180, flat = Math.cos(lat * r); return [flat * Math.cos(lng * r), flat * Math.sin(lng * r), Math.sin(lat * r)]; }
  /* The camera as plain numbers: a few multiplications place a town on the screen, thousands of times per frame if need be. */
  function camera(lng, lat, zoom, height) {
    const r = Math.PI / 180, { radius, reach } = globe(zoom, lat, height), distance = 1.5 * height, [x, y, z] = arrow(lat, lng);
    const ex = -Math.sin(lng * r), ey = Math.cos(lng * r), nx = -z * Math.cos(lng * r), ny = -z * Math.sin(lng * r), nz = Math.cos(lat * r);
    const facing = v => v[0] * x + v[1] * y + v[2] * z;
    /* Pixels right of and below the middle of the globe. */
    const project = (v, face = facing(v)) => { const k = radius * distance / (distance + radius * (1 - face)); return [(v[0] * ex + v[1] * ey) * k, -(v[0] * nx + v[1] * ny + v[2] * nz) * k]; };
    return { facing, project, reach, axes: [x, y, z, ex, ey, nx, ny, nz, radius, distance] };
  }

  /* Draws pictures like the pen of a canvas does, but on the graphics chip and truly between the pixels. Safari on the iPhone moves the
     edges of every picture that a canvas draws to whole pixels, each edge for itself (GraphicsContextCG::drawNativeImage): posters that glide
     slowly then change place and size by a pixel with every frame, each in its own way, and tremble. It draws into the picture of the map itself, right after the map has: one more screenful of its own made phones stutter.
     Knows what the overlay needs, no more. */
  function turningPen(gl) {
    if (!gl?.createVertexArray) return null;
    const part = (type, text) => { const x = gl.createShader(type); gl.shaderSource(x, text); gl.compileShader(x); return x; }, program = gl.createProgram();
    gl.attachShader(program, part(gl.VERTEX_SHADER, '#version 300 es\nin vec4 at; in float solid; uniform vec2 size; out vec2 uv; out float a; void main() { gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.); uv = at.zw; a = solid; }'));
    gl.attachShader(program, part(gl.FRAGMENT_SHADER, '#version 300 es\nprecision mediump float; in vec2 uv; in float a; uniform sampler2D picture; out vec4 colour; void main() { colour = texture(picture, uv) * a; }'));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const own = gl.createVertexArray(), store = gl.createBuffer();
    gl.bindVertexArray(own); gl.bindBuffer(gl.ARRAY_BUFFER, store);
    const at = gl.getAttribLocation(program, 'at'), solid = gl.getAttribLocation(program, 'solid'), size = gl.getUniformLocation(program, 'size');
    gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 4, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(solid); gl.vertexAttribPointer(solid, 1, gl.FLOAT, false, 20, 16); gl.bindVertexArray(null);
    const pictures = new Map(), dabs = new Map(), stack = [];
    let m = [1, 0, 0, 1, 0, 0], points = new Float32Array(30 * 512), count = 0, parts = [], now = null, turn = 0, left = 0, room = [0, 0];
    const picture = c => {
      let x = pictures.get(c);
      if (!x) {
        if (left-- <= 0) return null;
        x = { texture: gl.createTexture() }; pictures.set(c, x); gl.bindTexture(gl.TEXTURE_2D, x.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        // Only the beads are drawn much smaller than they are.
        const small = c.width < 80; if (small) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
      x.used = turn; return x;
    };
    const pen = {
      globalAlpha: 1, fillStyle: '#fff',
      /* `most` new pictures a frame: many at once would hold up the movement, and one that is late by a frame is not missed. */
      start(w, h, most) {
        // The map sets all of this anew before it draws the next time.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.colorMask(true, true, true, true);
        for (const off of [gl.DEPTH_TEST, gl.STENCIL_TEST, gl.CULL_FACE, gl.SCISSOR_TEST]) gl.disable(off);
        gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(program); gl.uniform2f(size, w, h); gl.activeTexture(gl.TEXTURE0);
        gl.bindVertexArray(own); gl.bindBuffer(gl.ARRAY_BUFFER, store); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        m = [1, 0, 0, 1, 0, 0]; stack.length = 0; count = 0; parts = []; now = null; left = most; room = [w, h]; pen.globalAlpha = 1; pen.missed = false; turn++;
      },
      save() { stack.push([m, pen.globalAlpha]); }, restore() { [m, pen.globalAlpha] = stack.pop(); },
      translate(x, y) { m = [m[0], m[1], m[2], m[3], m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; },
      scale(x, y) { m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]]; },
      rotate(a) { const c = Math.cos(a), s = Math.sin(a); m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]]; },
      drawImage(c, x, y, w, h) {
        const [a, b, c1, d, e, f] = m, x0 = a * x + c1 * y + e, y0 = b * x + d * y + f, ax = a * w, ay = b * w, bx = c1 * h, by = d * h;
        const far = Math.abs(ax) + Math.abs(bx), high = Math.abs(ay) + Math.abs(by);
        if (x0 + far < 0 || x0 - far > room[0] || y0 + high < 0 || y0 - high > room[1]) return;
        if (c !== now) { now = c; parts.push([c, count / 5]); }
        if (count + 30 > points.length) { const more = new Float32Array(points.length * 2); more.set(points); points = more; }
        const put = (px, py, u, v) => { points[count++] = px; points[count++] = py; points[count++] = u; points[count++] = v; points[count++] = pen.globalAlpha; };
        put(x0, y0, 0, 0); put(x0 + ax, y0 + ay, 1, 0); put(x0 + bx, y0 + by, 0, 1); put(x0 + bx, y0 + by, 0, 1); put(x0 + ax, y0 + ay, 1, 0); put(x0 + ax + bx, y0 + ay + by, 1, 1);
      },
      fillRect(x, y, w, h) {
        let dab = dabs.get(pen.fillStyle);
        if (!dab) { dab = document.createElement('canvas'); dab.width = dab.height = 4; const p = dab.getContext('2d'); p.fillStyle = pen.fillStyle; p.fillRect(0, 0, 4, 4); dabs.set(pen.fillStyle, dab); }
        pen.drawImage(dab, x, y, w, h);
      },
      /* All corners travel to the chip in one go, then each picture is drawn from its stretch of them. */
      end() {
        if (count) gl.bufferData(gl.ARRAY_BUFFER, points.subarray(0, count), gl.STREAM_DRAW);
        parts.forEach(([c, from], n) => {
          const ready = picture(c);
          if (!ready) { pen.missed = true; return; }
          gl.bindTexture(gl.TEXTURE_2D, ready.texture); gl.drawArrays(gl.TRIANGLES, from, (parts[n + 1]?.[1] ?? count / 5) - from);
        });
        now = null; parts = []; gl.bindVertexArray(null);
        if (turn % 120 === 0) for (const [c, x] of pictures) if (turn - x.used > 240) { gl.deleteTexture(x.texture); pictures.delete(c); }
      },
    };
    return pen;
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
    const state = { kind: 'all', film: null, place: null, rows: [], shown: PAGE, layer: 'set', format: '' };
    const pins = new Map();
    let map, lib, data, films = [], selected = null, frame = 0;
    /* The third layer, 公開中, has places and films of its own; `data` and `films` are then those. */
    let settingData = null, settingFilms = films;
    const onNow = () => state.layer === 'now';

    const say = text => { const box = $('#mapState'); box.hidden = !text; box.textContent = text || ''; };
    /* A connection that stalls counts as failed after a while: a list that waits for ever helps nobody. */
    const json = async path => {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
      try { const r = await fetch(at(path), { signal: stop.signal }); if (!r.ok) throw new Error(path + ' ' + r.status); return await r.json(); } finally { clearTimeout(timer); }
    };
    /* Films come in small files ordered by popularity. A place brings its first films along in a file of its own. */
    const parts = new Map(), towns = new Map(), stamped = (path, more = '') => json(`${path}?v=${encodeURIComponent(data.generated_at)}${more}`), HANDS = '&hand=5'; // these files stay in the cache for a year
    const once = (store, key, read) => { if (!store.has(key)) store.set(key, read().catch(e => { store.delete(key); throw e; })); return store.get(key); };
    /* On the English map each film's own English title and poster come along with it (scripts/build-en-pages.cjs). A title
       looked up by its Japanese wording would mix up films of the same Japanese name, and change under the reader's eyes. */
    const ownNames = new Map(), englishOf = (kind, k) => (english ? json(`/en/data/movie-map-en/${kind}-${k}.json?v=${encodeURIComponent(data.generated_at)}`).then(d => { for (const [n, row] of Object.entries(d)) ownNames.set(Number(n), row); }).catch(() => { /* the Japanese wording is looked up instead */ }) : null);
    const nameOf = n => onNow() ? films[n][english ? 7 : 1] : ownNames.get(n)?.[0] || T(films[n][1]), englishCovers = {}, posterOf = n => onNow() ? films[n]?.[english ? 8 : 3] : ownNames.get(n)?.[1] || englishCovers[n] || films[n]?.[3] || data.covers[n];
    /* The posters on the globe: the few of the first view come with the map, the rest when it stands. */
    const readCovers = which => (english ? json(`/en/data/movie-map-en/covers-${which}.json?v=${encodeURIComponent(data?.generated_at || '')}`).then(d => { Object.assign(englishCovers, d); }).catch(() => { /* the Japanese posters stay */ }) : null);
    const loadPart = (k, into = films) => once(parts, k, () => Promise.all([stamped(`data/movie-map-films/${k}.json`), englishOf('part', k)]).then(([d]) => d.films.forEach((f, i) => { into[k * settingData.part + i] = f; })));
    const loadPlace = (index, into = films) => once(towns, index, () => Promise.all([stamped(`data/movie-map-places/${index}.json`), englishOf('place', index % 256)]).then(([d]) => { for (const [n, ...f] of d.films) into[n] = f; return d.order; }));
    const need = list => Promise.all([...new Set(list.filter(n => !films[n]).map(n => Math.floor(n / data.part)))].map(k => loadPart(k)));
    /* TMDB numbers of all films in the same order, for links to a film and for the saved lists. */
    let ids = null;
    const loadIds = () => ids || (ids = stamped('data/movie-map-ids.json').catch(e => { ids = null; throw e; }));
    async function findFilm(id) { const n = (await loadIds()).indexOf(id); if (n >= 0) await need([n]); return n; }
    const poster = (path, size) => (/^\/[\w-]+\.(jpg|png|webp)$/.test(path || '') ? `https://image.tmdb.org/t/p/${size}${path}` : '');

    const sharp = () => Math.min(root.devicePixelRatio || 1, 3);
    /* Everything is set down on whole pixels of the screen, so that text and posters glide together instead of trembling.
       Not while the globe turns by itself, see turningPen(). */
    const crisp = v => (spinning || moving && inMap() ? v : Math.round(v * sharp()) / sharp());

    /* 観た・観たい come from the records on this device only. */
    function savedIds(kind) {
      try {
        if (kind === 'seen') return new Set((root.CinelvaLibraryRecords?.all() || []).filter(r => !r.legacy || r.watched || r.rating != null).map(r => Number(r.tmdbId || r.tmdb_id || r.id)));
        return new Set(Object.entries(JSON.parse(root.localStorage.getItem('cinelva-want-to-watch-v1') || '{}')).map(([id, r]) => Number(r?.tmdbId || id)));
      } catch { return new Set(); }
    }
    let saved = [];
    /* The films of 鑑賞済み or ブックマーク that the map knows, ready to show. */
    /* The places of the films the visitor has seen, each with those films, best known first. They shine gold on the map.
       Someone who has recorded nothing downloads nothing for this. */
    let gold = new Map();
    /* 年代: the films of one or several decades. The places of a decade come in a file of their own, read when it is chosen. */
    const ERAS = [2020, 2010, 2000, 1990, 1980, 1970, 1960, 1950, 1940, 1930, 1920];
    const eraName = era => (era === 1920 ? (english ? '1920s and earlier' : '1920年代以前') : english ? `${era}s` : `${era}年代`);
    /* 1990年代 / 1980〜1990年代 / 1930年代以前 / 1960・1990年代 / 3つの年代. The list is newest first. */
    function erasName(eras) {
      const first = eras.at(-1), last = eras[0], row = last - first === (eras.length - 1) * 10;
      if (!eras.length) return T('すべての年代');
      if (eras.length === 1) return eraName(last);
      if (row && first === 1920) return english ? `${last}s and earlier` : `${last}年代以前`;
      if (row) return english ? `${first}s–${last}s` : `${first}〜${last}年代`;
      if (eras.length === 2 && first !== 1920) return english ? `${first}s, ${last}s` : `${first}・${last}年代`;
      return english ? `${eras.length} decades` : `${eras.length}つの年代`;
    }
    const eraFiles = new Map();
    // `wished` is what the buttons show at once; the map follows when the data is here.
    let eraRows = null, inEra = () => true, choosing = 0, wished = [], applied = [];
    function showEras(eras) {
      wished = eras; $('#eraName').textContent = erasName(eras);
      for (const b of doc.querySelectorAll('#eraList button')) b.setAttribute('aria-pressed', String(b.dataset.era ? eras.includes(Number(b.dataset.era)) : !eras.length));
    }
    async function setEras(list) {
      const turn = ++choosing, all = ERAS.filter(era => list.includes(era)), eras = all.length === ERAS.length ? [] : all;
      showEras(eras);
      let rows = null, within = () => true;
      if (eras.length) {
        try {
          const [f, ...files] = await Promise.all([readFacts(), ...eras.map(era => once(eraFiles, era, () => stamped(`data/movie-map-eras/${era}.json`, HANDS)))]);
          const by = new Map();
          for (const d of files) {
            Object.assign(settingData.covers, d.covers);
            for (const [index, count, first] of d.places) { const row = by.get(index); if (row) { row.count += count; row.films = [...row.films, ...first]; } else by.set(index, { index, place: settingData.places[index], films: first, count }); }
          }
          rows = [...by.values()].sort((a, b) => b.count - a.count || a.index - b.index);
          // Several decades together: the best-known films first, whatever decade they are from.
          if (files.length > 1) for (const row of rows) row.films = [...row.films].sort((a, b) => a - b).slice(0, 12);
          within = n => { const year = f.year(n); return year > 0 && eras.includes(Math.max(1920, Math.floor(year / 10) * 10)); };
        } catch {
          if (turn === choosing) showEras(applied);
          return;
        }
      }
      if (turn !== choosing) return;
      applied = eras; state.era = eras.length > 0; eraRows = rows; inEra = within; stripKey = '';
      main.classList.toggle('hasEra', state.era);
      const u = new URL(root.location.href); if (eras.length) u.searchParams.set('era', eras.join('-')); else u.searchParams.delete('era'); root.history.replaceState(null, '', u);
      await Promise.all([readGold(), state.kind === 'all' ? null : readSaved()]).catch(() => {});
      if (turn !== choosing) return;
      if (state.film !== null) { refresh(); return; }
      refresh();
      if (state.place !== null && state.rows.some(r => r.index === state.place)) { await openPlace(state.place, false); return; }
      if (state.place !== null) { state.place = null; selected = null; remember(); }
      if (map) await browse(); else listOnly();
    }
    async function readGold() {
      if (onNow()) return;
      const wanted = savedIds('seen'), next = new Map();
      if (wanted.size) {
        const list = (await loadIds()).flatMap((id, n) => (wanted.has(id) && inEra(n) ? [n] : []));
        await need(list);
        for (const n of list) for (const i of placesOf(n)) next.set(i, [...next.get(i) || [], n]);
      }
      if (onNow()) return;
      gold = next; main.classList.toggle('hasGold', gold.size > 0);
      if (map) queue();
    }
    async function readSaved() {
      const wanted = savedIds(state.kind);
      saved = wanted.size ? (await loadIds()).flatMap((id, n) => (wanted.has(id) && inEra(n) ? [n] : [])) : [];
      await need(saved);
    }
    function picked() {
      if (state.film !== null) return [[state.film, placesOf(state.film)]];
      return state.kind === 'all' ? null : saved.map(n => [n, placesOf(n)]);
    }

    /* ---------- 地図 ---------- */
    const feature = geometry => ({ type: 'Feature', properties: {}, geometry });
    const collection = part => ({ type: 'FeatureCollection', features: (part?.geometries || []).map(feature) });
    const empty = { type: 'FeatureCollection', features: [] };
    /* One bright map in both themes and at every distance: NASA's Blue Marble with mountains and the sea floor.
       The finest level exists only around places on the map; elsewhere the level above it stays on screen. */
    const FINER = 0.8;
    const TILES = 'assets/map/globe/', EDITION = '9', WHOLE = '10';
    const lists = {};
    /* The ground is two layers. Below lies the whole world, levels 0 to 6: it is always there, so nothing is ever blank. Above it come the finer
       pictures, 7 around the places and 9 for the towns themselves. They have twice as many dots, so there is no 8:
       where a finer picture is missing the request fails, and the world below goes on showing.
       The large ones are not asked for while the globe flies past, and during a movement they are put up one at a time: several at once made it stumble. */
    let moving = false, speed = { across: 0, in: 0 }, before = null, slow = [], nextUp = 0;
    const passing = () => moving && (speed.across > 900 || Math.abs(speed.in) > 1.1);
    const unhurried = () => (passing() ? new Promise(go => slow.push(go)) : null);
    const inTurn = () => { const now = performance.now(), at = moving ? Math.max(now, nextUp) : now; nextUp = at + 45; return at > now ? new Promise(go => setTimeout(go, at - now)) : null; };
    /* Pictures are fetched ahead of need: where a flight will land, where a swipe is heading, and around the place at which the globe rests. */
    const ahead = new Map(), had = new Set();
    const fetchTile = (tile, signal) => fetch(at(Number(tile[0]) > 6 ? `${TILES}${tile}.webp?v=${EDITION}` : `${TILES}${tile}.webp?v=${WHOLE}`), { signal }).then(r => { if (!r.ok) throw new Error('tile ' + r.status); had.add(tile); return r.arrayBuffer(); });
    const take = (tile, signal) => { const coming = ahead.get(tile); return coming ? coming.catch(() => fetchTile(tile, signal)) : fetchTile(tile, signal); };
    const listed = level => { const file = level === 6 ? 'near' : 'fine'; return lists[file] ||= json(`${TILES}${file}.json?v=20270101`).then(all => new Set(all)).catch(e => { lists[file] = null; throw e; }); };
    const exists = async tile => Number(tile[0]) < 6 || (await listed(Number(tile[0]))).has(tile[0] === '6' ? tile.slice(2) : tile);
    async function warm(center, zoom, { large = false, edge = 0, most = 24 } = {}) {
      if (root.navigator.connection?.saveData) return;
      const box = map.getContainer(), lat = Math.max(-84, Math.min(84, center[1])) * Math.PI / 180, wanted = zoom + 1, levels = [Math.max(0, Math.min(6, Math.round(wanted + FINER)))];
      if (large && wanted >= 6.5) levels.push(wanted >= 8.2 ? 9 : 7);
      for (const level of levels) {
        const n = 2 ** level, size = 512 * 2 ** zoom / n, x = (center[0] + 180) / 360 * n, y = (0.5 - Math.asinh(Math.tan(lat)) / (2 * Math.PI)) * n, w = Math.min(n / 2, box.clientWidth / 2 / size) + edge, h = Math.min(n / 2, box.clientHeight / 2 / size) + edge, list = [];
        for (let i = Math.floor(x - w); i <= Math.floor(x + w); i++) for (let j = Math.max(0, Math.floor(y - h)); j <= Math.min(n - 1, Math.floor(y + h)); j++) list.push([Math.hypot(i + 0.5 - x, j + 0.5 - y), `${level}/${((i % n) + n) % n}/${j}`]);
        for (let [, tile] of list.sort((a, b) => a[0] - b[0]).slice(0, most)) {
          if (!await exists(tile).catch(() => false)) {
            if (level > 6) continue;
            const [, i, j] = tile.split('/').map(Number); tile = `5/${i >> 1}/${j >> 1}`;
          }
          if (had.has(tile) || ahead.has(tile)) continue;
          const coming = fetchTile(tile); coming.catch(() => ahead.delete(tile)); ahead.set(tile, coming);
          if (ahead.size > 60) ahead.delete(ahead.keys().next().value);
        }
      }
    }
    /* Called with every movement: how fast it goes, and what lies in its direction. */
    let looked = 0;
    function heading() {
      const now = performance.now(), c = map.getCenter(), zoom = map.getZoom(), last = before;
      if (last && now - last.at < 40) return;
      before = { at: now, x: c.lng, y: c.lat, zoom };
      if (!last || now - last.at > 400) return;
      const time = (now - last.at) / 1000, east = ((c.lng - last.x + 540) % 360 - 180) / time, north = (c.lat - last.y) / time, px = 512 * 2 ** zoom / 360;
      speed = { across: Math.hypot(east, north * 1.3) * px, in: (zoom - last.zoom) / time };
      if (!passing()) { const go = slow; slow = []; go.forEach(f => f()); }
      if (now - looked > 180 && !flying && speed.across > 40 && speed.across < 2500 && Math.abs(speed.in) < 0.6) { looked = now; warm([c.lng + east * 0.45, c.lat + north * 0.45], zoom, { large: true, most: zoom < 3 ? 8 : 16 }); }
    }
    let flying = false;
    /* One swipe follows another: only when the globe has rested for a moment is the view looked at afresh. */
    const REST = 600;
    let ended = -1e9, settling = 0;
    const still = () => !moving && performance.now() - ended >= REST;
    const missing = new Error('no finer picture here');
    function serveGround() {
      lib.addProtocol('ground', async ({ url }, abort) => {
        const tile = url.slice('ground://'.length), level = Number(tile[0]);
        if (level === 8) throw missing;
        if (!await exists(tile)) {
          if (level > 6) throw missing;
          // Level 6 was only made around the places; elsewhere it is a quarter of the picture above it.
          const [, x, y] = tile.split('/').map(Number);
          return { data: await createImageBitmap(new Blob([await take(`5/${x >> 1}/${y >> 1}`, abort.signal)]), (x & 1) * 256, (y & 1) * 256, 256, 256) };
        }
        if (level > 6 && !ahead.has(tile)) {
          // A picture that is no longer wanted must not wait on: it would hold one of the library's places in the queue.
          await Promise.race([unhurried(), new Promise(go => abort.signal.addEventListener('abort', go, { once: true }))]);
          if (abort.signal.aborted) throw missing;
        }
        const picture = await take(tile, abort.signal);
        ahead.delete(tile);
        if (level > 6) { await inTurn(); if (abort.signal.aborted) throw missing; }
        return { data: picture };
      });
    }
    /* Close up, where single quarters of a city stand apart (渋谷, 新宿), the ground is today's: the cloudless Sentinel-2 mosaic of EOX, and in Japan,
       at the closest level, the sharp aerial photo of 国土地理院. Its satellite pictures of the levels before that are not used: they lie under a blue
       haze, which looked like a film over the land. Both may be shown straight from their servers as long as they are named (#mapSource). */
    const NEAR = 9.3, CLOSEST = 12.3, AERIAL = 14;
    const JAPAN = [[122.9, 24, 131.5, 28.9], [128.6, 28.9, 132, 34.7], [131, 33, 142.3, 41.6], [139.3, 41.3, 146, 45.6], [140, 24, 143, 34]];
    const inJapan = (lng, lat) => JAPAN.some(([w, s, e, n]) => lng > w && lng < e && lat > s && lat < n);
    /* Both are darker and bluer than the bright globe they take over from, which looked like a shade drawn over the land. In Japan they are lifted
       to its tone, measured on the same quarters of Tokyo; black stays black and white stays white. */
    const MOSAIC = 'rgb(85,75,67)', PHOTO = 'rgb(42,23,0)';
    async function toned({ data }, light) {
      const image = await createImageBitmap(new Blob([data])), c = doc.createElement('canvas'), pen = c.getContext('2d');
      c.width = image.width; c.height = image.height; pen.drawImage(image, 0, 0); image.close?.();
      pen.globalCompositeOperation = 'color-dodge'; pen.fillStyle = light; pen.fillRect(0, 0, c.width, c.height);
      return { data: await createImageBitmap(c) };
    }
    function serveNear() {
      const photo = async (url, signal) => { const r = await fetch(url, { signal, referrerPolicy: 'strict-origin-when-cross-origin' }); if (!r.ok) throw missing; return { data: await r.arrayBuffer() }; };
      lib.addProtocol('near', async ({ url }, { signal }) => {
        const [z, x, y] = url.slice('near://'.length).split('/').map(Number), n = 2 ** z, lng = (x + 0.5) / n * 360 - 180, lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + 0.5) / n))) * 180 / Math.PI;
        // Not for a globe that only flies past.
        await Promise.race([unhurried(), new Promise(go => signal.addEventListener('abort', go, { once: true }))]);
        if (signal.aborted) throw missing;
        const mosaic = () => photo(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`, signal);
        if (!inJapan(lng, lat)) return mosaic();
        if (z === AERIAL) { try { return await toned(await photo(`https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`, signal), PHOTO); } catch (e) { if (signal.aborted) throw e; } }
        return toned(await mosaic(), MOSAIC);
      });
    }
    /* One Earth under all three layers, in full colour: what differs is only what stands on it. */
    const TONE = { 'raster-saturation': 0.08, 'raster-contrast': 0.06 };
    /* Kind, colour, from which zoom, and how wide at first and close up. */
    const RAILS = [['other', '#7d8b9b', 9.2, 0.6, 1.5], ['jr', '#46566a', 7.8, 0.7, 2.2], ['fast', '#1d6fc4', 7.6, 1, 2.8]];
    function style() {
      const lines = () => ({ type: 'geojson', data: empty, tolerance: 0.5 }), ground = fade => ({ 'raster-fade-duration': calm ? 0 : fade, ...TONE });
      return { version: 8, projection: { type: 'globe' },
        sources: { world: { type: 'raster', tiles: ['ground://{z}/{x}/{y}'], tileSize: 256, maxzoom: 6 },
          ground: { type: 'raster', tiles: ['ground://{z}/{x}/{y}'], tileSize: 256, minzoom: 7, maxzoom: 9 },
          near: { type: 'raster', tiles: ['near://{z}/{x}/{y}'], tileSize: 128, minzoom: 11, maxzoom: 14 },
          borders: lines(), states: lines(), rail: { ...lines(), maxzoom: 11, buffer: 16 } },
        layers: [
          { id: 'sea', type: 'background', paint: { 'background-color': '#2f74b5' } },
          { id: 'world', type: 'raster', source: 'world', paint: ground(200) },
          { id: 'ground', type: 'raster', source: 'ground', maxzoom: NEAR + 1.5, paint: ground(220) },
          { id: 'near', type: 'raster', source: 'near', minzoom: NEAR, paint: { 'raster-fade-duration': calm ? 0 : 220, ...TONE, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], NEAR, 0, NEAR + 0.7, 1] } },
          { id: 'states', type: 'line', source: 'states', minzoom: 4.4, paint: { 'line-color': '#ffffff', 'line-opacity': 0.22, 'line-width': 0.6 } },
          { id: 'borders', type: 'line', source: 'borders', minzoom: 2.6, paint: { 'line-color': '#ffffff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 2.6, 0, 3.2, 0.3, 5, 0.5], 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 0.4, 6, 1] } },
          ...RAILS.map(([kind, tint, from, thin, thick]) => ({ id: `rail-${kind}`, type: 'line', source: 'rail', minzoom: from, filter: ['==', ['get', 'kind'], kind],
            paint: { 'line-color': tint, 'line-opacity': 0, 'line-width': ['interpolate', ['linear'], ['zoom'], from, thin, CLOSEST, thick] } })),
          { id: 'stops', type: 'circle', source: 'rail', minzoom: 9.6, filter: ['>=', ['coalesce', ['get', 'rank'], 0], ['step', ['zoom'], 3, 10.4, 1]],
            paint: { 'circle-opacity': 0, 'circle-stroke-opacity': 0, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.6, 1.6, CLOSEST, ['case', ['>=', ['get', 'rank'], 4], 4.2, 3.2]], 'circle-color': '#ffffff', 'circle-stroke-color': '#2b3644', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9.6, 0.9, CLOSEST, 1.6] } },
        ] };
    }
    /* ---------- 駅と路線 ----------
       Someone who looks for a theater in Japan goes by stations, not by mountains. Close up, the layer 映画館 therefore fades the photo to a pale ground
       and draws railways and stations on it (国土数値情報, scripts/build_rail_map.py). The file is read only by those who come that near. */
    const RAIL = 7.6, PALE = { 'raster-saturation': -0.62, 'raster-contrast': -0.3, 'raster-brightness-min': 0.58 };
    let rail = null, railed = false, stops = [], calling = [];
    async function readRail() {
      if (rail) return;
      rail = 'coming';
      // The lines go straight to the library, which reads them beside the page: taking them through here made the globe stumble.
      map.getSource('rail').setData(at('assets/map/rail-lines.json?v=20270103'));
      try {
        const d = await json('assets/map/rail-stops.json?v=20270103');
        stops = d.stops.map(([name, lat, lng, rank]) => ({ name, rank, half: [...name].length * 5.5 + 5, v: arrow(lat, lng) }));
        rail = 'here'; queue();
      } catch { rail = null; }
    }
    /* Whether the view asks for stations; switches the ground over when that changes. */
    function onRails() {
      const c = map.getCenter(), want = onCinemas() && map.getZoom() > RAIL - (railed ? 0.3 : 0) && inJapan(c.lng, c.lat); // no to and fro at the border
      if (want) readRail();
      if (want === railed) return;
      railed = want; main.classList.toggle('onRails', want);
      for (const id of ['world', 'ground', 'near']) for (const [name, value] of Object.entries(PALE)) map.setPaintProperty(id, name, want ? value : TONE[name] ?? 0);
// Hidden by being clear: a layer that is clear costs nothing, and the library has no pictures to load again.
      for (const [kind, , from] of RAILS) map.setPaintProperty(`rail-${kind}`, 'line-opacity', want ? ['interpolate', ['linear'], ['zoom'], from, 0, from + 0.5, 0.9] : 0);
      // On the pale ground nobody sees the detail of the photos: they are not fetched, and the picture of the towns lies there instead.
      map.setLayerZoomRange('near', want ? 23 : NEAR, 24); map.setLayerZoomRange('ground', 0, want ? 24 : NEAR + 1.5);
      $('#mapSource').hidden = want || map.getZoom() < NEAR;
      map.setPixelRatio(dots());
      for (const name of ['circle-opacity', 'circle-stroke-opacity']) map.setPaintProperty('stops', name, +want);
      if (!want) calling = [];
    }
    /* The stations that are named: the important ones from further away. Written in Japanese only, so the English page shows them as dots. */
    const leastRank = zoom => (zoom < 8.4 ? 9 : zoom < 9.3 ? 7 : zoom < 10.2 ? 4 : zoom < 11 ? 2 : 1), TERMINAL = 6;
    /* A name stands above its station, or below or beside it where that is taken. */
    const SIDES = [[0, -12], [0, 13], [1, 0], [-1, 0]];
    function stopsIn(now, solid, large, soft = []) {
      if (!railed || english) return [];
      const least = Math.max(leastRank(now.zoom), large ? TERMINAL : 0), before = new Map(calling.map(c => [c.stop, c.side])), list = [], taken = [...solid], out = [];
      for (const stop of stops) {
        if (stop.rank < least) break; // the most important come first
        if (!large && stop.rank >= TERMINAL) continue;
        const face = now.eye.facing(stop.v);
        if (face < now.seen) continue;
        const [x, y] = now.eye.project(stop.v, face), bx = now.c.x + x, by = now.c.y + y;
        if (bx > 8 && by > 8 && bx < now.w - 8 && by < now.h - 8) list.push({ stop, bx, by, old: before.get(stop) });
      }
      // A name that is being read stays where it is, if it can.
      for (const { stop, bx, by, old } of list.sort((a, b) => (b.old !== undefined) - (a.old !== undefined))) {
        const half = stop.half + (large ? 4 : 0), sides = old === undefined ? [0, 1, 2, 3] : [old, ...[0, 1, 2, 3].filter(n => n !== old)];
        const at = side => { const [right, down] = SIDES[side], x = bx + right * (half + 7); return { stop, side, large, box: [x - half, by + down - 8, x + half, by + down + 8], dx: x - bx, dy: down }; };
        const free = ({ box }, all) => !all.some(t => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]), tries = sides.map(at);
        // Rather on a theater than no 渋谷 at all.
        const name = tries.find(t => free(t, [...taken, ...soft])) || large && tries.find(t => free(t, taken));
        if (name) { taken.push(name.box); out.push(name); }
        if (out.length >= (wide.matches ? 70 : 26)) break;
      }
      return out;
    }
    function paintStops(pen, large) {
      for (const { stop, dx, dy, large: own } of calling) {
        if (own !== large) continue;
        const face = view.eye.facing(stop.v), [x, y] = view.eye.project(stop.v, face);
        if (face > 0.9) paintLabel(pen, stop.name, view.c.x + x + dx, view.c.y + y + dy, large ? '800 13px' : '600 10.5px', large ? '#0f3f78' : '#24405f', true);
      }
    }
    /* A quiet star field behind the dark globe, the same on every visit. */
    function stars() {
      const canvas = $('#mapStars'), box = main.getBoundingClientRect(), ratio = sharp();
      canvas.width = box.width * ratio; canvas.height = box.height * ratio;
      const pen = canvas.getContext('2d');
      let seed = 7;
      const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = box.width * box.height / 900; i > 0; i--) {
        const size = 0.3 + next() ** 6 * 1.1;
        pen.globalAlpha = 0.25 + next() * 0.6; pen.fillStyle = next() > 0.8 ? '#cfdcff' : '#ffffff';
        pen.beginPath(); pen.arc(next() * canvas.width, next() * canvas.height, size * ratio, 0, 7); pen.fill();
      }
    }

    /* Borders are only fetched by people who zoom in, and finer ones when they go on: drawn from afar they cost a third of the speed. */
    let lines = 0;
    async function refine() {
      const zoom = map.getZoom(), want = zoom >= 3.4 ? 2 : zoom >= 2.2 ? 1 : 0, had = lines;
      if (want <= lines) return;
      lines = want;
      try {
        const d = await json(want === 2 ? 'assets/map/world-fine.json?v=20261229b' : 'assets/map/world-base.json?v=20261229b');
        if (lines !== want) return;
        map.getSource('borders').setData(collection(d.borders)); if (d.states) map.getSource('states').setData(collection(d.states));
      } catch { lines = had; }
    }

    /* ---------- 街のしるし ----------
       A town is marked by the poster of a film set there, with only the town's name under it. Towns
       without room for a poster are dots. All of it is painted on one canvas in step with the map; the named ones also
       get an invisible button, for keyboards and screen readers. */
    const FONT = '-apple-system,BlinkMacSystemFont,"Hiragino Sans",sans-serif';
    const signs = new Map(), prints = new Map();
    let sealed = false;
    const print = path => {
      if (!prints.has(path)) {
        const image = new Image(); image.crossOrigin = 'anonymous'; image.referrerPolicy = 'no-referrer'; image.decoding = 'async'; image.src = poster(path, 'w185'); prints.set(path, image);
        // Only a picture that may be read can go to the graphics chip, see turningPen(). One that may only be looked at is taken all the same.
        const shown = () => { image.ready = true; animate(); };
        image.decode().then(shown, () => { image.removeAttribute('crossorigin'); image.src = poster(path, 'w185'); return image.decode().then(() => { sealed = true; shown(); }, () => { image.failed = true; animate(); }); });
      }
      return prints.get(path);
    };
    /* Everything with a shadow, an outline or a gradient is painted once and then only moved: that keeps the globe light to turn. */
    const stamps = new Map();
    function stamp(key, w, h, scale, draw) {
      let c = stamps.get(key);
      if (!c) {
        if (stamps.size > 220) for (const old of [...stamps.keys()].slice(0, 60)) stamps.delete(old);
        c = doc.createElement('canvas'); c.width = Math.ceil(w * scale); c.height = Math.ceil(h * scale); c.w = w; c.h = h;
        const pen = c.getContext('2d'); pen.scale(scale, scale); draw(pen); stamps.set(key, c);
        // The ones in use go to the back of the queue: thrown away in turn, they were painted anew frame after frame.
      } else if (stamps.size > 120) { stamps.delete(key); stamps.set(key, c); }
      return c;
    }
    /* A town where one has seen a film shows that film. */
    const coversOf = row => [...(state.film === null && gold.get(row.index) || []).slice(0, 3), ...row.films.slice(0, 8)].map(posterOf).filter(Boolean);
    const POLE = 6;
    /* Close up a town holds the posters of its films like a hand of cards: best known on top at the right, films one has seen first of all.
       The chosen town has the largest hand; from afar, where there is no room, a town shows a single poster. */
    const CARD = { w: 62, h: 93, reach: 46, grip: 8 }, CLOSE = 5;
    /* A full hand spreads over the same angle whatever its size, so that a few cards do not look like a slipped pile. */
    const turnOf = hand => Math.min(13, (hand.chosen ? 60 : 44) / (hand.cards.length - 1)) * Math.PI / 180;
    const hands = new Map();
    /* How far each town's posters have come: `here` from nothing to standing, `open` from one poster to the whole hand, `name` for the name below.
       Every frame moves them a little towards where they should be, so a change of mind half way never jumps. */
    const stage = new Map(), SOFT = { here: 320, gone: 200, open: 420, shut: 260, name: 220 };
    let clock = 0, tick = 0, restless = false;
    const landNames = new Map();
    const ease = t => 1 - (1 - t) ** 3, spring = t => (t >= 1 ? 1 : 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2);
    const shownReady = a => (a.hand && a.open > 0 || a.hand && !a.here ? a.hand.cards.map(c => c.path) : a.sign ? [a.sign.path] : []).every(path => print(path).ready || print(path).failed);
    function advance() {
      const now = performance.now(), step = calm ? 1e6 : Math.min(100, now - clock); clock = now; tick = step; restless = false;
      const go = (v, to, up, down) => (v < to ? Math.min(to, v + step / up) : Math.max(to, v - step / down));
      let turn = 0;
      for (const s of spots) {
        const index = s.row.index, sign = signs.get(index), hand = s.country ? null : hands.get(index) || null, called = named.has(index);
        let a = stage.get(index);
        if (!a) { if (!sign && !called) continue; stage.set(index, a = { here: 0, open: 0, name: 0, since: now, size: 0 }); }
        a.seen = now;
        if (sign) a.sign = sign;
        if (sign && hand) { if (a.hand && a.hand.chosen !== hand.chosen) a.open = Math.min(a.open, 0.7); a.hand = hand; }
        if (sign && !a.here) {
          // Nothing rises before its pictures are there, unless they are slow; then one town after another,
          // and only those that are not already passed by again.
          if (!a.due && (calm || shownReady(a) || now - a.since > 900)) a.due = now + (calm ? 0 : (moving ? 140 : 90) + turn++ * 45);
          // A town that rises with a hand unfolds it on the way up.
          if (!a.due || now < a.due) { restless = true; continue; }
        }
        if (!sign && !a.here) { a.due = 0; a.since = now; }
        a.here = go(a.here, sign ? 1 : 0, SOFT.here, SOFT.gone);
        a.open = go(a.open, hand && a.here > 0.35 ? 1 : 0, SOFT.open, SOFT.shut);
        a.name = go(a.name, called ? 1 : 0, SOFT.name, SOFT.name);
        const size = handSize(s); a.size = a.size && !calm ? a.size + (size - a.size) * Math.min(1, step / 110) : size;
        if (a.here !== (sign ? 1 : 0) || a.open !== (hand ? 1 : 0) && a.here || a.name !== (called ? 1 : 0) || Math.abs(a.size - size) > 0.004) restless = true;
      }
      for (const [index, a] of stage) if (a.seen !== now || !a.here && !a.name && !signs.has(index)) stage.delete(index);
    }
    /* Two dots per point are plenty for pale ground and lines, and less than half the work of three. */
    const dots = () => Math.min(coarse || sharp(), railed ? 2 : 3);
    let coarse = 0; // dots per point while the globe turns by itself, otherwise 0
    let spinning = false, turned = 0, pace = 0, held = 0, looked1 = 0;
    let dealt = false; // whether the posters of all towns are here
    /* A hand is held up once its posters are known and then keeps its cards: it must not grow while one looks at it. */
    function deal(row) {
      const chosen = row.index === selected, most = chosen ? 7 : 5, own = new Set(gold.get(row.index) || []), found = new Map();
      if (state.film !== null || !chosen && nearness() < CLOSE - (hands.has(row.index) ? 0.3 : 0)) { hands.delete(row.index); return; }
      const old = hands.get(row.index), key = own.size + '|' + row.films.join();
      if (old && old.chosen === chosen && old.key === key && old.whole) return;
      let whole = true;
      for (const n of [...own, ...row.films, ...row.more || []]) {
        if (!films[n] && !(n in data.covers)) whole = false;
        const path = posterOf(n);
        if (path && !found.has(n)) found.set(n, { n, path, own: own.has(n) });
        if (found.size === most) break;
      }
      // The chosen town keeps the cards it held until the larger hand is complete.
      if (!whole && old && old.key === key) return;
      if (found.size < 2 || !whole && !dealt) hands.delete(row.index);
      else hands.set(row.index, { cards: [...found.values()].reverse(), chosen, key, whole });
    }
    const handAt = s => (s.country ? null : hands.get(s.row.index));
    /* A low town gets the full hand; near the top of a short screen the hand is smaller, so that it stays clear of the search box. */
    const handSize = s => (wide.matches ? 1.15 : 1) * (s.row.index === selected ? Math.max(0.6, Math.min(1, (s.by - 60) / 129)) : wide.matches ? 0.62 : 0.5);
    const cardTurn = (hand, k) => (k - (hand.cards.length - 1) / 2) * turnOf(hand);
    function handBox(s, hand) {
      const z = handSize(s), far = (hand.cards.length - 1) / 2 * turnOf(hand), side = (CARD.reach + CARD.h) * Math.sin(far) + CARD.w / 2 * Math.cos(far);
      const more = moreOf(s, hand) ? moreAt(s, hand) : null;
      return [s.bx - side * z, s.by - (CARD.reach + CARD.h - CARD.grip) * z - 4, Math.max(s.bx + side * z, more ? more.x + more.w / 2 : 0), s.by + 24];
    }
    /* Beside the hand, under its last card: how many more films are set in the town. */
    const moreOf = (s, hand) => { const n = onNow() ? 0 : s.row.count - hand.cards.length; return n > 0 ? '+' + n.toLocaleString('en') : ''; };
    function moreAt(s, hand) {
      const z = handSize(s), a = (hand.cards.length - 1) / 2 * turnOf(hand), w = moreOf(s, hand).length * 7 + 12;
      return { w, h: 20, x: s.bx + (CARD.reach * Math.sin(a) + CARD.w / 2 * Math.cos(a)) * z + w / 2 - 2, y: s.by - (CARD.reach * Math.cos(a) - CARD.w / 2 * Math.sin(a) - CARD.grip) * z + 9 };
    }
    /* The film whose card lies under the finger; the cards further right lie on top. */
    function cardUnder(s, hand, x, y) {
      const z = handSize(s), dx = (x - s.bx) / z, dy = (y - s.by) / z - CARD.grip;
      for (let k = hand.cards.length - 1; k >= 0; k--) {
        const a = cardTurn(hand, k), across = dx * Math.cos(a) + dy * Math.sin(a), up = dx * Math.sin(a) - dy * Math.cos(a);
        if (Math.abs(across) <= CARD.w / 2 && up >= CARD.reach && up <= CARD.reach + CARD.h) return hand.cards[k].n;
      }
      return null;
    }
    function paintHand(pen, s, hand, a) {
      // Closed, the cards lie in one pile where the single poster of the town stands; they part from there, the lowest card first.
      const { w, h, grip } = CARD, edge = 14, whole = ease(a.open), one = signSize(s), z = one.w / w + (a.size - one.w / w) * whole, reach = (grip + POLE / z) * (1 - whole) + CARD.reach * whole, last = hand.cards.length - 1;
      pen.save(); pen.translate(s.bx, s.by); pen.scale(z, z); pen.translate(0, grip);
      hand.cards.forEach((c, k) => {
        if (!whole && k < last) return;
        const image = print(c.path), card = stamp(`card|${c.path}|${c.own ? 1 : 0}|${image.ready ? 1 : 0}`, w + edge * 2, h + edge * 2, sharp(), p => {
          const shape = (grow, round) => { p.beginPath(); if (p.roundRect) p.roundRect(edge - grow, edge - grow, w + grow * 2, h + grow * 2, round); else p.rect(edge - grow, edge - grow, w + grow * 2, h + grow * 2); };
          p.fillStyle = c.own ? GOLD : 'rgba(255,255,255,.92)'; p.shadowColor = 'rgba(4,12,24,.32)'; p.shadowBlur = 10 * sharp(); p.shadowOffsetY = 2 * sharp(); shape(c.own ? 1.5 : 0.6, 5); p.fill();
          p.shadowColor = 'transparent'; shape(0, 4.5); p.clip(); p.fillStyle = '#2a2e35'; p.fillRect(edge, edge, w, h);
          if (image.ready) { p.imageSmoothingQuality = 'high'; p.drawImage(image, edge, edge, w, h); }
        });
        const lag = (last - k) / Math.max(1, last) * 0.25, part = ease(Math.max(0, Math.min(1, (a.open - 0.25 + lag) / 0.75))) * Math.min(1, a.open * 4), turn = cardTurn(hand, k) * part;
        pen.rotate(turn); pen.drawImage(card, -w / 2 - edge, -reach - h - edge, card.w, card.h); pen.rotate(-turn);
      });
      pen.restore();
      const text = moreOf(s, hand), late = Math.max(0, (a.open - 0.6) / 0.4);
      if (!text || !late) return;
      const at = moreAt(s, hand), pill = stamp(`more|${text}`, at.w, at.h, sharp(), p => {
        p.fillStyle = 'rgba(16,22,32,.78)'; p.beginPath(); if (p.roundRect) p.roundRect(0, 0, at.w, at.h, at.h / 2); else p.rect(0, 0, at.w, at.h); p.fill();
        p.font = `600 12px ${FONT}`; p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillStyle = '#fff'; p.fillText(text, at.w / 2, at.h / 2 + 0.5);
      });
      const before = pen.globalAlpha; pen.globalAlpha = before * late; pen.drawImage(pill, at.x - at.w / 2, at.y - at.h / 2, at.w, at.h); pen.globalAlpha = before;
    }
    /* Of the countries as many as possible are to be seen at once: small posters from afar, larger ones as one comes nearer. */
    const nowSize = (zoom = map.getZoom()) => { const near = between(zoom, 1.6, 4.4); return wide.matches ? 25 + 17 * near : 14 + 12 * near; };
    /* 舞台 as well: many small posters that may overlap a little. Coming nearer never takes one away, see fanOut(). */
    const many = () => onNow() || state.layer === 'set' && state.film === null;
    /* Each of them opens into a hand where it stands once its own middle and that of every
       other are free: they may overlap, but what each one shows can still be seen and tapped. */
    function fanOut(raised, now, solid) {
      const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1], core = (b, part) => { const x = (b[2] - b[0]) * part, y = (b[3] - b[1]) * part; return [b[0] + x, b[1] + y, b[2] - x, b[3] - y]; };
      const taken = new Map(raised.map(s => { const { w, h } = signSize(s), hand = s.row.index === selected && handAt(s); return [s, hand ? handBox(s, hand) : [s.bx - w / 2, s.by - POLE - h, s.bx + w / 2, s.by]]; }));
      for (const s of [...raised].sort((a, b) => hands.has(b.row.index) - hands.has(a.row.index))) {
        if (s.row.index === selected) { if (handAt(s)) s.box = handBox(s, handAt(s)); continue; }
        const had = hands.has(s.row.index);
        if (s.row.count < 2) { hands.delete(s.row.index); continue; }
        deal(s.row);
        const hand = handAt(s);
        if (!hand) continue;
        const box = handBox(s, hand), room = core(box, had ? 0.3 : 0.24);
        if (raised.some(o => o !== s && hit(room, core(taken.get(o), had ? 0.3 : 0.24))) || !had && (s.bx < 24 || s.bx > now.w - 24 || solid.some(b => hit(room, b)))) hands.delete(s.row.index);
        else { taken.set(s, box); s.box = [box[0], box[1], box[2], s.by - 2]; }
      }
    }
    const signSize = s => { const w = Math.round((many() ? nowSize() + (wide.matches ? (onNow() ? 4 : 6) : 4) : (wide.matches ? 38 : 30) + 6 * Math.min(1, Math.log10(s.row.count + 1) / 3)) * (s.row.index === selected ? 1.2 : 1)); return { w, h: Math.round(w * 1.5) }; };
    function signAt(s) {
      const { w, h } = signSize(s), half = Math.max(w / 2 + 4, s.half || 0);
const hand = handAt(s);
      if (hand) { const box = handBox(s, hand); return { w, h, cx: s.bx, cy: s.by - 70 * handSize(s), box: [Math.min(box[0], s.bx - half), box[1], Math.max(box[2], s.bx + half), box[3]] }; }
      return { w, h, cx: s.bx, cy: s.by - POLE - h / 2, box: [s.bx - half, s.by - POLE - h - 6, s.bx + half, s.by + 22] };
    }
    let ticking = 0;
    /* While the globe turns by itself every frame of the map paints anyway: a second painting in the same frame would only hold it up. */
    function animate() {
      if (spinning && pace && !held) return;
      if (inMap()) { map.triggerRepaint(); return; } // joins the frame the map draws anyway
      if (!ticking) ticking = root.requestAnimationFrame(() => { ticking = 0; paint(); });
    }
    /* A town without room for a poster is a small bead of gold. */
    const between = (v, from, to) => Math.max(0, Math.min(1, (v - from) / (to - from)));
    const dotSize = s => { const near = between(view.zoom, 2.8, 4); return 1.1 + 0.5 * near + (0.9 + 0.9 * near) * Math.min(1, Math.log10(s.row.count + 1) / 2.5); };
    const GOLD = '#ffcf4d';
    /* A small bead of brushed gold, as in the logo, set in a fine dark rim that holds it on snow and sand. One's own places wear a white ring. */
    const BEAD = 6;
    const beadOf = own => stamp(`bead|${own ? 1 : 0}`, BEAD * 4, BEAD * 4, sharp(), p => {
      p.translate(BEAD * 2, BEAD * 2);
      const disc = (size, fill) => { p.fillStyle = fill; p.beginPath(); p.arc(0, 0, size, 0, 7); p.fill(); };
      const metal = p.createLinearGradient(-BEAD * 0.6, -BEAD, BEAD * 0.6, BEAD);
      for (const [at, tone] of [[0, '#fffaf0'], [0.5, '#f6e7c6'], [1, '#dcbd84']]) metal.addColorStop(at, tone);
      p.shadowColor = 'rgba(8,16,30,.6)'; p.shadowBlur = BEAD * 0.8 * sharp(); p.shadowOffsetY = BEAD * 0.2 * sharp();
      disc(own ? BEAD * 1.35 : BEAD, own ? '#fff' : '#e8cf9f'); p.shadowColor = 'transparent'; disc(BEAD, own ? '#d9a441' : metal);
      // On snow the rim alone tells it from the ground.
      if (!own) { p.strokeStyle = 'rgba(92,66,24,.5)'; p.lineWidth = BEAD * 0.16; p.beginPath(); p.arc(0, 0, BEAD * 0.96, 0, 7); p.stroke(); }
    });
    /* The posters lie over the dots and do not switch them off: a poster passing by made them blink. Dots fade out towards the edge of the
       globe, where towns pile up, and in as one comes near enough for the smaller towns. */
    /* A pool of golden light under every country whose film is known to be the number one. */
    function paintGlow(pen) {
      const { reach } = view.g, lamp = stamp('glow|gold', 200, 200, 1, p => {
        const g = p.createRadialGradient(100, 100, 0, 100, 100, 100);
        for (const [at, tone] of [[0, 'rgba(255,236,178,.9)'], [0.12, 'rgba(255,220,130,.6)'], [0.38, 'rgba(250,200,90,.2)'], [1, 'rgba(250,190,70,0)']]) g.addColorStop(at, tone);
        p.fillStyle = g; p.fillRect(0, 0, 200, 200);
      });
      for (const s of spots) {
        const alpha = Math.min(1, (reach * 0.96 - s.away) / (reach * 0.25)), size = 40 * (wide.matches ? 1.25 : 1);
        if (alpha <= 0.01 || !isFirst(s.row)) continue;
        pen.globalAlpha = alpha; pen.drawImage(lamp, s.bx - size, s.by - size, size * 2, size * 2);
      }
      pen.globalAlpha = 1;
    }
    function paintDots(pen) {
      if (onNow()) { paintGlow(pen); return; }
      const { reach } = view.g, bare = state.film === null && state.kind === 'all' && !onNow();
      // One's own places are drawn last, on top of the others.
      for (const own of gold.size ? [false, true] : [false]) for (const s of spots) {
        if (gold.has(s.row.index) !== own || s.country || s.row.cinema) continue;
        const on = s.row.index === selected;
        let alpha = on ? 1 : Math.min(1, (reach * 0.94 - s.away) / (reach * 0.25));
        const from = bare && !own && !on ? steps().find(([, least]) => s.row.count < least)?.[0] ?? 0 : 0;
        if (from) alpha *= between(view.zoom, from, from + 0.4);
        alpha *= 1 - between(stage.get(s.row.index)?.here || 0, 0, 0.4);
        if (alpha <= 0.01) continue;
        const bead = beadOf(own), z = (dotSize(s) + (on ? 1.5 : 0) + (own ? 0.6 : 0)) / BEAD;
        pen.globalAlpha = alpha; pen.drawImage(bead, s.bx - bead.w * z / 2, s.by - bead.h * z / 2, bead.w * z, bead.h * z);
      }
      pen.globalAlpha = 1;
    }
    function paintSign(pen, s, sign) {
      const size = signSize(s), image = print(sign.path), on = s.row.index === selected, own = isFirst(s.row) || gold.has(s.row.index), edge = 14;
      // While one comes nearer the posters grow: in the map one picture serves every size, painted anew for each they made the zoom stumble.
      const w = inMap() && many() && !on ? (wide.matches ? 48 : 30) : size.w, h = Math.round(w * 1.5), k = size.w / w;
      const card = stamp(`sign|${sign.path}|${w}|${on ? 1 : 0}|${own ? 1 : 0}|${image.ready ? 1 : 0}`, w + edge * 2, h + POLE + edge * 2, sharp(), p => {
        const dots = sharp(), shape = (grow, r) => { p.beginPath(); if (p.roundRect) p.roundRect(edge - grow, edge - grow, w + grow * 2, h + grow * 2, r); else p.rect(edge - grow, edge - grow, w + grow * 2, h + grow * 2); };
        // No frame: only the chosen town gets a thin white edge, and one's own places a gold one.
        p.fillStyle = own ? GOLD : on ? '#fff' : '#2a2e35'; p.shadowColor = 'rgba(4,12,24,.5)'; p.shadowBlur = 10 * dots; p.shadowOffsetY = 3 * dots;
        shape(on || own ? 2 : 0, on || own ? 8 : 6); p.fill();
        p.shadowColor = 'transparent'; shape(0, 6); p.clip(); p.fillStyle = '#2a2e35'; p.fillRect(edge, edge, w, h);
        if (image.ready) { p.imageSmoothingQuality = 'high'; p.drawImage(image, edge, edge, w, h); }
      });
      pen.drawImage(card, crisp(s.bx - size.w / 2) - edge * k, crisp(s.by - POLE - h * k) - edge * k, card.w * k, card.h * k);
    }
    /* A town's posters rise from the town itself, and sink back into it. */
    function paintTown(pen, s) {
      const a = stage.get(s.row.index), stays = signs.has(s.row.index);
      if (!a?.here) return;
      const scale = stays ? 0.45 + 0.55 * spring(a.here) : 0.75 + 0.25 * a.here, solid = Math.min(1, a.here * 1.7);
      pen.save(); if (a.here < 1) { pen.translate(s.bx, s.by); pen.scale(scale, scale); pen.translate(-s.bx, -s.by); }
      const spread = a.hand ? Math.min(1, a.open * 5) : 0;
      // The hand unfolds out of the single poster, whose place its pile takes.
      if (spread < 1 && a.sign) { pen.globalAlpha = solid; paintSign(pen, s, a.sign); }
      if (spread) { pen.globalAlpha = solid * spread; paintHand(pen, s, a.hand, a); }
      pen.restore();
    }
    const ruler = doc.createElement('canvas').getContext('2d');
    /* White names have no outline, only a soft shadow; those of countries are spaced a little, as on a printed globe. Dark names on the
       pale map of the theaters keep their white halo. */
    const SPACED = english ? 0.7 : 1.5;
    function paintLabel(pen, text, x, y, font, colour, halo = false, gap = 0) {
      const key = `text|${font}|${colour}|${gap}|${text}`, tall = 28;
      let label = stamps.get(key);
      if (!label) {
        ruler.font = `${font} ${FONT}`; const signs1 = gap ? [...text] : [text], widths = signs1.map(c => ruler.measureText(c).width), all = widths.reduce((a, b) => a + b + gap, -gap), wide1 = Math.ceil(all) + 16;
        label = stamp(key, wide1, tall, sharp(), p => {
          p.font = `${font} ${FONT}`; p.textAlign = 'left'; p.textBaseline = 'middle'; p.lineJoin = 'round';
          const write = verb => { let at = (wide1 - all) / 2; signs1.forEach((c, n) => { p[verb](c, at, tall / 2); at += widths[n] + gap; }); };
          p.fillStyle = colour;
          if (halo) { p.strokeStyle = 'rgba(255,255,255,.92)'; p.lineWidth = 3.4; write('strokeText'); }
          else {
            p.shadowOffsetY = sharp() / 2;
            for (const [shade, blur] of [['rgba(4,12,24,.55)', 6], ['rgba(4,12,24,.75)', 1.6]]) { p.shadowColor = shade; p.shadowBlur = blur * sharp(); write('fillText'); }
            p.shadowColor = 'transparent';
          }
          write('fillText');
        });
      }
      pen.drawImage(label, crisp(x - label.w / 2), crisp(y - tall / 2), label.w, tall);
    }
    /* Sunlight from the upper left, a little shade on the other side, and a thin blue atmosphere; drawn for a globe of radius 256. */
    const daylight = () => stamp('globe', 600, 600, 1.5, p => {
      const c = 300, r = 256, night = p.createRadialGradient(c - r * 0.45, c - r * 0.5, r * 0.5, c - r * 0.2, c - r * 0.22, r * 1.32);
      night.addColorStop(0, 'rgba(2,6,16,0)'); night.addColorStop(0.6, 'rgba(8,30,70,.04)'); night.addColorStop(1, 'rgba(8,30,70,.26)');
      p.fillStyle = night; p.beginPath(); p.arc(c, c, r, 0, 7); p.fill();
      const air = p.createRadialGradient(c, c, r * 0.94, c, c, r * 1.09);
      air.addColorStop(0, 'rgba(110,175,255,0)'); air.addColorStop(0.38, 'rgba(130,190,255,.5)'); air.addColorStop(0.46, 'rgba(110,175,255,.3)'); air.addColorStop(1, 'rgba(80,140,255,0)');
      p.fillStyle = air; p.beginPath(); p.arc(c, c, r * 1.09, 0, Math.PI * 2); p.moveTo(c + r * 0.94, c); p.arc(c, c, r * 0.94, 0, Math.PI * 2, true); p.fill();
    });
    /* From afar the globe names countries, not towns, and shows one poster for each: the towns take over on the way in. */
    const ABROAD = 3.2;
    let lands = null, landGrid = null, landOfPlace = {}, abroad = [];
    async function readLands() {
      const d = await json('assets/map/countries.json?v=20261231');
      landGrid = new Uint8Array(720 * 360);
      for (let i = 0, at = 0; i < d.grid.length; i += 2) { landGrid.fill(d.grid[i + 1], at, at + d.grid[i]); at += d.grid[i]; }
      landOfPlace = d.places; lands = d.names; queue();
    }
    /* The country a place lies in, -1 for the open sea and for places like 地中海, which keep their own name. */
    function landOf(row) {
      if (!lands) return -1;
      if (row.land === undefined) {
        // The grid is right for towns well inside a country; the file lists the others, which lie on a border or a coast.
        const x = Math.floor((row.place[3] + 180) * 2) % 720, y = Math.min(359, Math.floor((90 - row.place[2]) * 2));
        row.land = landOfPlace[row.place[0]] ?? landGrid[y * 720 + x] - 1;
      }
      return row.land;
    }
    const landName = land => lands[land][english ? 1 : 0];
    const isAbroad = zoom => zoom < ABROAD && lands && state.film === null && !onNow();
    const captionOf = (row, zoom) => (isAbroad(zoom) && row.index !== selected && landOf(row) >= 0 ? landName(landOf(row)) : placeName(row.place));
    let spots = [], named = new Set(), view = null;
    const arrows = [];
    /* From afar only towns with several films show at all. */
    /* A city whose quarters are places of their own: at least five smaller ones within some 25 km. */
    const WITHIN = 9.8, quarters = new Map();
    const beside = (a, b) => Math.abs(a[2] - b[2]) < 0.23 && angle(a[3], a[2], b[3], b[2]) < 0.23;
    function wholeCity(index) {
      if (!quarters.has(index)) { const here = data.places[index]; quarters.set(index, here[4] === 1 || here[5] >= 60 && data.places.filter((p, i) => i !== index && p[4] > 1 && p[5] < here[5] / 2 && beside(here, p)).length >= 5); }
      return quarters.get(index);
    }
    /* A quarter of such a city: one goes there close enough to see it apart from the others. */
    const isQuarter = place => place[4] > 1 && data.places.some((p, i) => p[5] >= 60 && p[5] > place[5] * 2 && beside(p, place) && wholeCity(i));
    const steps = () => (state.era ? [[3.6, 2], [2.6, 3]] : [[3.6, 4], [2.6, 10]]);
    const fewest = zoom => (onNow() || state.film !== null || state.kind !== 'all' ? 1 : zoom < 2.6 ? steps()[1][1] : zoom < 3.6 ? steps()[0][1] : 1);
    function measure() {
      const box = map.getContainer(), w = box.clientWidth, h = box.clientHeight, zoom = map.getZoom(), centre = map.getCenter(), pad = map.getPadding(), list = [];
      const c = { x: (w + pad.left - pad.right) / 2, y: (h + pad.top - pad.bottom) / 2 }, g = globe(zoom, centre.lat, h), eye = camera(centre.lng, centre.lat, zoom, h), near = nearness(), least = fewest(near), rim = Math.cos(horizon(g.reach) * Math.PI / 180);
      const seen = onNow() ? rim : within(g, h, Math.hypot(w / 2 + Math.abs(pad.left - pad.right) / 2 + 90, h / 2 + Math.abs(pad.top - pad.bottom) / 2 + 100));
      for (const row of state.rows) {
        if (row.cinema && eye.facing(arrows[row.index] ||= arrow(row.place[2], row.place[3])) < seen) continue;
        const country = row.place[4] === COUNTRY;
        // From afar theaters are dots of their own, see paintSwarm().
        if (row.cinema && row.index !== selected && near < modelFrom(row)) continue;
        if (row.index !== selected) {
          // The fullest come first: nothing after this one can qualify, except the chosen town.
          if (row.count < least && !gold.has(row.index)) { if (selected === null && !gold.size) break; continue; }
          // A country is an area, not a spot: its name steps aside once single towns fill the screen.
          if (country && near > 6) continue;
          // So does a city as a whole once its quarters stand apart: 東京 makes room for 新宿 and 渋谷.
          if (near > WITHIN && wholeCity(row.index)) continue;
        }
        const v = onNow() ? apart(row.index, g.radius) : arrows[row.index] ||= arrow(row.place[2], row.place[3]), facing = eye.facing(v);
        // Close up as well: a town on the far side projects onto the same screen, straight through the Earth.
        if (facing < rim) continue;
        const [x, y] = eye.project(v, facing), bx = c.x + x, by = c.y + y;
        if (bx < -90 || by < -60 || bx > w + 90 || by > h + 100) continue;
        list.push({ row, country, away: Math.acos(Math.min(1, facing)) * 180 / Math.PI, bx, by });
      }
      return { w, h, zoom: near, c, g, eye, seen, list };
    }
    /* The zoom of the map is that of a flat map, where the far north is drawn many times too large: near the poles it is so low that
       the library would take the coarsest pictures. raise() has it take finer ones there, by this much. */
    const lostZoom = () => -Math.log2(Math.cos(Math.min(85.05, Math.abs(map.getCenter().lat)) * Math.PI / 180));
    /* How near the view is, the same in the far north as around Tokyo. */
    const nearness = () => map.getZoom() + Math.max(0, lostZoom() - 0.35);
    let seenFrom = '';
    /* The map also redraws while its tiles arrive; the overlay is only repainted when the view has moved. */
    function follow() {
      const c = map.getCenter(), box = map.getContainer(), pad = map.getPadding(), from = [c.lng, c.lat, map.getZoom(), box.clientWidth, box.clientHeight, pad.top, pad.bottom].join();
      if (from !== seenFrom || inMap()) { seenFrom = from; paint(); }
    }
    /* What lies further south lies on top. By its place on Earth, not on the screen: there the order changes all the time while the globe
       turns, and posters that overlap kept jumping in front of each other. */
    const southward = (a, b) => b.row.place[2] - a.row.place[2] || a.row.index - b.row.index;
    /* Posters and names go into the picture of the map: one screenful instead of two, whether the globe turns by itself or under a finger.
       Not among the stations, where the map has fewer dots than its names need. Without this pen the canvas over the map goes on as before. */
    let gliding;
    function glider() {
      if (sealed || railed && !spinning) return null;
      if (gliding === undefined) { try { gliding = turningPen(map.getCanvas().getContext('webgl2')); } catch { gliding = null; } }
      return gliding;
    }
    const inMap = () => !!glider();
    function paint() {
      if (!map) return;
      const canvas = $('#mapPins'), ratio = sharp();
      view = measure(); spots = view.list;
      const { w, h, zoom, c, g } = view;
      const glide = glider(), pen = glide || canvas.getContext('2d');
      main.classList.toggle('isTurning', !!glide);
      if (glide) glide.start(w, h, spinning && pace ? 2 : moving ? 4 : 999);
      else {
        if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
        pen.setTransform(ratio, 0, 0, ratio, 0, 0); pen.clearRect(0, 0, w, h);
      }
      const far = Math.max(0, Math.min(1, (4.4 - zoom) / 1.2));
      if (far) { const half = 300 * g.edge / 256; pen.globalAlpha = far; pen.drawImage(daylight(), c.x - half, c.y - half, half * 2, half * 2); pen.globalAlpha = 1; }
      advance();
      const standing = spots.filter(s => stage.get(s.row.index)?.here).sort((a, b) => (a.row.index === selected) - (b.row.index === selected) || isFirst(a.row) - isFirst(b.row) || southward(a, b));
      paintDots(pen);
      if (onCinemas()) { paintSwarm(pen); paintStops(pen, false); paintModels(pen); paintHere(pen); }
      for (const s of standing) paintTown(pen, s);
      const shownLands = isAbroad(zoom) ? abroad : [];
      for (const { v, land } of shownLands) if (!landNames.has(land)) landNames.set(land, { v, on: 0 });
      for (const [land, l] of landNames) {
        const up = l.up = shownLands.some(a => a.land === land); l.on = calm ? +up : Math.max(0, Math.min(1, l.on + (up ? 1 : -1) * tick / SOFT.name));
        if (!l.on) { landNames.delete(land); continue; }
        if (l.on < 1 || !up) restless = true;
        const face = view.eye.facing(l.v), [x, y] = view.eye.project(l.v, face);
        if (face > 0.2) { pen.globalAlpha = l.on; paintLabel(pen, landName(land), c.x + x, c.y + y, '500 11px', '#fff', false, SPACED); }
      }
      for (const s of onCinemas() ? inOrder(spots) : spots) {
        const a = stage.get(s.row.index);
        if (!a?.name) continue;
        pen.globalAlpha = a.name;
        const at = labelAt(s), name = captionOf(s.row, zoom);
        if (s.row.cinema) { paintCinema(pen, s, name, at); continue; }
        if (s.country) { paintLabel(pen, name, at.x, at.y, '500 11px', '#fff', false, SPACED); continue; }
        if (signs.has(s.row.index) || a.here) paintLabel(pen, name, at.x, at.y, onNow() ? '500 12px' : many() && s.row.index !== selected ? '600 12px' : '600 13px', '#fff', false, onNow() ? SPACED : 0);
        else paintLabel(pen, name, at.x, at.y, '500 11px', 'rgba(255,255,255,.88)');
      }
      pen.globalAlpha = 1;
      // 新宿 and 渋谷 are what one looks for first: the names of the large stations lie on top.
      if (railed) paintStops(pen, true);
      if (glide) { glide.end(); if (glide.missed) restless = true; }
      if (restless) animate();
    }
    const labelAt = s => (s.row.cinema ? { x: s.bx, y: s.by + 13 } : s.country ? { x: s.bx, y: s.by } : signs.has(s.row.index) || stage.get(s.row.index)?.here ? { x: s.bx, y: s.by + 11 } : { x: s.bx, y: s.by - 15 });
    /* A small model of a theater (scripts/render_theater_icons.py); its shape and colour stand for the chain. The plates above it
       carry the formats in the colours of 上映方式ガイド. */
    const models = {}, modelOf = key => (models[key] ||= (() => { const image = new Image(); image.src = at(`assets/map/theater/${key}.webp?v=4`); image.decode().then(() => { image.ready = true; animate(); }, () => {}); return image; })());
    const PLATES = { 'IMAX GT': [['#0b5cb8', '#06306a', '#020c22'], 'rgba(160,205,255,.75)'], 'IMAXレーザー': [['#1f86e0', '#0a66c2', '#084e99']], IMAX: [['#4aa3e8', '#2b86d4']], 'Dolby Cinema': [['#000', '#000'], 'rgba(255,255,255,.6)'],
      'ULTRA 4DX': [['#0e5d6e', '#0a2430'], '#48c8e0'], ScreenX: [['#1b1f3a', '#0a0c1a'], '#9fb4ff'], '4DX': [['#fff', '#fff'], '', '#000'], MX4D: [['#050608', '#050608'], 'rgba(75,184,245,.8)'], 'Dolby Atmos': [['#2a2d36', '#1a1c23'], 'rgba(255,255,255,.35)'],
      ULTIRA: [['#4f35b5', '#8a2f9a']], TCX: [['#3a4a66', '#25324a']], BESTIA: [['#a3741a', '#6e4a0c']], '轟音': [['#c4551c', '#7a2410']] };
    /* From afar a bubble says it in short, one word for a family, and leaves out the house brands of a single chain. */
    const SHORT = { 'IMAX GT': 'IMAX GT', 'IMAXレーザー': 'IMAX', IMAX: 'IMAX', 'Dolby Cinema': 'Dolby', 'ULTRA 4DX': 'ULTRA 4DX', ScreenX: 'ScreenX', '4DX': '4DX', MX4D: 'MX4D', 'Dolby Atmos': 'Atmos', ULTIRA: 'ULTIRA' };
    const roomy = row => view.zoom > 8.5 || row.index === selected;
    /* The chosen format first. From afar a bubble names the best two, so that many of them find room next to each other. */
    const platesOf = row => { const list = row.cinema[4], first = signOf(row); return !first ? [] : [first, ...list.filter(f => f !== first && (roomy(row) || SHORT[f]))].slice(0, view.zoom < 5.6 && row.index !== selected ? 2 : 9); };
    /* One speech bubble per theater whose tail points at it. Inside, every format has a plate of its own colour, in as many rows as they need. */
    const BUBBLE = { h: 18, gap: 1.5, pad: 1.5, tail: 6, edge: 6, most: 196 };
    const bubbleScale = row => (row.index === selected ? 1 : Math.round((0.64 + 0.2 * between(view.zoom, 5, 9) - 0.06 * (1 - between(view.zoom, 3.4, 5))) * 50) / 50);
    function bubbleOf(row) {
      const formats = platesOf(row);
      if (!formats.length) return null;
      const scale = bubbleScale(row), full = roomy(row), word = f => (full ? f : SHORT[f] || f), font = `700 11px ${FONT}`, { h, gap, pad, tail, edge, most } = BUBBLE; ruler.font = font;
      const lines = [[]]; let x = 0, broad = 0;
      for (const f of formats) {
        const w = Math.ceil(ruler.measureText(word(f)).width) + 12;
        if (x && x + w > most) { lines.push([]); x = 0; }
        lines.at(-1).push([f, x, w]); x += w; broad = Math.max(broad, x); x += gap;
      }
      // A shorter row is stretched to the full width, so that the rim is equally thin all around.
      for (const line of lines) { const more = (broad - line.at(-1)[1] - line.at(-1)[2]) / line.length; line.forEach((part, n) => { part[1] += more * n; part[2] += more; }); }
      const w = broad + pad * 2, tall = lines.length * (h + gap) - gap + pad * 2;
      const c = stamp(`bubble|${formats.join()}|${full}|${scale}`, (w + edge * 2) * scale, (tall + tail + edge * 2) * scale, sharp(), p => {
        p.scale(scale, scale);
        const x0 = edge, y0 = edge, x1 = x0 + w, y1 = y0 + tall, mid = x0 + w / 2, q = 6.5;
        p.beginPath(); p.moveTo(x0 + q, y0); p.arcTo(x1, y0, x1, y1, q); p.arcTo(x1, y1, x0, y1, q); p.lineTo(mid + 6, y1); p.lineTo(mid + 1, y1 + tail - 0.6); p.quadraticCurveTo(mid, y1 + tail, mid - 1, y1 + tail - 0.6); p.lineTo(mid - 6, y1); p.arcTo(x0, y1, x0, y0, q); p.arcTo(x0, y0, x1, y0, q); p.closePath();
        p.shadowColor = 'rgba(4,12,24,.5)'; p.shadowBlur = 5 * sharp(); p.shadowOffsetY = 1 * sharp(); p.fillStyle = '#fff'; p.fill(); p.shadowColor = 'transparent';
        p.font = font; p.textBaseline = 'middle'; p.textAlign = 'left';
        lines.forEach((line, n) => {
          const y = y0 + pad + n * (h + gap), left = x0 + pad;
          for (const [f, at, size] of line) {
            const [fill, rim, ink = '#fff'] = PLATES[f], tone = p.createLinearGradient(left + at, y, left + at + h * 0.5, y + h); fill.forEach((t, k) => tone.addColorStop(k / (fill.length - 1), t));
            const plate = by => { p.beginPath(); if (p.roundRect) p.roundRect(left + at + by, y + by, size - by * 2, h - by * 2, 5 - by); else p.rect(left + at + by, y + by, size - by * 2, h - by * 2); };
            p.fillStyle = tone; plate(0); p.fill();
            // On the white of the bubble only the white plate needs a rim.
            if (ink !== '#fff') { p.strokeStyle = '#8a8f98'; p.lineWidth = 1; plate(0.5); p.stroke(); }
            const tx = left + at + (size - p.measureText(word(f)).width) / 2, ty = y + h / 2 + 0.5;
            if (f === 'MX4D') { p.fillStyle = '#4bb8f5'; p.fillText('MX', tx, ty); const part = p.measureText('MX').width; p.fillStyle = '#fff'; p.fillText('4D', tx + part, ty); } else { p.fillStyle = ink; p.fillText(word(f), tx, ty); }
          }
        });
      });
      // `high` is the height above the theater, `broad` the width without the room for the shadow.
      return { c, edge: edge * scale, high: (tall + tail) * scale, broad: w * scale };
    }
    /* Every theater stands on the map at every distance: tiny from afar, growing on the way in. */
    const SIZES = [[2, 5], [3.95, 10], [5.5, 14], [7.5, 19], [10, 26], [12.3, 42]];
    const sizeAt = zoom => { const n = SIZES.findIndex(([z]) => zoom < z); if (n <= 0) return SIZES[n < 0 ? SIZES.length - 1 : 0][1]; const [a, from] = SIZES[n - 1], [b, to] = SIZES[n]; return from + (to - from) * (zoom - a) / (b - a); };
    // A small theater is drawn smaller than a multiplex.
    const modelSize = row => (row.index === selected ? Math.max(36, sizeAt(view.zoom) * 1.3) : sizeAt(view.zoom)) * (row.cinema[6] === 'mini' || row.cinema[6] === 'other' ? 0.8 : 1);
    const inOrder = list => [...list].sort((a, b) => (a.row.index === selected) - (b.row.index === selected) || !!a.row.cinema[4].length - !!b.row.cinema[4].length || southward(a, b));
    /* From afar every theater is a dot in the colour of its chain: tens of thousands of them, so their places lie in plain arrays by colour
       and are put on the screen without any object in between. Japan, where the formats are known, turns into models earlier. */
    const MODELS = { home: 3.4, world: 5.3 };
    /* One with a large format stands there as early abroad as in Japan: its bubble has to point at something. */
    const modelFrom = row => (row.cell === undefined || row.cinema[4].length ? MODELS.home : MODELS.world);
    let swarm = [];
    function gather() {
      const groups = new Map();
      for (const row of cinemaRows()) { const key = `${row.cell === undefined ? 'home' : 'world'}|${row.cinema[6]}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(row); }
      // The large plain groups lie below, the chains on top.
      const plain = key => (/\|(other|mini|plex)$/.test(key) ? 0 : 1);
      swarm = [...groups].sort(([a], [b]) => plain(a) - plain(b)).map(([key, rows]) => {
        const at = new Float32Array(rows.length * 3);
        rows.forEach((row, n) => at.set(arrows[row.index] ||= arrow(row.place[2], row.place[3]), n * 3));
        const [where, kind] = key.split('|');
        return { from: MODELS[where], tint: kindOf(kind).tint, kind, rows, at };
      });
    }
    /* Calls `found` with every dot in view. */
    function eachDot(group, found) {
      const [x, y, z, ex, ey, nx, ny, nz, radius, distance] = view.eye.axes, rim = Math.cos(horizon(view.g.reach) * Math.PI / 180), { c, w, h } = view, { at } = group;
      for (let n = 0; n < at.length; n += 3) {
        const a = at[n], b = at[n + 1], d = at[n + 2], face = a * x + b * y + d * z;
        if (face < rim) continue;
        const k = radius * distance / (distance + radius * (1 - face)), px = c.x + (a * ex + b * ey) * k, py = c.y - (a * nx + b * ny + d * nz) * k;
        if (px > -6 && py > -6 && px < w + 6 && py < h + 6) found(px, py, n / 3);
      }
    }
    const dotOf = zoom => Math.max(0.9, 0.9 + (zoom - 1.4) * 0.55);
    function paintSwarm(pen) {
      const size = dotOf(view.zoom) + (state.format ? 0.8 : 0);
      for (const group of swarm) {
        const alpha = 1 - between(view.zoom, group.from + 0.1, group.from + 0.45);
        if (alpha <= 0) continue;
        pen.globalAlpha = alpha;
        if (size < 1.5) { pen.fillStyle = group.tint; eachDot(group, (x, y) => pen.fillRect(x - size, y - size, size * 2, size * 2)); continue; }
        const step = Math.round(size * 4) / 4, bead = stamp(`swarm|${group.tint}|${step}`, step * 2 + 2, step * 2 + 2, sharp(), p => { const m = step + 1; p.beginPath(); p.arc(m, m, step + 0.6, 0, 7); p.fillStyle = 'rgba(4,12,24,.45)'; p.fill(); p.beginPath(); p.arc(m, m, step, 0, 7); p.fillStyle = group.tint; p.fill(); });
        eachDot(group, (x, y) => pen.drawImage(bead, x - bead.w / 2, y - bead.h / 2, bead.w, bead.h));
      }
      pen.globalAlpha = 1;
    }
    /* The dot under a finger: too small to open, so the globe comes closer there. */
    function dotAt(x, y) {
      let best = null, near = 20;
      for (const group of swarm) if (view.zoom < group.from + 0.3) eachDot(group, (px, py, n) => { const far = Math.hypot(px - x, py - y); if (far < near) { near = far; best = group.rows[n]; } });
      return best;
    }
    /* All models, back to front, those with a large format on top. Each is scaled down once per size and then only moved, so that hundreds of them stay light. */
    function paintModels(pen) {
      const { reach } = view.g;
      for (const s of inOrder(spots)) {
        const model = modelOf(s.row.cinema[6]), from = modelFrom(s.row), alpha = Math.min(1, (reach * 0.94 - s.away) / (reach * 0.25)) * (s.row.index === selected ? 1 : between(view.zoom, from, from + 0.35));
        if (!model.ready || alpha <= 0.01) continue;
        const [broad, tall] = modelBox(s.row), w = Math.max(4, Math.round(broad)), h = w * model.naturalHeight / model.naturalWidth;
        const small = stamp(`model|${s.row.cinema[6]}|${w}`, w, h, sharp(), p => { p.imageSmoothingQuality = 'high'; p.drawImage(model, 0, 0, w, h); });
        pen.globalAlpha = alpha; pen.drawImage(small, s.bx - broad / 2, s.by - tall * 0.9, broad, tall);
      }
      pen.globalAlpha = 1;
    }
    /* Where the visitor stands: known only after a tap on the button, kept in this page alone and sent nowhere. */
    let here = null;
    function paintHere(pen) {
      if (!here) return;
      const v = arrow(here.lat, here.lng), face = view.eye.facing(v);
      if (face < 0.2) return;
      const [x, y] = view.eye.project(v, face), spot = stamp('here', 34, 34, sharp(), p => { for (const [size, fill] of [[16, 'rgba(10,132,255,.22)'], [9, '#fff'], [6.5, '#0a84ff']]) { p.fillStyle = fill; p.beginPath(); p.arc(17, 17, size, 0, 7); p.fill(); } });
      pen.globalAlpha = 1; pen.drawImage(spot, view.c.x + x - 17, view.c.y + y - 17, 34, 34);
    }
    const kmTo = row => angle(here.lng, here.lat, row.place[3], row.place[2]) * 111.195;
    const farText = km => (km < 1 ? `${Math.max(10, Math.round(km * 100) * 10)}m` : km < 20 ? `${km.toFixed(1)}km` : `${Math.round(km)}km`);
    const nearest = () => cinemaRows().map(row => [kmTo(row), row]).sort((a, b) => a[0] - b[0]);
    let hush = 0;
    const tell = text => { say(text); clearTimeout(hush); hush = setTimeout(() => say(''), 5000); };
    function locate() {
      if (!root.navigator.geolocation) { tell(T('この端末では現在地を取得できません。')); return; }
      say(T('現在地を確認しています…'));
      root.navigator.geolocation.getCurrentPosition(({ coords }) => {
        say('');
        if (!onCinemas()) return;
        here = { lat: coords.latitude, lng: coords.longitude };
        const [first] = nearest();
        if (first) openCinema(first[1].index, true, true);
      }, e => tell(T(e.code === 1 ? '位置情報が許可されていません。端末の設定をご確認ください。' : '現在地を取得できませんでした。')), { maximumAge: 60000, timeout: 10000 });
    }
    /* Width and height of the drawn model: its picture is cut to its outline. */
    const modelBox = row => { const m = modelOf(row.cinema[6]), size = modelSize(row), most = m.ready ? Math.max(m.naturalWidth, m.naturalHeight) : 1; return m.ready ? [size * m.naturalWidth / most, size * m.naturalHeight / most] : [size, size]; };
    /* What a theater takes up on the screen: the model stands on its place, the plates above it, the name below. */
    function cinemaBox(s, half) {
      const [broad, tall] = modelBox(s.row), bubble = bubbleOf(s.row), wide1 = Math.max(broad / 2, bubble ? bubble.broad / 2 : 0, shownName(s.row) ? half : 0) + 2;
      return [s.bx - wide1, s.by - tall * 0.9 - (bubble ? bubble.high : 2), s.bx + wide1, s.by + (shownName(s.row) ? 24 : 6)];
    }
    /* The bubble and the name find their room separately: a bubble stays even where the name would run into a neighbour. */
    let titled = new Set();
    const shownName = row => titled.has(row.index) || row.index === selected;
    function cinemaParts(s, half, at) {
      const bubble = bubbleOf(s.row), [, tall] = modelBox(s.row), parts = [];
      if (bubble) parts.push({ ...at, half: bubble.broad / 2, bubble: true, plate: [s.bx - bubble.broad / 2, s.by - tall * 0.9 - bubble.high, s.bx + bubble.broad / 2, s.by - tall * 0.9], box: [s.bx - bubble.broad / 2, s.by - tall * 0.9 - bubble.high, s.bx + bubble.broad / 2, s.by + 1] });
      if (view.zoom > 8 || s.row.index === selected) parts.push({ ...at, title: true, box: [s.bx - half, s.by + 4, s.bx + half, s.by + 22] });
      return parts;
    }
    function paintCinema(pen, s, name, at) {
      const on = s.row.index === selected, [, tall] = modelBox(s.row), bubble = bubbleOf(s.row), a = stage.get(s.row.index).name, grow = 0.6 + 0.4 * spring(a), foot = s.by - tall * 0.9 + 1;
      pen.save(); pen.translate(s.bx, foot); pen.scale(grow, grow); pen.translate(-s.bx, -foot);
      if (bubble) pen.drawImage(bubble.c, crisp(s.bx - bubble.c.w / 2), crisp(foot - bubble.high - bubble.edge), bubble.c.w, bubble.c.h);
      pen.restore();
      if (shownName(s.row)) paintLabel(pen, name, at.x, at.y, on ? '600 13px' : railed ? '600 11px' : '500 11px', railed ? '#14181f' : '#fff', railed);
    }
    /* Buttons for keyboards and screen readers. They are moved a few times a second, not with every frame. */
    function buttonFor(s) {
      const { row } = s, name = placeName(row.place), text = row.cinema ? [name, ...row.cinema[4]].join(' ') : `${name} ${onNow() ? nameOf(row.films[0]) : works(row.count)}`;
      let button = pins.get(row.index);
      if (!button) {
        button = doc.createElement('button'); button.type = 'button'; button.className = 'mapPin';
        button.innerHTML = `<span class="pinName">${E(name)}</span>`;
        button.addEventListener('click', () => openPlace(row.index));
        $('#mapButtons').append(button); pins.set(row.index, button);
      }
      if (button.ariaLabel !== text) button.setAttribute('aria-label', text);
      button.style.transform = `translate(${Math.round(s.bx) - 22}px,${Math.round(s.by) - (s.country ? 22 : 38)}px)`;
    }
    /* Chooses which places are named; runs a few times a second, not on every frame. */
    function draw() {
      frame = 0;
      if (!map) return;
      main.classList.toggle('isFar', map.getZoom() < 4.6);
      $('#mapSource').hidden = railed || map.getZoom() < NEAR;
      onRails();
      const now = measure(), widthOf = text => Math.min(150, [...text].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 13 : 7.5), 0)) / 2 + 6, wideName = s => widthOf(captionOf(s.row, now.zoom));
      const front = rows => { const at = rows.findIndex(s => s.row.index === selected); if (at > 0) rows.unshift(...rows.splice(at, 1)); return rows; };
      const head = headed(), controls = [0, -999, wide.matches ? 424 : now.w, head + (wide.matches ? 160 : onNow() ? 8 : 60)], era = onNow() ? [0, 0, 0, 0] : onCinemas() ? (now.zoom > NEAR - 0.3 && !railed ? [now.w - 250, 0, now.w, head + 142] : [0, 0, 0, 0]) : [0, 0, wide.matches ? 0 : 116, head + 98], foot = onCinemas() ? (covered() ? [0, 0, 0, 0] : [now.w / 2 - 176, now.h - 68, now.w / 2 + 176, now.h]) : $('#mapList').hidden ? [0, 0, 0, 0] : [now.w / 2 - 176, now.h - 72, now.w / 2 + 176, now.h], floor = now.h - covered();
      // Signs first, for the fullest towns with room around them; then names for as many of the others as fit.
      const lots = many(), strewn = lots && !onNow(), least = onNow() || state.film !== null || state.kind !== 'all' ? 1 : now.zoom < 3 ? (state.era ? 3 : 8) : now.zoom < 5 ? (state.era ? 2 : 4) : 1;
      // Only the best-known towns in view compete for a poster; preparing a hand for hundreds would hold up the movement.
      // While the globe turns by itself, what comes to the front gets its poster first; 公開中 has rules of its own.
      const turning = spinning && !lots;
      let room = onNow() ? 999 : strewn ? 320 : turning ? 220 : 90;
      /* While a finger turns the globe, what stands stays: it goes only when it leaves the view or another stands in the same spot, and it may
         pass beneath the buttons. New ones join only in free room well inside the view while it moves slowly, or once it rests. */
      const loose = !still(), holds = index => loose && signs.has(index), calls = index => loose && named.has(index) && (lots || !signs.has(index)), rush = loose && state.film === null && (!moving || flying || speed.across > 320 || Math.abs(speed.in) > 0.5);
      const inset = ({ box, ...s }, by) => ({ ...s, box: [box[0] + by, box[1] + by, box[2] - by, box[3] - by] }), boxOf = s => s.box || [s.x - s.half, s.y - 10, s.x + s.half, s.y + 10];
      const settle = (list, held, limit, solid, fixed, by) => {
        const all = list.map(s => ({ ...s, box: boxOf(s) })), stay = declutter(all.filter(held).map(s => inset(s, by)), limit, solid), kept = new Set(stay);
        return [...kept, ...rush ? [] : declutter(all.filter(s => !held(s)), limit - kept.size, [...fixed, ...solid, ...stay.map(s => inset(s, -by).box)])];
      };
      // A poster that rises on the way does not push away a name that is being read.
      const spoken = !loose || lots || turning ? [] : [...now.list.filter(s => calls(s.row.index)).map(s => boxOf({ ...labelAt(s), half: wideName(s) })),
        ...[...landNames].filter(([, l]) => l.up).map(([land, l]) => { const [x, y] = now.eye.project(l.v, now.eye.facing(l.v)); return boxOf({ x: now.c.x + x, y: now.c.y + y, half: widthOf(landName(land)) }); })];
      const able = now.list.filter(s => !s.country && (holds(s.row.index) && s.bx > -80 && s.bx < now.w + 80 && s.by > -50 && s.by < floor + 95 || s.by > 60 && s.bx > 12 && s.bx < now.w - 12 && s.by < floor - (s.row.index === selected ? 0 : 30) && s.row.count >= least && (s.row.index === selected || state.film !== null || room-- > 0)) && coversOf(s.row).length), considered = new Set(able.map(s => s.row.index));
      for (const index of [...hands.keys()]) if (!considered.has(index)) hands.delete(index);
      for (const s of able) if (!lots || s.row.index === selected) deal(s.row);
      const board = front(able.map(s => { if (lots) { const { w, h } = signSize(s); return { ...s, box: [s.bx - w * 0.34, s.by - POLE - h * 0.72, s.bx + w * 0.34, s.by - POLE] }; } const b = signAt({ ...s, half: wideName(s) }).box; return { ...s, box: [b[0] - 8, b[1] - 6, b[2] + 8, b[3] + 6] }; }));
      // A poster stands whole on the screen and on the face of the globe, never out in space.
      const taken = new Set(), once1 = s => { if (lots || !isAbroad(now.zoom) || s.row.index === selected) return true; const land = landOf(s.row); if (land >= 0 && taken.has(land)) return false; taken.add(land); return true; };
      // A town that already shows its posters keeps them unless a much fuller one needs the room: otherwise every small move dealt anew.
      const weight = new Map(board.map(x => [x, (x.row.rank ?? x.row.count) * (turning ? Math.max(0.05, 1 - x.away / now.g.reach) ** 2 * (signs.has(x.row.index) ? 4 : 1) : x.row.rank && !holds(x.row.index) ? 1 : holds(x.row.index) || lots && now.zoom >= (signs.get(x.row.index)?.from ?? 99) || Math.abs((signs.get(x.row.index)?.from ?? 99) - now.zoom) < 0.7 ? 1e6 : signs.has(x.row.index) ? 3 : 1)]));
      const disc = now.g.edge, onDisc = s => { const { w, h } = signSize(s), x = Math.abs(s.bx - now.c.x) + w * 0.3, top = now.c.y - s.by + POLE + h * 0.8; return top <= 0 || Math.hypot(x, top) < disc; };
      const whole = board.sort((x, y) => (y.row.index === selected) - (x.row.index === selected) || weight.get(y) - weight.get(x)).filter(s => s.row.index === selected || state.film !== null || (holds(s.row.index) ? s.away < now.g.reach * (lots ? 0.95 : turning ? 0.72 : 0.86) : s.box[0] > (loose ? 6 : -4) && s.box[2] < now.w + (loose ? -6 : 4) && s.away < now.g.reach * (lots ? (loose ? 0.84 : 0.9) : turning ? 0.66 : loose ? 0.62 : 0.72)))
        .filter(s => !lots || s.row.index === selected || onDisc(s)).filter(once1);
      const chosen = whole.filter(s => s.row.index === selected), raised = onNow() ? whole : [...chosen, ...settle(whole.filter(s => !chosen.includes(s)), s => !turning && holds(s.row.index), state.film !== null ? 40 : lots ? (wide.matches ? 130 : 72) : wide.matches ? 14 : now.zoom > WITHIN || selected === null ? 9 : 5, chosen.map(s => s.box), [controls, era, foot, ...spoken], lots ? 2 : 12)], up = new Set(raised.map(s => s.row.index)), used = new Set();
      for (const index of [...signs.keys()]) if (!up.has(index)) signs.delete(index);
      for (const { row } of raised) {
        const covers = coversOf(row), old = signs.get(row.index), path = old && covers.includes(old.path) ? old.path : covers.find(c => !used.has(c)) || covers[0];
        used.add(path);
        if (old?.path !== path) { print(path); signs.set(row.index, { path, from: old?.from ?? now.zoom }); }
      }
      if (lots) fanOut(raised, now, [controls, era, foot]);
      // Countries are named once the view is close enough to tell them apart, small towns only once there is room for them.
      abroad = [];
      if (isAbroad(now.zoom)) {
        const shown = new Set(strewn ? [] : raised.map(s => landOf(s.row))), edgeOf = part => Math.cos(now.g.reach * part * Math.PI / 180), rim = edgeOf(loose ? 0.6 : 0.72), far = edgeOf(0.86);
        const free = lands.flatMap(([, , lat, lng, rank], land) => {
          const held = loose && landNames.get(land)?.up;
          if (!held && rank > (now.zoom < 2 ? 3 : 5)) return [];
          const v = arrow(lat, lng), face = now.eye.facing(v);
          if (shown.has(land) || face < (held ? far : rim)) return [];
          const [x, y] = now.eye.project(v, face), half = widthOf(landName(land)) * 0.9 + 6, side = half + (loose ? 20 : 0);
          return !held && (now.c.y + y > floor - 12 || now.c.x + x < side || now.c.x + x > now.w - side) ? [] : [{ x: now.c.x + x, y: now.c.y + y, half, v, land, held }];
        });
        abroad = settle(free, s => s.held, wide.matches ? 16 : 7, raised.map(s => s.box), [controls, era, foot], 7);
      }
      const rest = isAbroad(now.zoom) ? [] : front(now.list.filter(s => up.has(s.row.index) === lots && (!s.row.cinema || view && (platesOf(s.row).length || view.zoom > 8 || s.row.index === selected)) && (calls(s.row.index) && (now.zoom > 4 || s.away < 62) || labelAt(s).y < floor - 12 && (now.zoom > 4 || s.away < 55 || s.row.index === selected) && (s.row.index === selected || lots || state.film !== null || state.kind !== 'all' || (s.country ? now.zoom > 3.2 : s.row.count >= (now.zoom < 4.5 ? 40 : now.zoom < 6.5 ? 5 : 1))))).flatMap(s => { const half = strewn ? wideName(s) - 7 : wideName(s) + 6, at = { ...labelAt(s), half, row: s.row }; return s.row.cinema ? cinemaParts(s, half, at) : [at]; }).sort((a, b) => (b.row.index === selected) - (a.row.index === selected) || !!b.bubble - !!a.bubble).filter(s => s.row.index === selected || calls(s.row.index) || s.x - s.half > (loose ? 16 : -4) && s.x + s.half < now.w + (loose ? -16 : 4)));
      /* Bubbles may cover each other in part: only the middle of each has to stay free, so that what it says can still be read. Names keep clear. */
      const core = s => { const [l, t, r, b] = s.box; return { ...s, whole: s.box, box: [l + (r - l) * 0.36, t + (b - t) * 0.16, r - (r - l) * 0.36, t + (b - t) * 0.42] }; };
      const bubbles = settle(rest.filter(s => s.bubble).map(core), s => calls(s.row.index), wide.matches ? 260 : 140, [], [], 1);
const models1 = railed ? now.list.filter(s => s.row.cinema).map(s => { const [broad, tall] = modelBox(s.row); return [s.bx - broad / 2, s.by - tall * 0.9, s.bx + broad / 2, s.by]; }) : [];
      const terminals = stopsIn(now, [controls, era, foot, ...bubbles.map(s => s.plate)], true, models1);
      const fitting = [...bubbles, ...settle(rest.filter(s => !s.bubble), s => calls(s.row.index), onNow() ? 80 : strewn ? (wide.matches ? 90 : 48) : onCinemas() ? (wide.matches ? 80 : 44) : wide.matches ? 12 : now.zoom > WITHIN ? 9 : 4, [...strewn ? [] : raised.map(s => s.box), ...bubbles.map(s => s.whole), ...terminals.map(t => t.box)], [controls, era, foot], strewn ? 1 : 7)];
      named = new Set([...up, ...fitting.map(s => s.row.index)]); titled = new Set(fitting.filter(s => s.title).map(s => s.row.index));
      // Names of countries go under their posters where there is room; a poster answers to a touch and to the keyboard without one, too.
      if (lots) named = new Set(fitting.map(s => s.row.index));
      // Names of stations take what room the theaters leave.
      calling = [...terminals, ...stopsIn(now, [controls, era, foot, ...terminals.map(t => t.box), ...bubbles.map(s => s.whole), ...fitting.filter(s => s.title).map(s => s.box), ...models1], false)];
      for (const [index, button] of pins) if (!named.has(index) && !up.has(index)) { button.remove(); pins.delete(index); }
      for (const s of now.list) if (named.has(s.row.index) || up.has(s.row.index)) buttonFor(s);
      animate();
    }
    const queue = () => { if (!frame) frame = root.requestAnimationFrame(draw); };
    /* ---------- 映画館 ----------
       The second layer of the same globe. Theaters stand behind the settings in data.places, so everything that draws,
       moves and answers a touch works for them as well; a row with `cinema` tells them apart. */
    let cinemas = null, settingCount = Infinity;
    const onCinemas = () => state.layer === 'cinema' && state.film === null && !!cinemas;
    const settings = () => (settingData.places.length > settingCount ? settingData.places.slice(0, settingCount) : settingData.places);
    const FORMATS = { imax: ['IMAX GT', 'IMAXレーザー', 'IMAX'], dolby: ['Dolby Cinema'], atmos: ['Dolby Atmos'], screenx: ['ScreenX', 'ULTRA 4DX'], '4d': ['ULTRA 4DX', '4DX', 'MX4D'], ultira: ['ULTIRA'], tcx: ['TCX'], loud: ['轟音'], bestia: ['BESTIA'] };
    /* 凡例: which model is which chain. The plates of the formats carry their own names. */
    const KINDS = { toho: ['TOHOシネマズ', '#3b4bb0'], aeon: ['イオンシネマ', '#d23aa6'], united: ['ユナイテッド・シネマ', '#2a97dd'], movix: ['MOVIX・ピカデリー', '#f0761e'], 109: ['109シネマズ', '#e03243'], tjoy: ['T・ジョイ', '#1bb384'], sunshine: ['シネマサンシャイン', '#f2b92a'],
      plex: ['そのほかのシネコン', '#98a2b0'], mini: ['小さめの映画館', '#f4ead6'], other: ['規模の分からない映画館', '#c9a987'] };
    const kindOf = key => { const [label, tint] = KINDS[key] || KINDS.other; return { label: T(label), tint }; };
    const plateHtml = f => `<span class="plate" data-format="${E(f)}">${f === 'MX4D' ? '<b>MX</b>4D' : E(f)}</span>`;
    /* The key to the colours is open from the start, as the colours say little without it, and stays closed once it was closed. */
    let keyed = true, explained = '';
    /* Only the chains in view are explained, the most frequent first: a list of all the world's chains would help nobody. */
    function explain() {
      if (!view || !swarm.length) return;
      const count = new Map();
      // What lies in the middle counts most: over Japan the chains of Korea at the edge come last.
      const middle = [view.c.x, view.c.y], wide1 = Math.max(view.w, view.h) * 0.22;
      for (const group of swarm) { let n = 0; eachDot(group, (x, y) => { n += Math.exp(-((x - middle[0]) ** 2 + (y - middle[1]) ** 2) / (wide1 * wide1)); }); if (n > 0.02) count.set(group.kind, (count.get(group.kind) || 0) + n * (group.from === MODELS.home ? 8 : 1)); }
      const all = [...count.values()].reduce((a, b) => a + b, 0), plain = ['plex', 'mini', 'other'], chains = [...count].filter(([kind]) => !plain.includes(kind)).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([kind]) => kind), list = [...chains, ...plain.filter(kind => count.get(kind) > all * 0.06)];
      const box = $('#mapLegend'), key = list.join();
      if (!list.length || key === explained) return;
      explained = key;
      // One short list: the last entries say themselves which kind of theater they are.
      box.innerHTML = `<ul class="legendChains">${list.map(kind => `<li><img src="${at(`assets/map/theater/${kind}.webp?v=4`)}" alt=""><span>${E(kindOf(kind).label)}</span></li>`).join('')}</ul>`;
    }
    function legend(on) {
      const box = $('#mapLegend');
      if (on) explain();
      box.hidden = !on; $('#mapKey').setAttribute('aria-expanded', String(on));
    }
    const cinemaRows = () => cinemas.filter(r => !state.format || r.cinema[4].some(f => FORMATS[state.format].includes(f)));
    /* The word on the sign: the chosen format, otherwise the first one the theater has. */
    const signOf = ({ cinema: [, , , , formats] }) => (state.format ? formats.find(f => FORMATS[state.format].includes(f)) : formats[0]);
    let cinemaRead = null;
    const readCinemas = () => (cinemaRead ||= json('data/movie-map-theaters.json?v=20270101kinds').then(d => {
      settingCount = settingData.places.length;
      cinemas = d.theaters.map((cinema, i) => {
        const [name, lat, lng, , formats] = cinema, index = settingCount + i, place = [name, name, lat, lng, 2, 1, [], []];
        settingData.places.push(place);
        // Theaters with a large format come first wherever room is short.
        return { index, place, films: [], more: [], count: formats.length ? 9000 - i : 1000 - i, cinema };
      });
    }).catch(e => { cinemaRead = null; throw e; }));
    /* The rest of the world, after Japan. One file holds where the theaters stand and whose they are; their names come by region,
       once the view is close enough to read them. */
    let worldRead = null, regions = [];
    const readWorld = () => (worldRead ||= json('data/world-theaters.json?v=20270102formats').then(d => {
      for (const [key, label, tint] of d.chains) KINDS[key] = [label, tint];
      const codes = [...d.kinds], first = cinemas.length; let n = 0, lat = 0, lng = 0;
      regions = d.regions.map(([key, size]) => { const from = first + n; 
        for (let end = n + size; n < end; n++) {
          lat += d.at[n * 2]; lng += d.at[n * 2 + 1];
          const index = settingCount + cinemas.length, place = ['', '', lat / 1e4, lng / 1e4, 2, 1, [], []];
          settingData.places.push(place);
          cinemas.push({ index, place, films: [], more: [], count: 400, cell: regions.length, cinema: ['', lat / 1e4, lng / 1e4, '', [], '', codes[d.who.charCodeAt(n) - 48]] });
        }
        return { key, from, size };
      });
      // One with a large format comes first where room is short, after those of Japan.
      for (const [format, list] of Object.entries(d.formats)) for (const i of list) { const row = cinemas[first + i]; row.cinema[4].push(format); row.count = 5000; }
      let cell = 0; for (const { from, size } of regions) { for (let i = from; i < from + size; i++) cinemas[i].cell = cell; cell += 1; }
      if (onCinemas()) { gather(); refresh(); explain(); browseNames(); }
    }).catch(e => { worldRead = null; throw e; }));
    const named1 = new Map();
    const readNames = cell => once(named1, cell, () => json(`data/world-theaters/${regions[cell].key}.json?v=20270102formats`).then(list => {
      list.forEach(([name, ja, en, country, site], i) => {
        const row = cinemas[regions[cell].from + i]; row.place[0] = ja || name; row.place[1] = en || name;
        row.cinema[0] = name; row.cinema[3] = country; row.cinema[5] = site || '';
        pins.get(row.index)?.remove(); pins.delete(row.index);
      });
      queue();
    }));
    /* The names of the regions in view, once they can be shown. */
    function browseNames() {
      if (!onCinemas() || !map || !view || view.zoom < 7) return;
      for (const cell of new Set(spots.map(s => s.row.cell))) if (cell !== undefined) readNames(cell).catch(() => {});
    }
    let countries = null;
    const countryName = code => { try { return (countries ||= new Intl.DisplayNames([english ? 'en' : 'ja'], { type: 'region' })).of(code); } catch { return ''; } };
    /* ---------- 公開中 ----------
       What is in cinemas now, country by country (scripts/build_world_now.py). Where the number one of a recent weekend is known, that film
       stands on the globe in a golden frame; elsewhere a film does that is in cinemas there, and nothing on the page calls it a number one. */
    let nowRead = null, world = null, common = -1;
    const readNow = () => (nowRead ||= json(`data/world-now.json?v=${new Date().toISOString().slice(0, 10)}`).then(d => {
      const list = d.films.map(([id, title, year, path, votes, score, en]) => [id, title, String(year), path, votes, [], score, en || title, path]);
      const places = d.places.map(([ja, en, lat, lng, top, day, shown]) => Object.assign([ja, en, lat, lng, 2, shown.length, [], []], { top, day, shown }));
      places.forEach(({ shown }, index) => shown.forEach(n => list[n][5].push(index)));
      // What most countries have in common: a country with another film goes first where posters crowd.
      const count = new Map(); for (const { top } of places) count.set(top, (count.get(top) || 0) + 1);
      common = [...count].sort((a, b) => b[1] - a[1])[0][0];
      return (world = { films: list, data: { generated_at: d.generated_at, places, covers: {}, part: 250 } });
    }).catch(e => { nowRead = null; throw e; }));
    /* One film for every country, and no country left out: where many lie close together their posters move apart, just far enough for half of
       each to show, and back to their places as one comes nearer. Worked out once for every half step of the zoom, in between it glides. */
    const places1 = new Map();
    function spread(level) {
      if (places1.has(level)) return places1.get(level);
      const radius = 2 ** (level / 2), degree = 180 / Math.PI / radius, w = nowSize(Math.log2(radius * 2 * Math.PI / 512)) + 4, wide1 = w * 0.62 * degree, high = w * 0.86 * degree;
      const home = data.places.map(p => [p[2], p[3]]), at = home.map(p => [...p]), cos = lat => Math.max(0.2, Math.cos(lat * Math.PI / 180));
      for (let round = 0; round < 90; round++) {
        for (let i = 0; i < at.length; i++) for (let k = i + 1; k < at.length; k++) {
          const a = at[i], b = at[k], y = (b[0] - a[0]) / high;
          if (Math.abs(y) >= 1) continue;
          const c = cos((a[0] + b[0]) / 2), x = (((b[1] - a[1]) % 360 + 540) % 360 - 180) * c / wide1, far = Math.hypot(x, y);
          if (far >= 1) continue;
          const push = (1 - far) / 2 * 0.6, dx = far > 1e-6 ? x / far : 1, dy = far > 1e-6 ? y / far : 0;
          a[0] -= dy * push * high; b[0] += dy * push * high; a[1] -= dx * push * wide1 / c; b[1] += dx * push * wide1 / c;
        }
        for (let i = 0; i < at.length; i++) { at[i][0] += (home[i][0] - at[i][0]) * 0.03; at[i][1] += (home[i][1] - at[i][1]) * 0.03; at[i][0] = Math.max(-80, Math.min(80, at[i][0])); }
      }
      const found = at.map(([lat, lng]) => arrow(lat, lng)); places1.set(level, found);
      return found;
    }
    function apart(index, radius) {
      const step = Math.log2(radius) * 2, low = Math.floor(step), part = step - low, a = spread(low)[index], b = spread(low + 1)[index], v = a.map((n, i) => n + (b[i] - n) * part), size = Math.hypot(...v);
      return v.map(n => n / size);
    }
    const dayName = day => { const d = new Date(day); return english ? d.toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; };
    /* Another set of places takes the stage: nothing counted by the old numbers may stay. */
    function swap(next, list) {
      if (data === next) return;
      data = next; films = list; gold = new Map(); main.classList.toggle('hasGold', false);
      arrows.length = 0; quarters.clear(); named = new Set(); spots = [];
      for (const button of pins.values()) button.remove();
      pins.clear();
    }
    const views = {};
    /* The first look at this layer: the globe turns once past America and Europe and comes to rest at Japan, so that one has seen what the
       others watched before seeing what Japan did. A finger on the globe stops it. */
    const HOMEWARD = { center: [122, 33], zoom: wide.matches ? 2 : 1.3 };
    let aimed = false; // the address names a country or a film: no tour then
    function homeward() {
      if (calm) { map.jumpTo({ ...HOMEWARD, padding: padding() }); return; }
      map.jumpTo({ center: [-52, 22], zoom: HOMEWARD.zoom, padding: padding() });
      setTimeout(() => { if (onNow() && state.place === null && state.film === null && !moving) map.easeTo({ ...HOMEWARD, padding: padding(), duration: 6000, easing: t => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2), essential: false }); }, 1100);
    }
    let switching = 0;
    /* What the chosen layer shows, in one line under its button. */
    const NOTES = { set: '街を選ぶと、そこが舞台の映画が見られます。', cinema: '世界の映画館です。アイコンの色は系列です。', now: '各国で上映中の人気作。週末1位確認済は金枠。' };
    /* The height the buttons and that line take up; they step aside while a sheet is open. */
    const headed = () => { const box = doc.querySelector('.mapHead'); return box.offsetHeight ? box.offsetHeight + 8 : 0; };
    async function setLayer(layer, to = null) {
      const turn = ++switching;
      if (layer === 'now') { try { await readNow(); } catch { say(T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; } }
      if (layer === 'cinema') { try { await readCinemas(); if (!swarm.length) gather(); readWorld().catch(() => {}); } catch { say(T('映画館を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; } }
      if (turn !== switching) return;
      if (state.film !== null) clearFilm();
      if (map) views[state.layer] = { center: map.getCenter().toArray(), zoom: map.getZoom() };
      if (layer === 'now' && state.kind !== 'all') { state.kind = 'all'; doc.querySelectorAll('#mapKinds button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === 'all'))); }
      state.layer = layer; state.place = null; selected = null; open = false; stripKey = ''; peopled = 0;
      main.classList.toggle('onCinemas', layer === 'cinema'); main.classList.toggle('onNow', layer === 'now'); legend(layer === 'cinema' && keyed);
      for (const b of doc.querySelectorAll('#mapLayers button')) b.setAttribute('aria-pressed', String(b.dataset.layer === layer));
      $('#layerNote').textContent = T(NOTES[layer]);
      $('#mapSheet').hidden = true; $('#mapList').hidden = layer === 'cinema'; hits([]); orders();
      signs.clear(); hands.clear(); stage.clear(); landNames.clear();
      const u = new URL(root.location.href); if (layer === 'set') u.searchParams.delete('layer'); else u.searchParams.set('layer', layer); root.history.replaceState(null, '', u);
      if (layer === 'now') swap(world.data, world.films);
      else if (data !== settingData) { swap(settingData, settingFilms); readGold().catch(() => {}); }
      refresh(); remember();
      if (to !== null) { openPlace(to); return; }
      if (layer === 'now' && map && !views.now && !aimed) { homeward(); return; }
      // Each layer comes back where it was left; theaters begin with all of Japan.
      if (map) fly({ ...(views[layer] || (layer === 'cinema' ? { center: wide.matches ? [135.4, 36.6] : [135.4, 39.2], zoom: wide.matches ? 5 : 3.95 } : layer === 'now' ? HOMEWARD : { center: [128, 30], zoom: wide.matches ? 2 : 1.2 })), padding: padding(), duration: 900 });
    }
    function setFormat(format) {
      state.format = format;
      for (const b of doc.querySelectorAll('#mapFormats button')) b.setAttribute('aria-pressed', String(b.dataset.format === format));
      if (state.place !== null) hideList();
      $('#mapList').hidden = true; gather(); refresh();
      if (format) tell(T('海外の上映方式は一部の館だけです。'));
    }
    /* Directions in Google Maps, from wherever the visitor is: a plain link that is followed only when tapped, and no position goes along.
       A chain's branch is found by its name; for the others the spot itself is safer than a name many places share. */
    const routeTo = index => { const [name, lat, lng, pref, , , chain] = cinemas[index - settingCount].cinema; return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(chain === 'mini' || chain === 'plex' || cinemas[index - settingCount].cell !== undefined ? `${lat},${lng}` : `${name} ${pref}`)}`; };
    /* A theater: what it can show, and where to go from here. Films belong to the other layer. */
    async function openCinema(index, move, both = false) {
      const row0 = cinemas[index - settingCount], abroad1 = row0.cell !== undefined;
      if (abroad1) { try { await readNames(row0.cell); } catch { say(T('映画館を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; } }
      const [, lat, lng, pref, formats, site, chain] = row0.cinema, name = abroad1 ? placeName(row0.place) : row0.cinema[0];
      const kindText = abroad1 && !['mini', 'plex'].includes(chain) ? (chain === 'other' ? '' : kindOf(chain).label) : T(chain === 'mini' ? 'ミニシアター' : 'シネコン');
      selected = index; state.place = index; stripKey = ''; legend(keyed = false); queue();
      const far = here ? kmTo(cinemas[index - settingCount]) : 0, around = here ? nearest().filter(([, row]) => row.index !== index).slice(0, 6) : [];
      await Promise.all([...new Set(around.map(([, row]) => row.cell))].filter(cell => cell !== undefined).map(cell => readNames(cell).catch(() => {})));
      if (state.place !== index) return;
      sheet(name, here ? (english ? `${farText(far)} away` : `現在地から${farText(far)}`) : `${abroad1 ? countryName(pref) : T(pref)} ${kindText}`, `<div class="cinemaInfo">${formats.length ? `<ul class="cinemaFormats">${formats.map(f => `<li>${plateHtml(f)}</li>`).join('')}</ul>` : ''}<div class="cinemaLinks"><a class="route" href="${routeTo(index)}" target="_blank" rel="noopener noreferrer">${T('経路')}</a>${abroad1 ? '' : `<a href="${at('theaters.html')}?prefecture=${encodeURIComponent(pref)}">${T('料金を比べる')}</a>`}${site ? `<a href="${E(site)}" target="_blank" rel="noopener noreferrer">${T('公式サイト')}</a>` : ''}</div></div>`);
      const box = $('#sheetNear'); box.hidden = !around.length; box.scrollLeft = 0;
      box.innerHTML = around.map(([km, row]) => `<button type="button" data-near="${row.index}"><span>${E(row.cell === undefined ? row.place[0] : placeName(row.place))} ${farText(km)}</span></button>`).join('');
      $('#sheetSort').hidden = true;
      if (both && map) {
        // Both the visitor and the theater in one view.
        const pad = padding(), fit = map.cameraForBounds([[Math.min(here.lng, lng), Math.min(here.lat, lat)], [Math.max(here.lng, lng), Math.max(here.lat, lat)]], { padding: { top: 96, bottom: 40, left: 64, right: 64 }, maxZoom: 11.5 });
        fly({ center: [(here.lng + lng) / 2, (here.lat + lat) / 2], zoom: Math.max(3, Math.min(11.5, (fit?.zoom ?? 10) - 0.9)), padding: pad });
      } else if (move) goTo(data.places[index]);
      remember('place', abroad1 ? `${lat},${lng}` : name);
    }
    const nowRows = () => (data === settingData ? [] : data.places.flatMap((place, index) => {
      const n = state.film === null ? place.top : place.shown.includes(state.film) ? state.film : -1;
      return n < 0 ? [] : [{ index, place, films: [n], more: [], count: 1, rank: (place[1] === 'Japan' ? 20 : 1) * (place.day ? 3 : 1) * (n === common ? 1 : 1.5) * place.shown.length }];
    }).sort((a, b) => b.rank - a.rank));
    /* Gold is for a film known to be the number one of its country. */
    const isFirst = row => onNow() && !!row.place.day && row.films[0] === row.place.top;
    function refresh() {
      state.rows = onCinemas() ? cinemaRows() : onNow() ? nowRows() : eraRows && state.kind === 'all' && state.film === null ? eraRows : visiblePlaces(settings(), picked());
      // What one asks for shows at once.
      ended = -1e9; if (map) queue();
      say('');
    }

    /* The strip covers the foot of the map, so the target sits in what is left,
       low enough for its poster to stand clear of the search box. */
    const covered = () => ($('#mapSheet').hidden || !map ? 0 : $('#mapSheet').offsetHeight);
    /* On a short screen the chosen town moves down as far as its name allows. */
    function headroom() {
      if (wide.matches) return 0;
      if (state.place === null) return 120;
      const floor = map.getContainer().clientHeight - covered();
      return Math.max(Math.min(144, floor - 20), Math.min(472 - floor, floor - 60));
    }
    const padding = () => ({ top: headroom(), left: 0, right: 0, bottom: covered() });
    /* A link straight to a town or film starts there, without a flight across the globe. */
    let arriving = true;
    /* Someone who has zoomed in on a spot without a town is taken back just far enough to see the nearest one. */
    let peopled = 0; // how near the view was when it last rested with a town in it
    function regain() {
      const zoom = map.getZoom(), c = map.getCenter();
      const { w, h, list } = measure();
      if (list.some(s => !s.country && s.bx > 24 && s.bx < w - 24 && s.by > 130 && s.by < h - 70)) { peopled = zoom; return; }
      if (zoom < peopled + 0.15 || zoom < (onCinemas() ? 6 : 5) || !$('#mapSheet').hidden) return;
      let least = 1e9, place = null;
      for (const { index, place: p } of state.rows) if (p[4] === 2 && !(zoom > WITHIN && wholeCity(index))) { const d = angle(c.lng, c.lat, p[3], p[2]); if (d < least) { least = d; place = p; } }
      if (!place) return;
      map.easeTo({ zoom: Math.max(5, Math.min(zoom, Math.log2(Math.min(w, h - 260) * 0.36 * 360 / 512 / Math.max(least, 1e-4)) + 0.2)), duration: calm ? 0 : 650 });
    }
    const fly = options => {
      if (options.center) warm(options.center, options.zoom ?? map.getZoom(), { large: true });
      if (calm || arriving) { map.jumpTo({ ...options }); return; }
      map.flyTo({ duration: 1400, essential: false, ...options }); flying = true;
    };
    function goTo(place) {
      if (!map) return;
      const least = onNow() ? 3.4 : state.layer === 'cinema' ? 10.2 : place[4] === COUNTRY ? 3.4 : place[4] === 1 ? 4.6 : isQuarter(place) ? 11.6 : 5.6;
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
       brings it back. The page starts with the globe alone. */
    let open = false, hinted = false;
    function hideList() {
      if (!map || !open) return;
      open = false; stripKey = '';
      $('#mapSheet').hidden = true; $('#mapList').hidden = state.layer === 'cinema';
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
      const town = state.place === null ? null : data.places[state.place];
      hideList(); resettle();
      // The buttons come back on top: a town they would hide glides down to where it stands free with its posters.
      if (!town || map.getZoom() < 4) return;
      const low = headed() + 180 - map.project([town[3], town[2]]).y;
      if (low > 0 && !wide.matches) map.panBy([0, -low], { duration: calm ? 0 : 300 });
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
          moved = true; box.classList.remove('hint'); box.style.transition = 'none';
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
      box.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } else if (map && e.target === box) shut(); /* the bar itself */ }, true);
    }
    async function showList() {
      if (state.film !== null) { openFilm(state.film); return; }
      open = true; stripKey = ''; await browse();
      if (open && state.place === null && state.film === null) resettle();
    }
    function sheet(title, note, html) {
      const box = $('#mapSheet');
      // The first time the list comes up it dips once, to show that it can be pulled down.
      if (map && box.hidden && !hinted) { hinted = true; box.classList.add('hint'); setTimeout(() => box.classList.remove('hint'), 1500); }
      box.hidden = false; open = true; $('#mapList').hidden = true;
      $('#sheetName').textContent = title; $('#sheetNote').textContent = note; $('#sheetNote').hidden = !note;
      $('#sheetClose').hidden = !map && state.place === null && state.film === null;
      $('#sheetSort').hidden = onNow() || state.film !== null || !map && state.place === null;
      $('#sheetBody').innerHTML = html;
      if (state.place === null) $('#sheetNear').hidden = true;
    }
    /* Where each film can be streamed: the small file behind the coloured tags of the other screens, and for the films
       those screens do not list a file of the map's own. Both are read once the globe stands. */
    let services = null, scoreOf = () => 0, reading = null;
    /* Read once, by whoever needs it first: the tags once the globe stands, or a list in the order of the scores before that. */
    const servicesRead = () => (reading ||= readServices().catch(() => {}));
    async function readServices() {
      // The services are the ones of Japan: of no use to a reader of the English map, who gets the scores only.
      const [daily, own] = await Promise.all(['data/availability-tags.json', 'data/movie-map-services.json'].map(path => (english && path.includes('tags') ? null : json(path).catch(() => null))));
      // The same limit as elsewhere: an answer older than a week no longer says what is on now.
      const fresh = at => !!root.CinelvaDataQuality?.availabilityIsFresh({ checked_at: at }), current = fresh(own?.generated_at);
      // Scores follow the order of the films in the map they were collected for.
      if (own?.order === data.generated_at) scoreOf = n => (own.scores.charCodeAt(n) - 35) / 5 || 0;
      services = id => {
        if (english) return [];
        const row = daily?.movies?.[id];
        const names = row ? (fresh(daily.times[row[0]] + ':00:00Z') ? row[1] || [] : []).map(n => daily.names[n]) : current ? (own.films[id] || []).map(n => own.names[n]) : [];
        const main = names.filter(root.CinelvaServiceTags.isMain);
        return main.length ? main : names.slice(0, 1);
      };
      for (const node of doc.querySelectorAll('#sheetBody .mapFilm')) node.querySelector('.filmServices').innerHTML = tags(films[node.dataset.film][0]);
      mountReviews();
    }
    const tags = id => { const names = services?.(id) || []; return names.length ? root.CinelvaServiceTags.list(names) : ''; };
    /* The same parts as the film cards of the other screens. The place is added only where the heading does not already name it. */
    function card(n) {
      const [id, title] = films[n], name = nameOf(n), href = at('search.html') + '?' + new URLSearchParams({ id, search: title });
      const image = poster(posterOf(n), 'w342'), places = placesOf(n), here = onNow() ? state.place ?? places[0] : places.includes(state.place) ? state.place : places.find(i => inView.has(i)) ?? places[0];
      const text = onNow() ? nowLine(n) : placeName(data.places[here]) + (places.length > 1 ? (english ? ` +${places.length - 1}` : 'ほか') : ''), alone = state.film !== null;
      return `<article class="mapFilm" data-film="${n}"><a class="filmArt" href="${E(href)}" tabindex="-1" aria-hidden="true">${image ? `<img loading="lazy" decoding="async" referrerpolicy="no-referrer" src="${E(image)}" alt="">` : ''}</a><a href="${E(href)}"><h3>${E(name)}</h3></a>`
        + (!alone && (state.place === null || onNow()) ? `<button type="button" class="filmPlaces" data-places="${n}" aria-label="${E((onNow() ? '' : english ? 'Set in ' : '舞台 ') + text)}">${E(text)}</button>` : '') + `<div class="filmServices">${tags(id)}</div><div class="filmReview cinelva-review-slot"></div></article>`;
    }
    function mountReviews() {
      // The scores come with the services, so the rating boxes wait for them instead of asking for one film at a time.
      if (!services) return;
      for (const node of doc.querySelectorAll('#sheetBody .mapFilm:not([data-on])')) {
        node.dataset.on = '';
        const n = Number(node.dataset.film), [id, title, year, path, votes] = films[n], score = onNow() ? films[n][6] : scoreOf(n);
        root.CinelvaQuickRate?.mountInline(node.querySelector('.filmReview'), { id, tmdbId: id, title, year: Number(year) || null, poster: poster(path, 'w500'), ...(score && { vote_average: score, vote_count: votes }) });
        node.querySelector('img')?.addEventListener('error', e => { e.target.replaceWith(e.target.alt); }, { once: true });
      }
    }
    const placesOf = n => films[n]?.[5] || [];
    /* Under a film: that it leads in the country one is looking at, otherwise in how many countries it is in cinemas. */
    function nowLine(n) {
      const place = state.place === null ? null : data.places[state.place], many = placesOf(n).length;
      if (place?.day && place.top === n) return english ? `No. 1, ${dayName(place.day)}` : `週末1位（${dayName(place.day)}）`;
      return english ? `In ${many} ${many > 1 ? 'countries' : 'country'}` : `${many}の国と地域で上映中`;
    }
    const LEGAL = $('.sheetLegal').outerHTML;
    let inView = new Set(), strip = [], stripKey = '';
    /* ---------- 並べ替え ----------
       Films are numbered by popularity, so 話題順 needs nothing more. "home" is the order the data comes in: films set only here first.
       The other orders read one small file when they are first chosen. */
    const SORTS = [['popular', '話題順'], ['score', '評価順'], ['new', '新しい順'], ['old', '古い順'], ['home', '主な舞台順']];
    let sort = 'popular', facts = null;
    try { const saved = root.localStorage.getItem('cinelva.mapSort'); if (SORTS.some(([key]) => key === saved)) sort = saved; } catch { /* the choice lasts for this visit */ }
    const readFacts = () => (facts ||= stamped('data/movie-map-order.json').then(d => {
      const at = (text, n) => { const c = text.charCodeAt(n) - 35; return c > 57 ? c - 1 : c; };
      // A 10.0 from three people does not beat a 8.5 from thousands: few votes pull a score towards the middle.
      const worth = n => { const votes = 2 ** (at(d.votes, n) / 4) - 1, score = scoreOf(n); return score ? (votes * score + 300 * 6) / (votes + 300) : 0; };
      return { year: n => at(d.centuries, n) * 100 + at(d.years, n), worth };
    }).catch(e => { facts = null; throw e; }));
    /* A sorted copy. A film without a year or a score goes last; equals keep the order of popularity. */
    async function sorted(list) {
      if (onNow()) return state.place === null ? [...list].sort((a, b) => a - b) : [...list]; // the number one first, then by popularity
      if (sort === 'home' && !onNow()) return [...list];
      const out = [...list].sort((a, b) => a - b);
      if (sort === 'popular' || sort === 'home') return out;
      let f;
      try { f = onNow() ? { year: n => Number(films[n][2]), worth: n => (films[n][4] * films[n][6] + 300 * 6) / (films[n][4] + 300) } : await readFacts(); if (sort === 'score') await servicesRead(); } catch { return out; /* 話題順 is better than no list */ }
      const key = new Map(out.map(n => [n, sort === 'score' ? f.worth(n) : f.year(n)]));
      return out.sort((a, b) => !key.get(a) - !key.get(b) || (sort === 'old' ? key.get(a) - key.get(b) : key.get(b) - key.get(a)) || a - b);
    }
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
      const id = strip;
      if (adding === id) return;
      adding = id;
      try {
        const next = id.slice(state.shown, state.shown + PAGE);
        if (!next.length) return;
        // Films already here are laid at once: the camera needs the true height of the strip.
        if (next.some(n => !films[n])) await need(next);
        if (strip !== id || !$('#mapFilms')) return;
        $('#mapFilms > .sheetLegal').insertAdjacentHTML('beforebegin', next.map(card).join(''));
        state.shown += PAGE; mountReviews();
      } catch { /* the next scroll tries again */ } finally { if (adding === id) adding = null; }
    }
    /* With nothing chosen the strip lists films set in whatever part of the world is on screen, a few from each town. */
    let looking = 0;
    async function browse() {
      if (!map || !open || state.layer === 'cinema' || state.place !== null || state.film !== null) return;
      const floor = map.getContainer().clientHeight - covered();
      const rows = measure().list.filter(s => !s.country && s.bx > 0 && s.bx < map.getContainer().clientWidth && s.by > 56 && s.by < floor).map(s => s.row).sort((a, b) => signs.has(b.index) - signs.has(a.index) || b.films.length - a.films.length);
      inView = new Set(rows.map(r => r.index));
      let list;
      if (sort === 'home' && !onNow()) {
        list = []; const seen = new Set();
        for (let turn = 0; turn < 8 && list.length < 120; turn++) for (const r of rows) { const n = r.films[turn]; if (n !== undefined && !seen.has(n)) { seen.add(n); list.push(n); } }
        // Better-known films first; they also share one file.
        list.sort((a, b) => Math.floor(a / data.part) - Math.floor(b / data.part));
      } else {
        const asked = ++looking;
        try { list = (await sorted(new Set(rows.flatMap(r => [...r.films, ...r.more || []])))).slice(0, 120); } catch { return; }
        if (asked !== looking || !open || state.place !== null || state.film !== null) return;
      }
      const key = sort + list.join(); if (key === stripKey && $('#mapFilms')) return; stripKey = key;
      // The strip on screen stays until the films of the new one are here.
      try { await need(list.slice(0, PAGE)); } catch { if (stripKey === key) stripKey = ''; return; }
      if (!open || stripKey !== key || state.place !== null || state.film !== null) return;
      queue();
      const title = onNow() ? (english ? 'In cinemas now' : '上映中の人気作') : state.kind === 'seen' ? (english ? 'Films you have seen' : '鑑賞済みの舞台') : state.kind === 'want' ? (english ? 'Bookmarked films set here' : 'ここが舞台のブックマーク') : (english ? 'Films set here' : 'ここが舞台の映画');
      sheet(title, state.kind === 'seen' && list.length ? (english ? `${saved.length} films, ${state.rows.length} places` : `${saved.length}作品・${state.rows.length}か所`) : '', list.length ? '' : `<p class="stripNone">${onNow() ? (english ? 'No films here. Move the map.' : 'この範囲の作品はありません。地図を動かしてください。') : state.rows.length ? (english ? 'No films are set here. Move the map.' : 'この範囲が舞台の映画はありません。地図を動かしてください。') : T(state.kind === 'seen' ? '舞台が分かる鑑賞済みの作品はまだありません。' : '舞台が分かるブックマークはまだありません。')}</p>`);
      if (list.length) lay(list);
    }
    const remember = (key, value) => { const u = new URL(root.location.href); u.searchParams.delete('place'); u.searchParams.delete('film'); if (key) u.searchParams.set(key, value); root.history.replaceState(null, '', u); };
    /* What is on screen stays until the films are here; only a slow connection gets to see a message. */
    async function withFilms(title, work) {
      const wait = setTimeout(() => sheet(title, '', `<p>${T('読み込み中…')}</p>`), 400);
      try { await work; return true; } catch { clearTimeout(wait); sheet(title, '', `<p>${T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')}</p>`); return false; } finally { clearTimeout(wait); }
    }
    /* Towns too close to this one to stand apart on the map: 新宿 and 渋谷 in 東京. */
    function neighbours(index) {
      const [, , lat, lng, level] = data.places[index], box = $('#sheetNear');
      const list = !map || level < 2 ? [] : state.rows.filter(r => r.index !== index && r.place[4] > 1 && Math.abs(r.place[2] - lat) < 0.45 && angle(lng, lat, r.place[3], r.place[2]) < 0.45).slice(0, 10);
      box.hidden = !list.length; box.scrollLeft = 0;
      box.innerHTML = list.map(r => `<button type="button" data-near="${r.index}"><span>${E(placeName(r.place))}</span></button>`).join('');
    }
    async function openPlace(index, move = true) {
      if (index >= settingCount) { await openCinema(index, move); return; }
      if (state.layer === 'cinema') { await setLayer('set', index); return; }
      // A search may lead to a town without films of the chosen decade: it then opens with all of them.
      if (state.era && state.kind === 'all' && state.film === null && !state.rows.some(r => r.index === index)) await setEras([]);
      const place = data.places[index], name = placeName(place), title = onNow() ? (english ? `In cinemas in ${name}` : `${name}で上映中`) : english ? `Films set in ${name}` : `${name}が舞台の映画`;
      selected = index; state.place = index; stripKey = ''; queue(); neighbours(index);
      const own = onNow() && state.film === null ? place.shown : state.kind !== 'all' || state.film !== null ? state.rows.find(r => r.index === index)?.films : null;
      // The strip keeps its height, so the camera can leave at once.
      const early = move && map && !arriving && $('#mapFilms') && !$('#mapSheet').hidden, work = (own ? Promise.resolve(own) : loadPlace(index).then(all => all.filter(inEra))).then(sorted).then(async list => { await need(list.slice(0, PAGE)); return list; });
      if (early) { $('#sheetName').textContent = title; $('#sheetNote').textContent = works(state.rows.find(r => r.index === index)?.count ?? place[5]); $('#sheetNote').hidden = !!own; goTo(place); }
      const order = sort;
      if (!(await withFilms(title, work)) || state.place !== index || order !== sort) return;
      const list = [...await work];
      sheet(title, (onNow() ? '' : works(list.length)) + (place[4] === COUNTRY ? (english ? ' (city unknown)' : '（街は不明）') : ''), '');
      lay(list);
      if (move && !early) goTo(place);
      if (state.film === null) remember('place', place[0]);
    }
    async function openFilm(n) {
      if (state.layer === 'cinema') await setLayer('set'); // the films of the world keep their own layer
      if (!(await withFilms(T('読み込み中…'), need([n])))) return;
      const film = films[n], spots = placesOf(n), name = nameOf(n);
      state.film = n; state.place = null; selected = null; stripKey = '';
      $('#mapQuery').value = name; $('#mapClear').hidden = false;
      refresh();
      sheet(onNow() ? (english ? name : `「${name}」`) : english ? `Where “${name}” is set` : `「${name}」の舞台`, onNow() ? (english ? `In cinemas in ${spots.length} ${spots.length > 1 ? 'countries' : 'country'}` : `${spots.length}の国と地域で上映中`) : '', '');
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
      box.innerHTML = list.map(h => `<li><button type="button" data-kind="${h.kind}" data-index="${h.index}"><span class="hitName">${E(h.kind === 'place' ? placeName(data.places[h.index]) : h.label || T(h.name))}</span><span class="hitNote">${h.kind === 'place' ? works(h.count) : E(h.year)}</span></button></li>`).join('')
        || (asked ? `<li class="hitNone">${T('舞台が分かる作品・場所は見つかりませんでした。')}</li>` : '');
    }
    function pick(kind, index) {
      turn++; hits([]); $('#mapQuery').blur();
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
      if (kind !== 'all') { try { await readSaved(); } catch { say(T('作品を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; } }
      open = true; close(); refresh(); stripKey = ''; browse();
      if (kind !== 'all' && state.rows.length && map) overview(state.rows.map(r => r.place));
    }
    /* The search runs beside the page. It starts reading when the box is touched and answers again as more titles arrive. */
    let turn = 0, shown = '', helper = null;
    function wake() {
      if (helper) return helper;
      helper = new Worker(at('js/cinelva-movie-map-search.js?v=20270101enfold'));
      helper.onmessage = ({ data: found }) => {
        if (found.turn !== turn || !found.hits.length && !found.done) return;
        const key = JSON.stringify([turn, found.hits.map(h => [h.kind, h.index])]);
        if (key !== shown || $('#mapHits').hidden) { shown = key; hits(found.hits, true); for (const h of found.hits) if (h.kind === 'place') loadPlace(h.index).catch(() => {}); }
      };
      const files = Array.from({ length: Math.ceil(data.count / data.titles) }, (_, k) => at(`data/movie-map-titles/${k}.json`) + `?v=${encodeURIComponent(data.generated_at)}`);
      helper.postMessage({ places: settings().map(p => [p[0], p[1], p[5]]), files, labels: english ? files.map((_, k) => at(`/en/data/movie-map-en/titles-${k}.json`) + `?v=${encodeURIComponent(data.generated_at)}`) : [] });
      return helper;
    }
    function find() {
      const query = $('#mapQuery').value;
      turn++; $('#mapClear').hidden = !query;
      if (!query.trim()) { hits([]); return; }
      wake().postMessage({ turn, query });
    }
    /* 主な舞台順 means nothing for the films of a country. */
    function orders() {
      const order = $('#sheetSort'), home = order.querySelector('[value="home"]');
      home.hidden = home.disabled = onNow(); order.value = onNow() && sort === 'home' ? 'popular' : sort;
      $('#sortName').textContent = order.selectedOptions[0].textContent;
    }
    function controls() {
      const order = $('#sheetSort');
      order.innerHTML = SORTS.map(([key, name]) => `<option value="${key}">${E(english ? { popular: 'Popular', score: 'Top rated', new: 'Newest', old: 'Oldest', home: 'Set mainly here' }[key] : name)}</option>`).join('');
      const shown = () => { $('#sortName').textContent = order.selectedOptions[0].textContent; };
      order.value = sort; shown();
      order.addEventListener('change', () => {
        sort = order.value; stripKey = ''; shown();
        try { root.localStorage.setItem('cinelva.mapSort', sort); } catch { /* the choice lasts for this visit */ }
        if (state.place !== null) openPlace(state.place, false); else browse();
      });
if (english) $('#mapList').textContent = 'Films';
      const input = $('#mapQuery');
      input.addEventListener('focus', wake);
      input.addEventListener('input', find);
      input.addEventListener('keydown', e => { if (e.key === 'Escape') hits([]); });
      $('#mapFind').addEventListener('submit', e => { e.preventDefault(); $('#mapHits button')?.click(); });
      $('#mapHits').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.kind, Number(b.dataset.index)); });
      $('#mapClear').addEventListener('click', () => { turn++; input.value = ''; $('#mapClear').hidden = true; hits([]); close(); });
      const eraButton = $('#mapEra'), eraList = $('#eraList'), unfold = on => { eraList.hidden = !on; eraButton.setAttribute('aria-expanded', String(on)); };
      eraList.innerHTML = [0, ...ERAS].map(era => `<button type="button" data-era="${era || ''}">${E(era ? eraName(era) : T('すべて'))}</button>`).join('');
      showEras([]);
      eraButton.addEventListener('click', () => unfold(eraList.hidden));
      eraList.addEventListener('click', e => {
        const b = e.target.closest('button'), era = Number(b?.dataset.era);
        if (b) setEras(!era ? [] : wished.includes(era) ? wished.filter(x => x !== era) : [...wished, era]);
      });
      // The list stays open for the next choice; a touch anywhere else or Escape puts it away.
      doc.addEventListener('pointerdown', e => { if (!eraList.hidden && !e.target.closest('.mapEra')) unfold(false); }, true);
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !eraList.hidden) { unfold(false); eraButton.focus(); } });
      $('#mapKinds').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setKind(b.dataset.kind); });
      $('#mapLayers').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.layer !== state.layer) setLayer(b.dataset.layer); });
      $('#mapNear').addEventListener('click', locate);
      $('#mapKey').addEventListener('click', () => legend(keyed = $('#mapLegend').hidden));
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#mapLegend').hidden) { legend(keyed = false); $('#mapKey').focus(); } });
      $('#mapFormats').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setFormat(b.dataset.format); });
      $('#sheetNear').addEventListener('click', e => { const b = e.target.closest('button'); if (b) openPlace(Number(b.dataset.near)); });
      $('#sheetClose').addEventListener('click', shut);
      swipeDown();
      $('#mapList').addEventListener('click', showList);
      $('#sheetBody').addEventListener('click', e => {
        const spot = e.target.closest('[data-spot]'), more = e.target.closest('[data-places]');
        if (spot) { selected = Number(spot.dataset.spot); queue(); goTo(data.places[selected]); }
        if (more) openFilm(Number(more.dataset.places));
      });
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !doc.querySelector('dialog[open]')) $('#sheetClose').click(); });
      for (const name of ['cinelva-record-updated', 'cinelva-bookmarks-updated']) root.addEventListener(name, () => { if (name === 'cinelva-record-updated') readGold().catch(() => {}); if (state.kind !== 'all') readSaved().then(() => { refresh(); stripKey = ''; browse(); }).catch(() => {}); });
    }

    /* Without WebGL the same places are still reachable as a list. */
    function listOnly() {
      map = null; doc.body.classList.add('noMap');
      sheet(T('この端末では地図を表示できません'), T('場所の一覧から選べます'), `<div class="sheetPlaces">${(onNow() ? data.places : settings()).slice(0, 140).map((p, i) => `<button type="button" data-list="${i}">${E(placeName(p))} ${p[5]}</button>`).join('')}</div>`);
      $('#sheetBody').addEventListener('click', e => { const b = e.target.closest('[data-list]'); if (b) openPlace(Number(b.dataset.list)); });
      $('#sheetClose').addEventListener('click', listOnlyAgain);
    }
    const listOnlyAgain = () => { $('#sheetClose').removeEventListener('click', listOnlyAgain); listOnly(); };

    /* The strip will take this much of the foot of the screen, so the globe stands in its final place from the first frame. */
    const footing = () => Math.round(Math.min(100, Math.max(92, (root.innerWidth - 48) / 3.75)) * 1.5 + 200);
    async function raise() {
      lib = await import(at('js/vendor/maplibre/maplibre-gl.mjs?v=6.23.1'));
      // One helper is plenty: only borders need it.
      lib.setWorkerCount?.(1); lib.setMaxParallelImageRequests?.(48); serveGround(); serveNear();
      const m = new lib.Map({ container: $('#mapCanvas'), style: style(), center: [128, 30], zoom: wide.matches ? 2 : 1.2, minZoom: 0.8, maxZoom: CLOSEST, maxTileCacheSize: 24, attributionControl: false, refreshExpiredTiles: false,
        dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false, fadeDuration: 0, maxPitch: 0, pixelRatio: sharp() });
      m.touchZoomRotate.disableRotation(); m.keyboard.disableRotation();
      // Missing finer pictures are expected; anything else is still worth a line in the console.
      m.on('error', e => { if (e.error?.message !== missing.message) console.warn('Map:', e.error); });
      m.setPadding({ top: wide.matches ? 0 : 120, left: 0, right: 0, bottom: /[?&](film|place)=/.test(root.location.search) ? footing() : 0 });
      try { await new Promise((resolve, reject) => { m.once('style.load', resolve); setTimeout(() => reject(new Error('map timeout')), 20000); }); } catch (error) { m.remove(); throw error; }
      // The library's own rule for a map seen from straight above, coarser towards the edge of the globe, plus what the far north lacks.
      const level1 = finer => (wanted, across, down, middle) => {
        const lost = -Math.log2(Math.cos(Math.min(85.05, Math.abs(m.getCenter().lat)) * Math.PI / 180));
        const level = wanted + Math.log2(middle / Math.hypot(across, down)) + (2.3 - Math.max(0, Math.min(2, lost - 0.8))) * Math.log2(Math.cos(Math.atan(across / down))) + Math.max(0, 1.25 * lost - 0.6);
        // The world as a whole is taken one size larger than needed, for the many dots of a phone's screen.
        return finer ? level + FINER : level >= 8.2 ? 9 : level > 7 ? 7 : level;
      };
      m.getSource('world').calculateTileZoom = level1(true); m.getSource('ground').calculateTileZoom = level1(false);
      return m;
    }
    /* 自動で回す: the globe turns by itself, as the Earth does, a small step with every frame. It goes on while one comes closer or moves away;
       only a finger that drags the globe holds it, and opening a place or a film ends it. */
    let beat = 17;
    const DRIFT = { drift: true };
    /* Six degrees a second from afar, in every layer. From the height of a country on that would race past: there the pace on the screen counts. */
    function paceNow() {
      const c = map.getCenter(), flat = Math.max(0.1, Math.cos(c.lat * Math.PI / 180)), dots = 90 - 60 * between(map.getZoom(), 3.6, 8);
      return Math.min(6, dots / (globe(map.getZoom(), c.lat, map.getContainer().clientHeight).radius * flat) * 180 / Math.PI);
    }
    function turnOn(now) {
      if (!spinning || !map) return;
      if (!$('#mapSheet').hidden) { spin(false); return; }
      root.requestAnimationFrame(turnOn);
      /* The clock of a phone wavers by a millisecond or two: steps go by whole frames of the screen, and a frame left out counts as one. */
      const taken = Math.min(160, Math.max(0, now - turned)); turned = now;
      if (taken > 4) beat += (Math.min(taken, beat * 1.3) - beat) * (taken < beat ? 0.2 : 0.04); const step = pace ? beat * Math.max(1, Math.min(4, Math.round(taken / beat))) : taken;
      // A glide of the map's own (a swipe running out, a double tap, a flight) ends first.
      if (held || map.dragPan.isActive() && !map.touchZoomRotate.isActive() || map._camera?.isMoving?.()) { pace = 0; return; }
      if (pace) keepUp(taken);
      pace += (paceNow() - pace) * Math.min(1, step / 220);
      moving = true;
      const c = map.getCenter(); map.jumpTo({ center: [c.lng - pace * step / 1000, c.lat] }, DRIFT);
      // Drawn in this very frame: left to itself the map asks for the next one, and the globe would move in every second frame only.
      map.redraw();
      if (now - looked1 > 1500) { looked1 = now; if (onCinemas()) { explain(); browseNames(); } refine(); }
    }
    /* A moving picture needs fewer dots than a resting one: a phone with three to the point draws less than half of them while the globe turns. */
    let MOVING = 2.5, late = 0, seenFrames = 0;
    /* Where that is still too much, every third frame or more comes late: then with fewer dots for the rest of the visit. */
    function keepUp(taken) {
      if (MOVING <= 2) return;
      seenFrames++; if (taken > beat * 1.5) late++; // a phone that saves power shows half the frames, evenly: that is not being late
      if (seenFrames < 45) return;
      if (late > 15) { MOVING = 2; lighter(true); }
      seenFrames = late = 0;
    }
    function lighter(on) {
      coarse = on && sharp() > MOVING ? MOVING : 0;
      map.setPixelRatio(dots());
    }
    function spin(on) {
      if (on === spinning) return;
      spinning = on;
      const button = $('#mapSpin'); button.setAttribute('aria-pressed', String(on)); button.querySelector('span').textContent = T(on ? '止める' : '自動で回す');
      button.querySelector('path').setAttribute('d', on ? 'M6.5 4v12M13.5 4v12' : 'M16.5 10a6.5 6.5 0 1 1-2-4.7M15 2v3.5h-3.5'); // two bars, as on any player
      if (!map) return;
      lighter(on);
      if (on) { map.stop(); turned = performance.now(); pace = 0; root.requestAnimationFrame(turnOn); } else { seenFrom = ''; map.redraw(); if (!map.isMoving()) map.fire('moveend'); }
    }
    async function start() {
      say(T('読み込み中…'));
      // The globe and the films are fetched side by side.
      const ground = raise(); ground.catch(() => {});
      try { [data] = await Promise.all([json('data/movie-map.json?v=20261230films'), readCovers('first')]); settingData = data; } catch { say(T('地図を読み込めませんでした。通信を確認して、もう一度開いてください。')); return; }
      loadPart(0).catch(() => {});
      controls(); refresh(); say(T('読み込み中…'));
      try { map = await ground; } catch (error) { console.warn('Map unavailable:', error); say(''); listOnly(); arriving = false; openWanted(); servicesRead(); return; }
      refresh();
      let last = 0;
      map.on('move', () => { const now = Date.now(); if (now - last > (spinning ? 450 : 200)) { last = now; queue(); } });
      map.on('render', follow); map.on('webglcontextrestored', () => { gliding = undefined; });
      // The towns with a poster are the ones to be tapped next: their films (a few KB each) are fetched once the globe rests.
      let rest = 0;
      const around = () => { const c = map.getCenter(), zoom = map.getZoom(); warm([c.lng, c.lat], zoom, { edge: 0.5, most: zoom < 3 ? 12 : 20 }); if (zoom > 2) warm([c.lng, c.lat], zoom - 2); };
      const ready = () => { around(); if (!onNow()) for (const index of signs.keys()) loadPlace(index).catch(() => {}); };
      map.on('movestart', e => { if (e.drift) return; moving = true; before = null; speed = { across: 0, in: 0 }; clearTimeout(rest); });
      map.on('move', heading);
      map.on('moveend', e => { if (e.drift) return; moving = flying = false; ended = performance.now(); clearTimeout(settling); settling = setTimeout(() => { if (!moving && !spinning) { queue(); regain(); } }, REST + 20); const go = slow; slow = []; go.forEach(f => f()); paint(); queue(); refine(); browse(); if (onCinemas()) { explain(); browseNames(); } clearTimeout(rest); rest = setTimeout(ready, 700); });
      // One finger on the globe holds it, so that what is under it can be tapped; two come closer and the globe turns on.
      let letGo = 0;
      const touches = e => { const n = e.originalEvent.touches ? e.originalEvent.touches.length : e.type === 'mousedown' ? 1 : 0; clearTimeout(letGo); if (n === 1) held = 1; else if (n) held = 0; else letGo = setTimeout(() => { held = 0; }, 350); };
      for (const touch of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'touchcancel']) map.on(touch, touches);
      root.addEventListener('mouseup', () => { if (held) { clearTimeout(letGo); letGo = setTimeout(() => { held = 0; }, 350); } });
      $('#mapSpin').hidden = false; $('#mapSpin').addEventListener('click', () => spin(!spinning));
      map.on('resize', () => { queue(); stars(); });
      stars();
      /* What a tap opens. It is looked up at once, as the globe may be turning, and opened only when no second tap follows: two taps come closer
         and open nothing, wherever they fall. */
      const under = e => {
        const held = spots.find(s => s.row.index === selected && signs.has(s.row.index) && handAt(s)), film = held ? cardUnder(held, handAt(held), e.point.x, e.point.y) : null;
        if (film !== null) return () => openFilm(film);
        // Bubbles overlap: the one drawn last lies on top and answers.
        const plated = inOrder(spots.filter(s => s.row.cinema && named.has(s.row.index))).reverse(), inside = (b, by) => e.point.x > b[0] - by && e.point.x < b[2] + by && e.point.y > b[1] - by && e.point.y < b[3] + by;
        const plate = plated.find(s => { const bubble = bubbleOf(s.row), top = cinemaBox(s, 30)[1]; return bubble && inside([s.bx - bubble.broad / 2, top, s.bx + bubble.broad / 2, top + bubble.high], 0); }) || plated.find(s => inside(cinemaBox(s, 30), 4));
        if (plate) return () => openPlace(plate.row.index);
        const sign = spots.filter(s => signs.has(s.row.index)).sort((a, b) => isFirst(b.row) - isFirst(a.row) || southward(b, a)).find(s => { const g = signAt(s), hand = handAt(s); const more = hand && moreOf(s, hand) ? moreAt(s, hand) : null; if (more && Math.abs(e.point.x - more.x) < more.w / 2 + 8 && Math.abs(e.point.y - more.y) < 20) return true; if (hand) return cardUnder(s, hand, e.point.x, e.point.y) !== null || Math.abs(e.point.x - s.bx) < 30 && Math.abs(e.point.y - s.by) < 24; return Math.abs(e.point.x - g.cx) < g.w / 2 + 6 && e.point.y > g.cy - g.h / 2 - 8 && e.point.y < s.by + 24; });
        if (sign) return () => openPlace(sign.row.index);
        const closest = spots.filter(p => !p.country || named.has(p.row.index)).map(p => { const n = labelAt(p); return named.has(p.row.index) && Math.abs(n.y - e.point.y) < 12 && Math.abs(n.x - e.point.x) < 40 ? { ...p, on: true } : p; }).filter(p => p.on || !p.country).map(p => p.on ? [Math.hypot((labelAt(p).x - e.point.x) / 4, labelAt(p).y - e.point.y), p.row.index] : [Math.hypot(p.bx - e.point.x, p.by - e.point.y), p.row.index]).filter(p => p[0] < 24).sort((a, b) => a[0] - b[0])[0];
        if (closest) return () => openPlace(closest[1]);
        const dot = onCinemas() && dotAt(e.point.x, e.point.y);
        return dot ? () => fly({ center: [dot.place[3], dot.place[2]], zoom: Math.max(6, map.getZoom() + 1.5), padding: padding(), duration: 900 }) : null;
      };
      let waiting = 0, tapped = null;
      // The second touch itself calls the opening off; the times are those of the fingers, not of a phone that is busy drawing.
      for (const touch of ['mousedown', 'touchstart']) map.on(touch, () => clearTimeout(waiting));
      map.on('click', e => {
        hits([]); clearTimeout(waiting);
        const now = e.originalEvent?.timeStamp ?? performance.now(), again = tapped && now - tapped.at < 500 && Math.hypot(e.point.x - tapped.x, e.point.y - tapped.y) < 40;
        tapped = { at: now, x: e.point.x, y: e.point.y };
        const open1 = again ? null : under(e);
        if (open1) waiting = setTimeout(open1, 300);
      });
      draw(); main.dataset.ready = 'true';
      const wanted = await openWanted();
      arriving = false;
      if (!wanted) { $('#mapList').hidden = open; await browse(); if (Math.abs(map.getPadding().bottom - covered()) > 4) map.jumpTo({ padding: padding() }); }
      // The posters of the smaller towns can wait until the globe stands.
      const later = f => (root.requestIdleCallback ? root.requestIdleCallback(() => f(), { timeout: 2500 }) : setTimeout(f, 600));
      later(() => Promise.all([stamped('data/movie-map-covers.json', HANDS), readCovers('all')]).then(([all]) => { Object.assign(settingData.covers, all); }).catch(() => {}).then(() => { dealt = true; queue(); ready(); }));
      later(servicesRead);
      later(() => readGold().catch(() => {}));
      readLands().catch(() => {});
    }
    /* Links to one film or place: /movie-map?film=<TMDB id>, /movie-map?place=<name>. */
    async function openWanted() {
      const wanted = new URL(root.location.href).searchParams, eras = (wanted.get('era') || '').split('-').map(Number).filter(era => ERAS.includes(era));
      if (eras.length) await setEras(eras);
      const film = Number(wanted.get('film')), place = wanted.get('place');
      if (wanted.get('layer') === 'now') {
        try { await readNow(); } catch { /* the layer says so itself */ }
        aimed = !!(film || place);
        await setLayer('now');
        if (!onNow()) return false;
        const index = place ? data.places.findIndex(p => p[0] === place || p[1] === place) : -1, n = film ? films.findIndex(f => f[0] === film) : -1;
        if (n >= 0) await openFilm(n); else if (index >= 0) await openPlace(index); else if (!map) listOnly();
        return true;
      }
      if (wanted.get('layer') === 'cinema' && !film) { await setLayer('cinema'); if (!place) return state.layer === 'cinema'; }
      if (film) {
        let n; try { n = await findFilm(film); } catch { return false; }
        if (n >= 0) await openFilm(n);
        return n >= 0;
      }
      const spot = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(place || '');
      if (spot && onCinemas()) await readWorld().catch(() => {});
      const index = spot ? data.places.findIndex((p, i) => i >= settingCount && p[2] === Number(spot[1]) && p[3] === Number(spot[2])) : place ? data.places.findIndex(p => p[0] === place || p[1] === place) : -1;
      if (index >= 0) await openPlace(index);
      return index >= 0 || state.layer === 'cinema';
    }
    start();
  }
  return { angle, globe, within, camera, arrow, horizon, declutter, visiblePlaces, boot };
});
