/* Deterministic freshness filter for official cinema showtimes. */
(function (root) {
  const MAX_AGE_MS = 24 * 60 * 60 * 1000;
  const MAX_FUTURE_SKEW_MS = 60 * 60 * 1000;

  function tokyoDate(now) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
  }

  function snapshot(data, now = new Date()) {
    const generatedAt = Date.parse(data && data.generated_at);
    const age = now.getTime() - generatedAt;
    const fresh = Number.isFinite(generatedAt) && age >= -MAX_FUTURE_SKEW_MS && age <= MAX_AGE_MS;
    const today = tokyoDate(now);
    const schedules = data && Array.isArray(data.schedules) ? data.schedules : [];
    // Rows carried over from an earlier run keep their own verification time,
    // and are hidden once that is older than the same 24-hour window.
    const rowFresh = (row) => {
      if (!row.verified_at) return true;
      const verifiedAt = Date.parse(row.verified_at);
      const rowAge = now.getTime() - verifiedAt;
      return Number.isFinite(verifiedAt) && rowAge >= -MAX_FUTURE_SKEW_MS && rowAge <= MAX_AGE_MS;
    };
    const rows = fresh
      ? schedules.filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.date || "") && row.date >= today && rowFresh(row))
      : [];
    return { fresh, today, rows };
  }

  root.CinelvaTheaterSchedule = { snapshot };
  if (typeof module !== "undefined" && module.exports) module.exports = { snapshot };
})(globalThis);
