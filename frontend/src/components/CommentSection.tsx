import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, errMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { CommentItem } from '../types';
import { formatCount, timeAgo } from '../utils/format';
import { Avatar } from './Avatar';
import { Spinner } from './ui';

function CommentRow({
  videoId,
  comment,
  onDeleted,
  isReply = false,
  parentId,
  onReplied,
}: {
  videoId: string;
  comment: CommentItem | CommentItem['replies'][number];
  onDeleted: () => void;
  isReply?: boolean;
  parentId?: string;
  onReplied: (reply: unknown) => void;
}) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [liked, setLiked] = useState(comment.likedByMe);
  const [likesCount, setLikesCount] = useState(comment.likesCount);
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  const toggleLike = async () => {
    if (!user) return toast('Sign in to like comments', 'info');
    try {
      if (liked) {
        const res = await api.delete(`/comments/${comment.id}/like`);
        setLiked(false);
        setLikesCount(res.data.likesCount);
      } else {
        const res = await api.post(`/comments/${comment.id}/like`);
        setLiked(true);
        setLikesCount(res.data.likesCount);
      }
    } catch (err) {
      toast(errMessage(err, 'Could not update like'), 'error');
    }
  };

  const submitReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyText.trim()) return;
    setBusy(true);
    try {
      const res = await api.post(`/videos/${videoId}/comments`, {
        content: replyText.trim(),
        parentId: parentId ?? comment.id,
      });
      setReplyText('');
      setReplyOpen(false);
      onReplied(res.data.comment);
    } catch (err) {
      toast(errMessage(err, 'Could not post reply'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    try {
      await api.delete(`/comments/${comment.id}`);
      toast('Comment deleted', 'success');
      onDeleted();
    } catch (err) {
      toast(errMessage(err, 'Could not delete comment'), 'error');
    }
  };

  return (
    <div className={isReply ? 'ml-12' : ''}>
      <div className="flex gap-3">
        <Link to={`/profile/${comment.user.username}`}>
          <Avatar name={comment.user.name} url={comment.user.avatarUrl} size={32} />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            <Link to={`/profile/${comment.user.username}`} className="font-semibold hover:underline">
              {comment.user.name}
            </Link>{' '}
            <span className="text-xs text-zinc-500">· {timeAgo(comment.createdAt)}</span>
          </p>
          <p className="mt-0.5 whitespace-pre-wrap text-sm text-zinc-800 dark:text-zinc-200">
            {comment.content}
          </p>
          <div className="mt-1.5 flex items-center gap-3 text-xs text-zinc-500">
            <button onClick={toggleLike} className={`flex items-center gap-1 hover:text-brand-600 ${liked ? 'text-brand-600 dark:text-brand-400' : ''}`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill={liked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
                <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3zm0 0 4.2-7.1A1.6 1.6 0 0 1 12.7 2c.8 0 1.4.7 1.4 1.6V8h4.6a2 2 0 0 1 2 2.4l-1.3 6.5a2 2 0 0 1-2 1.6H7" strokeLinejoin="round" />
              </svg>
              {formatCount(likesCount)}
            </button>
            {!isReply && user && (
              <button onClick={() => setReplyOpen((o) => !o)} className="font-medium hover:text-zinc-800 dark:hover:text-zinc-200">
                Reply
              </button>
            )}
            {user && (user.id === comment.user.id || user.role === 'ADMIN') && (
              <button onClick={remove} className="font-medium text-red-600 hover:underline dark:text-red-400">
                Delete
              </button>
            )}
          </div>
          {replyOpen && (
            <form onSubmit={submitReply} className="mt-2 flex gap-2">
              <input
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply…"
                autoFocus
                className="flex-1 rounded-full border border-zinc-300 bg-transparent px-3 py-1.5 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
              />
              <button
                type="submit"
                disabled={busy || !replyText.trim()}
                className="rounded-full bg-brand-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy ? '…' : 'Reply'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export function CommentSection({ videoId }: { videoId: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [comments, setComments] = useState<CommentItem[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    api
      .get(`/videos/${videoId}/comments`, { params: { limit: 20 } })
      .then((res) => setComments(res.data.items))
      .catch((err) => toast(errMessage(err, 'Could not load comments'), 'error'));
  };

  useEffect(load, [videoId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const res = await api.post(`/videos/${videoId}/comments`, { content: text.trim() });
      setText('');
      setComments((prev) => (prev ? [res.data.comment, ...prev] : [res.data.comment]));
    } catch (err) {
      toast(errMessage(err, 'Could not post comment'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6">
      <h2 className="mb-4 text-base font-bold">
        {comments === null ? 'Comments' : `${comments.length} Comment${comments.length === 1 ? '' : 's'}`}
      </h2>

      {user ? (
        <form onSubmit={submit} className="mb-6 flex gap-3">
          <Avatar name={user.name} url={user.avatarUrl} size={36} />
          <div className="flex-1">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a comment…"
              rows={2}
              className="w-full resize-none rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand-500 dark:border-zinc-700"
            />
            <div className="mt-2 flex justify-end">
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="rounded-full bg-brand-600 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p className="mb-6 text-sm text-zinc-500">
          <Link to="/login" className="text-brand-600 hover:underline dark:text-brand-400">
            Sign in
          </Link>{' '}
          to join the conversation.
        </p>
      )}

      {comments === null ? (
        <Spinner />
      ) : comments.length === 0 ? (
        <p className="py-6 text-center text-sm text-zinc-500">No comments yet. Start the discussion!</p>
      ) : (
        <div className="space-y-5">
          {comments.map((c) => (
            <div key={c.id} className="space-y-4">
              <CommentRow
                videoId={videoId}
                comment={c}
                onDeleted={load}
                onReplied={(reply) =>
                  setComments((prev) =>
                    prev
                      ? prev.map((x) =>
                          x.id === c.id ? { ...x, replies: [...x.replies, reply as CommentItem['replies'][number]] } : x
                        )
                      : prev
                  )
                }
              />
              {c.replies.map((r) => (
                <CommentRow
                  key={r.id}
                  videoId={videoId}
                  comment={r}
                  isReply
                  parentId={c.id}
                  onDeleted={load}
                  onReplied={() => load()}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
