'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));

test('streaming provider observations are not described as complete premiere coverage', () => {
  const sources = readJson('data/streaming_sources.json');
  const feeds = readJson('data/streaming-official-feeds.json');
  const registry = readJson('quality/external-data-registry.json');
  const availability = registry.categories.find((item) => item.id === 'streaming-availability');
  const premieres = registry.categories.find((item) => item.id === 'streaming-premieres');
  const discovery = registry.categories.find((item) => item.id === 'streaming-premiere-discovery');

  assert.ok(sources.services.length > 0, 'provider inventory remains explicit');
  assert.ok(sources.services.every((service) => service.official_url), 'each listed service retains an official reference');
  const discoveryServices = new Set(
    sources.services.filter((service) => service.auto_premiere_discovery).map((service) => service.name),
  );
  const feedServices = new Set(feeds.feeds.map((feed) => feed.service));
  assert.deepEqual(
    [...discoveryServices].sort(),
    [...feedServices].sort(),
    'automated announcement discovery is limited to configured official feeds',
  );
  assert.deepEqual(
    feeds.feeds.map(({ service, source_id, url, format }) => ({ service, source_id, url, format })),
    [
      {
        service: 'Netflix',
        source_id: 'netflix_official_rss',
        url: 'https://about.netflix.com/ja/feed.xml',
        format: 'rss',
      },
      {
        service: 'Prime Video',
        source_id: 'amazon_japan_official_rss',
        url: 'https://www.aboutamazon.jp/rss/feed.rss',
        format: 'rss',
      },
      {
        service: 'Apple TV+',
        source_id: 'apple_tv_press_atom',
        url: 'https://www.apple.com/tv-pr/news-feed.xml',
        format: 'atom',
      },
    ],
    'only publisher-advertised official syndication endpoints may be configured',
  );
  assert.match(availability.coverage, /not a complete provider catalogue/i);
  assert.equal(premieres.status, 'manual', 'official premiere announcements remain manually reviewed');
  assert.match(premieres.coverage, /not current availability/i);
  assert.equal(discovery.status, 'automated');
  assert.equal(discovery.dataset, 'data/streaming-announcement-candidates.json');
  assert.match(discovery.coverage, /別途審査/);
  assert.match(discovery.coverage, /網羅ではない/);
  assert.match(discovery.trigger, /直近の成功候補を保持/);
});

test('unavailable theater schedules and nationwide television are not reported as automated', () => {
  const registry = readJson('quality/external-data-registry.json');
  const get = (id) => registry.categories.find((item) => item.id === id);
  const theaters = get('theater-showtimes');
  const television = get('television-schedules');
  const animeBroadcasts = get('anime-film-tv-broadcasts');

  // Stopped 2026-12-03 until 109 Cinemas grants publication permission.
  assert.equal(theaters.status, 'disabled-pending-permission');
  assert.match(theaters.coverage, /掲載していない/);
  assert.equal(readJson('data/source_registry.json').sources.find((s) => s.id === '109cinemas').mode, 'disabled');
  assert.deepEqual(readJson('data/theater_schedules.json').schedules, []);
  assert.equal(television.status, 'manual');
  assert.match(television.coverage, /全国.*網羅を保証しない/);
  assert.equal(animeBroadcasts.status, 'automated');
  assert.match(animeBroadcasts.coverage, /全国/);
  assert.match(animeBroadcasts.coverage, /網羅ではありません/);
});
