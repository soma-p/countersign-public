// Before a run against a deployed URL, wake the Worker and fetch the app shell once,
// so the first test does not pay for the cold start.
export default async function warmUp() {
  const base = process.env.E2E_BASE_URL;
  if (!base) return;
  for (const path of ['/api/me', '/', '/new']) {
    await fetch(new URL(path, base), { headers: { 'x-user': 'u_dana' } }).catch(() => undefined);
  }
}
