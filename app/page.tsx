import Link from 'next/link';
import { CommunityFeed } from './community-feed';

export default function HomePage() {
  return (
    <div className="feed-page">
      <div className="feed-wrap">
        <header className="feed-heading">
          <h1>Khám <em>phá</em></h1>
          <Link className="button" href="/phoi-gu">Bắt đầu phối</Link>
        </header>
        <CommunityFeed />
      </div>
    </div>
  );
}
