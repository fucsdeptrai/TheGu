import { randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import sharp from 'sharp';
import { shoes } from '../app/catalog.ts';
import { jobIdPattern, photoFormats, photoLimit } from '../app/thu-guoc/contracts.ts';
import { CodexImageError, discardCodexImages, renderShoe } from './try-on-codex.mjs';

const token = process.env.TRY_ON_WORKER_TOKEN;
const codexHome = process.env.TRY_ON_CODEX_HOME;
if (!token || token.length < 32 || !codexHome) {
  throw new Error('Set TRY_ON_WORKER_TOKEN (at least 32 characters) and TRY_ON_CODEX_HOME.');
}

const root = resolve(process.env.TRY_ON_DATA_DIR || join(homedir(), '.the-gu', 'try-on'));
const jobsDir = join(root, 'jobs');
const codexBin = process.env.TRY_ON_CODEX_BIN || 'codex';
const port = positiveSetting('TRY_ON_WORKER_PORT', 3011);
const memberLimit = positiveSetting('TRY_ON_MEMBER_DAILY_LIMIT', 2);
const dailyLimit = positiveSetting('TRY_ON_DAILY_LIMIT', 5);
const retention = 24 * 60 * 60_000;
const vietnamOffset = 7 * 60 * 60_000;
const renderTimeout = 4 * 60_000;
const expectedBearer = Buffer.from(`Bearer ${token}`);

process.umask(0o077);
await mkdir(jobsDir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(root, 'jobs.sqlite'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    owner TEXT NOT NULL,
    request_id TEXT NOT NULL,
    day TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    status TEXT NOT NULL,
    expires_at INTEGER,
    UNIQUE (owner, request_id)
  );
  CREATE INDEX IF NOT EXISTS jobs_by_day ON jobs (day, owner);
  CREATE TABLE IF NOT EXISTS slots (
    job_id TEXT NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
    shoe_id TEXT NOT NULL,
    status TEXT NOT NULL,
    thread_id TEXT,
    PRIMARY KEY (job_id, shoe_id)
  );
`);

const jobById = db.prepare('SELECT * FROM jobs WHERE id = ? AND owner = ? AND (expires_at IS NULL OR expires_at > ?)');
const jobByRequest = db.prepare('SELECT id FROM jobs WHERE owner = ? AND request_id = ?');
const slotsByJob = db.prepare('SELECT shoe_id AS shoeId, status, thread_id AS threadId FROM slots WHERE job_id = ?');
const activeByOwner = db.prepare("SELECT id FROM jobs WHERE owner = ? AND status IN ('queued', 'running')");
const memberUsage = db.prepare('SELECT count(*) AS total FROM jobs WHERE day = ? AND owner = ?');
const allUsage = db.prepare('SELECT count(*) AS total FROM jobs WHERE day = ?');
const insertJob = db.prepare("INSERT INTO jobs (id, owner, request_id, day, created_at, status) VALUES (?, ?, ?, ?, ?, 'queued')");
const insertSlot = db.prepare("INSERT INTO slots (job_id, shoe_id, status) VALUES (?, ?, 'pending')");
const nextJob = db.prepare("SELECT id FROM jobs WHERE status = 'queued' ORDER BY created_at, id LIMIT 1");
const setSlot = db.prepare('UPDATE slots SET status = ? WHERE job_id = ? AND shoe_id = ?');
const setThread = db.prepare('UPDATE slots SET thread_id = ? WHERE job_id = ? AND shoe_id = ?');
const stopSignal = new AbortController();
let work;
let ready = false;

function positiveSetting(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${name}.`);
  return value;
}

function quotaDay(now) {
  return new Date(now + vietnamOffset).toISOString().slice(0, 10);
}

function checkNewJob(owner, requestId, now) {
  const previous = jobByRequest.get(owner, requestId);
  if (previous) return { status: 202, body: previous };

  const active = activeByOwner.get(owner);
  if (active) return { status: 409, body: { error: 'active_job', id: active.id } };

  const day = quotaDay(now);
  if (memberUsage.get(day, owner).total >= memberLimit || allUsage.get(day).total >= dailyLimit) {
    const retryAt = Date.parse(`${day}T00:00:00+07:00`) + retention;
    return { status: 429, body: { error: 'quota_exhausted', retryAt } };
  }
}

async function finishJob(id) {
  db.prepare("UPDATE slots SET status = 'failed' WHERE job_id = ? AND status IN ('pending', 'running')").run(id);
  const dir = join(jobsDir, id);
  const files = [rm(join(dir, 'photo.jpg'), { force: true })];
  for (const slot of slotsByJob.all(id)) {
    files.push(rm(join(dir, `codex-${slot.shoeId}`), { recursive: true, force: true }));
    files.push(discardCodexImages(codexHome, slot.threadId));
    if (slot.status !== 'ready') files.push(rm(join(dir, `${slot.shoeId}.webp`), { force: true }));
  }
  const removed = await Promise.allSettled(files);
  if (removed.some(result => result.status === 'rejected')) console.error('Thử guốc: job cleanup will be retried.');
  db.prepare("UPDATE jobs SET status = 'done', expires_at = ? WHERE id = ?").run(Date.now() + retention, id);
}

async function runQueue() {
  while (!stopSignal.signal.aborted) {
    const job = nextJob.get();
    if (!job) return;

    const { id } = job;
    db.prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(id);
    const pending = shoes.values();

    async function renderNext() {
      for (const shoe of pending) {
        if (stopSignal.signal.aborted) return;
        setSlot.run('running', id, shoe.id);
        const signal = AbortSignal.any([stopSignal.signal, AbortSignal.timeout(renderTimeout)]);
        const render = {
          codexBin,
          codexHome,
          dir: join(jobsDir, id),
          shoe,
          signal,
          saveThread: threadId => setThread.run(threadId, id, shoe.id),
        };
        try {
          try {
            await renderShoe(render);
          } catch (error) {
            if (signal.aborted || !(error instanceof CodexImageError) || error.message === 'missing thread') throw error;
            await renderShoe(render);
          }
          setSlot.run('ready', id, shoe.id);
        } catch (error) {
          setSlot.run('failed', id, shoe.id);
          const reason = signal.aborted ? 'stopped or timed out' : error instanceof CodexImageError ? error.message : 'worker error';
          console.error(`Thử guốc: ${shoe.id} failed (${reason}).`);
        }
      }
    }

    await Promise.allSettled([renderNext(), renderNext()]);
    await finishJob(id);
  }
}

function wakeQueue() {
  if (work || stopSignal.signal.aborted) return;
  work = runQueue().catch(() => console.error('Thử guốc: queue stopped unexpectedly.')).finally(() => {
    work = undefined;
  });
}

async function purgeExpired() {
  const expired = db.prepare('SELECT id FROM jobs WHERE expires_at <= ?').all(Date.now());
  for (const { id } of expired) {
    for (const slot of slotsByJob.all(id)) await discardCodexImages(codexHome, slot.threadId);
    await rm(join(jobsDir, id), { recursive: true, force: true });
    db.prepare('DELETE FROM jobs WHERE id = ?').run(id);
  }
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
  response.end(JSON.stringify(body));
}

async function submit(request, response, owner) {
  const requestId = request.headers['x-try-on-request'];
  const contentType = request.headers['content-type'];
  if (typeof requestId !== 'string' || !jobIdPattern.test(requestId) || !photoFormats.includes(contentType)) {
    return sendJson(response, 400, { error: 'invalid_photo' });
  }

  const known = checkNewJob(owner, requestId, Date.now());
  if (known) return sendJson(response, known.status, known.body);
  if (Number(request.headers['content-length']) > photoLimit) return sendJson(response, 413, { error: 'photo_too_large' });

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > photoLimit) return sendJson(response, 413, { error: 'photo_too_large' });
    chunks.push(chunk);
  }

  let photo;
  try {
    const source = sharp(Buffer.concat(chunks), { limitInputPixels: 50_000_000 });
    const meta = await source.metadata();
    if (`image/${meta.format}` !== contentType || (meta.pages ?? 1) > 1) {
      return sendJson(response, 400, { error: 'invalid_photo' });
    }
    photo = await source.autoOrient().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toBuffer();
  } catch {
    return sendJson(response, 400, { error: 'invalid_photo' });
  }

  const id = randomUUID();
  const dir = join(jobsDir, id);
  let committed = false;
  try {
    await mkdir(dir, { mode: 0o700 });
    await writeFile(join(dir, 'photo.jpg'), photo, { mode: 0o600 });

    db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const conflict = checkNewJob(owner, requestId, now);
      if (conflict) {
        db.exec('ROLLBACK');
        return sendJson(response, conflict.status, conflict.body);
      }
      insertJob.run(id, owner, requestId, quotaDay(now), now);
      for (const shoe of shoes) insertSlot.run(id, shoe.id);
      db.exec('COMMIT');
      committed = true;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }

    sendJson(response, 202, { id });
    wakeQueue();
  } finally {
    if (!committed) await rm(dir, { recursive: true, force: true });
  }
}

async function handle(request, response) {
  const bearer = Buffer.from(request.headers.authorization || '');
  const owner = request.headers['x-try-on-owner'];
  if (bearer.length !== expectedBearer.length || !timingSafeEqual(bearer, expectedBearer) ||
      typeof owner !== 'string' || !jobIdPattern.test(owner)) {
    return sendJson(response, 403, { error: 'forbidden' });
  }
  if (!ready || stopSignal.signal.aborted) return sendJson(response, 503, { error: 'unavailable' });

  const [, base, id, shoeId, extra] = (request.url || '').split('/');
  if (base === 'jobs' && !id && request.method === 'POST') return submit(request, response, owner);
  if (base !== 'jobs' || !id || !jobIdPattern.test(id) || extra !== undefined || request.method !== 'GET') {
    return sendJson(response, 404, { error: 'not_found' });
  }

  const job = jobById.get(id, owner, Date.now());
  if (!job) return sendJson(response, 404, { error: 'not_found' });
  const slots = slotsByJob.all(id).map(({ shoeId, status }) => ({ shoeId, status }));
  if (!shoeId) return sendJson(response, 200, { id, status: job.status, expiresAt: job.expires_at, slots });
  if (!slots.some(slot => slot.shoeId === shoeId && slot.status === 'ready')) {
    return sendJson(response, 404, { error: 'not_found' });
  }

  let image;
  try {
    image = await readFile(join(jobsDir, id, `${shoeId}.webp`));
  } catch (error) {
    if (error.code === 'ENOENT') return sendJson(response, 404, { error: 'not_found' });
    throw error;
  }
  response.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'Content-Length': image.length });
  response.end(image);
}

const server = createServer((request, response) => {
  handle(request, response).catch(() => {
    console.error('Thử guốc: worker request failed.');
    if (!response.headersSent) sendJson(response, 503, { error: 'unavailable' });
  });
});

await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, '127.0.0.1', resolve);
});
// A previous worker may have exited during generation. Completed slots remain visible.
for (const { id } of db.prepare("SELECT id FROM jobs WHERE status = 'running'").all()) await finishJob(id);
for (const { id } of db.prepare("SELECT id FROM jobs WHERE status = 'done'").all()) {
  await rm(join(jobsDir, id, 'photo.jpg'), { force: true });
}
for (const entry of await readdir(jobsDir, { withFileTypes: true })) {
  if (entry.isDirectory() && jobIdPattern.test(entry.name) && !db.prepare('SELECT id FROM jobs WHERE id = ?').get(entry.name)) {
    await rm(join(jobsDir, entry.name), { recursive: true, force: true });
  }
}

await purgeExpired();
ready = true;
wakeQueue();
const cleanup = setInterval(() => {
  void purgeExpired().catch(() => console.error('Thử guốc: expired job cleanup failed.'));
}, 60_000);
console.log(`Thử guốc: worker listening on 127.0.0.1:${port}.`);

function shutDown() {
  stopSignal.abort();
  clearInterval(cleanup);
  server.close(async () => {
    await work;
    db.close();
  });
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
