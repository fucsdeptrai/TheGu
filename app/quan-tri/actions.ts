'use server';

import { revalidatePath } from 'next/cache';
import { getAdminUser } from '../auth/admin';
import { samplePosts } from '../catalog';
import { hideExplorePost } from '../community-server';
import { jobIdPattern, maxPhotoLimitMb, validTryOnSettings } from '../thu-guoc/contracts';
import { saveHostedTryOnSettings, useHostedTryOn } from '../thu-guoc/hosted';
import { getTryOnSettings, tryOnWorker } from '../thu-guoc/server';
import { editableWorkerOrigin, getWorkerConnection, storeWorkerConnection, validWorkerToken } from '../thu-guoc/worker-connection';

export type AdminFeedback = { error?: string; success?: string };

export async function saveWorkerConnection(_previous: AdminFeedback, form: FormData): Promise<AdminFeedback> {
  if (!await getAdminUser()) return { error: 'Phiên quản trị không hợp lệ. Hãy đăng nhập lại bằng Google.' };
  const url = form.get('origin');
  const origin = typeof url === 'string' ? editableWorkerOrigin(url.trim()) : null;
  if (!origin) return { error: 'Nhập URL gốc HTTPS của Cloudflare Quick Tunnel hoặc tên miền worker đã được cấp phép.' };

  const { connection, storage } = await getWorkerConnection();
  if (storage !== 'ready') return { error: 'Chưa kết nối được nơi lưu cấu hình Supabase.' };
  const input = form.get('token');
  const value = typeof input === 'string' ? input.trim() : '';
  const token = value || (origin === connection?.origin ? connection.token : '');
  if (!validWorkerToken(token)) return { error: 'Nhập token của worker, từ 32 đến 256 ký tự và không có khoảng trắng.' };
  const candidate = { origin, token };
  if (!await getTryOnSettings(candidate)) {
    return { error: 'Worker chưa phản hồi đúng. Hãy kiểm tra URL, token và phiên bản worker rồi thử lại.' };
  }
  if (!await storeWorkerConnection(candidate)) return { error: 'Chưa lưu được kết nối vào Supabase. Hãy thử lại.' };

  revalidatePath('/quan-tri');
  revalidatePath('/thu-guoc');
  revalidatePath('/');
  return { success: 'Đã kiểm tra và lưu kết nối worker.' };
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
