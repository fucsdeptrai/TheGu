import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { shoes, shoeImage } from '../app/catalog.ts';
import { bytesPerMiB, customShoeId, defaultTryOnSettings, jobIdPattern, outfitReferenceLimit, outfitReferenceType, parseTryOnPriorities, tryOnRequestLimit, validTryOnSettings } from '../app/thu-guoc/contracts.ts';
import { discardAntigravityConversation, renderAntigravityBatch } from './try-on-antigravity.mjs';
import { CodexImageError, discardCodexImages, renderTryOn } from './try-on-codex.mjs';
import { createTryOnR2 } from './try-on-r2.mjs';
import { tryOnPromptVersion } from './try-on-prompt.mjs';
import { openCommunityStore, readAction, requestAuthor } from './community-store.mjs';

const token = process.env.TRY_ON_WORKER_TOKEN;
const provider = process.env.TRY_ON_PROVIDER || 'codex';
const codexHome = process.env.TRY_ON_CODEX_HOME;
if (!token || token.length < 32) throw new Error('Set TRY_ON_WORKER_TOKEN to at least 32 characters.');
if (provider !== 'codex' && provider !== 'antigravity') throw new Error('Invalid TRY_ON_PROVIDER.');
if (provider === 'codex' && !codexHome) throw new Error('Set TRY_ON_CODEX_HOME for the Codex worker.');

const root = resolve(process.env.TRY_ON_DATA_DIR || join(homedir(), '.the-gu', 'try-on'));
const jobsDir = join(root, 'jobs');
const publicDir = fileURLToPath(new URL('../public/got-moc/', import.meta.url));
const customReferenceFile = 'shoe-reference.webp';
const outfitReferenceFile = 'outfit-reference.webp';
const jobInputs = ['photo.jpg', customReferenceFile, outfitReferenceFile];
const catalog = new Map(shoes.map(shoe => [shoe.id, {
  id: shoe.id,
  name: `Gót Mộc ${shoe.name}`,
  reference: join(publicDir, basename(shoeImage(shoe.id))),
}]));
const catalogIds = [...catalog.keys()];
const maxSelectionLength = catalogIds.join(',').length;
const codexBin = process.env.TRY_ON_CODEX_BIN || 'codex';
const agyBin = process.env.TRY_ON_AGY_BIN || 'agy';
const agyHome = resolve(process.env.TRY_ON_AGY_HOME || homedir());
const port = positiveSetting('TRY_ON_WORKER_PORT', 3011);
const memberLimit = positiveSetting('TRY_ON_MEMBER_DAILY_LIMIT', 2);
const dailyLimit = positiveSetting('TRY_ON_DAILY_LIMIT', 5);
const retention = 60 * 60_000;
const dayLength = 24 * 60 * 60_000;
const vietnamOffset = 7 * 60 * 60_000;
const renderTimeout = 4 * 60_000;
const expectedBearer = Buffer.from(`Bearer ${token}`);
const r2 = createTryOnR2();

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
    photo_key TEXT,
    priorities TEXT,
    kind TEXT NOT NULL DEFAULT 'shoe',
    UNIQUE (owner, request_id)
  );
  CREATE INDEX IF NOT EXISTS jobs_by_day ON jobs (day, owner);
  CREATE TABLE IF NOT EXISTS slots (
    job_id TEXT NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
    shoe_id TEXT NOT NULL,
    status TEXT NOT NULL,
    thread_id TEXT,
    r2_status TEXT,
    PRIMARY KEY (job_id, shoe_id)
  );
  CREATE TABLE IF NOT EXISTS antigravity_conversations (
    job_id TEXT NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
    conversation_id TEXT NOT NULL,
    PRIMARY KEY (job_id, conversation_id)
  );
  CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    shoe_id TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    image BLOB NOT NULL,
    UNIQUE (job_id, shoe_id)
  );
  CREATE TABLE IF NOT EXISTS try_on_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    settings TEXT NOT NULL
  );
`);
if (!db.prepare('PRAGMA table_info(jobs)').all().some(column => column.name === 'photo_key')) {
  db.exec('ALTER TABLE jobs ADD COLUMN photo_key TEXT');
}
if (!db.prepare('PRAGMA table_info(jobs)').all().some(column => column.name === 'priorities')) {
  db.exec('ALTER TABLE jobs ADD COLUMN priorities TEXT');
}
if (!db.prepare('PRAGMA table_info(jobs)').all().some(column => column.name === 'kind')) {
  db.exec("ALTER TABLE jobs ADD COLUMN kind TEXT NOT NULL DEFAULT 'shoe'");
}
if (!db.prepare('PRAGMA table_info(slots)').all().some(column => column.name === 'r2_status')) {
  db.exec('ALTER TABLE slots ADD COLUMN r2_status TEXT');
}
const community = openCommunityStore(db, sendJson);
const storedSettings = db.prepare('SELECT settings FROM try_on_settings WHERE id = 1');
const saveSettings = db.prepare('INSERT INTO try_on_settings VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET settings = excluded.settings');
const removedSlot = db.prepare('SELECT 1 FROM removed_posts WHERE job_id = ? AND shoe_id = ?');

function readSettings() {
  const row = storedSettings.get();
  return row ? JSON.parse(row.settings) : null;
}

const jobById = db.prepare('SELECT * FROM jobs WHERE id = ? AND owner = ? AND (expires_at IS NULL OR expires_at > ?)');
const jobByRequest = db.prepare('SELECT id, expires_at AS expiresAt FROM jobs WHERE owner = ? AND request_id = ?');
const cachedJobs = db.prepare(`
  SELECT id FROM jobs
  WHERE owner = ? AND photo_key = ? AND status = 'done' AND expires_at > ?
  ORDER BY expires_at DESC
`);
const slotsByJob = db.prepare(`
  SELECT slots.shoe_id AS shoeId, status, thread_id AS threadId, r2_status AS r2Status, posts.id AS postId,
    removed_posts.id IS NOT NULL AS removed
  FROM slots LEFT JOIN posts ON posts.job_id = slots.job_id AND posts.shoe_id = slots.shoe_id
  LEFT JOIN removed_posts ON removed_posts.job_id = slots.job_id AND removed_posts.shoe_id = slots.shoe_id
  WHERE slots.job_id = ?
`);
const activeByOwner = db.prepare("SELECT id FROM jobs WHERE owner = ? AND status IN ('queued', 'running')");
const memberUsage = db.prepare('SELECT count(*) AS total FROM jobs WHERE day = ? AND owner = ?');
const allUsage = db.prepare('SELECT count(*) AS total FROM jobs WHERE day = ?');
const insertJob = db.prepare("INSERT INTO jobs (id, owner, request_id, day, created_at, photo_key, priorities, kind, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued')");
const insertSlot = db.prepare("INSERT INTO slots (job_id, shoe_id, status) VALUES (?, ?, 'pending')");
const nextJob = db.prepare("SELECT id, created_at AS createdAt, priorities, kind FROM jobs WHERE status = 'queued' ORDER BY created_at, id LIMIT 1");
const setSlot = db.prepare('UPDATE slots SET status = ? WHERE job_id = ? AND shoe_id = ?');
const readySlot = db.prepare("UPDATE slots SET status = 'ready', r2_status = ? WHERE job_id = ? AND shoe_id = ?");
const storedSlot = db.prepare("UPDATE slots SET r2_status = 'stored' WHERE job_id = ? AND shoe_id = ?");
const setThread = db.prepare('UPDATE slots SET thread_id = ? WHERE job_id = ? AND shoe_id = ?');
const saveAgyConversation = db.prepare('INSERT OR IGNORE INTO antigravity_conversations (job_id, conversation_id) VALUES (?, ?)');
const agyConversations = db.prepare('SELECT conversation_id AS id FROM antigravity_conversations WHERE job_id = ?');
const insertPost = db.prepare('INSERT OR IGNORE INTO posts (id, job_id, shoe_id, created_at, image, owner, author_name) VALUES (?, ?, ?, ?, ?, ?, ?)');
const namePreviouslyPublishedPost = db.prepare('UPDATE posts SET author_name = ? WHERE id = ? AND owner = ? AND author_name IS NULL');
const listPosts = db.prepare('SELECT id, shoe_id AS shoeId, created_at AS createdAt, author_name AS authorName FROM posts ORDER BY created_at DESC, id DESC');
const postImage = db.prepare('SELECT image FROM posts WHERE id = ?');
const stopSignal = new AbortController();
const uploads = new Set();
let work;
let cleanupWork;
let ready = false;

function positiveSetting(name, fallback) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(`Invalid ${name}.`);
  return value;
}

function quotaDay(now) {
  return new Date(now + vietnamOffset).toISOString().slice(0, 10);
}

function replayRequest(owner, requestId, now) {
  const previous = jobByRequest.get(owner, requestId);
  if (!previous) return;
  if (previous.expiresAt !== null && previous.expiresAt <= now) {
    return { status: 410, body: { error: 'job_expired' } };
  }
  return { status: 202, body: { id: previous.id } };
}

function checkNewJob(owner, requestId, now, photoKey, shoeIds) {
  const previous = replayRequest(owner, requestId, now);
  if (previous) return previous;

  for (const cached of cachedJobs.all(owner, photoKey, now)) {
    const slots = slotsByJob.all(cached.id);
    if (slots.length === shoeIds.length && slots.every(slot => slot.status === 'ready' && shoeIds.includes(slot.shoeId))) {
      return { status: 202, body: cached };
    }
  }

  const active = activeByOwner.get(owner);
  if (active) return { status: 409, body: { error: 'active_job', id: active.id } };

  const day = quotaDay(now);
  if (memberUsage.get(day, owner).total >= memberLimit || allUsage.get(day).total >= dailyLimit) {
    const retryAt = Date.parse(`${day}T00:00:00+07:00`) + dayLength;
    return { status: 429, body: { error: 'quota_exhausted', retryAt } };
  }
}

async function finishJob(id) {
  db.prepare("UPDATE slots SET status = 'failed' WHERE job_id = ? AND status IN ('pending', 'running')").run(id);
  const dir = join(jobsDir, id);
  const files = [
    ...jobInputs.map(file => rm(join(dir, file), { force: true })),
    rm(join(dir, 'antigravity'), { recursive: true, force: true }),
    ...agyConversations.all(id).map(conversation => discardAntigravityConversation(agyHome, conversation.id)),
  ];
  for (const slot of slotsByJob.all(id)) {
    files.push(rm(join(dir, `codex-${slot.shoeId}`), { recursive: true, force: true }));
    if (codexHome) files.push(discardCodexImages(codexHome, slot.threadId));
    if (slot.status !== 'ready') files.push(rm(join(dir, `${slot.shoeId}.webp`), { force: true }));
  }
  const removed = await Promise.allSettled(files);
  if (removed.some(result => result.status === 'rejected')) console.error('Thử guốc: job cleanup will be retried.');
  db.prepare("UPDATE jobs SET status = 'done', expires_at = ?, priorities = NULL WHERE id = ?").run(Date.now() + retention, id);
}

function publishResult(id, shoeId, image) {
  readySlot.run(r2?.enabled ? 'attempted' : null, id, shoeId);
  if (!r2?.enabled) return;

  const upload = Promise.resolve(image ?? readFile(join(jobsDir, id, `${shoeId}.webp`)))
    .then(buffer => r2.upload(id, shoeId, buffer))
    .then(() => storedSlot.run(id, shoeId))
    .catch(() => console.error('Thử guốc: R2 upload failed. Serving the local result.'))
    .finally(() => uploads.delete(upload));
  uploads.add(upload);
}

async function runQueue() {
  while (!stopSignal.signal.aborted) {
    const job = nextJob.get();
    if (!job) return;

    const { id, kind } = job;
    const priorities = parseTryOnPriorities(job.priorities) ?? [];
    const dir = join(jobsDir, id);
    const selectedShoes = slotsByJob.all(id).map(({ shoeId }) => {
      if (kind === 'outfit') return { ...catalog.get(shoeId), reference: join(dir, outfitReferenceFile) };
      if (shoeId === customShoeId) return { id: shoeId, name: 'uploaded footwear', reference: join(dir, customReferenceFile) };
      return catalog.get(shoeId);
    });
    const queueMs = Date.now() - job.createdAt;
    const startedAt = performance.now();
    let firstImageAt;
    let lastImageAt;
    let count = 0;
    function onReady(shoeId, image) {
      publishResult(id, shoeId, image);
      lastImageAt = performance.now();
      firstImageAt ??= lastImageAt;
      count++;
    }
    function logTiming() {
      const firstImageMs = firstImageAt === undefined ? 'n/a' : Math.round(firstImageAt - startedAt);
      const lastImageMs = lastImageAt === undefined ? 'n/a' : Math.round(lastImageAt - startedAt);
      const finishMs = Math.round(performance.now() - startedAt);
      console.log(`${kind === 'outfit' ? 'Thử bản phối' : 'Thử guốc'}: ${provider} ${count}/${selectedShoes.length}, queue_ms=${queueMs}, first_image_ms=${firstImageMs}, last_image_ms=${lastImageMs}, finish_ms=${finishMs}.`);
    }
    db.prepare("UPDATE jobs SET status = 'running' WHERE id = ?").run(id);
    if (provider === 'antigravity') {
      try {
        await renderAntigravityBatch({
          agyBin,
          agyHome,
          dir,
          shoes: selectedShoes,
          kind,
          priorities,
          signal: AbortSignal.any([stopSignal.signal, AbortSignal.timeout(renderTimeout)]),
          saveConversation: conversationId => saveAgyConversation.run(id, conversationId),
          onRunning: shoeId => setSlot.run('running', id, shoeId),
          onReady,
        });
      } catch {
        console.error('Thử guốc: Antigravity batch failed.');
      }
      await finishJob(id);
      logTiming();
      continue;
    }
    const pending = selectedShoes.values();

    async function renderNext() {
      for (const shoe of pending) {
        if (stopSignal.signal.aborted) return;
        setSlot.run('running', id, shoe.id);
        const signal = AbortSignal.any([stopSignal.signal, AbortSignal.timeout(renderTimeout)]);
        const render = {
          codexBin,
          codexHome,
          dir,
          shoe,
          kind,
          priorities,
          signal,
          saveThread: threadId => setThread.run(threadId, id, shoe.id),
        };
        try {
          try {
            await renderTryOn(render);
          } catch (error) {
            if (signal.aborted || !(error instanceof CodexImageError) || error.message === 'missing thread') throw error;
            await renderTryOn(render);
          }
          onReady(shoe.id);
        } catch (error) {
          setSlot.run('failed', id, shoe.id);
          const reason = signal.aborted ? 'stopped or timed out' : error instanceof CodexImageError ? error.message : 'worker error';
          console.error(`Thử guốc: ${shoe.id} failed (${reason}).`);
        }
      }
    }

    await Promise.allSettled([renderNext(), renderNext()]);
    await finishJob(id);
    logTiming();
  }
}

function wakeQueue() {
  if (work || stopSignal.signal.aborted) return;
  work = runQueue().catch(() => console.error('Thử guốc: queue stopped unexpectedly.')).finally(() => {
    work = undefined;
  });
}

async function purgeExpired() {
  const expired = db.prepare("SELECT id FROM jobs WHERE status = 'done' AND expires_at <= ?").all(Date.now());
  for (const { id } of expired) {
    try {
      const slots = slotsByJob.all(id);
      if (codexHome) for (const slot of slots) await discardCodexImages(codexHome, slot.threadId);
      for (const conversation of agyConversations.all(id)) await discardAntigravityConversation(agyHome, conversation.id);
      await rm(join(jobsDir, id), { recursive: true, force: true });
      const remote = slots.filter(slot => slot.r2Status !== null).map(slot => slot.shoeId);
      if (remote.length) {
        if (!r2) throw new Error('R2 credentials are required to delete expired results.');
        await r2.remove(id, remote);
      }
      db.prepare('DELETE FROM slots WHERE job_id = ?').run(id);
      db.prepare('DELETE FROM antigravity_conversations WHERE job_id = ?').run(id);
      // Keep the usage row until midnight so expiring an image does not refund the daily quota.
      db.prepare("UPDATE jobs SET status = 'expired', photo_key = NULL WHERE id = ?").run(id);
    } catch {
      console.error('Thử guốc: expired job cleanup will be retried.');
    }
  }
  db.prepare("DELETE FROM jobs WHERE status = 'expired' AND day < ?").run(quotaDay(Date.now()));
}

function wakeCleanup() {
  if (cleanupWork) return;
  cleanupWork = purgeExpired().catch(() => console.error('Thử guốc: expired job cleanup failed.')).finally(() => {
    cleanupWork = undefined;
  });
}

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' });
  response.end(JSON.stringify(body));
}

function sendImage(response, image) {
  response.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store', 'Content-Length': image.length });
  response.end(image);
}

function validPhoto(file, formats) {
  return file instanceof File && file.size && formats.includes(file.type);
}

async function normalizePhoto(file, format) {
  const source = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 });
  const meta = await source.metadata();
  if (`image/${meta.format}` !== file.type || (meta.pages ?? 1) > 1) throw new Error('Invalid image');
  return source.autoOrient().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).toFormat(format, { quality: 90 }).toBuffer();
}

async function submit(request, response, owner, kind) {
  const settings = readSettings() ?? defaultTryOnSettings(true);
  if (!settings.enabled) return sendJson(response, 503, { error: 'unavailable' });
  const photoLimit = settings.photoLimitMb * bytesPerMiB;
  const requestLimit = tryOnRequestLimit(photoLimit);
  const contentType = request.headers['content-type'];
  if (!contentType?.toLowerCase().startsWith('multipart/form-data;')) {
    return sendJson(response, 400, { error: 'invalid_photo' });
  }
  if (Number(request.headers['content-length']) > requestLimit) return sendJson(response, 413, { error: 'photo_too_large' });

  const chunks = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > requestLimit) return sendJson(response, 413, { error: 'photo_too_large' });
    chunks.push(chunk);
  }

  let form;
  try {
    form = await new Response(Buffer.concat(chunks), { headers: { 'Content-Type': contentType } }).formData();
  } catch {
    return sendJson(response, 400, { error: 'invalid_photo' });
  }
  const requestId = form.get('requestId');
  const portrait = form.get('photo');
  const custom = form.get('shoePhoto');
  const outfit = form.get('outfitPhoto');
  const selection = form.get('shoeIds');
  if (typeof requestId !== 'string' || !jobIdPattern.test(requestId) || !validPhoto(portrait, settings.formats)) {
    return sendJson(response, 400, { error: 'invalid_photo' });
  }
  if (custom !== null && !validPhoto(custom, settings.formats)) return sendJson(response, 400, { error: 'invalid_shoe_photo' });
  if (kind === 'outfit'
    ? !validPhoto(outfit, [outfitReferenceType]) || outfit.size > outfitReferenceLimit || custom !== null
    : outfit !== null) {
    return sendJson(response, 400, { error: 'invalid_outfit' });
  }
  if (portrait.size > photoLimit || (custom && custom.size > photoLimit)) {
    return sendJson(response, 413, { error: 'photo_too_large' });
  }
  if (selection !== null && (typeof selection !== 'string' || selection.length > maxSelectionLength)) {
    return sendJson(response, 400, { error: 'invalid_selection' });
  }
  const shoeIds = selection === null ? [...catalogIds] : selection === '' ? [] : selection.split(',');
  if ((!shoeIds.length && !custom) || new Set(shoeIds).size !== shoeIds.length || shoeIds.some(id => !catalog.has(id))) {
    return sendJson(response, 400, { error: 'invalid_selection' });
  }
  if (custom) shoeIds.push(customShoeId);
  const priorities = parseTryOnPriorities(form.get('priorities'));
  if (!priorities) return sendJson(response, 400, { error: 'invalid_priorities' });
  if (kind === 'outfit' && (selection === null || shoeIds.length !== 1 || priorities.length)) {
    return sendJson(response, 400, { error: 'invalid_outfit' });
  }
  const priorityKey = priorities.join(',');

  const previous = replayRequest(owner, requestId, Date.now());
  if (previous) return sendJson(response, previous.status, previous.body);

  const referenceFile = outfit || custom;
  const [photo, reference] = await Promise.all([
    normalizePhoto(portrait, 'jpeg').catch(() => null),
    referenceFile ? normalizePhoto(referenceFile, 'webp').catch(() => null) : null,
  ]);
  if (!photo) return sendJson(response, 400, { error: 'invalid_photo' });
  if (custom && !reference) return sendJson(response, 400, { error: 'invalid_shoe_photo' });
  if (outfit && !reference) return sendJson(response, 400, { error: 'invalid_outfit' });

  const photoHash = createHmac('sha256', token).update(`${owner}\0${provider}\0${tryOnPromptVersion}\0`);
  if (priorityKey) photoHash.update(`priorities\0${priorityKey}\0`);
  photoHash.update(photo);
  if (reference) photoHash.update(outfit ? '\0outfit-v1\0' : '\0custom\0').update(reference);
  const photoKey = photoHash.digest('hex');
  const known = checkNewJob(owner, requestId, Date.now(), photoKey, shoeIds);
  if (known) return sendJson(response, known.status, known.body);

  const id = randomUUID();
  const dir = join(jobsDir, id);
  let committed = false;
  try {
    await mkdir(dir, { mode: 0o700 });
    await writeFile(join(dir, 'photo.jpg'), photo, { mode: 0o600 });
    if (reference) await writeFile(join(dir, outfit ? outfitReferenceFile : customReferenceFile), reference, { mode: 0o600 });

    db.exec('BEGIN IMMEDIATE');
    try {
      const now = Date.now();
      const conflict = checkNewJob(owner, requestId, now, photoKey, shoeIds);
      if (conflict) {
        db.exec('ROLLBACK');
        return sendJson(response, conflict.status, conflict.body);
      }
      insertJob.run(id, owner, requestId, quotaDay(now), now, photoKey, priorityKey || null, kind);
      for (const shoeId of shoeIds) insertSlot.run(id, shoeId);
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
  if (bearer.length !== expectedBearer.length || !timingSafeEqual(bearer, expectedBearer)) {
    return sendJson(response, 403, { error: 'forbidden' });
  }
  if (!ready || stopSignal.signal.aborted) return sendJson(response, 503, { error: 'unavailable' });

  const url = new URL(request.url || '/', 'http://127.0.0.1');
  const [, base, id, shoeId, extra] = url.pathname.split('/');
  if (base === 'settings' && id === undefined && request.method === 'GET') {
    return sendJson(response, 200, { settings: readSettings() });
  }
  if (base === 'posts' && request.method === 'GET' && shoeId === undefined) {
    if (id === undefined) {
      const posts = listPosts.all();
      return sendJson(response, 200, url.searchParams.get('catalog') === '1'
        ? { posts, hiddenSampleIds: community.hiddenSampleIds() }
        : posts);
    }
    const post = jobIdPattern.test(id) && postImage.get(id);
    if (!post) return sendJson(response, 404, { error: 'not_found' });
    return sendImage(response, post.image);
  }

  const owner = request.headers['x-try-on-owner'];
  if (base === 'admin' && extra === undefined) {
    if (request.headers['x-try-on-admin'] !== '1' || typeof owner !== 'string' || !jobIdPattern.test(owner)) {
      return sendJson(response, 403, { error: 'forbidden' });
    }
    if (id === 'settings' && shoeId === undefined && request.method === 'PUT') {
      const settings = await readAction(request);
      if (!validTryOnSettings(settings)) return sendJson(response, 400, { error: 'invalid_settings' });
      const { enabled, photoLimitMb, formats } = settings;
      saveSettings.run(JSON.stringify({ enabled, photoLimitMb, formats }));
      return sendJson(response, 200, { saved: true });
    }
    if (id === 'posts' && shoeId && request.method === 'DELETE') {
      if (!community.hidePost(shoeId)) return sendJson(response, 404, { error: 'not_found' });
      return sendJson(response, 200, { removed: true });
    }
    return sendJson(response, 404, { error: 'not_found' });
  }
  if ((base === 'social' || base === 'notices') && shoeId === undefined) {
    if (owner !== undefined && (typeof owner !== 'string' || !jobIdPattern.test(owner))) {
      return sendJson(response, 403, { error: 'forbidden' });
    }
    return community.handle(request, response, base, id, owner ?? null);
  }
  if (typeof owner !== 'string' || !jobIdPattern.test(owner)) return sendJson(response, 403, { error: 'forbidden' });
  if ((base === 'jobs' || base === 'outfit-jobs') && id === undefined && request.method === 'POST') {
    return submit(request, response, owner, base === 'outfit-jobs' ? 'outfit' : 'shoe');
  }
  const publishing = request.method === 'POST' && Boolean(shoeId);
  if (base !== 'jobs' || !id || !jobIdPattern.test(id) || extra !== undefined || (!publishing && request.method !== 'GET')) {
    return sendJson(response, 404, { error: 'not_found' });
  }

  const job = jobById.get(id, owner, Date.now());
  if (!job) return sendJson(response, 404, { error: 'not_found' });
  const slots = slotsByJob.all(id);
  if (!shoeId) return sendJson(response, 200, {
    id, kind: job.kind, status: job.status, expiresAt: job.expires_at,
    slots: slots.map(({ shoeId, status, postId, removed }) => ({ shoeId, status, published: Boolean(postId), removed: Boolean(removed) })),
  });
  const slot = slots.find(slot => slot.shoeId === shoeId);
  if (slot?.status !== 'ready') {
    return sendJson(response, 404, { error: 'not_found' });
  }

  if (publishing && slot.removed) return sendJson(response, 410, { error: 'post_removed' });
  if (publishing && slot.postId) {
    namePreviouslyPublishedPost.run(requestAuthor(request), slot.postId, owner);
    return sendJson(response, 200, { published: true });
  }

  if (!publishing && r2?.enabled && slot.r2Status === 'stored' && url.searchParams.get('local') !== '1') {
    const location = await r2.downloadUrl(id, shoeId, job.expires_at).catch(() => null);
    if (location) {
      response.writeHead(302, { Location: location, 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' });
      return response.end();
    }
  }

  let image;
  try {
    image = await readFile(join(jobsDir, id, `${shoeId}.webp`));
  } catch (error) {
    if (error.code === 'ENOENT') return sendJson(response, 404, { error: 'not_found' });
    throw error;
  }
  if (publishing) {
    if (!jobById.get(id, owner, Date.now())) return sendJson(response, 404, { error: 'not_found' });
    if (removedSlot.get(id, shoeId)) return sendJson(response, 410, { error: 'post_removed' });
    insertPost.run(randomUUID(), id, shoeId, Date.now(), image, owner, requestAuthor(request));
    return sendJson(response, 200, { published: true });
  }
  sendImage(response, image);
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
  await Promise.all(jobInputs.map(file => rm(join(jobsDir, id, file), { force: true })));
}
for (const entry of await readdir(jobsDir, { withFileTypes: true })) {
  if (entry.isDirectory() && jobIdPattern.test(entry.name) && !db.prepare('SELECT id FROM jobs WHERE id = ?').get(entry.name)) {
    await rm(join(jobsDir, entry.name), { recursive: true, force: true });
  }
}

ready = true;
wakeQueue();
wakeCleanup();
const cleanup = setInterval(wakeCleanup, 60_000);
console.log(`Thử guốc: worker listening on 127.0.0.1:${port}.`);

function shutDown() {
  stopSignal.abort();
  clearInterval(cleanup);
  server.close(async () => {
    await work;
    await Promise.allSettled(uploads);
    await cleanupWork;
    db.close();
  });
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
