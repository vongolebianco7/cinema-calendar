const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  vm = require("node:vm"),
  fs = require("node:fs");
function load(rows) {
  const window = {}, urls = [];
  vm.runInNewContext(fs.readFileSync("js/cinelva-movie-identity.js", "utf8"), {
    window, URL, URLSearchParams,
    localStorage: { getItem: () => null, setItem() {} },
    fetch: async (url) => { urls.push(url); return { ok: true, status: 200, json: async () => ({ movies: rows }) }; },
  });
  return { identity: window.CinelvaMovieIdentity, urls };
}
const rows = [
  { id: 807, tmdbId: 807, title: "セブン", original_title: "Se7en", year: "1996", poster: "https://image.tmdb.org/t/p/w342/a.jpg" },
  { id: 1, tmdbId: 1, title: "セブン・シスターズ", year: "2017", poster: "https://image.tmdb.org/t/p/w342/b.jpg" },
  { id: 59717, tmdbId: 59717, title: "さよなら銀河鉄道999 -アンドロメダ終着駅-", year: "1981", poster: "https://image.tmdb.org/t/p/w342/c.jpg" },
];
test("re-release labels are dropped before the TMDB lookup, even without a year", async () => {
  const { identity, urls } = load(rows);
  const hit = await identity.fetchOne({ title: "セブン 4K版" });
  assert.equal(hit.tmdbId, 807);
  assert.equal(new URL(urls[0]).searchParams.get("q"), "セブン");
  const hit2 = await load(rows).identity.fetchOne({ title: "さよなら銀河鉄道999 アンドロメダ終着駅 4Kリマスター版", year: 1981 });
  assert.equal(hit2.tmdbId, 59717);
});
test("titles without a re-release label still need a year", async () => {
  const { identity, urls } = load(rows);
  assert.equal(await identity.fetchOne({ title: "セブン" }), null);
  assert.equal(urls.length, 0);
});
test("an ambiguous exact title match is not guessed", async () => {
  const dup = [...rows, { id: 2, tmdbId: 2, title: "セブン", year: "2001", poster: "https://image.tmdb.org/t/p/w342/d.jpg" }];
  assert.equal(await load(dup).identity.fetchOne({ title: "セブン 4K版" }), null);
});
test("a re-release label allows a one-year gap between original and Japanese release years", async () => {
  const hit = await load(rows).identity.fetchOne({ title: "セブン 4K版", year: 1995 });
  assert.equal(hit.tmdbId, 807);
  assert.equal(await load(rows).identity.fetchOne({ title: "セブン", year: 1995 }), null);
});
test("title lookups are remembered on the device, including misses", async () => {
  const store = new Map(), window = {}; let calls = 0;
  const run = () => vm.runInNewContext(fs.readFileSync("js/cinelva-movie-identity.js", "utf8"), {
    window, URL, URLSearchParams,
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    fetch: async () => { calls++; return { ok: true, status: 200, json: async () => ({ movies: rows }) }; },
  });
  run();
  assert.equal((await window.CinelvaMovieIdentity.fetchOne({ title: "セブン", year: 1996 })).tmdbId, 807);
  assert.equal(await window.CinelvaMovieIdentity.fetchOne({ title: "存在しない映画", year: 2001 }), null);
  assert.equal(calls, 2);
  run(); // a fresh page load reads the remembered answers
  assert.equal((await window.CinelvaMovieIdentity.fetchOne({ title: "セブン", year: 1996 })).tmdbId, 807);
  assert.equal(await window.CinelvaMovieIdentity.fetchOne({ title: "存在しない映画", year: 2001 }), null);
  assert.equal(calls, 2);
});
