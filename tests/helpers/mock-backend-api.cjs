'use strict';

// Browser UI tests must not depend on the production API.
// Register this fallback before scenario-specific routes; later routes win.
// Responses carry CORS headers so cross-origin fetches from the static pages succeed.
module.exports = async function mockBackendApi(routeable) {
  await routeable.route(
    /^https:\/\/(?:cinelva-api\.vongole-bianco-7\.workers\.dev)\/api\//,
    async (route) => {
      const request = route.request();
      const requestHeaders = request.headers();
      const cors = {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, OPTIONS',
        'access-control-allow-headers': requestHeaders['access-control-request-headers'] || 'content-type',
      };
      if (request.method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors });
        return;
      }
      const pathname = new URL(request.url()).pathname;
      let body = {
        movies: [],
        external: [],
        results: [],
        people: [],
        ids: [],
        providers: [],
        theaters: [],
        events: [],
        tv: [],
        items: [],
      };
      if (pathname.endsWith('/movie-detail')) body = { movie: null };
      else if (pathname.endsWith('/people')) body = { people: [], ids: [] };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(body),
      });
    },
  );
};
