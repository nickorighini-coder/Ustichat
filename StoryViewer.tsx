import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Lock,
  Pause,
  Play,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { formatRelativeShort, getStoryGradient } from '../lib/ui';
import type { PublicUser, StoryItem } from '../types/ustichat';
import { Avatar } from './Avatar';

interface StoryViewerProps {
  stories: StoryItem[];
  initialStoryId: string;
  usersById: Map<string, PublicUser>;
  currentUserId: string;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onReplyToStory: (story: StoryItem, text: string) => Promise<boolean>;
}

const STORY_DURATION_MS = 6000;

export function StoryViewer({
  stories,
  initialStoryId,
  usersById,
  currentUserId,
  onClose,
  onMarkViewed,
  onDeleteStory,
  onReplyToStory,
}: StoryViewerProps) {
  const [index, setIndex] = useState(() => {
    const found = stories.findIndex((s) => s.id === initialStoryId);
    return found >= 0 ? found : 0;
  });
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<'ok' | 'error' | null>(null);
  const [showViewers, setShowViewers] = useState(false);

  // Keep callbacks & array length in refs so parent re-renders never reset progress or viewers drawer
  const onCloseRef = useRef(onClose);
  const onMarkViewedRef = useRef(onMarkViewed);
  const storiesLenRef = useRef(stories.length);
  const markedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    onMarkViewedRef.current = onMarkViewed;
  }, [onMarkViewed]);

  useEffect(() => {
    storiesLenRef.current = stories.length;
  }, [stories.length]);

  // Clamp index cleanly if a story is deleted or expired externally
  useEffect(() => {
    if (stories.length === 0) {
      onCloseRef.current();
      return;
    }
    if (index >= stories.length) {
      setIndex(stories.length - 1);
    }
  }, [stories.length, index]);

  const safeIndex = Math.min(index, Math.max(0, stories.length - 1));
  const currentStory = stories[safeIndex];
  const author = currentStory ? usersById.get(currentStory.authorId) : undefined;
  const isOwn = currentStory?.authorId === currentUserId;

  useEffect(() => {
    if (!currentStory) return;
    setProgress(0);
    setShowViewers(false);
    setReplyFeedback(null);
    if (
      !currentStory.viewerIds.includes(currentUserId) &&
      !markedIdsRef.current.has(currentStory.id)
    ) {
      markedIdsRef.current.add(currentStory.id);
      onMarkViewedRef.current(currentStory.id);
    }
  }, [currentStory?.id, currentUserId]);

  const goNext = useCallback(() => {
    setProgress(0);
    setIndex((i) => {
      if (i < storiesLenRef.current - 1) return i + 1;
      onCloseRef.current();
      return i;
    });
  }, []);

  const goPrev = useCallback(() => {
    setProgress(0);
    setIndex((i) => (i > 0 ? i - 1 : 0));
  }, []);

  useEffect(() => {
    if (paused || !currentStory || showViewers || sendingReply) return;
    const stepMs = 60;
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (stepMs / STORY_DURATION_MS) * 100;
        if (next >= 100) {
          if (safeIndex < storiesLenRef.current - 1) {
            setIndex((i) => Math.min(i + 1, Math.max(0, storiesLenRef.current - 1)));
          } else {
            onCloseRef.current();
          }
          return 0;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [paused, safeIndex, currentStory?.id, showViewers, sendingReply]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (showViewers) setShowViewers(false);
        else onCloseRef.current();
        return;
      }
      if (isTyping) return;
      if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNext, goPrev, showViewers]);

  if (!currentStory || !author) return null;

  const handleReplySubmit = async (textOverride?: string) => {
    const payload = (textOverride ?? replyText).trim();
    if (!payload || sendingReply) return;
    setSendingReply(true);
    setReplyFeedback(null);
    const ok = await onReplyToStory(currentStory, payload);
    setSendingReply(false);
    if (ok) {
      setReplyText('');
      setReplyFeedback('ok');
      setTimeout(() => setReplyFeedback(null), 2000);
    } else {
      setReplyFeedback('error');
      setTimeout(() => setReplyFeedback(null), 2500);
    }
  };

  const viewers = currentStory.viewerIds
    .filter((id) => id !== currentStory.authorId)
    .map((id) => usersById.get(id))
    .filter((u): u is PublicUser => Boolean(u));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 backdrop-blur-sm">
      {/* Desktop prev button */}
      <button
        type="button"
        onClick={goPrev}
        disabled={safeIndex === 0}
        aria-label="Storia precedente"
        className="mr-5 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-30 md:flex"
      >
        <ChevronLeft className="h-6 w-6" />
      </button>

      {/* Vertical 9:16 Story frame */}
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-slate-900 sm:h-[90vh] sm:max-h-[820px] sm:w-[440px] sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl">
        {/* Background content */}
        {currentStory.kind === 'image' && currentStory.imageUrl ? (
          <img
            src={currentStory.imageUrl}
            alt={currentStory.caption || `Storia di ${author.displayName}`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            style={{ background: getStoryGradient(currentStory.gradientId) }}
            className="flex h-full w-full items-center justify-center px-8 text-center"
          >
            <p className="font-display text-2xl font-bold leading-snug text-white drop-shadow-sm sm:text-3xl">
              {currentStory.text}
            </p>
          </div>
        )}

        {/* Top scrim & progress bars */}
        <div className="pointer-events-none absolute top-0 right-0 left-0 h-32 bg-gradient-to-b from-black/70 via-black/30 to-transparent" />
        <div className="absolute top-0 right-0 left-0 z-20 p-3 pt-safe sm:p-4">
          <div className="flex gap-1">
            {stories.map((st, idx) => (
              <div
                key={st.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className="h-full rounded-full bg-white transition-all duration-75"
                  style={{
                    width:
                      idx < safeIndex ? '100%' : idx === safeIndex ? `${progress}%` : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar
                name={author.displayName}
                src={author.avatarUrl}
                color={author.accentColor}
                size="sm"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate font-display text-sm font-bold text-white">
                    {author.displayName}
                  </span>
                  {paused ? (
                    <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-semibold text-white/90 backdrop-blur-xs">
                      In pausa
                    </span>
                  ) : null}
                </div>
                <div className="text-xs text-white/80">
                  @{author.username} · {formatRelativeShort(currentStory.createdAt)}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Riprendi storia' : 'Metti in pausa'}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>

              {isOwn ? (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteStory(currentStory.id);
                    if (stories.length <= 1) {
                      onCloseRef.current();
                    } else if (safeIndex >= stories.length - 1) {
                      setIndex(Math.max(0, safeIndex - 1));
                    }
                  }}
                  aria-label="Elimina storia"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-rose-600/80"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => onCloseRef.current()}
                aria-label="Chiudi storie"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur-xs hover:bg-black/50"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Left/Right invisible tap navigation zones */}
        <div className="absolute inset-y-24 right-0 left-0 z-10 flex">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Storia precedente"
            className="h-full w-1/3 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label="Pausa o riprendi"
            className="h-full w-1/3 cursor-pointer"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Prossima storia"
            className="h-full w-1/3 cursor-pointer"
          />
        </div>

        {/* Bottom scrim + caption + reply/viewers bar */}
        <div className="pointer-events-none absolute right-0 bottom-0 left-0 h-44 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
        <div className="relative z-20 mt-auto p-4 pb-safe">
          {currentStory.caption ? (
            <p className="mb-3 text-center text-sm font-medium leading-relaxed text-white drop-shadow-sm">
              {currentStory.caption}
            </p>
          ) : null}

          {isOwn ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowViewers((v) => !v)}
                className="mx-auto flex h-10 items-center gap-2 rounded-full bg-white/15 px-4 text-xs font-semibold text-white backdrop-blur-md hover:bg-white/25"
              >
                <Eye className="h-4 w-4" />
                <span className="font-mono tabular-nums">{viewers.length}</span>
                <span>{viewers.length === 1 ? 'visualizzazione' : 'visualizzazioni'}</span>
              </button>

              {showViewers ? (
                <div className="mt-3 max-h-44 overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/92 p-3 backdrop-blur-md">
                  <div className="mb-2 flex items-center justify-center gap-1.5 text-[11px] text-white/65">
                    <Lock className="h-3 w-3" />
                    <span>Visibile solo a chi chatta con te</span>
                  </div>
                  {viewers.length === 0 ? (
                    <p className="text-center text-xs text-slate-400">
                      Nessuno ha ancora visto questa storia.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {viewers.map((u) => (
                        <li key={u.id} className="flex items-center gap-2.5 text-white">
                          <Avatar
                            name={u.displayName}
                            src={u.avatarUrl}
                            color={u.accentColor}
                            size="xs"
                          />
                          <span className="text-sm font-medium">{u.displayName}</span>
                          <span className="text-xs text-slate-400">@{u.username}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Quick emoji story reactions */}
              <div className="flex items-center justify-center gap-2">
                {['❤️', '🔥', '😂', '😍'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    disabled={sendingReply}
                    onClick={() => handleReplySubmit(emoji)}
                    className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-lg backdrop-blur-md transition-transform hover:scale-110 hover:bg-white/25 active:scale-95 disabled:opacity-50"
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleReplySubmit();
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Rispondi a ${author.displayName.split(' ')[0]}...`}
                  className="h-11 flex-1 rounded-full border border-white/25 bg-black/40 px-4 text-sm text-white placeholder:text-white/65 backdrop-blur-md focus:border-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sendingReply}
                  aria-label="Invia risposta in privato"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0066FF] text-white transition-colors hover:bg-[#0052CC] disabled:opacity-45"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              {replyFeedback === 'ok' ? (
                <p className="text-center text-xs font-semibold text-emerald-300">
                  Risposta inviata in chat privata
                </p>
              ) : replyFeedback === 'error' ? (
                <p className="text-center text-xs font-semibold text-rose-300">
                  Impossibile inviare la risposta. Riprova.
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {/* Desktop next button */}
      <button
        type="button"
        onClick={goNext}
        aria-label="Prossima storia"
        className="ml-5 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 md:flex"
      >
        <ChevronRight className="h-6 w-6" />
      </button>
    </div>
  );
}
