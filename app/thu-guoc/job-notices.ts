import { jobIdPattern, type TryOnJob } from './contracts';

export const jobNoticeEvent = 'the-gu:try-on-notices';

type TrackedJob = {
  id: string;
  href: string;
  expiresAt: number;
  title?: string;
  description?: string;
};

export function jobNoticePrefix(scope: string) {
  return `${jobNoticeEvent}:${scope}:`;
}

export function readJobNotices(scope: string) {
  const prefix = jobNoticePrefix(scope);
  const jobs: TrackedJob[] = [];
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      const saved = localStorage.getItem(key);
      if (!saved) continue;
      const job: TrackedJob = JSON.parse(saved);
      if (job.expiresAt <= Date.now()) localStorage.removeItem(key);
      else if (jobIdPattern.test(job.id)) jobs.push(job);
    }
  } catch {
    // Browser storage can be unavailable.
  }
  return jobs.reverse();
}

export function saveJobNotice(scope: string, id: string, href: string, job?: TryOnJob) {
  const key = jobNoticePrefix(scope) + id;
  try {
    const saved = localStorage.getItem(key);
    const existing: TrackedJob | null = saved ? JSON.parse(saved) : null;
    if (existing?.title) return;
    if (existing && job?.status !== 'done') return;

    const tracked: TrackedJob = { id, href: existing?.href ?? href, expiresAt: Date.now() + 86_400_000 };
    if (job?.status === 'done') {
      const count = job.slots.filter(slot => slot.status === 'ready').length;
      const kind = job.kind === 'outfit' ? 'Thử bản phối' : 'Thử guốc AI';
      tracked.title = count ? `${kind} đã hoàn tất` : `${kind} chưa tạo được ảnh`;
      tracked.description = count ? `Đã tạo ${count}/${job.slots.length} ảnh. Bấm để xem kết quả.` : 'Bấm để xem lượt thử.';
      tracked.expiresAt = job.expiresAt ?? tracked.expiresAt;
    }
    localStorage.setItem(key, JSON.stringify(tracked));
    window.dispatchEvent(new Event(jobNoticeEvent));
  } catch {
    // Results are still available on the try-on page.
  }
}

export function removeJobNotice(scope: string, id: string) {
  try {
    localStorage.removeItem(jobNoticePrefix(scope) + id);
    window.dispatchEvent(new Event(jobNoticeEvent));
  } catch {
    // Browser storage can be unavailable.
  }
}
