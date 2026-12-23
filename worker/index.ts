import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Decision, FlagState, RiskTier, User } from '../shared/types';
import { insights } from './insights';
import { seedSql } from './seed';
import {
  HttpError,
  addComment,
  assign,
  createSubmission,
  decide,
  getSubmission,
  listSubmissions,
  overrideRisk,
  resolveComment,
  resubmit,
  setFlag,
} from './service';

export interface Env {
  DB: D1Database;
}

type Ctx = { Bindings: Env; Variables: { user: User } };

export const app = new Hono<Ctx>().basePath('/api');

let seeded = false;
async function ensureSeeded(db: D1Database) {
  if (seeded) return;
  const n = await db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>();
  if (!n?.n) await db.exec(seedSql());
  seeded = true;
}

app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: 'Something went wrong on our side. Try again.' }, 500);
});

/**
 * Identity (docs/adr/0005): the demo picks a persona and sends it as X-User.
 * Swapping in SSO means replacing this middleware only.
 */
app.use('*', async (c, next) => {
  await ensureSeeded(c.env.DB);
  const id = c.req.header('x-user') ?? 'u_priya';
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>();
  if (!user) return c.json({ error: 'Unknown user' }, 401);
  c.set('user', user);
  await next();
});

const body = async <T>(c: Context<Ctx>): Promise<T> => {
  try {
    return (await c.req.json()) as T;
  } catch {
    throw new HttpError(400, 'Request body must be JSON');
  }
};

app.get('/me', (c) => c.json(c.get('user')));

app.get('/bootstrap', async (c) => {
  const [users, partners, disclosures] = await c.env.DB.batch<Record<string, any>>([
    c.env.DB.prepare('SELECT * FROM users ORDER BY role DESC, name'),
    c.env.DB.prepare('SELECT * FROM partners ORDER BY name'),
    c.env.DB.prepare('SELECT * FROM disclosures ORDER BY title'),
  ]);
  return c.json({
    users: users.results,
    partners: partners.results,
    disclosures: disclosures.results.map((d) => ({
      id: d.id,
      title: d.title,
      products: JSON.parse(d.products),
      channels: JSON.parse(d.channels),
      body: d.body,
      updatedAt: d.updated_at,
      updatedBy: d.updated_by,
    })),
  });
});

app.get('/submissions', async (c) => {
  const user = c.get('user');
  const scope = c.req.query('scope') ?? 'queue';
  if (scope === 'mine') return c.json(await listSubmissions(c.env.DB, 's.submitted_by = ?', [user.id]));
  if (scope === 'approved') return c.json(await listSubmissions(c.env.DB, "s.status = 'approved'"));
  if (scope === 'all') return c.json(await listSubmissions(c.env.DB));
  return c.json(await listSubmissions(c.env.DB, "s.status IN ('in_review', 'changes_requested')"));
});

app.get('/submissions/:id', async (c) => c.json(await getSubmission(c.env.DB, c.req.param('id'))));

app.post('/submissions', async (c) => {
  const id = await createSubmission(c.env.DB, c.get('user'), await body(c));
  return c.json(await getSubmission(c.env.DB, id), 201);
});

app.post('/submissions/:id/versions', async (c) => {
  const id = c.req.param('id');
  await resubmit(c.env.DB, c.get('user'), id, await body(c));
  return c.json(await getSubmission(c.env.DB, id), 201);
});

app.post('/submissions/:id/assign', async (c) => {
  const id = c.req.param('id');
  const { userId } = await body<{ userId: string | null }>(c);
  await assign(c.env.DB, c.get('user'), id, userId ?? null);
  return c.json(await getSubmission(c.env.DB, id));
});

app.post('/submissions/:id/findings/:ruleId', async (c) => {
  const id = c.req.param('id');
  const { state, reason } = await body<{ state: FlagState; reason?: string }>(c);
  if (!['open', 'confirmed', 'dismissed'].includes(state)) throw new HttpError(400, 'Unknown state');
  await setFlag(c.env.DB, c.get('user'), id, c.req.param('ruleId'), state, reason ?? '');
  return c.json(await getSubmission(c.env.DB, id));
});

app.post('/submissions/:id/comments', async (c) => {
  const id = c.req.param('id');
  const b = await body<{ quote: string; offset: number; body: string; kind: 'required' | 'suggestion' }>(c);
  if (!['required', 'suggestion'].includes(b.kind)) throw new HttpError(400, 'Unknown comment type');
  await addComment(c.env.DB, c.get('user'), id, b);
  return c.json(await getSubmission(c.env.DB, id), 201);
});

app.post('/comments/:id/resolve', async (c) => {
  const { resolved, submissionId } = await body<{ resolved: boolean; submissionId: string }>(c);
  await resolveComment(c.env.DB, c.get('user'), c.req.param('id'), resolved !== false);
  return c.json(await getSubmission(c.env.DB, submissionId));
});

app.post('/submissions/:id/decision', async (c) => {
  const id = c.req.param('id');
  const b = await body<{ decision: Decision; note?: string; conditions?: string; expiresMonths?: number }>(c);
  if (!['approve', 'approve_conditions', 'changes', 'reject'].includes(b.decision)) throw new HttpError(400, 'Unknown decision');
  await decide(c.env.DB, c.get('user'), id, b);
  return c.json(await getSubmission(c.env.DB, id));
});

app.post('/submissions/:id/risk', async (c) => {
  const id = c.req.param('id');
  const { tier, reason } = await body<{ tier: RiskTier; reason: string }>(c);
  if (!['high', 'medium', 'low'].includes(tier)) throw new HttpError(400, 'Unknown tier');
  await overrideRisk(c.env.DB, c.get('user'), id, tier, reason ?? '');
  return c.json(await getSubmission(c.env.DB, id));
});

app.put('/disclosures/:id', async (c) => {
  const user = c.get('user');
  if (user.role !== 'lead') throw new HttpError(403, 'Only the compliance lead edits the library');
  const b = await body<{ title: string; body: string }>(c);
  if (!b.title?.trim() || !b.body?.trim()) throw new HttpError(400, 'Title and text are required');
  const r = await c.env.DB.prepare('UPDATE disclosures SET title = ?, body = ?, updated_at = ?, updated_by = ? WHERE id = ?')
    .bind(b.title.trim(), b.body.trim(), new Date().toISOString(), user.id, c.req.param('id'))
    .run();
  if (!r.meta.changes) throw new HttpError(404, 'Disclosure not found');
  return c.json({ ok: true });
});

app.get('/insights', async (c) => c.json(await insights(c.env.DB)));

app.post('/admin/reset', async (c) => {
  await c.env.DB.exec(seedSql());
  return c.json({ ok: true });
});

app.all('*', (c) => c.json({ error: 'Not found' }, 404));

export default app;
