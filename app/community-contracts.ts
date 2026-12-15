export const captionLimit = 300;
export const commentLimit = 300;
export const communityBodyLimit = 4096;

export type PostActivity = { likes: number; liked: boolean; comments: number };
export type PostComment = {
  id: string;
  parentId: string | null;
  author: string;
  text: string;
  likes: number;
  liked: boolean;
};
export type PostThread = { activity: PostActivity; comments: PostComment[] };

export type CommunityAction =
  | { type: 'comment'; id: string; text: string; parentId: string | null }
  | { type: 'reaction'; commentId: string | null; liked: boolean };

export type CommunityNotice = {
  id: number;
  kind: 'comment' | 'reply' | 'post_like' | 'comment_like';
  actor: string;
  postId: string;
  commentId: string | null;
  createdAt: number;
  read: boolean;
  description: string;
};
export type CommunityInbox = { notices: CommunityNotice[]; unreadCount: number };

export function communityAuthorName(name: unknown) {
  return typeof name === 'string' && name.trim() ? Array.from(name.trim().replace(/\s+/g, ' ')).slice(0, 80).join('') : 'Thành viên';
}
