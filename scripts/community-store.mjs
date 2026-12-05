import { samplePosts, shoes } from '../app/catalog.ts';
import { commentLimit, communityAuthorName, communityBodyLimit } from '../app/community-contracts.ts';
import { customShoeId, jobIdPattern } from '../app/thu-guoc/contracts.ts';

const sampleTitles = new Map(samplePosts.map(post => [post.id, post.title]));
const shoeTitles = new Map(shoes.map(shoe => [shoe.id, `Thử guốc ${shoe.name}`]));
shoeTitles.set(customShoeId, 'Thử guốc tự chọn');

export function requestAuthor(request) {
  const encoded = request.headers['x-community-author'];
  return communityAuthorName(typeof encoded === 'string' && encoded.length <= 440
    ? Buffer.from(encoded, 'base64url').toString('utf8') : undefined);
}

export async function readAction(request) {
  if (request.headers['content-type'] !== 'application/json') return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > communityBodyLimit) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return null;
  }
}

export function openCommunityStore(db, sendJson) {
  const columns = db.prepare('PRAGMA table_info(posts)').all();
  if (!columns.some(column => column.name === 'owner')) db.exec('ALTER TABLE posts ADD COLUMN owner TEXT');
  if (!columns.some(column => column.name === 'author_name')) db.exec('ALTER TABLE posts ADD COLUMN author_name TEXT');
  db.exec(`
    UPDATE posts SET owner = (SELECT owner FROM jobs WHERE jobs.id = posts.job_id)
      WHERE owner IS NULL AND EXISTS (SELECT 1 FROM jobs WHERE jobs.id = posts.job_id);
    CREATE TABLE IF NOT EXISTS community_comments (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL,
      parent_id TEXT REFERENCES community_comments (id),
      owner TEXT NOT NULL,
      author_name TEXT NOT NULL,
      text TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS comments_by_post ON community_comments (post_id, created_at);
    CREATE TABLE IF NOT EXISTS community_reactions (
      post_id TEXT NOT NULL,
      comment_id TEXT NOT NULL,
      owner TEXT NOT NULL,
      PRIMARY KEY (post_id, comment_id, owner)
    );
    CREATE TABLE IF NOT EXISTS community_notices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient TEXT NOT NULL,
      event_key TEXT NOT NULL,
      kind TEXT NOT NULL,
      actor TEXT NOT NULL,
      post_id TEXT NOT NULL,
      comment_id TEXT,
      description TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      read INTEGER NOT NULL DEFAULT 0,
      UNIQUE (recipient, event_key)
    );
    CREATE INDEX IF NOT EXISTS notices_by_recipient ON community_notices (recipient, id DESC);
    CREATE INDEX IF NOT EXISTS unread_notices ON community_notices (recipient, id) WHERE read = 0;
    CREATE TABLE IF NOT EXISTS removed_posts (
      id TEXT PRIMARY KEY,
      job_id TEXT,
      shoe_id TEXT,
      UNIQUE (job_id, shoe_id)
    );
  `);

  const publishedPost = db.prepare('SELECT owner, shoe_id AS shoeId FROM posts WHERE id = ?');
  const postSource = db.prepare('SELECT job_id AS jobId, shoe_id AS shoeId FROM posts WHERE id = ?');
  const isRemoved = db.prepare('SELECT 1 FROM removed_posts WHERE id = ?');
  const removePost = db.prepare('INSERT INTO removed_posts (id, job_id, shoe_id) VALUES (?, ?, ?)');
  const deletePost = db.prepare('DELETE FROM posts WHERE id = ?');
  const deleteComments = db.prepare('DELETE FROM community_comments WHERE post_id = ?');
  const deleteReactions = db.prepare('DELETE FROM community_reactions WHERE post_id = ?');
  const deleteNotices = db.prepare('DELETE FROM community_notices WHERE post_id = ?');
  const hiddenSamples = db.prepare('SELECT id FROM removed_posts WHERE job_id IS NULL');
  const commentCounts = db.prepare('SELECT post_id AS postId, count(*) AS total FROM community_comments GROUP BY post_id');
  const postReactions = db.prepare(`
    SELECT post_id AS postId, count(*) AS total, max(owner IS ?) AS liked
    FROM community_reactions WHERE comment_id = '' GROUP BY post_id
  `);
  const postActivity = db.prepare(`
    SELECT count(*) AS likes, EXISTS (SELECT 1 FROM community_reactions WHERE post_id = ?1 AND comment_id = '' AND owner = ?2) AS liked,
      (SELECT count(*) FROM community_comments WHERE post_id = ?1) AS comments
    FROM community_reactions WHERE post_id = ?1 AND comment_id = ''
  `);
  const postComments = db.prepare(`
    SELECT id, parent_id AS parentId, author_name AS author, text,
      coalesce(reactions.likes, 0) AS likes, coalesce(reactions.liked, 0) AS liked
    FROM community_comments AS comments LEFT JOIN (
      SELECT comment_id, count(*) AS likes, max(owner IS ?2) AS liked
      FROM community_reactions WHERE post_id = ?1 AND comment_id != '' GROUP BY comment_id
    ) AS reactions ON reactions.comment_id = comments.id
    WHERE post_id = ?1 ORDER BY created_at, comments.rowid
  `);
  const findComment = db.prepare('SELECT post_id AS postId, parent_id AS parentId, owner, text FROM community_comments WHERE id = ?');
  const insertComment = db.prepare('INSERT INTO community_comments VALUES (?, ?, ?, ?, ?, ?, ?)');
  const insertReaction = db.prepare('INSERT OR IGNORE INTO community_reactions VALUES (?, ?, ?)');
  const deleteReaction = db.prepare('DELETE FROM community_reactions WHERE post_id = ? AND comment_id = ? AND owner = ?');
  const insertNotice = db.prepare(`
    INSERT OR IGNORE INTO community_notices (recipient, event_key, kind, actor, post_id, comment_id, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const latestNotices = db.prepare(`
    SELECT id, kind, actor, post_id AS postId, comment_id AS commentId, created_at AS createdAt, read, description
    FROM community_notices WHERE recipient = ? ORDER BY id DESC LIMIT 30
  `);
  const unreadNotices = db.prepare('SELECT count(*) AS total FROM community_notices WHERE recipient = ? AND read = 0');
  const readOne = db.prepare('UPDATE community_notices SET read = 1 WHERE recipient = ? AND id = ?');
  const readThrough = db.prepare('UPDATE community_notices SET read = 1 WHERE recipient = ? AND id <= ? AND read = 0');

  function summaries(owner) {
    const posts = Object.create(null);
    for (const { postId, total } of commentCounts.all()) posts[postId] = { likes: 0, liked: false, comments: total };
    for (const { postId, total, liked } of postReactions.all(owner)) {
      posts[postId] = { likes: total, liked: Boolean(liked), comments: posts[postId]?.comments ?? 0 };
    }
    return posts;
  }

  function activity(postId, owner) {
    const row = postActivity.get({ '?1': postId, '?2': owner });
    return { ...row, liked: Boolean(row.liked) };
  }

  function thread(postId, owner) {
    return {
      activity: activity(postId, owner),
      comments: postComments.all({ '?1': postId, '?2': owner }).map(row => ({ ...row, liked: Boolean(row.liked) })),
    };
  }

  function inbox(owner) {
    return {
      notices: latestNotices.all(owner).map(notice => ({ ...notice, read: Boolean(notice.read) })),
      unreadCount: unreadNotices.get(owner).total,
    };
  }

  function applyAction(postId, post, owner, author, action) {
    const now = Date.now();
    function notify(recipient, eventKey, kind, commentId, description) {
      if (recipient && recipient !== owner) insertNotice.run(recipient, eventKey, kind, author, postId, commentId, description, now);
    }

    if (action.type === 'comment') {
      const { id, parentId } = action;
      const text = typeof action.text === 'string' ? action.text.trim() : '';
      if (typeof id !== 'string' || !jobIdPattern.test(id) || !text || text.length > commentLimit ||
          (parentId !== null && (typeof parentId !== 'string' || !jobIdPattern.test(parentId)))) return false;
      const parent = parentId === null ? null : findComment.get(parentId);
      if (parentId !== null && parent?.postId !== postId) return false;
      const existing = findComment.get(id);
      if (existing) return existing.owner === owner && existing.postId === postId && existing.parentId === parentId && existing.text === text;

      insertComment.run(id, postId, parentId, owner, author, text, now);
      if (parent) notify(parent.owner, id, 'reply', id, text);
      notify(post.owner, id, 'comment', id, text);
      return true;
    }

    if (action.type !== 'reaction' || typeof action.liked !== 'boolean') return false;
    const { commentId } = action;
    if (commentId !== null && (typeof commentId !== 'string' || !jobIdPattern.test(commentId))) return false;
    const comment = commentId === null ? null : findComment.get(commentId);
    if (commentId !== null && comment?.postId !== postId) return false;
    if (!action.liked) deleteReaction.run(postId, commentId ?? '', owner);
    else if (insertReaction.run(postId, commentId ?? '', owner).changes) {
      const eventKey = `like:${owner}:${commentId ?? postId}`;
      if (comment) notify(comment.owner, eventKey, 'comment_like', commentId, comment.text);
      else notify(post.owner, eventKey, 'post_like', null, post.title);
    }
    return true;
  }

  function hidePost(id) {
    if (isRemoved.get(id)) return true;
    const source = postSource.get(id);
    if (!source && !sampleTitles.has(id)) return false;
    db.exec('BEGIN IMMEDIATE');
    try {
      removePost.run(id, source?.jobId ?? null, source?.shoeId ?? null);
      deletePost.run(id);
      deleteComments.run(id);
      deleteReactions.run(id);
      deleteNotices.run(id);
      db.exec('COMMIT');
      return true;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  async function handle(request, response, base, id, owner) {
    const { method } = request;
    if (base === 'notices') {
      if (id !== undefined || !owner) return sendJson(response, 404, { error: 'not_found' });
      if (method === 'GET') return sendJson(response, 200, inbox(owner));
      if (method !== 'PATCH') return sendJson(response, 405, { error: 'method_not_allowed' });
      const action = await readAction(request);
      const noticeId = action?.id;
      if (!Number.isSafeInteger(noticeId) || noticeId < 1 || typeof action.all !== 'boolean') {
        return sendJson(response, 400, { error: 'invalid_action' });
      }
      if (action.all) readThrough.run(owner, noticeId);
      else readOne.run(owner, noticeId);
      return sendJson(response, 200, inbox(owner));
    }

    if (method === 'GET' && id === undefined) return sendJson(response, 200, summaries(owner));
    if (id && isRemoved.get(id)) return sendJson(response, 404, { error: 'not_found' });
    const published = id && jobIdPattern.test(id) ? publishedPost.get(id) : null;
    const post = published ? { owner: published.owner, title: shoeTitles.get(published.shoeId) ?? 'Bản phối của bạn' }
      : sampleTitles.has(id) ? { title: sampleTitles.get(id) } : null;
    if (!post) return sendJson(response, 404, { error: 'not_found' });
    if (method === 'GET') return sendJson(response, 200, thread(id, owner));
    if (method !== 'POST' || !owner) return sendJson(response, 403, { error: 'forbidden' });

    const action = await readAction(request);
    if (isRemoved.get(id)) return sendJson(response, 404, { error: 'not_found' });
    if (!action || typeof action !== 'object') return sendJson(response, 400, { error: 'invalid_action' });
    db.exec('BEGIN IMMEDIATE');
    try {
      const applied = applyAction(id, post, owner, requestAuthor(request), action);
      db.exec('COMMIT');
      if (!applied) return sendJson(response, 400, { error: 'invalid_action' });
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    const result = action.type === 'reaction' && action.commentId === null
      ? { activity: activity(id, owner) } : thread(id, owner);
    sendJson(response, 200, result);
  }

  return { handle, hidePost, hiddenSampleIds: () => hiddenSamples.all().map(row => row.id) };
}
