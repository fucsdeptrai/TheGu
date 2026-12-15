import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings2 } from 'lucide-react';
import { getAdminUser, isAdminEmail } from '../auth/admin';
import { getAuthConfig } from '../auth/config';
import { tryOnReturnKey, tryOnReturnQuery, tryOnReturnUrl } from '../auth/outfit-return';
import { getAuthUser } from '../auth/server';
import { continueWithGoogle, signOut } from './actions';
import { GoogleSignIn } from './google-sign-in';
import { AvatarEditor } from './avatar-editor';

export const metadata: Metadata = { title: 'Tài khoản' };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ loi?: string; phoi?: string | string[]; tu?: string | string[] }> }) {
  const [user, { loi, phoi, tu }] = await Promise.all([getAuthUser(), searchParams]);
  const returnKey = tryOnReturnKey(phoi, tu);
  const returnQuery = tryOnReturnQuery(returnKey);
  const configured = Boolean(getAuthConfig());
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const admin = isAdminEmail(user?.email) ? await getAdminUser() : null;

  return (
    <div className="wrap subpage account-page">
      <div className="account-layout">
        <div className="account-photo">
          <img src="/got-moc/hero-chi-tiet.webp" alt="Cận cảnh guốc mộc Wabi và quai hoa sen" decoding="async" />
        </div>
        <section className="panel account-panel" aria-labelledby="account-heading">
          {!user && <img src="/got-moc/bieu-tuong.webp" alt="" width={46} height={46} />}
          <h1 id="account-heading">{user ? 'Tài khoản của bạn' : 'Đăng nhập'}</h1>
          {user ? (
            <>
              {user.name && <p className="account-name">{user.name}</p>}
              {user.email && <p className="panel-note">{user.email}</p>}
              <AvatarEditor initial={user.avatarInitial} src={user.avatarUrl} />
              {loi === 'dang-xuat' && <p className="feedback" role="alert">Đăng xuất chưa thành công. Bạn có thể thử lại.</p>}
              <div className="panel-actions">
                {returnKey && <Link className="button" href={tryOnReturnUrl(returnKey)}>{returnQuery.tu ? 'Tiếp tục thử guốc' : 'Tiếp tục thử bản phối'}</Link>}
                {admin && <Link className="button" href="/quan-tri"><Settings2 size={18} aria-hidden="true" /> Quản trị</Link>}
                <form action={signOut}><button type="submit" className="button button-secondary">Đăng xuất</button></form>
              </div>
            </>
          ) : (
            <>
              <p>Dùng tài khoản Google để đăng nhập hoặc tạo tài khoản The Gu.</p>
              {configured && googleClientId ? <GoogleSignIn clientId={googleClientId} returnQuery={returnQuery} /> : <form action={continueWithGoogle}>
                {Object.entries(returnQuery).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
                <button className="google-button" type="submit" disabled={!configured}>
                  <img src="/got-moc/google.svg" alt="" width={18} height={18} /> Tiếp tục với Google
                </button>
              </form>}
              {!configured && <p className="panel-note">Đăng nhập Google đang chờ cấu hình trên môi trường này.</p>}
              {configured && loi && <p className="feedback" role="alert">Đăng nhập Google chưa hoàn tất. Bạn có thể thử lại.</p>}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
