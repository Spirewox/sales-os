/**
 * The dev server compiles each route on its first request, and a compile can reload open pages.
 * Compile the routes the journeys visit before any test runs.
 */
const ROUTES = ['/login', '/', '/credits', '/sales', '/inventory', '/pos', '/kitchen', '/settings', '/customers'];

export default async function globalSetup() {
  const base = `http://localhost:${process.env.E2E_WEB_PORT ?? 3456}`;
  for (const route of ROUTES) {
    // A first compile now and then answers 500 while it settles; the next request is served.
    let status = 0;
    for (let attempt = 0; attempt < 3 && status !== 200; attempt++) {
      status = (await fetch(base + route, { signal: AbortSignal.timeout(300_000) })).status;
    }
    if (status !== 200) throw new Error(`Warming ${route} failed: ${status}`);
  }
}
