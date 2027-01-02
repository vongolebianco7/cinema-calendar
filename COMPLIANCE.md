# CINEMA DAYS Compliance Policy

CINEMA DAYS treats legal compliance, source terms, and intellectual-property rights as a release gate.

## Core rule

Do not implement a data source merely because it is technically accessible.

Before adding or expanding any source, confirm that the intended use is permitted. If permission is unclear, do not automate collection from that source.

## Source checklist

For every new external source, review:

- Official API availability and API terms
- Website terms of service / terms of use
- robots.txt and published crawler guidance
- Attribution requirements
- Commercial vs non-commercial restrictions
- Reproduction / redistribution restrictions
- Rate limits and reasonable request frequency
- Whether storing the data in our own database is permitted
- Whether displaying excerpts, ratings, reviews, images, or metadata is permitted
- Whether the source requires a link back or other credit

Prefer, in order:

1. Official API
2. Official downloadable/open data
3. Official pages where automated access is clearly permitted
4. Manual/curated sourced data

If none of the above is clearly allowed, do not automate collection.

## Copyright and content reuse

- Do not reproduce full reviews, criticism, articles, or other copyrighted text.
- Use minimal factual summaries and link to the original source.
- Do not republish third-party images unless their use is permitted.
- Do not infer or fabricate facts, release dates, versions, relationships, or citations.
- Store provenance for sourced claims whenever practical.

## Movie relationships / criticism

For influence, homage, remake, source material, version differences, restoration history, and critical interpretation:

- Prefer primary sources such as interviews, official production notes, distributor materials, archives, or rights-holder statements.
- Secondary sources may be used when reputable and clearly attributed.
- Every non-obvious relationship should retain source name and source URL.
- AI-generated similarity alone must not be presented as a factual relationship.

## Streaming and theater data

- Prefer official provider APIs and official schedules.
- Do not bypass authentication, paywalls, anti-bot measures, or technical access controls.
- Do not increase crawl frequency beyond what is reasonably necessary.
- If a provider prohibits automated collection, exclude that provider rather than work around the restriction.

## Wikipedia setting categories

Reviewed 2026-12-28 at the owner's request. The movie settings map reads which films are listed under the categories 「◯◯を舞台とした映画作品」, through the Wikidata Query Service's MediaWiki bridge: one request at a time, a descriptive User-Agent, manual runs only. On 2026-12-29 the owner asked for far more films, so the matching categories of the English, French, Italian, Spanish, German, Korean, Portuguese, Russian and 24 smaller editions were added under the same licence, read through the official MediaWiki API (requests in series, `maxlag`, the same User-Agent, manual runs only). No article text or image is copied. Wikipedia is CC BY-SA 4.0, so `credits.html` names it, links to the source and the licence, says the listing was adapted and offers the adapted listing under the same licence.

On 2026-12-30 the owner asked to leave out places a film only passes through. For films listed under several places the job reads the film's article through the Wikipedia API (one request at a time, manual runs only) and stores two counts per place: mentions in the introduction and in the plot. No article text is stored or shown.

## Third-party review services

For services such as Filmarks, where CINEMA DAYS does not have an explicit data-use agreement or licensed API:

- Do not scrape ratings, rankings, review counts, reviews, or proprietary metadata.
- Do not cache or store those ratings or rankings in CINEMA DAYS.
- Do not reproduce or rebuild the service's ranking product.
- Do not use third-party logos unless their trademark guidelines expressly permit it.
- A normal text link to the service's public page/search may be used where appropriate.
- If an official licensed API or written permission becomes available, perform a fresh compliance review before using any data.

## Reviews and ratings

- Do not scrape or republish user reviews or proprietary ratings unless the source explicitly permits it.
- Prefer outbound links to the relevant title page when reuse rights are unclear.

## Operational requirement

A new source is not production-ready until its compliance review is complete.

The nationwide OpenStreetMap theater updater is paused: a full-country Overpass request must not run on a timer or retry against another public instance. Continue serving the existing static theater snapshot until a smaller permitted refresh method is reviewed.

Theaters outside Japan (`data/world-theaters.json`) come from the published OpenStreetMap planet file, which is distributed for bulk download. It is read once by hand from the public AWS Open Data copy, never on a timer, and no map or Overpass server is queried. The extract stays under the ODbL and is credited on the map and on the credits page. Entries marked adult, private, closed or without a name are left out.

When terms change or a source requests removal, disable the integration promptly and retain only data we are permitted to keep.

## Priority

When product completeness conflicts with compliance, compliance wins.


## Automated source registry

Production automation must consult `data/source_registry.json`.

- `approved`: may be used by automated production workflows, subject to listed requirements.
- `link_only`: may only be referenced through ordinary outbound links; no scraping, caching, or republication.
- `disabled`: must not be used for automated collection or republication.

Automated workflows must pass `scripts/check_sources.py` before collecting production data. Changing a source from `disabled` or `link_only` to `approved` requires a fresh compliance review and documented legal/contractual basis.

The Syoboi Calendar integration uses its documented RSS2/JSON feed, which the provider's help permits for automated copying. It imports only future rows marked with the provider's movie category (8), identifies the app, sends one request per daily run, caches normalized results and conditional-request validators, preserves the last good snapshot on errors, and explicitly disclaims all-channel coverage. It does not fetch HTML.


## Zero-cost / non-commercial release gate

Cinelva is operated as a personal, non-commercial project. Paid APIs, metered paid add-ons, advertising, subscriptions, purchases, donations, affiliate monetization, and any feature that can create an automatic usage charge are out of scope.

Before enabling a service or feature in production, confirm all of the following:

- It is permitted for personal, non-commercial use.
- The enabled plan has no automatic paid overage for the feature being used.
- No paid API key or paid AI/model endpoint is required.
- Required attribution and branding are present.
- Automated collection, caching, storage, display, and redistribution are permitted for the exact intended use.
- Copyrighted artwork is not exported or redistributed beyond the permission actually granted.
- No authentication, paywall, anti-bot measure, or technical access control is bypassed.
- No personal, payment, password, or other sensitive user data is collected.

If any item is unclear, keep the integration disabled until the terms or permission are confirmed.

### Hosting constraints

- GitHub Pages must remain within its permitted project-hosting use and must not be used as a commercial SaaS/e-commerce host.
- Vercel Hobby must remain personal and non-commercial. Cinelva must not opt into paid plans or paid overage features.
- Hitting a free-tier limit is treated as a service-availability event, not a reason to enable billing automatically.

### Generative AI

Production Cinelva must not require OpenAI or another paid generative-AI API. The concierge may use deterministic parsing and approved free data APIs only unless this policy is explicitly changed after a fresh cost/compliance review.

### Social exports

Owner decision (2026-12-01): My Best 10 social export images include TMDB poster thumbnails. This was chosen knowingly by the owner despite the unverified redistribution rights for that use; it is an accepted risk, not a verified license. Every export image must keep the visible "Poster images: TMDB" credit. Do not add other third-party artwork (stills, logos, key visuals) to exports, and do not use posters in paid promotion or advertising creatives. Revisit this decision if TMDB, a rights holder, or a platform raises an objection; removing posters from exports must remain a one-line change.


## 映画批評

- 批評の要約・評点・引用は掲載しない（2026-12-24に機能を終了）。作品情報や題名から批評を推測して表示することもしない。
- 再開する場合は、出典ごとに利用条件を確認してから判断する。
- 旧YouTube検索エンドポイントは410のみ返す。YouTube APIや有料APIへの利用者起点のアクセスはない。

## 109 Cinemas showtimes and trademarks

- Stopped since 2026-12-03 pending publication permission from the operator: the collector job is disabled and no showtimes are published. The rules below apply only if it is re-approved.
- `scripts/update_theaters.py` checks robots.txt through `scripts/robots_guard.py` before any schedule request. A disallowing, forbidden or unreadable policy stops the run and keeps the previous verified snapshot.
- The 109 Cinemas site policy/terms page has not yet been reviewed by the owner; until it is, collection remains owner-approved without operator permission (see `data/source_registry.json`). If the terms prohibit automated collection, switch the source to `disabled`.
- Format and brand names (IMAX, Dolby Cinema, Dolby Atmos, 4DX, ScreenX, theater names) are used only descriptively. Do not use their logos or imply endorsement. Public pages carry the TMDB notice, a trademark notice and a link to `credits.html#trademarks`.

### Weekly public source page change detection

`official_event_page_change_watch` (owner-approved 2026-12-03) lets `.github/workflows/watch-sources.yml` check, once a week, only the public pages already cited as sources in the curated event data (`events`, `outdoor-events`, `revival_screenings`, `special_screenings`). It requests pages on hosts enabled in `quality/source-watch-allowlist.json` after checking robots.txt through `scripts/robots_guard.py`, stores only a SHA-256 of the visible text with status and timestamps (never page text, personal data or credentials), and opens an Issue for manual review when a page changes. Event data is never updated automatically from a page.

Currently enabled: `www.ttcg.jp` and `www.hibiya.tokyo-midtown.com` (robots.txt and terms reviewed 2026-12-03; neither prohibits automated access). Other hosts are listed as `enabled: false`. Enabling a host requires reviewing its terms first and recording the result in the allowlist; if a site objects or prohibits automated access, disable it immediately.

## Satellite pictures on the settings map

Reviewed 2026-12-30 at the owner's request. The closer ground around the places comes from the ESA WorldCover Sentinel-2 RGBNIR composite of 2021, published as open data on AWS (https://registry.opendata.aws/esa-worldcover-vito-composites/) under CC BY 4.0, free and without an account. `scripts/build_terrain_tiles.py` reads only the reduced copies inside the files, in a manual run of the workflow "Build movie settings map" (level 7 at an eighth, level 9 around the towns at a quarter of the original size). The pictures are reduced, recoloured and hosted by the site itself; visitors contact no third party. Credit and licence are shown on `credits.html`.

## Country names on the settings map

Reviewed 2026-12-31. The names of the countries on the globe and the country of each town come from Natural Earth 1:50m "Admin 0 - Countries" (public domain, https://www.naturalearthdata.com/about/terms-of-use/), the source of the borders. `scripts/build_country_names.py` turns a downloaded copy into `assets/map/countries.json`; visitors contact no third party. Names follow everyday Japanese usage; a city whose status is disputed keeps its own name instead of a country's.

## Stations and railways on the theater layer

Reviewed 2027-01-02 at the owner's request. Railways and stations of Japan come from 国土数値情報「鉄道データ」2024年版 (N02-24) of 国土交通省, CC BY 4.0 for the editions from 2020 on (https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2024.html). `scripts/build_rail_map.py` turns the two downloaded files into `assets/map/rail-lines.json` and `assets/map/rail-stops.json` (lines simplified, stations ranked); visitors contact no third party. The files were read from a public copy on GitHub (SHA-256 of the railway sections c9e2a157…). Credit is shown on the map and on `credits.html`.

## Colour of the cities on the settings map

Reviewed 2026-12-31 at the owner's request. Where towns lie comes from the class "built-up" of the ESA WorldCover 10 m 2021 v200 land cover map, open data on AWS (https://registry.opendata.aws/esa-worldcover-vito/) under CC BY 4.0, free and without an account. `scripts/paint_cities.py` reads only the reduced copies inside the files, each file once, in a manual run of the workflow "Build movie settings map", and tints the pictures the site already hosts; `scripts/clear_sea.py` uses its classes "water" and "no data" in the same way to clear green patches out of the sea; visitors contact no third party. The tint is a design choice, not a photograph. Credit and licence are shown on `credits.html`.
