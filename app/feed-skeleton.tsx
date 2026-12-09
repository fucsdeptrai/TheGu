export function FeedSkeleton() {
  return (
    <section className="feed" aria-busy="true">
      <header className="feed-heading"><h2>Bản phối cộng đồng</h2></header>
      <p className="panel-note feed-skeleton-status" role="status">Đang tải bài viết…</p>
      <div className="feed-gallery feed-skeleton" aria-hidden="true">
        {Array.from({ length: 8 }, (_, index) => <div key={index} className="gallery-tile" />)}
      </div>
    </section>
  );
}
