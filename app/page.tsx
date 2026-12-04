import { CommunityFeed } from './community-feed';
import { discoverImageUrls } from './discover-images.mjs';

// Read the CDN origin and signed-in header with runtime configuration.
export const dynamic = 'force-dynamic';

const imageUrls = discoverImageUrls();

export default function HomePage() {
  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <CommunityFeed imageUrls={imageUrls} />
      </div>
    </div>
  );
}
