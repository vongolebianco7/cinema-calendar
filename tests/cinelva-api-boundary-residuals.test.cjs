const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');

function loadHttp() {
  const source = stripTypeScriptTypes(fs.readFileSync('backend/lib/http.ts', 'utf8'), { mode: 'transform' })
    .replaceAll('export ', '');
  const context = { Request, Response, Headers, URL, Map, Date, Number, Math, setTimeout, clearTimeout };
  vm.runInNewContext(`${source}\n;globalThis.http={json,rateLimited,options};`, context);
  return context.http;
}

function loadRoute(file, fetcher, timeoutFactory = AbortSignal.timeout) {
  const source = stripTypeScriptTypes(fs.readFileSync(file, 'utf8'), { mode: 'transform' })
    .replace(/^import .*?;\s*$/gm, '')
    .replace(/^export const dynamic\s*=.*?;\s*$/gm, '')
    .replaceAll('export async function ', 'async function ');
  const context = {...require('./helpers/ja-title.cjs'),PersonNameJa:require('../js/cinelva-person-name-ja.js'),
    Request, Response, Headers, URL, URLSearchParams,
    AbortSignal: { timeout: timeoutFactory },
    Map, Set, Date, Number, String, JSON, console,
    process: { env: { TMDB_API_KEY: 'fixture-key' } },
    fetch: fetcher,
    calendarSnapshot: () => ({ movies: [] }),
    ...loadHttp(),
    FilmMedium: { isFilmMedium: () => true, filmMediumMetadata: value => value },
    isFilmMedium: () => true,
    filmMediumMetadata: value => value,
  };
  vm.runInNewContext(`${source}\n;globalThis.api={GET,OPTIONS};`, context);
  return context.api;
}

test('discover rejects malformed or out-of-range page values before upstream access', async () => {
  let upstreamCalls = 0;
  const api = loadRoute('backend/app/api/discover/route.ts', async () => {
    upstreamCalls += 1;
    return { ok: true, json: async () => ({ results: [] }) };
  });

  for (const page of ['0', '1.5', '501', 'abc']) {
    const response = await api.GET(new Request(`https://cinelva.test/api/discover?page=${page}`));
    assert.equal(response.status, 400, `page=${page} must be rejected`);
  }
  assert.equal(upstreamCalls, 0);
});

test('people profile, director, and search requests use an eight-second upstream timeout', async () => {
  const timeouts = [];
  const signals = [];
  const api = loadRoute('backend/app/api/people/route.ts', async (url, init) => {
      assert.equal(new URL(url).hostname, 'api.themoviedb.org');
      signals.push(init.signal);
      return {
        ok: true,
        json: async () => url.pathname.endsWith('/person/525')
          ? { id: 525, name: 'Fixture', movie_credits: { cast: [], crew: [] } }
          : url.pathname.endsWith('/movie_credits')
            ? { crew: [] }
            : { results: [] },
      };
    }, ms => { timeouts.push(ms); return AbortSignal.timeout(ms); });
  for (const query of ['profile=1&id=525', 'role=director&id=525', 'q=kurosawa']) {
    const response = await api.GET(new Request(`https://cinelva.test/api/people?${query}`));
    assert.equal(response.status, 200);
  }

  // Profile and director requests each add one short-film lookup.
  assert.deepEqual(timeouts, [8000, 8000, 8000, 8000, 8000]);
  assert.equal(signals.length, 5);
  assert.ok(signals.every(signal => signal instanceof AbortSignal));
});
test('people profile and director reject unsafe IDs before upstream access', async () => {
  let calls=0;
  const api=loadRoute('backend/app/api/people/route.ts',async()=>{
    calls++;return {ok:true,json:async()=>({crew:[]})};
  });
  for(const query of ['profile=1','role=director']){
    const response=await api.GET(new Request(`https://cinelva.test/api/people?${query}&id=9007199254740992`));
    assert.equal(response.status,400,query);
  }
  assert.equal(calls,0);
});

test('people search tolerates kana spelling variants such as ブラットピット for ブラッド・ピット', async () => {
  const queries = [];
  const api = loadRoute('backend/app/api/people/route.ts', async url => {
    const q = new URL(url).searchParams.get('query');
    queries.push(q);
    return { ok: true, json: async () => ({ results: q === 'ブラッ' ? [{ id: 287, name: 'ブラッド・ピット', known_for_department: 'Acting', known_for: [] }, { id: 1, name: '別人', known_for_department: 'Acting', known_for: [] }] : [] }) };
  });
  const response = await api.GET(new Request('https://cinelva.test/api/people?q=' + encodeURIComponent('ブラットピット')));
  const body = await response.json();
  assert.deepEqual(Array.from(body.people, p => p.id), [287]);
});
