import { cookies } from 'next/headers';
import { getAuthUser } from './auth/server';
import { BackToTop } from './back-to-top';
import { CommunityFeed } from './community-feed';
import { discoverImageUrls } from './discover-images.mjs';
import { ExploreHero } from './explore-hero';
import { explorePhotoCookie } from './explore-photos';
import { workerMayBeConfigured } from './thu-guoc/worker-connection';

// Read the CDN origin and signed-in header with runtime configuration.
export const dynamic = 'force-dynamic';

const imageUrls = discoverImageUrls();

export default async function HomePage() {
  const [cookieStore, user] = await Promise.all([cookies(), getAuthUser()]);
  const photoId = cookieStore.get(explorePhotoCookie)?.value;

  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <ExploreHero photoId={photoId} />
        <CommunityFeed key={user?.id ?? 'guest'} imageUrls={imageUrls} signedIn={Boolean(user)} workerConfigured={workerMayBeConfigured()} />
      </div>
      <BackToTop />
    </div>
  );
}
