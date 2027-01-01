'use strict';
// What 今週末これ観よう needs to know about each film in cinemas: when it opened here, how good its director's other films are
// (and the best of them, named in the reason), and whether a subscription already has it.
const fs = require('node:fs'), path = require('node:path');
const readJson = (root, name) => { try { return JSON.parse(fs.readFileSync(path.join(root, 'data', name), 'utf8')); } catch { return null; } };
const MIN_VOTES = 50, PRIOR = 200, MEAN = 6.3;

function directorRecord(director, filmId) {
  const sure = w => ((w.votes || 0) * (w.score || 0) + PRIOR * MEAN) / ((w.votes || 0) + PRIOR);
  const works = (director?.works || []).filter(w => Number(w.id) !== Number(filmId) && (w.votes || 0) >= MIN_VOTES).sort((a, b) => sure(b) - sure(a));
  if (!works.length) return null;
  const top = works.slice(0, 3), mean = top.reduce((sum, w) => sum + sure(w), 0) / top.length;
  return { record: Math.round(mean * 100) / 100, work: /[ぁ-んァ-ヶ一-龥A-Za-z]/.test(works[0].title || '') ? works[0].title : '' };
}

function weekendNotes(root) {
  const playing = readJson(root, 'now_playing.json')?.movies || [], films = new Map((readJson(root, 'theatrical.json')?.movies || []).map(m => [Number(m.id), m]));
  const directors = new Map(Object.values(readJson(root, 'directors.json')?.directors || {}).filter(Boolean).map(d => [Number(d.id), d])), watch = readJson(root, 'availability.json')?.movies || {};
  const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), online = new Set(['movies.json', 'streaming-official-current.json'].flatMap(f => readJson(root, f)?.movies || []).filter(m => m.event === 'streaming' && m.date <= today).map(m => Number(m.tmdb_id || m.id)));
  const notes = {};
  for (const m of playing) {
    const film = films.get(Number(m.id)) || {}, known = directorRecord(directors.get(Number(film.director_id)), m.id), note = {};
    if (film.date) note.date = film.date;
    if (film.service === 'リバイバル上映' || film.special_screening) note.revival = 1;
    if (known) { note.record = known.record; if (known.work) note.work = known.work; }
    if (watch[m.id]?.flatrate?.length || online.has(Number(m.id))) note.streaming = 1;
    notes[m.id] = note;
  }
  return { notes };
}
function writeWeekendNotes(root, output) { const out = path.join(output, 'data'); if (!fs.existsSync(out) || !fs.existsSync(path.join(root, 'data/now_playing.json'))) return; fs.writeFileSync(path.join(out, 'weekend-notes.json'), JSON.stringify(weekendNotes(root)) + '\n'); }
/* The same for the United States: lists already in the shape of the Japanese ones. */
function usNotes(root, playing, films, watch) {
  const directors = new Map(Object.values(readJson(root, 'directors.json')?.directors || {}).filter(Boolean).map(d => [Number(d.id), d])), dates = new Map(films.map(m => [Number(m.id), m])), notes = {};
  for (const m of playing) { const film = dates.get(Number(m.id)) || {}, known = directorRecord(directors.get(Number(film.director_id)), m.id); notes[m.id] = { ...(film.date && { date: film.date }), ...(film.service === 'リバイバル上映' && { revival: 1 }), ...(known && { record: known.record, ...(known.work && { work: known.work }) }), ...(watch[m.id]?.flatrate?.length && { streaming: 1 }) }; }
  return { notes };
}
module.exports = { usNotes, weekendNotes, directorRecord, writeWeekendNotes };
