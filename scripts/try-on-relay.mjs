import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { jobIdPattern } from '../app/thu-guoc/contracts.ts';

const imageLimit = 4_000_000;
const requestTimeout = 16_000;

export async function runTryOnRelay({ appUrl, port, token, signal }) {
  const app = new URL(appUrl);
  if (app.protocol !== 'https:' && !(app.protocol === 'http:' && app.hostname === '127.0.0.1')) {
    throw new Error('TRY_ON_APP_URL must be HTTPS or a loopback URL.');
  }
  const endpoint = new URL('/api/thu-guoc/worker', app);
  const local = new URL('http://127.0.0.1:' + port);
  const authorization = 'Bearer ' + token;

  const fetchWithTimeout = (url, options) => fetch(url, {
    ...options, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(requestTimeout)]),
  });

  function cloud(params, options = {}) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams(params).toString();
    return fetchWithTimeout(url, { ...options, headers: { ...options.headers, Authorization: authorization } });
  }

  function worker(path, owner, options = {}) {
    return fetchWithTimeout(new URL(path, local), {
      ...options, headers: { ...options.headers, Authorization: authorization, 'X-Try-On-Owner': owner },
    });
  }

  async function syncJob(job) {
    const keys = { id: job.id, lease: job.lease };
    async function update(state) {
      const response = await cloud(keys, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state),
      });
      if (!response.ok) throw new Error('Cloud job state could not be updated.');
    }

    const form = new FormData();
    form.set('requestId', job.requestId);
    if (job.fields.regenerate === true) form.set('regenerate', '1');
    if (typeof job.fields.shoeIds === 'string') form.set('shoeIds', job.fields.shoeIds);
    if (job.fields.priorities) form.set('priorities', job.fields.priorities);
    if (typeof job.fields.note === 'string' && job.fields.note) form.set('note', job.fields.note);
    const files = await Promise.all(job.inputs.map(async input => {
      const response = await cloud({ ...keys, input });
      if (!response.ok) throw new Error('Cloud input could not be loaded.');
      return { input, file: await response.blob() };
    }));
    for (const { input, file } of files) {
      const field = input === 'input-photo' ? 'photo' : job.kind === 'outfit' ? 'outfitPhoto' : 'shoePhoto';
      form.set(field, file, field);
    }

    const config = await worker('/admin/settings', job.owner, {
      method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Try-On-Admin': '1' },
      body: JSON.stringify(job.fields.settings),
    });
    if (!config.ok) throw new Error('Local generation settings could not be applied.');

    const path = job.kind === 'outfit' ? '/outfit-jobs' : '/jobs';
    let sourceId;
    while (!sourceId) {
      const submitted = await worker(path, job.owner, { method: 'POST', body: form });
      const data = await submitted.json();
      if (submitted.status === 409 && data.error === 'active_job') {
        await update({ status: 'running', slots: [] });
        await delay(5000, undefined, { signal });
        continue;
      }
      if (!submitted.ok) {
        if (submitted.status >= 500) throw new Error('Local generation is unavailable.');
        await update({ status: 'done', slots: [], error: data.error ?? 'unavailable' });
        return;
      }
      if (!jobIdPattern.test(data.id)) throw new Error('Local generation returned an invalid job ID.');
      sourceId = data.id;
    }

    await update({ status: 'running', slots: [], sourceId });
    const sent = new Set();
    let lastUpdate = 0;
    let lastSlots;
    while (!signal.aborted) {
      const status = await worker('/jobs/' + sourceId, job.owner);
      if (status.status === 404) {
        await update({ status: 'done', slots: [], sourceId, error: 'job_expired' });
        return;
      }
      if (!status.ok) throw new Error('Local generation status is unavailable.');
      const current = await status.json();
      await Promise.all(current.slots.filter(slot => slot.status === 'ready' && !sent.has(slot.shoeId)).map(async slot => {
        const image = await worker('/jobs/' + sourceId + '/' + slot.shoeId + '?local=1', job.owner);
        if (!image.ok) throw new Error('Local image could not be read.');
        let bytes = Buffer.from(await image.arrayBuffer());
        if (bytes.length > imageLimit) {
          bytes = await sharp(bytes).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
        }
        const stored = await cloud({ ...keys, shoe: slot.shoeId }, {
          method: 'PUT', headers: { 'Content-Type': 'image/webp' }, body: bytes,
        });
        if (!stored.ok) throw new Error('Result image could not be stored.');
        sent.add(slot.shoeId);
      }));

      const slots = JSON.stringify(current.slots);
      if (current.status === 'done' || slots !== lastSlots || Date.now() - lastUpdate >= 25_000) {
        await update({ status: current.status === 'done' ? 'done' : 'running', sourceId, slots: current.slots, expiresAt: current.expiresAt });
        lastSlots = slots;
        lastUpdate = Date.now();
      }
      if (current.status === 'done') return;
      await delay(3000, undefined, { signal });
    }
  }

  while (!signal.aborted) {
    try {
      const response = await cloud({ claim: '1' }, { method: 'POST' });
      if (!response.ok) throw new Error('Cloud queue is unavailable.');
      const job = await response.json();
      if (job) {
        await syncJob(job);
        continue;
      }
    } catch {
      if (!signal.aborted) console.error('Thử guốc: kết nối hàng đợi sẽ được thử lại.');
    }
    await delay(30_000, undefined, { signal }).catch(error => { if (!signal.aborted) throw error; });
  }
}
