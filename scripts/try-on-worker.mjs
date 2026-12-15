import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { shoes, shoeImage } from '../app/catalog.ts';
import { cloudflareModelPath, isCloudflareModel } from '../app/thu-guoc/cloudflare-models.ts';
import { bytesPerMiB, customShoeId, defaultTryOnSettings, jobIdPattern, outfitReferenceLimit, outfitReferenceType, parseTryOnNote, parseTryOnPriorities, tryOnRequestLimit, validTryOnSettings } from '../app/thu-guoc/contracts.ts';
import { discardAntigravityConversation, renderAntigravityBatch } from './try-on-antigravity.mjs';
import { CloudflareImageError, cloudflareTryOnModel, cloudflareTryOnPromptVersion, renderCloudflareTryOn } from './try-on-cloudflare.mjs';
import { discardCodexImages } from './try-on-codex.mjs';
import { createTryOnR2 } from './try-on-r2.mjs';
import { runTryOnRelay } from './try-on-relay.mjs';
import { tryOnPromptVersion } from './try-on-prompt.mjs';

const token = process.env.TRY_ON_WORKER_TOKEN;
const provider = process.env.TRY_ON_PROVIDER || 'cloudflare';
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
const codexHome = process.env.TRY_ON_CODEX_HOME;
if (!token || token.length < 32) throw new Error('Set TRY_ON_WORKER_TOKEN to at least 32 characters.');
if (provider !== 'cloudflare' && provider !== 'antigravity') {
  throw new Error('Set TRY_ON_PROVIDER to cloudflare or antigravity.');
}
if (provider === 'cloudflare' && (!accountId || !apiToken)) {
  throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN for Workers AI.');
}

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
const agyBin = process.env.TRY_ON_AGY_BIN || 'agy';
const agyHome = resolve(process.env.TRY_ON_AGY_HOME || homedir());
const port = positiveSetting('TRY_ON_WORKER_PORT', 3011);
const retention = 60 * 60_000;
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
  CREATE TABLE IF NOT EXISTS try_on_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    settings TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS try_on_model (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    model TEXT NOT NULL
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
if (!db.prepare('PRAGMA table_info(jobs)').all().some(column => column.name === 'cloudflare_model')) {
  db.exec('ALTER TABLE jobs ADD COLUMN cloudflare_model TEXT');
}
if (!db.prepare('PRAGMA table_info(slots)').all().some(column => column.name === 'r2_status')) {
  db.exec('ALTER TABLE slots ADD COLUMN r2_status TEXT');
}
const storedSettings = db.prepare('SELECT settings FROM try_on_settings WHERE id = 1');
const saveSettings = db.prepare('INSERT INTO try_on_settings VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET settings = excluded.settings');
const storedModel = db.prepare('SELECT model FROM try_on_model WHERE id = 1');
const saveModel = db.prepare('INSERT INTO try_on_model VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET model = excluded.model');

function currentCloudflareModel() {
  const model = storedModel.get()?.model;
  return isCloudflareModel(model) ? cloudflareModelPath(model) : cloudflareTryOnModel;
}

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
const slotsByJob = db.prepare('SELECT shoe_id AS shoeId, status, thread_id AS threadId, r2_status AS r2Status FROM slots WHERE job_id = ?');
const activeByOwner = db.prepare("SELECT id FROM jobs WHERE owner = ? AND status IN ('queued', 'running')");
const insertJob = db.prepare("INSERT INTO jobs (id, owner, request_id, day, created_at, photo_key, priorities, kind, cloudflare_model, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued')");
const insertSlot = db.prepare("INSERT INTO slots (job_id, shoe_id, status) VALUES (?, ?, 'pending')");
const nextJob = db.prepare("SELECT id, created_at AS createdAt, priorities, kind, cloudflare_model AS model FROM jobs WHERE status = 'queued' ORDER BY created_at, id LIMIT 1");
const setSlot = db.prepare('UPDATE slots SET status = ? WHERE job_id = ? AND shoe_id = ?');
const readySlot = db.prepare("UPDATE slots SET status = 'ready', r2_status = ? WHERE job_id = ? AND shoe_id = ?");
const storedSlot = db.prepare("UPDATE slots SET r2_status = 'stored' WHERE job_id = ? AND shoe_id = ?");
const saveAgyConversation = db.prepare('INSERT OR IGNORE INTO antigravity_conversations (job_id, conversation_id) VALUES (?, ?)');
const agyConversations = db.prepare('SELECT conversation_id AS id FROM antigravity_conversations WHERE job_id = ?');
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

function vietnamDay(now) {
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
    const [priorityIds, note = ''] = (job.priorities ?? '').split('\n');
    const priorities = parseTryOnPriorities(priorityIds) ?? [];
    const dir = join(jobsDir, id);
    const selectedShoes = slotsByJob.all(id).map(({ shoeId }) => {
      if (kind === 'outfit') {
        const shoe = catalog.get(shoeId);
        return { ...shoe, reference: join(dir, outfitReferenceFile), productReference: shoe.reference };
      }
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
          note,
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
        try {
          const profile = kind === 'shoe' && shoe.id === 're-play' ? join(publicDir, 'kham-pha', 're-play-net-ve-go.webp') : null;
          const image = await renderCloudflareTryOn({
            accountId, apiToken, dir, shoe, profile, model: job.model ?? cloudflareTryOnModel, kind, priorities, note, signal,
          });
          onReady(shoe.id, image);
        } catch (error) {
          setSlot.run('failed', id, shoe.id);
          const reason = signal.aborted ? 'stopped or timed out' : error instanceof CloudflareImageError ? error.message : 'worker error';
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
      // Keep the expired request ID until the job row is purged.
      db.prepare("UPDATE jobs SET status = 'expired', photo_key = NULL WHERE id = ?").run(id);
    } catch {
      console.error('Thử guốc: expired job cleanup will be retried.');
    }
  }
  db.prepare("DELETE FROM jobs WHERE status = 'expired' AND day < ?").run(vietnamDay(Date.now()));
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
  const regenerate = form.get('regenerate') === '1';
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
  const note = parseTryOnNote(form.get('note'));
  if (!priorities || note === null) return sendJson(response, 400, { error: 'invalid_priorities' });
  if (kind === 'outfit' && (selection === null || shoeIds.length !== 1 || priorities.length || note)) {
    return sendJson(response, 400, { error: 'invalid_outfit' });
  }
  const priorityIds = priorities.join(',');
  const priorityKey = note ? `${priorityIds}\n${note}` : priorityIds;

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

  const promptVersion = provider === 'cloudflare' ? cloudflareTryOnPromptVersion : tryOnPromptVersion;
  const model = provider === 'cloudflare' ? currentCloudflareModel() : null;
  const photoHash = createHmac('sha256', token).update(`${owner}\0${provider}\0${promptVersion}\0`);
  if (model) photoHash.update(`${model}\0`);
  if (priorityKey) photoHash.update(`priorities\0${priorityKey}\0`);
  photoHash.update(photo);
  if (reference) photoHash.update(outfit ? '\0outfit-v5\0' : '\0custom\0').update(reference);
  if (regenerate) photoHash.update(`\0regenerate\0${requestId}`);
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
      insertJob.run(id, owner, requestId, vietnamDay(now), now, photoKey, priorityKey || null, kind, model);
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

async function readSettingsPayload(request) {
  if (request.headers['content-type'] !== 'application/json') return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4096) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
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
    return sendJson(response, 200, { settings: readSettings(), provider, model: provider === 'cloudflare' ? currentCloudflareModel() : null });
  }
  const owner = request.headers['x-try-on-owner'];
  if (base === 'admin' && extra === undefined) {
    if (request.headers['x-try-on-admin'] !== '1' || typeof owner !== 'string' || !jobIdPattern.test(owner)) {
      return sendJson(response, 403, { error: 'forbidden' });
    }
    if (id === 'model' && shoeId === undefined) {
      if (request.method === 'PUT' && provider === 'cloudflare') {
        const settings = await readSettingsPayload(request);
        if (!isCloudflareModel(settings?.model)) return sendJson(response, 400, { error: 'invalid_model' });
        saveModel.run(settings.model);
        return sendJson(response, 200, { saved: true });
      }
    }
    if (id === 'settings' && shoeId === undefined && request.method === 'PUT') {
      const settings = await readSettingsPayload(request);
      if (!validTryOnSettings(settings)) return sendJson(response, 400, { error: 'invalid_settings' });
      const { enabled, photoLimitMb, formats } = settings;
      saveSettings.run(JSON.stringify({ enabled, photoLimitMb, formats }));
      return sendJson(response, 200, { saved: true });
    }
    return sendJson(response, 404, { error: 'not_found' });
  }
  if (typeof owner !== 'string' || !jobIdPattern.test(owner)) return sendJson(response, 403, { error: 'forbidden' });
  if ((base === 'jobs' || base === 'outfit-jobs') && id === undefined && request.method === 'POST') {
    return submit(request, response, owner, base === 'outfit-jobs' ? 'outfit' : 'shoe');
  }
  if (base !== 'jobs' || !id || !jobIdPattern.test(id) || extra !== undefined || request.method !== 'GET') {
    return sendJson(response, 404, { error: 'not_found' });
  }

  const job = jobById.get(id, owner, Date.now());
  if (!job) return sendJson(response, 404, { error: 'not_found' });
  const slots = slotsByJob.all(id);
  if (!shoeId) return sendJson(response, 200, {
    id, kind: job.kind, status: job.status, expiresAt: job.expires_at,
    slots: slots.map(({ shoeId, status }) => ({ shoeId, status, published: false, removed: false })),
  });
  const slot = slots.find(slot => slot.shoeId === shoeId);
  if (slot?.status !== 'ready') {
    return sendJson(response, 404, { error: 'not_found' });
  }

  if (r2?.enabled && slot.r2Status === 'stored' && url.searchParams.get('local') !== '1') {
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
const relay = process.env.TRY_ON_APP_URL ? runTryOnRelay({
  appUrl: process.env.TRY_ON_APP_URL, port, token, signal: stopSignal.signal,
}).catch(() => console.error('Thử guốc: không khởi động được kết nối hàng đợi.')) : undefined;

function shutDown() {
  stopSignal.abort();
  clearInterval(cleanup);
  server.close(async () => {
    await relay;
    await work;
    await Promise.allSettled(uploads);
    await cleanupWork;
    db.close();
  });
}

process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);
