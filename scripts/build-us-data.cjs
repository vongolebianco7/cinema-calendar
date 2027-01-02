'use strict';
// US copies of the lists the English pages read (en/data/us/…), in exactly the shape of the Japanese ones, so the pages need no
// second way of drawing. js/cinelva-en.js asks for these while the visitor's region is the United States.
const fs = require('node:fs'), path = require('node:path');
const lite = require('./build-lite-data.cjs');
const POSTER = 'https://image.tmdb.org/t/p/w500';
const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

/* A known film keeps its Japanese title inside the data (records and searches compare it); the page shows the English one. */
/* A film back in cinemas is a revival, not a new release: it opened two months or more before, or is two years older. */
const isRevival = (m, year) => !!m.cinema && (m.first ? Date.parse(m.cinema) - Date.parse(m.first) >= 60 * 864e5 : !!year && Number(m.cinema.slice(0, 4)) - year >= 2);
function rowsOf(listings, titleFor, yearOf) {
  const rows = [];
  for (const m of listings.movies) {
    const base = { id: m.id, tmdbId: m.id, title: titleFor(m), original_title: m.original_title, poster: POSTER + m.poster, score: m.score, votes: m.votes, popularity: m.popularity, tmdb: `https://www.themoviedb.org/movie/${m.id}`,
      director: m.director, director_id: m.director_id, cast: m.cast, countries: m.countries, runtime: m.runtime, genres: m.genres, us_release: 1, ...(yearOf(m) && { year: yearOf(m) }) };
    if (m.cinema) rows.push({ ...base, event: 'theatrical', service: isRevival(m, yearOf(m)) ? 'リバイバル上映' : '劇場公開', date: m.cinema });
    if (m.digital) rows.push({ ...base, event: 'streaming', service: m.service || 'Digital release', date: m.digital, source_url: base.tmdb, source: 'TMDB US release dates' });
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
}

function availability(watch, catalog, listings, titleFor, film = () => ({})) {
  const known = new Map(listings.movies.map(m => [String(m.id), m])), movies = {};
  for (const [id, row] of Object.entries(watch.movies)) {
    const groups = Object.fromEntries(watch.kinds.map((kind, i) => [kind, (row[i + 1] || []).map(n => watch.names[n])])), ours = catalog[id] || {}, listed = known.get(id);
    if (!ours.title && !listed) continue;
    movies[id] = { title: listed ? titleFor(listed) : ours.title, ...groups, checked_at: row[0] + ':00:00Z', source_url: `https://www.themoviedb.org/movie/${id}/watch?locale=US` };
    for (const key of ['poster', 'year', 'votes', 'score', 'runtime']) if (ours[key]) movies[id][key] = ours[key];
    const year = Number(film(id).year); if (year) movies[id].year = year;
    if (listed) { movies[id].poster = POSTER + listed.poster; for (const key of ['votes', 'score', 'runtime']) if (listed[key]) movies[id][key] = listed[key]; }
  }
  return { generated_at: watch.generated_at, source: watch.source, country: 'US', movies };
}

/* The English titles of the films on the US calendar load with the page, not after it: a film only the United States is
   showing again would otherwise open with its Japanese title. */
function titlesFirst(dir, titles) {
  const first = readJson(path.join(dir, 'names.json')), rest = readJson(path.join(dir, 'names-more.json'));
  if (!first?.names || !rest?.names) return;
  for (const t of titles.map(x => x.replace(/\s+/g, ' ').trim())) if (rest.names[t]) { first.names[t] = rest.names[t]; delete rest.names[t]; }
  fs.writeFileSync(path.join(dir, 'names.json'), JSON.stringify(first)); fs.writeFileSync(path.join(dir, 'names-more.json'), JSON.stringify(rest));
}
function writeUsData(root, output, { film = () => ({}), translate = s => s } = {}) {
  const listings = readJson(path.join(root, 'data/us/listings.json')), watch = readJson(path.join(root, 'data/us/availability.json'));
  if (!listings?.movies?.length || !watch?.movies) return null;
  const crew = readJson(path.join(root, 'data/en-crew.json'))?.films || {};
  for (const m of listings.movies) if (!m.first && crew[m.id]?.[0]) m.first = crew[m.id][0];
  const catalog = readJson(path.join(root, 'data/availability.json'))?.movies || {}, base = path.join(output, 'en/data/us');
  const write = (name, value) => { const file = path.join(base, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value) + '\n'); };
  const titleFor = m => { const ja = catalog[m.id]?.title; return ja && translate(ja) === (film(String(m.id)).title || m.title) ? ja : m.title; };
  const at = listings.generated_at, yearOf = m => m.year || Number(film(String(m.id)).year) || 0, rows = rowsOf(listings, titleFor, yearOf), full = { generated_at: at, movies: rows }, byId = new Map(listings.movies.map(m => [m.id, m]));
  write('movies-list.json', full);
  write('movies-synopses.json', { generated_at: at, synopses: rows.map(() => 0) });
  write('theatrical.json', { generated_at: at, movies: rows.filter(m => m.event === 'theatrical') });
  write('theatrical-recent.json', lite.theatricalRecent({ generated_at: at, movies: rows.filter(m => m.event === 'theatrical') }));
  write('empty.json', { generated_at: at, movies: [], screenings: [], records: [] });
  const playing = listings.now_playing.map(id => byId.get(id)).filter(Boolean);
  write('now_playing.json', { schema_version: 1, region: 'US', language: 'en-US', source: { id: 'tmdb', endpoint: '/movie/now_playing' }, complete: true, generated_at: at,
    movies: playing.map(m => ({ id: m.id, tmdbId: m.id, title: titleFor(m), original_title: m.original_title, year: yearOf(m) || Number(m.cinema?.slice(0, 4)) || null, poster: 'https://image.tmdb.org/t/p/w342' + m.poster, score: m.score, votes: m.votes, popularity: m.popularity, runtime: m.runtime, source_url: `https://www.themoviedb.org/movie/${m.id}` })) });
  const all = lite.availabilityLite(availability(watch, catalog, listings, titleFor, film));
  write('availability-lite.json', all);
  write('availability-tags.json', lite.availabilityTags(all));
  write('weekend-notes.json', require('./weekend-notes.cjs').usNotes(root, playing, rows.filter(m => m.event === 'theatrical'), all.movies));
  const cards = lite.availabilityCards(all);
  write('availability-cards-head.json', { movies: cards.head }); write('availability-cards-rest.json', { movies: cards.rest });
  lite.availabilityShards(all).forEach((shard, n) => write(`availability-shards/${n}.json`, shard));
  const ids = new Set(rows.map(m => String(m.id))); for (const f of ['tv', 'discover-catalog']) for (const id of lite.idsInRows(readJson(path.join(root, `data/${f}.json`)))) ids.add(id);
  write('availability-calendar.json', lite.availabilityForIds(all, ids));
  /* The rankings name the year a film first came out, not its year in Japan. */
  const ranks = readJson(path.join(root, 'data/rankings.json'));
  if (ranks) write('rankings.json', JSON.parse(JSON.stringify(ranks), (k, v) => (v && v.id && v.votes !== undefined && (v.year || v.date) ? (({ date, ...rest }) => ({ ...rest, year: String(film(String(v.id)).year || v.year), us: 1 }))(v) : v)));
  write('dates.json', { dates: Object.fromEntries(listings.movies.filter(m => m.cinema || m.digital).filter(m => !isRevival(m, yearOf(m))).map(m => [m.id, [m.cinema || 0, m.digital || 0, m.service || 0]])) });
  titlesFirst(path.join(output, 'en/data'), rows.map(m => m.title));
  return { films: listings.movies.length, playing: listings.now_playing.length, watch: Object.keys(all.movies).length };
}
module.exports = { writeUsData, titlesFirst, rowsOf, availability };
