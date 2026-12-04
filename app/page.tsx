import { CommunityFeed } from './community-feed';
import { discoverImageUrls } from './discover-images.mjs';
import type { PublishedTryOnPost } from './thu-guoc/contracts';
import { tryOnWorker } from './thu-guoc/server';

const imageUrls = discoverImageUrls();

export default async function HomePage() {
  const response = await tryOnWorker(null, '/posts');
  const published: PublishedTryOnPost[] = response.ok ? await response.json() : [];
  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <CommunityFeed imageUrls={imageUrls} published={published} />
      </div>
    </div>
  );
}
