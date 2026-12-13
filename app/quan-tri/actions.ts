'use server';

import { revalidatePath } from 'next/cache';
import { getAdminUser } from '../auth/admin';
import { samplePosts } from '../catalog';
import { hideExplorePost } from '../community-server';
import { jobIdPattern, maxPhotoLimitMb, validTryOnSettings } from '../thu-guoc/contracts';
import { isCloudflareModel } from '../thu-guoc/cloudflare-models';
import { saveHostedCloudflareConfig, saveHostedTryOnSettings, useHostedTryOn } from '../thu-guoc/hosted';
import { tryOnWorker } from '../thu-guoc/server';

export type AdminFeedback = { error?: string; success?: string };

export async function saveCloudflareConfig(_previous: AdminFeedback, form: FormData): Promise<AdminFeedback> {
  if (!await getAdminUser()) return { error: 'Phiên quản trị không hợp lệ. Hãy đăng nhập lại bằng Google.' };
  const account = String(form.get('account') ?? '').trim().toLowerCase();
  const token = String(form.get('token') ?? '').trim();
  const model = form.get('model');
  if (!/^[a-f0-9]{32}$/.test(account)) return { error: 'Account ID Cloudflare gồm 32 ký tự hexadecimal.' };
  if (!isCloudflareModel(model)) return { error: 'Chọn FLUX.2 Klein 4B hoặc 9B.' };
  if (token && !/^[A-Za-z0-9_-]{20,256}$/.test(token)) {
    return { error: 'API key Cloudflare không đúng định dạng.' };
  }
  if (token) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${account}/ai/models/search?search=flux-2-klein`;
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(8_000),
    }).catch(() => null);
    if (!response?.ok) return { error: 'Cloudflare chưa xác nhận quyền Workers AI. Hãy kiểm tra Account ID và API key.' };
    await response.body?.cancel();
  }
  if (!await saveHostedCloudflareConfig(account, model, token || null)) {
    return { error: token ? 'Chưa lưu được cấu hình Cloudflare. Hãy thử lại.' : 'Nhập API key khi cấu hình lần đầu hoặc đổi Account ID.' };
  }
  revalidatePath('/quan-tri');
  return { success: 'Đã lưu cấu hình Cloudflare.' };
}

export async function saveTryOnSettings(_previous: AdminFeedback, form: FormData): Promise<AdminFeedback> {
  const user = await getAdminUser();
  if (!user) return { error: 'Phiên quản trị không hợp lệ. Hãy đăng nhập lại bằng Google.' };
  const settings = {
    enabled: form.get('enabled') === 'on',
    photoLimitMb: Number(form.get('photoLimitMb')),
    formats: form.getAll('formats'),
  };
  if (!validTryOnSettings(settings)) {
    return { error: `Nhập giới hạn từ 1 đến ${maxPhotoLimitMb} MB và chọn ít nhất một định dạng.` };
  }
  const saved = useHostedTryOn() ? await saveHostedTryOnSettings(settings) : (await tryOnWorker(user.id, '/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Try-On-Admin': '1' },
    body: JSON.stringify(settings),
  })).ok;
  if (!saved) return { error: 'Chưa lưu được cấu hình. Hãy thử lại.' };
  revalidatePath('/quan-tri');
  revalidatePath('/thu-guoc');
  return { success: 'Đã lưu cấu hình.' };
}

export async function deleteExplorePost(id: string): Promise<AdminFeedback> {
  const user = await getAdminUser();
  if (!user) return { error: 'Phiên quản trị không hợp lệ. Hãy đăng nhập lại bằng Google.' };
  if (typeof id !== 'string' || (!jobIdPattern.test(id) && !samplePosts.some(post => post.id === id))) {
    return { error: 'Bài viết không hợp lệ.' };
  }
  if (!await hideExplorePost(id)) return { error: 'Chưa xoá được bài viết. Hãy tải lại trang và thử lại.' };
  revalidatePath('/quan-tri');
  revalidatePath('/');
  return { success: 'Đã xoá bài viết.' };
}
