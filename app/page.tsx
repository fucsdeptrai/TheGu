import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { getAuthUser } from './auth/server';
import { createServiceClient } from './auth/service';
import { BackToTop } from './back-to-top';
import { CommunityFeed } from './community-feed';
import { communityAuthorName } from './community-contracts';
import { getExploreFeed } from './community-server';
import { discoverImageUrls } from './discover-images.mjs';
import { ExploreHero } from './explore-hero';
import { explorePhotoCookie } from './explore-photos';
import { FeedSkeleton } from './feed-skeleton';

// Read the CDN origin and signed-in header with runtime configuration.
export const dynamic = 'force-dynamic';

const imageUrls = discoverImageUrls();

async function ExploreFeed({ feed, commentAuthor }: { feed: ReturnType<typeof getExploreFeed>; commentAuthor: string | null }) {
  return <CommunityFeed feed={await feed} imageUrls={imageUrls} commentAuthor={commentAuthor} communityConfigured={Boolean(createServiceClient())} />;
}

export default async function HomePage() {
  const feed = getExploreFeed();
  const [cookieStore, user] = await Promise.all([cookies(), getAuthUser()]);
  const photoId = cookieStore.get(explorePhotoCookie)?.value;

  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <ExploreHero photoId={photoId} />
        <div id="ban-phoi">
          <Suspense fallback={<FeedSkeleton />}>
            <ExploreFeed key={user?.id ?? 'guest'} feed={feed} commentAuthor={user ? communityAuthorName(user.name) : null} />
          </Suspense>
        </div>
      </div>
      <BackToTop />
    </div>
  );
}
