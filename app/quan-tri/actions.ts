'use server';

import { revalidatePath } from 'next/cache';
import { getAdminUser } from '../auth/admin';
import { samplePosts } from '../catalog';
import { jobIdPattern, maxPhotoLimitMb, validTryOnSettings } from '../thu-guoc/contracts';
import { tryOnWorker } from '../thu-guoc/server';

export type AdminFeedback = { error?: string; success?: string };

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
  const response = await tryOnWorker(user.id, '/admin/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'X-Try-On-Admin': '1' },
    body: JSON.stringify(settings),
  });
  if (!response.ok) return { error: 'Chưa lưu được cấu hình. Hãy kiểm tra kết nối đến worker và thử lại.' };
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
  const response = await tryOnWorker(user.id, `/admin/posts/${id}`, {
    method: 'DELETE',
    headers: { 'X-Try-On-Admin': '1' },
  });
  if (!response.ok) return { error: 'Chưa xoá được bài viết. Hãy tải lại trang và thử lại.' };
  revalidatePath('/quan-tri');
  revalidatePath('/');
  return { success: 'Đã xoá bài viết.' };
}
