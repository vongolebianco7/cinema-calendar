import { jaTitle, jaPeople, readablePoster, readableTitles, releaseTitle, unreadableTitle } from "../../../lib/ja-title";
import { readWithSnapshot, movieSnapshot } from "../../../lib/catalog-snapshot.cjs";
import { searchMovies } from "../../../lib/movie-search.cjs";
import { prisma } from "../../../lib/prisma";
import { json, rateLimited, options } from "../../../lib/http";
// Lenient Japanese-name matching: ignores separators, dakuten/handakuten,
// long-vowel marks and hiragana/katakana differences, so "ブラットピット" can
// find "ブラッド・ピット" and "ララランド" can find "ラ・ラ・ランド".
const foldKana = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .normalize("NFD")
    .replace(/[゙゚]/g, "")
    .normalize("NFC")
    .replace(/ー/g, "");

const isKanaOnly = (value: string): boolean => /^[ァ-ヶー]+$/.test(foldKana(value) || "x");

// TMDB tokenises on separators that people usually omit. Try bounded split
// points near the start of the word (at most two splits, at most 10 variants).
function splitVariants(query: string): string[] {
  const s = String(query || "").normalize("NFKC").replace(/[\s・･·]+/g, "");
  if (s.length < 3 || s.length > 14) return [];
  const cuts = [1, 2, 3, 4].filter((i) => i < s.length - 1);
  const out = new Set<string>();
  const cut = (idx: number[]) => { let prev = 0; const parts: string[] = []; for (const i of idx) { parts.push(s.slice(prev, i)); prev = i; } parts.push(s.slice(prev)); return parts.join(" "); };
  for (const a of cuts) out.add(cut([a]));
  for (const a of cuts) for (const b of cuts) if (b > a) out.add(cut([a, b]));
  return [...out].slice(0, 10);
}


export const dynamic = "force-dynamic";
const TMDB_BASE = "https://api.themoviedb.org/3";

function tmdbAuth(url: URL) {
  const token = process.env.TMDB_READ_ACCESS_TOKEN || process.env.TMDB_API_TOKEN;
  const apiKey = process.env.TMDB_API_KEY;
  const headers: Record<string,string> = { accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (apiKey) url.searchParams.set("api_key", apiKey);
  return token || apiKey ? headers : null;
}

export async function GET(request: Request) {
  const limited=rateLimited(request,90);if(limited)return limited;
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const limit = Math.min(Math.max(Number(searchParams.get("limit") || 50), 1), 100);

  const catalog = await readWithSnapshot(async()=>{
  let rows = await prisma.movie.findMany({
    where: q ? { OR: [
      { title: { contains: q, mode: "insensitive" } },
      { originalTitle: { contains: q, mode: "insensitive" } },
    ] } : undefined,
    include: { releases: { orderBy: { date: "asc" } } },
    orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
    take: limit,
  });

  // Fallback for searches such as スターウォーズ versus スター・ウォーズ.
  // The value is bound by Prisma's tagged SQL API, not concatenated into SQL.
  const compact = (q || "").normalize("NFKC").toLocaleLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "");
  if (q && compact.length >= 2 && rows.length < limit) {
    const normalizedMatches = await prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Movie"
      WHERE regexp_replace(lower("title"), '[[:space:][:punct:]・･：！？（）「」『』【】―]', '', 'g') LIKE ${"%" + compact + "%"}
         OR regexp_replace(lower(COALESCE("originalTitle", '')), '[[:space:][:punct:]・･：！？（）「」『』【】―]', '', 'g') LIKE ${"%" + compact + "%"}
      LIMIT ${limit}
    `;
    const extraIds = normalizedMatches.map(row => row.id).filter(id => !rows.some(row => row.id === id));
    if (extraIds.length) {
      const extra = await prisma.movie.findMany({
        where: { id: { in: extraIds } },
        include: { releases: { orderBy: { date: "asc" } } },
        take: limit - rows.length,
      });
      rows = [...rows, ...extra];
    }
  }

  // Keep the response shape identical to TMDB catalog results so the static
  // frontend can render local DB hits and remote hits through the same path.
  const movies = rows.map((m:any)=>{
    const firstRelease = m.releases?.[0];
    const date = firstRelease?.date ? firstRelease.date.toISOString().slice(0,10) : "";
    return {
      id: m.tmdbId ?? m.id,
      tmdbId: m.tmdbId ?? null,
      title: jaTitle(m.tmdbId, m.title),
      original_title: m.originalTitle ?? "",
      overview: m.overview ?? "",
      date,
      year: date.slice(0,4),
      score: m.score ?? 0,
      votes: m.votes ?? 0,
      runtime: m.runtime ?? 0,
      director: jaPeople(m.director),
      genres: Array.isArray(m.genres) ? m.genres : [],
      countries: Array.isArray(m.countries) ? m.countries : [],
      poster: m.posterUrl ? String(m.posterUrl).replace(/\/[\w-]{20,}\.\w+$/, p => readablePoster(p) || p) : null,
      event: firstRelease?.event ?? "catalog",
      service: firstRelease?.service ?? "作品カタログ",
      source: firstRelease?.source ?? "database",
      source_url: firstRelease?.sourceUrl ?? null,
      catalog: !firstRelease,
    };
  });

  return {movies};
  }, ()=>movieSnapshot(q,limit));
  const movies = catalog.movies as any[];
  let external: any[] = [];
  let externalSearch = { truncated: false, incomplete: false, requests: 0 };
  if (q && q.length >= 2) {
    try {
      const authUrl = new URL(TMDB_BASE + "/search/movie");
      const headers = tmdbAuth(authUrl);
      if (headers) {
        const deadline = Date.now() + 8000;
        const result = await searchMovies({
          query: q,
          // The reviewed snapshot can supply a spelling even when the
          // requested local result limit excludes the matching catalog entry.
          titles: [...movies, ...movieSnapshot(q, 100).movies],
          fetchPage: async (query: string, page: number) => {
            const remaining = deadline - Date.now();
            if (remaining <= 0) throw new Error("TMDB search deadline");
            const url = new URL(authUrl);
            url.searchParams.set("query", query);
            url.searchParams.set("page", String(page));
            url.searchParams.set("language", "ja-JP");
            url.searchParams.set("region", "JP");
            url.searchParams.set("include_adult", "false");
            const res = await fetch(url, { headers, next: { revalidate: 3600 }, signal: request.signal ? AbortSignal.any([request.signal, AbortSignal.timeout(Math.min(2500, remaining))]) : AbortSignal.timeout(Math.min(2500, remaining)) });
            if (!res.ok) throw new Error(`TMDB search status ${res.status}`);
            return res.json();
          },
        });
        externalSearch = { truncated: result.truncated, incomplete: result.incomplete, requests: result.requests };
        const localIds = new Set(movies.map((m:any)=>String(m.tmdbId||m.id||"")));
        external = result.results
          .filter((m:any)=>!localIds.has(String(m.id)))
          .map((m:any)=>({
            id: m.id,
            tmdbId: m.id,
            title: jaTitle(m.id, m.title),
            original_title: m.original_title,
            original_language: m.original_language,
            overview: m.overview,
            date: m.release_date,
            release_date: m.release_date || "",
            // region=JP is a presentation preference, with a primary-date fallback.
            release_date_source: "tmdb_region_with_primary_fallback",
            release_date_region_requested: "JP",
            year: (m.release_date||"").slice(0,4),
            score: m.vote_average,
            votes: m.vote_count,
            poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${readablePoster(m.poster_path)}` : null,
            event: "catalog",
            service: "作品カタログ",
            source: "tmdb",
            catalog: true,
          }));
        // Spelling without separators (ララランド for ラ・ラ・ランド): retry bounded split variants.
        const foldKey = foldKana(q);
        const hasLenient = [...movies, ...external].some((m: any) => foldKana(m.title).includes(foldKey) || foldKana(m.original_title).includes(foldKey));
        if (!hasLenient && isKanaOnly(q) && foldKey.length >= 3) {
          const seen = new Set(external.map((m: any) => String(m.tmdbId)).concat(movies.map((m: any) => String(m.tmdbId || m.id || ""))));
          const pages = await Promise.all(splitVariants(q).map(async (variant) => {
            const remaining = deadline - Date.now();
            if (remaining <= 0) return [] as any[];
            try {
              const url = new URL(authUrl);
              url.searchParams.set("query", variant);
              url.searchParams.set("language", "ja-JP");
              url.searchParams.set("region", "JP");
              url.searchParams.set("include_adult", "false");
              const res = await fetch(url, { headers, next: { revalidate: 3600 }, signal: AbortSignal.timeout(Math.min(2500, remaining)) });
              return res.ok ? ((await res.json()).results || []) : [];
            } catch { return [] as any[]; }
          }));
          for (const m of pages.flat()) {
            if (!m || seen.has(String(m.id))) continue;
            if (!(foldKana(m.title).includes(foldKey) || foldKana(m.original_title).includes(foldKey))) continue;
            seen.add(String(m.id));
            external.push({ id: m.id, tmdbId: m.id, title: jaTitle(m.id, m.title), original_title: m.original_title, original_language: m.original_language, overview: m.overview, date: m.release_date, release_date: m.release_date || "", release_date_source: "tmdb_region_with_primary_fallback", release_date_region_requested: "JP", year: (m.release_date || "").slice(0, 4), score: m.vote_average, votes: m.vote_count, poster: m.poster_path ? `https://image.tmdb.org/t/p/w342${readablePoster(m.poster_path)}` : null, event: "catalog", service: "作品カタログ", source: "tmdb", catalog: true });
          }
        }
        // Films whose title is still in another script: the Japanese release title for the first few, else the English one.
        const english = async (path: string, params: Record<string, string>) => {
          const url = new URL(TMDB_BASE + path), auth = tmdbAuth(url);
          for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
          const res = await fetch(url, { headers: auth || headers, next: { revalidate: 86400 }, signal: AbortSignal.timeout(2500) });
          return res.ok ? res.json() : {};
        };
        await Promise.all(external.filter(unreadableTitle).slice(0, 6).map(async (m: any) => {
          try { const title = releaseTitle(await english(`/movie/${m.id}`, { language: "ja-JP", append_to_response: "alternative_titles,translations" })); if (title) m.title = title; } catch { /* keep the original */ }
        }));
        await readableTitles(external, async () => (await english("/search/movie", { query: q, language: "en-US", region: "JP", include_adult: "false" }) as any).results || []);
      } else externalSearch.incomplete = true;
    } catch (e) { externalSearch.incomplete = true; console.warn("TMDB search unavailable"); }
  }

  return json({ ...catalog, movies, external, external_search: externalSearch, count: movies.length + external.length });
}

export async function OPTIONS(request:Request){return options(request)}
