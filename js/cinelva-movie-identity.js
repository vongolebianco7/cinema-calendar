/* Shared movie identity. Local/event IDs are never implicitly TMDB IDs. */
(function (root) {
  "use strict";
  const identityScriptURL = typeof document!=='undefined'?document.currentScript?.src:null;
  function loadCurrentLabels(){
    if(!identityScriptURL||root.CinelvaCalendarNowPlaying)return;
    const base=new URL('../',identityScriptURL);
    if(!document.querySelector('link[href*="calendar-now-playing.css"]')){const css=document.createElement('link');css.rel='stylesheet';css.href=new URL('assets/calendar-now-playing.css',base);document.head.append(css);}
    const load=name=>new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL('js/'+name,base);script.onload=resolve;script.onerror=reject;document.head.append(script);});
    (async()=>{try{if(!root.CinelvaNowPlaying)await load('cinelva-now-playing.js');if(!root.CinelvaCalendarNowPlaying)await load('cinelva-calendar-now-playing.js');}catch{/* Optional labels must not block posters. */}})();
  }
  const byId = new Map(),
    aliases = new Map(),
    pending = new Map(),
    bound = new WeakSet(),
    imageContexts = new WeakMap();
  const CACHE_KEY = "cinelva-poster-registry-v3",
    BAD_KEY = "cinelva-broken-posters-v1",
    MAX_CACHE = 3000;
  // Titles are normalized repeatedly while matching records to cards.
  const normCache = new Map();
  const norm = (s) => {
    const raw = String(s || "");
    let out = normCache.get(raw);
    if (out === undefined) {
      out = raw.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
      if (normCache.size >= 20000) normCache.clear();
      normCache.set(raw, out);
    }
    return out;
  };
  const year = (m) =>
    Number(
      m?.release_year || m?.year || String(m?.release_date || "").slice(0, 4),
    ) || 0;
  // Re-release labels such as "4K版" or "デジタルリマスター版" are not part of the film's title,
  // so they are stripped (trailing only) before matching against TMDB.
  const REISSUE_SUFFIX =
    /[\s\u3000]*[（(【\[]?\s*(?:(?:[248]K|UHD|HD|IMAX|デジタル|ニュー|新)[\s・＋+]*)*(?:リマスター|レストア|修復|ニュープリント|マスター|[248]K|UHD)(?:版|上映)?\s*[）)】\]]?$/iu;
  function cleanTitle(title) {
    let out = String(title || "").trim();
    for (let i = 0; i < 3; i++) {
      const next = out.replace(REISSUE_SUFFIX, "").trim();
      if (!next || next === out) break;
      out = next;
    }
    return out;
  }
  // Japan's own opening in the detail data (types 2 and 3 are cinema releases); the earliest one, so a reissue never replaces it.
  function japanOpening(m) {
    return (m?.release_dates?.results || []).filter((r) => r?.iso_3166_1 === "JP").flatMap((r) => r.release_dates || [])
      .filter((r) => [2, 3].includes(Number(r?.type)) && /^\d{4}-\d{2}-\d{2}/.test(String(r.release_date || "")))
      .map((r) => r.release_date.slice(0, 10)).sort()[0] || "";
  }
  // TMDB's primary date is the first opening anywhere: without a Japanese date it must not be called one.
  function releaseDateLabel(m) {
    if (japanOpening(m) || m?.jp_release_date) return "日本公開日";
    const date = movieReleaseDate(m);
    return /^\d{4}$/.test(date) ? "公開年" : date && m?.release_date_source === "tmdb_primary" ? "最初の公開日" : "日本公開日";
  }
  function movieReleaseDate(m) {
    const raw = String(japanOpening(m) || m?.jp_release_date || m?.release_date || m?.releaseDate || "").slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const yearOnly = String(m?.release_year || m?.year || raw.slice(0, 4)).trim();
    return /^\d{4}$/.test(yearOnly) ? yearOnly : "";
  }
  function formatMovieDate(value) {
    const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[1]}年${Number(match[2])}月${Number(match[3])}日` : /^\d{4}$/.test(String(value || "")) ? `${value}年` : "未確認";
  }
  function eventDateLabel(m) {
    return ({ theatrical: "劇場公開日", revival: "再上映日", streaming: "配信開始日", tv: "TV放映日" })[String(m?.event || "")] || releaseDateLabel(m);
  }
  function eventDateText(m) {
    const event = ["theatrical", "revival", "streaming", "tv"].includes(String(m?.event || ""));
    return formatMovieDate(event ? m?.date : movieReleaseDate(m));
  }
  function movieMetadata(m) {
    const runtime = Number(m?.runtime);
    const release = movieReleaseDate(m);
    const releaseText = release ? releaseDateLabel(m) + " " + formatMovieDate(release) : "";
    return [Number.isFinite(runtime) && runtime > 0 ? `${runtime}分` : "", releaseText].filter(Boolean).join(" · ");
  }
  // Scores on other review sites may not be copied here, so the detail screens link to them instead.
  // Letterboxd accepts TMDB ids. Rotten Tomatoes is an English search: only for foreign films with a Latin-script original title.
  const reviewLink = (label, href) => `<a target="_blank" rel="noopener noreferrer" href="${href}">${label} ↗</a>`;
  function letterboxdLink(m, tmdbId) {
    const key = positive(tmdbId);
    return key ? reviewLink("Letterboxd", "https://letterboxd.com/tmdb/" + key + "/") : "";
  }
  function rottenTomatoesLink(m) {
    const original = String(m?.original_title || m?.originalTitle || "").trim();
    const countries = (m?.countries || m?.production_countries || m?.origin_country || []);
    const names = (Array.isArray(countries) ? countries : [countries]).map((c) => String(c?.iso_3166_1 || c?.name || c || "")).filter(Boolean);
    const language = String(m?.original_language || "").toLowerCase();
    const foreign = language ? language !== "ja" : names.length ? names.some((c) => !/^(?:jp|japan|日本)$/i.test(c)) : original !== String(m?.title || "").trim();
    return foreign && /\p{Script=Latin}/u.test(original) && !/(?!\p{Script=Latin})\p{L}/u.test(original)
      ? reviewLink("Rotten Tomatoes", "https://www.rottentomatoes.com/search?search=" + encodeURIComponent(original).replace(/'/g, "%27")) : "";
  }
  const positive = (v) =>
    Number.isSafeInteger(Number(v)) && Number(v) > 0 ? Number(v) : 0;
  function id(m) {
    const link = String(m?.tmdb || m?.tmdb_url || "").match(
      /^https:\/\/(?:www\.)?themoviedb\.org\/movie\/(\d+)(?:[/?#-]|$)/,
    );
    const explicit =
      m?.tmdb_id ?? m?.tmdbId ?? m?.tmdbID ?? m?.tmdb?.id ?? link?.[1];
    const tmdbShaped =
      m?.poster_path &&
      m?.release_date &&
      (m?.vote_average !== undefined || m?.vote_count !== undefined);
    return positive(explicit ?? (tmdbShaped ? m?.id : 0));
  }
  // Pure string rewrite that runs several times per title across large catalogs.
  const posterUrls = new Map();
  function normalizePoster(value) {
    if (typeof value !== "string") return "";
    let out = posterUrls.get(value);
    if (out === undefined) {
      if (posterUrls.size >= 20000) posterUrls.clear();
      posterUrls.set(value, (out = cleanPoster(value)));
    }
    return out;
  }
  function cleanPoster(value) {
    let v = typeof value === "string" ? value.trim() : "";
    if (!v || /[<>"'\s]/.test(v)) return "";
    if (v.startsWith("//")) v = "https:" + v;
    if (/^\/(?!\/)[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(v))
      v = "https://image.tmdb.org/t/p/w500" + v;
    if (/^(?:w\d+|original)\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(v))
      v = "https://image.tmdb.org/t/p/" + v;
    try {
      const u = new URL(v);
      if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
        return "";
      if (u.hostname === "image.tmdb.org") {
        if (
          !/^\/t\/p\/(w\d+|original)\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(
            u.pathname,
          )
        )
          return "";
        u.protocol = "https:";
        u.pathname = u.pathname.replace(
          /\/t\/p\/(w\d+|original)\//,
          "/t/p/w500/",
        );
        u.search = "";
      }
      return u.href;
    } catch {
      return "";
    }
  }
  let stored = {},
    broken = [];
  try {
    stored = JSON.parse(localStorage.getItem(CACHE_KEY) || "{}") || {};
  } catch {}
  // v2 can hold the poster of another film (a year was read as a film number); v3 starts afresh.
  try {
    localStorage.removeItem("cinelva-poster-registry-v2");
  } catch {}
  try {
    broken = JSON.parse(localStorage.getItem(BAD_KEY) || "[]");
  } catch {}
  const previousFailures = new Set(
    Array.isArray(broken) ? broken.map(normalizePoster).filter(Boolean) : [],
  );
  if (!stored || typeof stored !== "object" || Array.isArray(stored))
    stored = {};
  stored = Object.fromEntries(
    Object.entries(stored)
      .filter(([key]) => positive(key))
      .map(([key, url]) => [key, normalizePoster(url)])
      .filter(([, url]) => url && !previousFailures.has(url)),
  );
  // Image errors can be transient. Quarantine only within this document;
  // remove failed URLs from persistent poster storage without a permanent blacklist.
  const badPosters = new Set();
  let batching = false,
    unsaved = false,
    queued = false;
  // Coalesce every change made in one synchronous pass into a single write.
  // The cache is rewritten at most once per quiet second (and on page hide), not after every poster that resolves.
  function save() {
    if (queued) return;
    queued = true;
    const flush = () => {
      queued = false;
      write();
    };
    if (typeof setTimeout === "function") setTimeout(flush, 1000);
    else if (typeof queueMicrotask === "function") queueMicrotask(flush);
    else flush();
  }
  if (typeof addEventListener === "function") {
    addEventListener("pagehide", () => { if (queued) write(); });
    addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && queued) write(); });
  }
  function write() {
    try {
      stored = Object.fromEntries(Object.entries(stored).slice(-MAX_CACHE));
      localStorage.setItem(CACHE_KEY, JSON.stringify(stored));
      localStorage.setItem(BAD_KEY, JSON.stringify([]));
    } catch {}
  }
  const poster = (m) =>
    [
      m?.poster,
      m?.poster_url,
      m?.posterUrl,
      m?.poster_path,
      m?.posterPath,
      m?.posterURL,
      m?.images?.poster,
      m?.images?.poster_path,
    ]
      .map(normalizePoster)
      .find((v) => v && !badPosters.has(v)) || "";
  function ingest(m) {
    const key = id(m);
    if (!key) return null;
    const prev = byId.get(key) || {};
    const next = {
      ...prev,
      ...m,
      id: key,
      tmdbId: key,
      title: m.title || prev.title || "",
      year: year(m) || year(prev),
      poster: poster(prev) || poster(m) || stored[key] || "",
    };
    byId.set(key, next);
    if (next.poster && stored[key] !== next.poster) {
      stored[key] = next.poster;
      if (batching) unsaved = true;
      else save();
    }
    for (const title of [next.title, next.original_title, m.film_title]) {
      const n = norm(title);
      if (!n || !next.year) continue;
      const k = n + "|" + next.year;
      if (!aliases.has(k)) aliases.set(k, new Set());
      aliases.get(k).add(key);
    }
    return next;
  }
  // Writing the whole registry once per movie froze phones on large catalogs.
  function ingestMany(rows) {
    batching = true;
    try {
      for (const m of rows || []) ingest(m);
    } finally {
      batching = false;
      if (unsaved) {
        unsaved = false;
        save();
      }
    }
  }
  function resolve(q) {
    const key = id(q);
    if (key)
      return (
        byId.get(key) ||
        (stored[key] ? { id: key, tmdbId: key, poster: stored[key] } : null)
      );
    const raw = q?.film_title || q?.title || q?.original_title,
      y = year(q);
    if (!norm(raw) || !y) return null;
    for (const n of new Set([norm(raw), norm(cleanTitle(raw))])) {
      const hits = aliases.get(n + "|" + y);
      if (hits?.size === 1) return byId.get([...hits][0]);
    }
    return null;
  }
  // The existing /api/movies contract returns TMDB numeric IDs; database IDs are strings.
  function fromApi(m) {
    return {
      ...m,
      tmdbId: id(m) || (typeof m?.id === "number" ? positive(m.id) : 0),
    };
  }
  async function requestWithRateLimitRetry(url) {
    let response = await fetch(url);
    if (response.status !== 429) return response;
    const retryAfter = response.headers?.get?.("Retry-After");
    const seconds = retryAfter ? Number(retryAfter) : NaN;
    const dateDelay = retryAfter && !Number.isFinite(seconds)
      ? Date.parse(retryAfter) - Date.now()
      : NaN;
    const delay = Math.min(60_000, Math.max(0,
      Number.isFinite(seconds) ? seconds * 1000
        : Number.isFinite(dateDelay) ? dateDelay : 1_000,
    ));
    await new Promise((resolve) => setTimeout(resolve, delay));
    // A single bounded retry honors the API's published rate limit without
    // creating an unbounded request loop when the service remains unavailable.
    return fetch(url);
  }
  // Title lookups hit the shared API once per card, so every answer (including "no match") is
  // remembered on this device. Hits stay for a week, misses for half a day.
  const LOOKUP_KEY = "cinelva-title-lookup-v1",
    LOOKUP_HIT_MS = 7 * 864e5,
    LOOKUP_MISS_MS = 12 * 36e5,
    LOOKUP_MAX = 1500;
  let lookupMemo = null;
  function memoRead() {
    if (lookupMemo) return lookupMemo;
    try {
      const raw = JSON.parse(localStorage.getItem(LOOKUP_KEY) || "{}");
      lookupMemo = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    } catch {
      lookupMemo = {};
    }
    return lookupMemo;
  }
  function memoGet(key) {
    const entry = memoRead()[key];
    if (!Array.isArray(entry)) return undefined;
    const [at, record] = entry;
    if (Date.now() - at > (record ? LOOKUP_HIT_MS : LOOKUP_MISS_MS)) return undefined;
    return record || null;
  }
  function memoSet(key, match) {
    const memo = memoRead();
    memo[key] = [
      Date.now(),
      match
        ? {
            id: id(match),
            tmdbId: id(match),
            title: match.title,
            original_title: match.original_title || match.originalTitle || "",
            year: match.year,
            release_year: match.release_year,
            poster: poster(match),
          }
        : 0,
    ];
    try {
      const keys = Object.keys(memo);
      if (keys.length > LOOKUP_MAX)
        for (const k of keys.slice(0, keys.length - LOOKUP_MAX)) delete memo[k];
      localStorage.setItem(LOOKUP_KEY, JSON.stringify(memo));
    } catch {}
  }
  async function fetchOne(q) {
    const requestedTitle = norm(q?.film_title || q?.title || q?.original_title);
    if (
      requestedTitle &&
      typeof document !== "undefined" &&
      [...document.querySelectorAll('[data-box-grouped="true"][data-box-film]')].some(
        (card) => norm(card.dataset.boxFilm) === requestedTitle,
      )
    ) {
      return null;
    }
    const cached = resolve(q);
    if (cached?.poster && !badPosters.has(cached.poster)) return cached;
    const wanted = id(q),
      y = year(q),
      rawTitle = q?.film_title || q?.title || "",
      title = cleanTitle(rawTitle) || rawTitle,
      // A re-release label ("4K版" etc.) is dropped, so a missing year is tolerated only when
      // exactly one title match comes back (checked below).
      relabeled = title !== rawTitle;
    if ((!title && !wanted) || (!wanted && !y && !relabeled)) return cached || null;
    const key = wanted || norm(title) + "|" + y;
    if (pending.has(key)) return pending.get(key);
    const task = (async () => {
      try {
        if (wanted) {
          const r = await requestWithRateLimitRetry(
            "https://cinelva-api.vongole-bianco-7.workers.dev/api/movie-detail?" +
              new URLSearchParams({ id: String(wanted), view: "poster" }),
          );
          if (!r.ok) return cached || null;
          const data = await r.json(),
            movie = fromApi(data.movie || {});
          return id(movie) === wanted && (poster(movie) || !title)
            ? ingest(movie) : cached || null;
        }
        const remembered = memoGet(key);
        if (remembered !== undefined)
          return remembered ? ingest(remembered) : cached || null;
        const r = await requestWithRateLimitRetry(
          "https://cinelva-api.vongole-bianco-7.workers.dev/api/movies?" +
            new URLSearchParams({ q: title, limit: "30" }),
        );
        if (!r.ok) return cached;
        const d = await r.json(),
          rows = [
            ...(d.movies || []),
            ...(d.external || []),
            ...(d.results || []),
          ].map(fromApi);
        const matches = rows.filter((m) =>
          (!y || year(m) === y || (relabeled && Math.abs(year(m) - y) <= 1)) &&
          [m.title, m.original_title, m.originalTitle].some(
            (t) => norm(t) === norm(title),
          ),
        );
        if (new Set(matches.map(id).filter(Boolean)).size !== 1) {
          memoSet(key, null);
          return cached || null;
        }
        const match = matches.find((m) => poster(m));
        memoSet(key, match || null);
        return match ? ingest(match) : cached || null;
      } catch {
        return cached || null;
      }
    })();
    pending.set(key, task);
    try {
      return await task;
    } finally {
      pending.delete(key);
    }
  }
  function posterFor(m) {
    const key = id(m),
      known = resolve(m);
    if (known?.poster && !badPosters.has(known.poster)) return known.poster;
    const direct = poster(m);
    if (direct && key) return ingest(m)?.poster || direct;
    return direct;
  }
  function reportBroken(m, url) {
    const broken = normalizePoster(url || poster(m));
    if (!broken) return;
    badPosters.add(broken);
    for (const [key, p] of Object.entries(stored))
      if (p === broken) delete stored[key];
    for (const [key, entry] of byId)
      if (entry.poster === broken) byId.set(key, { ...entry, poster: "" });
    save();
  }
  // Cards and thumbnails are at most ~130 CSS px wide: w342 is sharp on 3x screens at about half the
  // bytes of w500, and it is the URL the list cards already loaded, so the detail view reuses the cache.
  const sizedPoster = (url, el) => (!url || el?.closest?.(".hero") ? url : String(url).replace("/t/p/w500/", "/t/p/w342/"));
  function hydratePoster(image, m) {
    if(image?.parentElement&&id(m))image.parentElement.dataset.nowFilmId=id(m);
    if (!image || !m) return;
    const previous = imageContexts.get(image);
    if (previous) {
      const changed = id(previous.movie) !== id(m) ||
        (!id(m) && (previous.movie.title !== m.title || year(previous.movie) !== year(m)));
      previous.movie = m;
      if (changed) {
        delete image.dataset.posterRetry;
        const url = sizedPoster(posterFor(m), image);
        if (url) image.src = url;
      }
      return;
    }
    const context = { movie: m };
    imageContexts.set(image, context);
    bound.add(image);
    const parent = image.parentElement;
    let fallback = parent?.querySelector("[data-poster-fallback],.rankPosterPlaceholder");
    const show = () => {
      image.hidden = false;
      image.style.removeProperty("display");
      parent?.classList.remove("posterMissing");
      if (fallback) fallback.hidden = true;
      for(const placeholder of parent?.querySelectorAll('[data-poster-fallback],.calMissing,.filmPlaceholder,.theatricalPosterFallback,.selectedMoviePosterFallback,.filmCandidatePosterFallback,.rankPosterPlaceholder')||[]){placeholder.hidden=true;placeholder.style.setProperty('display','none','important');}
      if(parent?.matches('.poster,.want-watch-poster,.streamMoviePoster,.tvMoviePoster,.presetCardPoster'))for(const node of [...parent.childNodes])if(node.nodeType===3)node.remove();
      image.dataset.posterFailed = "";
    };
    const fail = () => {
      image.hidden = true;
      image.style.setProperty("display", "none", "important");
      image.dataset.posterFailed = "1";
      if (parent && !fallback) {
        fallback = document.createElement("span");
        fallback.dataset.posterFallback = "";
        fallback.textContent = "ポスター未確認";
        parent.append(fallback);
      }
      if (fallback){fallback.hidden = false;if ('posterAwaiting' in fallback.dataset){fallback.style.setProperty('display','flex');delete fallback.dataset.posterAwaiting;}else if (fallback.style.display === 'none') fallback.style.removeProperty('display');}
    };
    image.addEventListener("load", show);
    image.addEventListener("error", async () => {
      // A delayed error from a replaced src must not hide artwork that already loaded.
      if (image.complete && image.naturalWidth > 0) {
        show();
        return;
      }
      fail();
      const failedMovie = context.movie;
      reportBroken(failedMovie, image.currentSrc || image.src);
      if (image.dataset.posterRetry === "1") {
        fail();
        return;
      }
      image.dataset.posterRetry = "1";
      const next = await fetchOne({
        ...failedMovie,
        poster: "",
        poster_url: "",
        posterUrl: "",
        poster_path: "",
        posterPath: "",
        posterURL: "",
        images: null,
      });
      if (next?.poster && image.isConnected && context.movie === failedMovie) {
        image.src = next.poster;
      } else fail();
    });
    const url = sizedPoster(posterFor(m), image);
    if (url && normalizePoster(image.getAttribute("src")) !== url)
      image.src = url;
    if (image.complete && image.naturalWidth > 0) show();
    else if (image.complete && image.getAttribute("src"))
      image.dispatchEvent(new Event("error"));
  }
  function decorateMovieMetadata(card, m) {
    if (!card || card.closest?.("[data-own-meta]")) return;
    if (card.matches?.(".streamMovie,.tvMovie")) {
      card.querySelector(".cinelvaMovieMetadata")?.remove();
      return;
    }
    // Discovery cards already own a metadata row (release year/date and
    // sometimes score). Enrich that row in place instead of adding a second
    // release-year line beside it.
    if (card.matches?.(".presetCard,.card") && card.querySelector(".presetCardMeta,.meta")) {
      const runtime = Number(m?.runtime);
      const row = card.querySelector(".presetCardMeta,.meta");
      if (Number.isFinite(runtime) && runtime > 0 && !/\d+\s*分/.test(row.textContent || "")) {
        row.textContent = `${row.textContent || ""}${row.textContent?.trim() ? " · " : ""}${runtime}分`;
      }
      card.querySelector(".cinelvaMovieMetadata")?.remove();
      return;
    }
    const facts = movieMetadata(m);
    if (!facts) return;
    const title = card.querySelector?.(".title,.streamMovieTitle,.tvMovieTitle,.presetCardTitle,.filmCandidateBody b,.rankTitle,strong,b");
    if (!title) return;
    let metadata = card.querySelector(".cinelvaMovieMetadata");
    if (!metadata) { metadata = document.createElement("small"); metadata.className = "cinelvaMovieMetadata"; metadata.style.cssText = "display:block;margin-top:4px;font-size:.78em;line-height:1.35;color:var(--muted,#737373);font-weight:400"; title.insertAdjacentElement("afterend", metadata); }
    metadata.textContent = facts;
  }
  function hydrateCard(container, m) {
    if (!container || !m) return;
    const card = container.closest?.(".card,.filmCandidate,.presetCard,.rankCard,.streamMovie,.tvMovie,.want-watch-item,.filmCard") || container.parentElement;
    decorateMovieMetadata(card, m);
    let fallback = container.querySelector("[data-poster-fallback],.rankPosterPlaceholder");
    if (!fallback) {
      fallback = document.createElement("span");
      fallback.dataset.posterFallback = "";
      fallback.textContent = "ポスター未確認";
      // With a known poster URL the label stays out of sight until the image actually fails, so cards don't flash "ポスター未確認" while it loads.
      const awaiting = Boolean(posterFor(m));
      if (awaiting) fallback.dataset.posterAwaiting = "";
      fallback.style.cssText = (awaiting ? "display:none;" : "display:flex;") + "align-items:center;justify-content:center;min-height:100%;padding:8px;color:#aaa;font-size:12px;text-align:center";
      container.appendChild(fallback);
    }
    if (!("posterAwaiting" in fallback.dataset)) fallback.hidden = false;
    if(id(m))container.dataset.nowFilmId=id(m);
    const apply = (rawUrl) => {
      if (!rawUrl || !container.isConnected) return;
      const url = sizedPoster(rawUrl, container);
      let image = container.querySelector("img");
      if (!image) {
        image = document.createElement("img");
        // The detail thumbnail is the first thing seen after a tap, so it must not wait for lazy-loading.
        image.loading = container.closest?.(".movieDetailPoster") || container.matches?.(".movieDetailPoster") ? "eager" : "lazy";
        image.alt = String(m.title || "映画") + "のポスター";
        if (container.matches?.(".hero")) image.className = "poster";
        else image.style.cssText = "display:block;width:100%;height:100%;object-fit:cover";
        container.appendChild(image);
      }
      hydratePoster(image, m);
      if (normalizePoster(image.getAttribute("src")) !== url) image.src = url;
    };
    const direct = posterFor(m);
    if (direct) {
      apply(direct);
      return;
    }
    if (container.dataset.cinelvaPosterPending === "1") return;
    container.dataset.cinelvaPosterPending = "1";
    const run = async () => {
      try {
        const next = await fetchOne(m);
        if (next?.poster) apply(next.poster);
      } finally {
        delete container.dataset.cinelvaPosterPending;
      }
    };
    if (typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            observer.disconnect();
            run();
          }
        },
        { rootMargin: "240px" },
      );
      observer.observe(container);
    } else run();
  }
  // Bind existing renderers, including cards inserted by filters, dialogs and pagination.
  const mounted = new WeakMap();
  function bindPosters(scope = document) {
    let recordsById;
    const selector =
      ".poster,.streamMoviePoster,.tvMoviePoster,.presetCardPoster,.want-watch-poster,.awardPoster,.outdoorFilmItem,.filmCard,.rankCard,.boxPoster";
    const containers = [
      ...(scope.matches?.(selector) ? [scope] : []),
      ...(scope.querySelectorAll?.(selector) || []),
    ];
    for (const container of containers) {
      // Box-office cards have their own guarded poster resolver. Keeping them out
      // of this generic observer prevents a grouped source row from being searched
      // as if it were one film, while the ranking page still resolves single rows.
      if (container.closest("[data-box-film]")) continue;
      const card =
        container.closest(
          "[data-mi],[data-i],[data-popular-id],[data-id],[data-record-card],[data-box-film],.want-watch-item,.outdoorFilmEntry,.outdoorFilmWrap,.rankCard,.award-film-unit",
        ) || container;
      // Combined box-office source rows cannot be resolved as a single TMDB film.
      // Skip this generic observer too; the ranking renderer separately handles verified poster sets.
      if (card.dataset.boxGrouped === "true") continue;
      let movie = null;
      if (card.dataset.mi !== undefined)
        movie = root.CinelvaRatingResolve?.(card.dataset.mi, "calendar");
      else if (card.dataset.i !== undefined)
        movie = root.CinelvaRatingResolve?.(card.dataset.i, "search");
      if (!movie && card.dataset.recordCard) {
        recordsById =
          recordsById ||
          new Map(
            (root.CinelvaLibraryRecords?.all() || []).map((r) => [
              String(r.id),
              r,
            ]),
          );
        const record = recordsById.get(card.dataset.recordCard);
        if (record)
          movie = {
            ...record,
            tmdbId: id(record) || id(resolve(record)),
          };
      }
      const link = card.matches('a[href*="search.html"]')
        ? card
        : card.querySelector('a[href*="search.html"]');
      let linkId = 0,
        title = "";
      if (link) {
        const u = new URL(link.href, location.href);
        linkId = positive(u.searchParams.get("id"));
        title = u.searchParams.get("search") || "";
      }
      const explicit =
        positive(
          card.dataset.popularId || card.dataset.id || card.dataset.boxId,
        ) || linkId;
      movie = movie || {
        tmdbId: explicit,
        title:
          title ||
          card.querySelector(".title,.streamMovieTitle,.tvMovieTitle,strong,b")
            ?.textContent ||
          card.dataset.boxFilm ||
          "",
        year: card.dataset.boxYear,
      };
      decorateMovieMetadata(card, movie);
      const signature = [id(movie), movie.title, year(movie)].join("|");
      if (mounted.get(container) === signature) continue;
      mounted.set(container, signature);
      const image = container.querySelector("img");
      if (image) {
        const direct = normalizePoster(image.getAttribute("src"));
        if (direct) movie = { ...movie, poster: posterFor(movie) || direct };
        hydratePoster(image, movie);
      } else if (id(movie) || year(movie)) hydrateCard(container, movie);
    }
  }
  if (
    typeof document !== "undefined" &&
    typeof MutationObserver !== "undefined"
  ) {
    let queued = false;
    const schedule = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        bindPosters();
      });
    };
    const start = () => {
      loadCurrentLabels();
      bindPosters();
      new MutationObserver((records) => {
        if (records.some((r) => r.addedNodes.length)) schedule();
      }).observe(document.body, { childList: true, subtree: true });
    };
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }

  /* TMDB names the countries of a film in English on every page: here in Japanese, in their everyday form. What is not known stays as it came. */
  const PLAIN = { US: "アメリカ", HK: "香港", MO: "マカオ", MM: "ミャンマー", PS: "パレスチナ", CG: "コンゴ共和国", CD: "コンゴ民主共和国" };
  const SPOKEN = {
    "united states of america": "US", "united states": "US", "hong kong": "HK", macao: "MO", macau: "MO", turkey: "TR", "czech republic": "CZ", myanmar: "MM", burma: "MM",
    "bosnia and herzegovina": "BA", "palestinian territory": "PS", "palestinian territories": "PS", macedonia: "MK", congo: "CG", "cote d'ivoire": "CI", "côte d'ivoire": "CI",
    "libyan arab jamahiriya": "LY", "syrian arab republic": "SY", "lao people's democratic republic": "LA", "russian federation": "RU", "trinidad and tobago": "TT", "antigua and barbuda": "AG",
    "cape verde": "CV", swaziland: "SZ", "east timor": "TL", "brunei darussalam": "BN", "kyrgyz republic": "KG", "st. lucia": "LC",
  };
  const GONE = { "soviet union": "ソビエト連邦", yugoslavia: "ユーゴスラビア", czechoslovakia: "チェコスロバキア", "east germany": "東ドイツ", "serbia and montenegro": "セルビア・モンテネグロ" };
  let codeOf = null;
  function countryNames(m) {
    const raw = m?.countries || m?.production_countries || [], names = [...new Set((Array.isArray(raw) ? raw : [raw]).map((c) => String(c?.name || c?.iso_3166_1 || c || "").trim()).filter(Boolean))];
    if (typeof document !== "undefined" && document.documentElement.lang === "en") return names.map((n) => (n === "United States of America" ? "United States" : n));
    let japanese;
    try {
      japanese = new Intl.DisplayNames(["ja"], { type: "region", fallback: "none" });
      if (!codeOf) {
        const english = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }), letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
        codeOf = new Map();
        for (const a of letters) for (const b of letters) { const name = english.of(a + b); if (name && !codeOf.has(name.toLowerCase())) codeOf.set(name.toLowerCase(), a + b); }
      }
    } catch { japanese = null; }
    return [...new Set(names.map((name) => {
      const key = name.toLowerCase(), code = /^[A-Z]{2}$/.test(name) ? name : SPOKEN[key] || codeOf?.get(key);
      return GONE[key] || PLAIN[code] || (code && japanese?.of(code)) || name;
    }))];
  }

  // TMDB's Japanese genre list is machine-translated: history reads as a log, mystery as a riddle, westerns as the Occident.
  const GENRE_WORDS = { 履歴: "歴史", 謎: "ミステリー", 西洋: "西部劇" };
  const genreNames = (list) => [...new Set((Array.isArray(list) ? list : [list]).map((g) => String(g?.name || g || "").trim()).filter(Boolean).map((g) => GENRE_WORDS[g] || g))];

  root.CinelvaMovieIdentity = {
    id,
    genreNames,
    countryNames,
    year,
    movieMetadata,
    letterboxdLink,
    rottenTomatoesLink,
    movieReleaseDate,
    releaseDateLabel,
    formatMovieDate,
    eventDateLabel,
    eventDateText,
    fromApi,
    normalizePoster,
    ingest,
    ingestMany,
    resolve,
    fetchOne,
    posterFor,
    hydratePoster,
    hydrateCard,
    reportBroken,
    stats: () => ({
      movies: byId.size,
      posters: Object.keys(stored).length,
      aliases: aliases.size,
    }),
  };
})(window);
