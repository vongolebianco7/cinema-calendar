const { test } = require('node:test');
const assert = require('node:assert/strict');
const { snapshot } = require('../js/cinelva-theater-schedule.js');

const now = new Date('2026-10-17T03:00:00.000Z');
const schedule = (generated_at, dates) => ({
  generated_at,
  schedules: dates.map((date) => ({ theater: '109シネマズ港北', date, start: '10:00' })),
});

test('only fresh future official showtimes are available to the UI', () => {
  const result = snapshot(schedule('2026-10-17T02:30:00.000Z', ['2026-10-16', '2026-10-17', '2026-10-18']), now);
  assert.equal(result.fresh, true);
  assert.deepEqual(result.rows.map((row) => row.date), ['2026-10-17', '2026-10-18']);
  assert.equal(result.today, '2026-10-17');
});

test('stale or invalid snapshots never expose their showtimes', () => {
  assert.deepEqual(snapshot(schedule('2026-10-15T02:00:00.000Z', ['2026-10-18']), now).rows, []);
  assert.deepEqual(snapshot(schedule('not-a-date', ['2026-10-18']), now).rows, []);
});

test('a future-dated snapshot beyond the clock tolerance is rejected', () => {
  assert.equal(snapshot(schedule('2026-10-17T05:00:00.000Z', ['2026-10-18']), now).fresh, false);
});

test('carried-over rows are hidden once their own verification is older than 24 hours', () => {
  const data = {
    generated_at: '2026-10-17T02:30:00.000Z',
    schedules: [
      { theater: '109シネマズ港北', date: '2026-10-18', start: '10:00' },
      { theater: '109シネマズ川崎', date: '2026-10-18', start: '11:00', carried_over: true, verified_at: '2026-10-16T20:00:00.000Z' },
      { theater: '109シネマズ湘南', date: '2026-10-18', start: '12:00', carried_over: true, verified_at: '2026-10-15T20:00:00.000Z' },
    ],
  };
  assert.deepEqual(snapshot(data, now).rows.map((row) => row.theater), ['109シネマズ港北', '109シネマズ川崎']);
});

test('the theaters page tells visitors up front when the showtime snapshot is stale', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'theaters.html'), 'utf8');
  assert.match(html, /id="scheduleStale"[^>]*hidden/);
  assert.match(html, /staleNote\.hidden=CinelvaTheaterSchedule\.snapshot\(scheduleData\)\.fresh/);
});
