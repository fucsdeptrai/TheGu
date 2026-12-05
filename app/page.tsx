import { cookies } from 'next/headers';
import { BackToTop } from './back-to-top';
import { CommunityFeed } from './community-feed';
import { discoverImageUrls } from './discover-images.mjs';
import { ExploreHero } from './explore-hero';
import { explorePhotoCookie } from './explore-photos';

// Read the CDN origin and signed-in header with runtime configuration.
export const dynamic = 'force-dynamic';

const imageUrls = discoverImageUrls();

export default async function HomePage() {
  const photoId = (await cookies()).get(explorePhotoCookie)?.value;

  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <ExploreHero photoId={photoId} />
        <CommunityFeed imageUrls={imageUrls} />
      </div>
      <BackToTop />
    </div>
  );
}
