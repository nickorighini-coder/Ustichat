import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerUpLeft,
  ImagePlus,
  Info,
  Loader2,
  Mic,
  Palette,
  PenTool,
  Pencil,
  Pin,
  Search,
  Send,
  Smile,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  CHAT_THEMES,
  COMPOSER_EMOJIS,
  MAX_AUDIO_DATA_URL_LEN,
  MAX_CHAT_IMAGE_DATA_URL_LEN,
  MAX_VOICE_SECONDS,
  QUICK_REACTIONS,
  fileToOptimizedDataUrl,
  formatDayLabel,
  formatDurationSec,
  formatRelativeShort,
  formatTime,
  getChatTheme,
  getStoryGradient,
  isSameDay,
} from '../lib/ui';
import type {
  ChatThemeId,
  Conversation,
  Message,
  PollData,
  PublicUser,
  ReplyRef,
} from '../types/ustichat';
import { Avatar } from './Avatar';
import { PollCard } from './PollCard';
import { PollCreatorModal } from './PollCreatorModal';
import { SecretPhotoCard } from './SecretPhotoCard';
import { SharedBoardModal } from './SharedBoardModal';
import { VoiceNotePlayer } from './VoiceNotePlayer';

interface ChatViewProps {
  conversation: Conversation;
  messages: Message[];
  currentUserId: string;
  currentUserName: string;
  usersById: Map<string, PublicUser>;
  onlineUserIds: Set<string>;
  typingUserIds: string[];
  isDark: boolean;
  jumpToMessageId?: string | null;
  onJumpHandled?: () => void;
  onBackMobile: () => void;
  onOpenInfo: () => void;
  onOpenUserStories: (userId: string) => void;
  authorsWithStories: Set<string>;
  onSendMessage: (
    text: string,
    options?: {
      imageUrl?: string | null;
      secretImage?: boolean;
      audioUrl?: string | null;
      audioDurationSec?: number | null;
      poll?: PollData | null;
      replyTo?: ReplyRef;
    }
  ) => void;
  onVotePoll: (messageId: string, optionId: string) => void;
  onChangeTheme: (themeId: ChatThemeId) => void;
  onEditMessage: (messageId: string, text: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onPinMessage: (messageId: string) => void;
  onTyping: () => void;
  onStopTyping: () => void;
  onOpenLightbox: (url: string) => void;
  onError: (msg: string) => void;
  onNotify?: (msg: string) => void;
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, i) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark key={i} className="rounded bg-amber-300/90 px-0.5 text-slate-900">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function ChatView({
  conversation,
  messages,
  currentUserId,
  currentUserName,
  usersById,
  onlineUserIds,
  typingUserIds,
  isDark,
  jumpToMessageId,
  onJumpHandled,
  onBackMobile,
  onOpenInfo,
  onOpenUserStories,
  authorsWithStories,
  onSendMessage,
  onVotePoll,
  onChangeTheme,
  onEditMessage,
  onDeleteMessage,
  onReactMessage,
  onPinMessage,
  onTyping,
  onStopTyping,
  onOpenLightbox,
  onError,
  onNotify,
}: ChatViewProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ReplyRef | null>(null);
  const [stagedImageUrl, setStagedImageUrl] = useState<string | null>(null);
  const [stagedImageSecret, setStagedImageSecret] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showThemePicker, setShowThemePicker] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [activeActionMsgId, setActiveActionMsgId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);

  // In-chat search state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);

  // Smart scroll & highlight state
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [newWhileScrolledUp, setNewWhileScrolledUp] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const draftsRef = useRef<Map<string, string>>(new Map());
  const prevConvIdRef = useRef<string>(conversation.id);
  const prevMsgLenRef = useRef<number>(messages.length);
  const nearBottomRef = useRef<boolean>(true);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const fileRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const themePickerRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordCancelRef = useRef(false);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordStartMsRef = useRef(0);

  const theme = getChatTheme(conversation.themeId);

  const stopMediaCleanup = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((track) => track.stop());
      recordStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSec(0);
  }, []);

  const cancelActiveRecording = useCallback(() => {
    recordCancelRef.current = true;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        stopMediaCleanup();
      }
    } else {
      stopMediaCleanup();
    }
  }, [stopMediaCleanup]);

  const peer = useMemo(() => {
    if (conversation.kind !== 'dm') return undefined;
    const peerId = conversation.memberIds.find((id) => id !== currentUserId);
    return peerId ? usersById.get(peerId) : undefined;
  }, [conversation, currentUserId, usersById]);

  const title = conversation.kind === 'dm' ? peer?.displayName || 'Chat privata' : conversation.name;
  const avatarSrc = conversation.kind === 'dm' ? peer?.avatarUrl || null : conversation.avatarUrl;
  const avatarColor = conversation.kind === 'dm' ? peer?.accentColor || '#0066FF' : '#0066FF';
  const peerOnline = peer ? onlineUserIds.has(peer.id) : false;

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.pinned),
    [messages]
  );
  const latestPinned = pinnedMessages[pinnedMessages.length - 1] || null;

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages.filter((m) => m.text.toLowerCase().includes(q)).map((m) => m.id);
  }, [messages, searchQuery]);

  const typingNames = useMemo(() => {
    return typingUserIds
      .filter((id) => id !== currentUserId)
      .map((id) => usersById.get(id)?.displayName.split(' ')[0])
      .filter((name): name is string => Boolean(name));
  }, [typingUserIds, currentUserId, usersById]);

  const subtitle = useMemo(() => {
    if (typingNames.length > 0) {
      return typingNames.length === 1
        ? `${typingNames[0]} sta scrivendo...`
        : `${typingNames.join(', ')} stanno scrivendo...`;
    }
    if (conversation.kind === 'dm') {
      if (peerOnline) return 'Online adesso';
      return peer ? `Ultimo accesso ${formatRelativeShort(peer.lastSeenAt)}` : 'Chat privata';
    }
    const onlineMembers = conversation.memberIds.filter((id) => onlineUserIds.has(id)).length;
    return `${conversation.memberIds.length} amici · ${onlineMembers} online`;
  }, [typingNames, conversation, peer, peerOnline, onlineUserIds]);

  const scrollToMessage = useCallback((messageId: string) => {
    const node = msgRefs.current.get(messageId);
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setHighlightedMsgId(null), 1800);
  }, []);

  // Save/restore text draft per conversation and ALWAYS reset staged image/reply/search/edit when switching chats
  useEffect(() => {
    const prevId = prevConvIdRef.current;
    if (prevId !== conversation.id) {
      draftsRef.current.set(prevId, draft);
      const restored = draftsRef.current.get(conversation.id) || '';
      setDraft(restored);
      setStagedImageUrl(null);
      setStagedImageSecret(false);
      setReplyTo(null);
      setActiveActionMsgId(null);
      setEditingMsgId(null);
      setEditText('');
      setShowEmoji(false);
      setShowThemePicker(false);
      setPollModalOpen(false);
      setBoardOpen(false);
      cancelActiveRecording();
      setSearchOpen(false);
      setSearchQuery('');
      setActiveMatchIdx(0);
      setNewWhileScrolledUp(0);
      setShowScrollBottom(false);
      nearBottomRef.current = true;
      prevConvIdRef.current = conversation.id;
      prevMsgLenRef.current = messages.length;
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
      requestAnimationFrame(() => {
        bottomRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
      });
    }
  }, [conversation.id, cancelActiveRecording]);

  // Keep current draft synced inside map
  useEffect(() => {
    draftsRef.current.set(conversation.id, draft);
  }, [conversation.id, draft]);

  // Smart auto-scroll when new messages arrive
  useEffect(() => {
    const prevLen = prevMsgLenRef.current;
    prevMsgLenRef.current = messages.length;
    if (messages.length <= prevLen) return;
    const latest = messages[messages.length - 1];
    const isMine = latest?.authorId === currentUserId;

    if (nearBottomRef.current || isMine) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setNewWhileScrolledUp(0);
    } else {
      setNewWhileScrolledUp((n) => n + (messages.length - prevLen));
    }
  }, [messages.length, currentUserId]);

  // Jump to message requested by InfoDrawer
  useEffect(() => {
    if (!jumpToMessageId) return;
    scrollToMessage(jumpToMessageId);
    onJumpHandled?.();
  }, [jumpToMessageId, scrollToMessage, onJumpHandled]);

  // Focus search input when opening
  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  // Scroll to active search match
  useEffect(() => {
    if (searchMatches.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const clamped = Math.min(activeMatchIdx, searchMatches.length - 1);
    if (clamped !== activeMatchIdx) setActiveMatchIdx(clamped);
    scrollToMessage(searchMatches[clamped]);
  }, [searchMatches.length, activeMatchIdx, searchQuery]);

  // Close theme picker on outside click or Escape
  useEffect(() => {
    if (!showThemePicker) return;
    const onPointerDown = (e: MouseEvent) => {
      if (themePickerRef.current && !themePickerRef.current.contains(e.target as Node)) {
        setShowThemePicker(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowThemePicker(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [showThemePicker]);

  // Clean highlight timeout & media recorder on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
      recordCancelRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recordStreamRef.current) {
        recordStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNear = distanceFromBottom < 140;
    nearBottomRef.current = isNear;
    setShowScrollBottom(!isNear);
    if (isNear && newWhileScrolledUp > 0) {
      setNewWhileScrolledUp(0);
    }
  };

  const scrollToBottom = () => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    setNewWhileScrolledUp(0);
  };

  const handleUploadFile = async (file: File) => {
    setUploadingImage(true);
    try {
      const dataUrl = await fileToOptimizedDataUrl(
        file,
        900,
        0.72,
        MAX_CHAT_IMAGE_DATA_URL_LEN
      );
      setStagedImageUrl(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Errore caricamento foto.');
    } finally {
      setUploadingImage(false);
    }
  };

  const finishRecording = useCallback(
    (cancel: boolean) => {
      recordCancelRef.current = cancel;
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          stopMediaCleanup();
        }
      } else {
        stopMediaCleanup();
      }
    },
    [stopMediaCleanup]
  );

  const startRecording = async () => {
    if (isRecording) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      onError('Il tuo browser non supporta la registrazione di messaggi vocali.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/mp4',
        'audio/webm',
      ];
      const supportedType = preferredTypes.find((t) => {
        try {
          return MediaRecorder.isTypeSupported(t);
        } catch {
          return false;
        }
      });

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          ...(supportedType ? { mimeType: supportedType } : {}),
          audioBitsPerSecond: 24000,
        });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      recordChunksRef.current = [];
      recordCancelRef.current = false;
      recordStartMsRef.current = Date.now();
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = recordCancelRef.current;
        const elapsedSec = Math.max(
          1,
          Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - recordStartMsRef.current) / 1000))
        );
        const chunks = recordChunksRef.current;
        const mimeType = recorder.mimeType || supportedType || 'audio/webm';
        stopMediaCleanup();

        if (wasCancelled || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: mimeType });
        const reader = new FileReader();
        reader.onerror = () => onError('Errore durante la preparazione del vocale.');
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) {
            onError('Registrazione vuota.');
            return;
          }
          if (dataUrl.length > MAX_AUDIO_DATA_URL_LEN) {
            onError('Messaggio vocale troppo lungo per essere inviato. Prova a registrare qualcosa di più breve.');
            return;
          }
          onSendMessage('', {
            audioUrl: dataUrl,
            audioDurationSec: elapsedSec,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      setShowEmoji(false);
      setShowThemePicker(false);
      setIsRecording(true);
      setRecordSec(0);

      recordTimerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - recordStartMsRef.current) / 1000);
        if (sec >= MAX_VOICE_SECONDS) {
          finishRecording(false);
        } else {
          setRecordSec(sec);
        }
      }, 250);
    } catch {
      stopMediaCleanup();
      onError('Accesso al microfono negato o non disponibile.');
    }
  };

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean && !stagedImageUrl) return;
    onSendMessage(clean, {
      imageUrl: stagedImageUrl,
      secretImage: stagedImageUrl ? stagedImageSecret : false,
      replyTo: replyTo || undefined,
    });
    setDraft('');
    draftsRef.current.delete(conversation.id);
    setStagedImageUrl(null);
    setStagedImageSecret(false);
    setReplyTo(null);
    setShowEmoji(false);
    onStopTyping();
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) {
          e.preventDefault();
          handleUploadFile(f);
          return;
        }
      }
    }
  };

  const commitEdit = (id: string) => {
    const clean = editText.trim();
    if (clean) onEditMessage(id, clean);
    setEditingMsgId(null);
    setEditText('');
  };

  const handleCopyText = async (msg: Message) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      onNotify?.('Messaggio copiato');
      setTimeout(() => setCopiedMsgId(null), 1500);
    } catch {
      onError('Impossibile copiare il testo.');
    }
  };

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col bg-[#F2F4F8] dark:bg-[#05070B]">
      {/* Sticky Conversation Top Bar */}
      <header className="flex h-15 shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/95 px-2.5 backdrop-blur-xl sm:px-5 dark:border-white/[0.06] dark:bg-[#0E1219]/95">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Torna alle chat"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (peer && authorsWithStories.has(peer.id)) {
                onOpenUserStories(peer.id);
              } else {
                onOpenInfo();
              }
            }}
            className="flex min-w-0 items-center gap-3 rounded-2xl px-1.5 py-1 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/70"
          >
            <Avatar
              name={title}
              src={avatarSrc}
              color={avatarColor}
              size="sm"
              isOnline={peerOnline}
              storyRing={peer && authorsWithStories.has(peer.id) ? 'unseen' : null}
            />
            <div className="min-w-0">
              <h2 className="truncate font-display text-[15px] font-bold text-slate-900 dark:text-white">
                {title}
              </h2>
              <p
                className={`truncate text-xs ${
                  typingNames.length > 0 || peerOnline
                    ? 'font-medium text-[#0066FF] dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {subtitle}
              </p>
            </div>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              setShowThemePicker(false);
              setShowEmoji(false);
              setBoardOpen(true);
            }}
            aria-label="Lavagna condivisa"
            title="Lavagna condivisa"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <PenTool className="h-4.5 w-4.5" />
          </button>

          <div className="relative" ref={themePickerRef}>
            <button
              type="button"
              onClick={() => setShowThemePicker((v) => !v)}
              aria-label="Stile della chat"
              title="Stile della chat"
              className="flex h-10 w-10 items-center justify-center rounded-full transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
              style={
                showThemePicker
                  ? { backgroundColor: `${theme.accentHex}1F`, color: theme.accentHex }
                  : undefined
              }
            >
              <Palette
                className={`h-4.5 w-4.5 ${
                  showThemePicker ? '' : 'text-slate-600 dark:text-slate-300'
                }`}
              />
            </button>

            {showThemePicker ? (
              <div
                role="dialog"
                aria-label="Scegli stile della chat"
                className="absolute top-12 right-0 z-40 w-60 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-white/[0.1] dark:bg-[#11151E]"
              >
                <div className="mb-2.5 px-1">
                  <p className="font-display text-xs font-bold text-slate-900 dark:text-white">
                    Stile della chat
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Condiviso con tutti in questa chat
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CHAT_THEMES.map((preset) => {
                    const active = theme.id === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onChangeTheme(preset.id);
                          setShowThemePicker(false);
                        }}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-all ${
                          active
                            ? 'border-slate-300 bg-slate-100 text-slate-900 dark:border-white/25 dark:bg-white/[0.08] dark:text-white'
                            : 'border-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
                          style={{ background: preset.swatch }}
                        >
                          {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                        </span>
                        <span className="truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => {
                if (v) {
                  setSearchQuery('');
                  setActiveMatchIdx(0);
                }
                return !v;
              });
            }}
            aria-label="Cerca nella chat"
            title="Cerca nella chat"
            className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${
              searchOpen
                ? 'bg-[#0066FF]/12 text-[#0066FF]'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
            }`}
          >
            <Search className="h-4.5 w-4.5" />
          </button>

          <button
            type="button"
            onClick={onOpenInfo}
            aria-label="Informazioni chat"
            title="Informazioni chat"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <Info className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* In-chat Search Bar */}
      {searchOpen ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-slate-200/80 bg-white px-3 py-2 sm:px-5 dark:border-white/[0.06] dark:bg-[#11151E]">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveMatchIdx(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchOpen(false);
                  setSearchQuery('');
                } else if (e.key === 'Enter' && searchMatches.length > 0) {
                  e.preventDefault();
                  setActiveMatchIdx((i) =>
                    e.shiftKey
                      ? (i - 1 + searchMatches.length) % searchMatches.length
                      : (i + 1) % searchMatches.length
                  );
                }
              }}
              placeholder="Cerca messaggi in questa chat..."
              className="h-9 w-full rounded-xl bg-slate-100 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-[#0066FF]/30 focus:outline-none dark:bg-white/[0.06] dark:text-white"
            />
          </div>
          {searchQuery.trim() ? (
            <div className="flex shrink-0 items-center gap-1">
              <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {searchMatches.length === 0
                  ? '0'
                  : `${Math.min(activeMatchIdx + 1, searchMatches.length)}/${searchMatches.length}`}
              </span>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() =>
                  setActiveMatchIdx(
                    (i) => (i - 1 + searchMatches.length) % searchMatches.length
                  )
                }
                aria-label="Risultato precedente"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() =>
                  setActiveMatchIdx((i) => (i + 1) % searchMatches.length)
                }
                aria-label="Risultato successivo"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setSearchOpen(false);
              setSearchQuery('');
            }}
            aria-label="Chiudi ricerca"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Pinned Message Banner */}
      {latestPinned ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 bg-white/90 px-3 py-2 backdrop-blur-xs sm:px-5 dark:border-white/[0.06] dark:bg-[#11151E]/95">
          <button
            type="button"
            onClick={() => scrollToMessage(latestPinned.id)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ backgroundColor: `${theme.accentHex}1F`, color: theme.accentHex }}
            >
              <Pin className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="text-[11px] font-semibold"
                style={{ color: theme.accentHex }}
              >
                Messaggio fissato{pinnedMessages.length > 1 ? ` (${pinnedMessages.length})` : ''}
              </div>
              <p className="truncate text-xs text-slate-700 dark:text-slate-300">
                {latestPinned.text ||
                  (latestPinned.poll
                    ? `Sondaggio: ${latestPinned.poll.question}`
                    : latestPinned.audioUrl
                    ? 'Messaggio vocale'
                    : latestPinned.secretImage
                    ? 'Foto segreta'
                    : 'Foto condivisa')}
              </p>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onPinMessage(latestPinned.id)}
            aria-label="Rimuovi fissaggio"
            title="Rimuovi fissaggio"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Scrollable Bubbles Stream */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        style={{
          backgroundColor: isDark ? theme.canvasDark : theme.canvasLight,
          backgroundImage: `radial-gradient(${isDark ? theme.dotDark : theme.dotLight} 1px, transparent 1px)`,
          backgroundSize: '22px 22px',
        }}
        className="relative flex-1 overflow-y-auto px-3 py-4 transition-colors duration-300 sm:px-6"
        onClick={() => {
          if (activeActionMsgId) setActiveActionMsgId(null);
          if (showEmoji) setShowEmoji(false);
          if (showThemePicker) setShowThemePicker(false);
        }}
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-end space-y-1.5">
          {/* Intro header card */}
          {messages.length === 0 ? (
            <div className="my-auto flex flex-col items-center px-6 py-12 text-center">
              <Avatar name={title} src={avatarSrc} color={avatarColor} size="xl" isOnline={peerOnline} />
              <h3 className="mt-4 font-display text-lg font-bold text-slate-900 dark:text-white">
                {title}
              </h3>
              <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
                {conversation.kind === 'dm'
                  ? 'Scrivi il primo messaggio per iniziare la chat e condividere il vostro stato e le storie.'
                  : conversation.description}
              </p>
            </div>
          ) : null}

          {messages.map((msg, idx) => {
            const prev = messages[idx - 1];
            const showDay = !prev || !isSameDay(prev.createdAt, msg.createdAt);
            const isOwn = msg.authorId === currentUserId;
            const author = usersById.get(msg.authorId);
            const isGrouped =
              !showDay &&
              prev &&
              prev.authorId === msg.authorId &&
              msg.createdAt - prev.createdAt < 4 * 60_000;

            const isReadByOthers = msg.readByUserIds.some((id) => id !== currentUserId);
            const reactions = Object.entries(msg.reactions || {}).filter(([, ids]) => ids.length > 0);
            const actionsOpen = activeActionMsgId === msg.id;
            const isHighlighted = highlightedMsgId === msg.id;

            return (
              <div
                key={msg.id}
                ref={(el) => {
                  if (el) msgRefs.current.set(msg.id, el);
                  else msgRefs.current.delete(msg.id);
                }}
              >
                {showDay ? (
                  <div className="my-4 flex justify-center">
                    <span className="rounded-full bg-white/85 px-3 py-1 text-xs font-medium capitalize text-slate-500 shadow-xs backdrop-blur-xs dark:bg-[#161B26]/90 dark:text-slate-300">
                      {formatDayLabel(msg.createdAt)}
                    </span>
                  </div>
                ) : null}

                <div
                  className={`group flex items-end gap-2 rounded-2xl transition-colors ${
                    isOwn ? 'justify-end' : 'justify-start'
                  } ${isGrouped ? 'mt-0.5' : 'mt-2.5'} ${
                    isHighlighted ? 'bg-[#0066FF]/12 p-1 -mx-1' : ''
                  }`}
                >
                  {/* Incoming avatar in groups */}
                  {!isOwn && conversation.kind === 'group' ? (
                    <div className="w-7 shrink-0">
                      {!isGrouped && author ? (
                        <Avatar
                          name={author.displayName}
                          src={author.avatarUrl}
                          color={author.accentColor}
                          size="xs"
                        />
                      ) : null}
                    </div>
                  ) : null}

                  <div
                    className={`relative max-w-[82%] sm:max-w-[70%] ${
                      isOwn ? 'items-end' : 'items-start'
                    } flex flex-col`}
                  >
                    {/* Author name for group incoming */}
                    {!isOwn && conversation.kind === 'group' && !isGrouped && author ? (
                      <span
                        className="mb-1 ml-1 text-xs font-semibold"
                        style={{ color: author.accentColor }}
                      >
                        {author.displayName}
                      </span>
                    ) : null}

                    {/* Bubble */}
                    <div
                      onClick={(e) => {
                        if (editingMsgId === msg.id) return;
                        e.stopPropagation();
                        setActiveActionMsgId((prevId) => (prevId === msg.id ? null : msg.id));
                      }}
                      style={isOwn ? { backgroundColor: theme.bubbleHex } : undefined}
                      className={`relative overflow-hidden rounded-[20px] px-3.5 py-2 shadow-xs transition-colors ${
                        isOwn
                          ? 'rounded-br-sm text-white'
                          : 'rounded-bl-sm border border-slate-200/70 bg-white text-slate-900 dark:border-white/[0.06] dark:bg-[#161B26] dark:text-slate-100'
                      }`}
                    >
                      {/* Story Reply Mini Card */}
                      {msg.storyRef ? (
                        <div
                          className={`mb-2 flex items-center gap-2.5 rounded-xl p-2 ${
                            isOwn
                              ? 'bg-white/15 text-white'
                              : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {msg.storyRef.imageUrl ? (
                            <img
                              src={msg.storyRef.imageUrl}
                              alt="Storia"
                              className="h-11 w-8 shrink-0 rounded-md object-cover"
                            />
                          ) : (
                            <div
                              style={{ background: getStoryGradient(msg.storyRef.gradientId) }}
                              className="h-11 w-8 shrink-0 rounded-md"
                            />
                          )}
                          <div className="min-w-0 text-xs">
                            <p className="font-semibold opacity-90">
                              Risposta alla storia di {msg.storyRef.authorName}
                            </p>
                            {msg.storyRef.previewText ? (
                              <p className="truncate opacity-75">{msg.storyRef.previewText}</p>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {/* Quoted Message Reply */}
                      {msg.replyTo ? (
                        <div
                          className={`mb-1.5 rounded-xl px-2.5 py-1.5 text-xs ${
                            isOwn
                              ? 'bg-white/15 text-white/95'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-semibold">{msg.replyTo.authorName}</p>
                          <p className="truncate opacity-80">{msg.replyTo.excerpt}</p>
                        </div>
                      ) : null}

                      {/* Image attachment (normal or scratch-off secret foil) */}
                      {msg.imageUrl ? (
                        msg.secretImage ? (
                          <div className="mb-1.5">
                            <SecretPhotoCard
                              src={msg.imageUrl}
                              alt="Foto segreta"
                              isOwn={isOwn}
                              onOpenLightbox={onOpenLightbox}
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenLightbox(msg.imageUrl!);
                            }}
                            className="mb-1.5 block overflow-hidden rounded-xl"
                          >
                            <img
                              src={msg.imageUrl}
                              alt="Foto condivisa"
                              referrerPolicy="no-referrer"
                              className="max-h-72 w-full rounded-xl object-cover"
                            />
                          </button>
                        )
                      ) : null}

                      {/* Voice note */}
                      {msg.audioUrl ? (
                        <div className={msg.text ? 'mb-1.5' : ''}>
                          <VoiceNotePlayer
                            src={msg.audioUrl}
                            durationSec={msg.audioDurationSec}
                            isOwn={isOwn}
                            accentHex={theme.accentHex}
                          />
                        </div>
                      ) : null}

                      {/* Interactive Poll */}
                      {msg.poll ? (
                        <div className={msg.text ? 'mb-1.5' : ''}>
                          <PollCard
                            poll={msg.poll}
                            currentUserId={currentUserId}
                            isOwn={isOwn}
                            accentHex={theme.accentHex}
                            onVote={(optId) => onVotePoll(msg.id, optId)}
                          />
                        </div>
                      ) : null}

                      {/* Text or Inline Edit */}
                      {editingMsgId === msg.id ? (
                        <div className="min-w-[200px] space-y-2" onClick={(e) => e.stopPropagation()}>
                          <textarea
                            rows={2}
                            autoFocus
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                commitEdit(msg.id);
                              } else if (e.key === 'Escape') {
                                setEditingMsgId(null);
                              }
                            }}
                            className="w-full resize-none rounded-xl bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none"
                          />
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="rounded-lg bg-black/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-black/25"
                            >
                              Annulla
                            </button>
                            <button
                              type="button"
                              onClick={() => commitEdit(msg.id)}
                              className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[#0066FF] hover:bg-sky-50"
                            >
                              Salva
                            </button>
                          </div>
                        </div>
                      ) : msg.text ? (
                        <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                          {searchOpen && searchQuery.trim()
                            ? renderHighlightedText(msg.text, searchQuery)
                            : msg.text}
                        </p>
                      ) : null}

                      {/* Time + Pinned + Read Receipts */}
                      <div
                        className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                          isOwn ? 'text-sky-100/90' : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {msg.pinned ? <Pin className="h-2.5 w-2.5 opacity-90" aria-label="Fissato" /> : null}
                        {msg.editedAt ? <span>mod.</span> : null}
                        <span className="font-mono tabular-nums">{formatTime(msg.createdAt)}</span>
                        {isOwn ? (
                          isReadByOthers ? (
                            <CheckCheck className="h-3.5 w-3.5 text-sky-200" aria-label="Letto" />
                          ) : (
                            <Check className="h-3.5 w-3.5 opacity-80" aria-label="Inviato" />
                          )
                        ) : null}
                      </div>
                    </div>

                    {/* Reaction chips */}
                    {reactions.length > 0 ? (
                      <div className="mt-1 flex flex-wrap gap-1 px-1">
                        {reactions.map(([emoji, ids]) => {
                          const mine = ids.includes(currentUserId);
                          return (
                            <button
                              key={emoji}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onReactMessage(msg.id, emoji);
                              }}
                              className={`inline-flex h-6 items-center gap-1 rounded-full border px-2 text-xs shadow-xs transition-colors ${
                                mine
                                  ? 'border-[#0066FF] bg-[#0066FF]/10 text-[#0066FF] dark:border-sky-400 dark:bg-[#0066FF]/20 dark:text-sky-200'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-[#161B26] dark:text-slate-200'
                              }`}
                            >
                              <span>{emoji}</span>
                              {ids.length > 1 ? (
                                <span className="font-mono text-[10px] font-semibold tabular-nums">
                                  {ids.length}
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    ) : null}

                    {/* Tap / Quick Action Bar */}
                    {actionsOpen ? (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className={`z-20 mt-1.5 flex flex-wrap items-center gap-0.5 rounded-full border border-slate-200 bg-white p-1 shadow-lg dark:border-white/[0.1] dark:bg-[#11151E] ${
                          isOwn ? 'self-end' : 'self-start'
                        }`}
                      >
                        {QUICK_REACTIONS.slice(0, 4).map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => {
                              onReactMessage(msg.id, emoji);
                              setActiveActionMsgId(null);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-sm transition-transform hover:scale-110 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            {emoji}
                          </button>
                        ))}
                        <span className="mx-0.5 h-5 w-px bg-slate-200 dark:bg-slate-700" />
                        <button
                          type="button"
                          title="Rispondi"
                          aria-label="Rispondi"
                          onClick={() => {
                            setReplyTo({
                              messageId: msg.id,
                              authorName: author?.displayName || 'Amico',
                              excerpt:
                                msg.text ||
                                (msg.poll
                                  ? `Sondaggio: ${msg.poll.question}`
                                  : msg.audioUrl
                                  ? 'Messaggio vocale'
                                  : msg.secretImage
                                  ? 'Foto segreta'
                                  : 'Foto'),
                            });
                            setActiveActionMsgId(null);
                            textareaRef.current?.focus();
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <CornerUpLeft className="h-3.5 w-3.5" />
                        </button>
                        {msg.text ? (
                          <button
                            type="button"
                            title="Copia"
                            aria-label="Copia testo"
                            onClick={() => {
                              handleCopyText(msg);
                              setActiveActionMsgId(null);
                            }}
                            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            {copiedMsgId === msg.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          title={msg.pinned ? 'Rimuovi fissaggio' : 'Fissa messaggio'}
                          aria-label={msg.pinned ? 'Rimuovi fissaggio' : 'Fissa messaggio'}
                          onClick={() => {
                            onPinMessage(msg.id);
                            setActiveActionMsgId(null);
                          }}
                          className={`flex h-8 w-8 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 ${
                            msg.pinned
                              ? 'text-[#0066FF] dark:text-sky-400'
                              : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                        {isOwn ? (
                          <>
                            {msg.text ? (
                              <button
                                type="button"
                                title="Modifica"
                                aria-label="Modifica"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditText(msg.text);
                                  setActiveActionMsgId(null);
                                }}
                                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              title="Elimina"
                              aria-label="Elimina"
                              onClick={() => {
                                onDeleteMessage(msg.id);
                                setActiveActionMsgId(null);
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-full text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Scroll-to-bottom floating button */}
      {showScrollBottom ? (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Vai in fondo alla chat"
          className="absolute right-4 bottom-24 z-20 flex h-10 min-w-10 items-center justify-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-slate-700 shadow-lg transition-transform hover:scale-105 active:scale-95 sm:right-6 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200"
        >
          {newWhileScrolledUp > 0 ? (
            <span
              className="flex h-5 min-w-5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold text-white"
              style={{ backgroundColor: theme.accentHex }}
            >
              {newWhileScrolledUp}
            </span>
          ) : null}
          <ChevronDown className="h-5 w-5" />
        </button>
      ) : null}

      {/* Bottom Composer */}
      <div className="shrink-0 border-t border-slate-200/80 bg-white px-3 pt-2.5 pb-safe sm:px-5 sm:py-3 dark:border-white/[0.06] dark:bg-[#0E1219]">
        <div className="mx-auto max-w-3xl">
          {replyTo ? (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs dark:bg-[#161B26]">
              <div className="min-w-0">
                <span className="font-semibold" style={{ color: theme.accentHex }}>
                  Risposta a {replyTo.authorName}
                </span>
                <p className="truncate text-slate-600 dark:text-slate-300">{replyTo.excerpt}</p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Annulla risposta"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {stagedImageUrl ? (
            <div className="mb-2 flex items-center gap-2.5 rounded-xl bg-slate-100 p-2 dark:bg-[#161B26]">
              <img
                src={stagedImageUrl}
                alt="Anteprima foto"
                className={`h-14 w-14 shrink-0 rounded-lg object-cover transition-all ${
                  stagedImageSecret ? 'blur-[6px] brightness-75' : ''
                }`}
              />
              <div className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                  {stagedImageSecret ? 'Foto con trama segreta' : "Foto pronta per l'invio"}
                </span>
                <button
                  type="button"
                  onClick={() => setStagedImageSecret((v) => !v)}
                  className={`mt-1 inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold transition-all ${
                    stagedImageSecret
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{stagedImageSecret ? 'Trama attiva' : 'Trama segreta'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStagedImageUrl(null);
                  setStagedImageSecret(false);
                }}
                aria-label="Rimuovi foto"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          {isRecording ? (
            <div className="flex items-center gap-2">
              <div className="flex flex-1 items-center justify-between gap-3 rounded-3xl border border-rose-200 bg-rose-50 px-4 py-2.5 dark:border-rose-900/60 dark:bg-rose-950/35">
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
                  <span className="text-sm font-semibold text-rose-700 dark:text-rose-200">
                    Registrazione
                  </span>
                </div>
                <span className="font-mono text-xs font-bold tabular-nums text-rose-700 dark:text-rose-200">
                  {formatDurationSec(recordSec)} / {formatDurationSec(MAX_VOICE_SECONDS)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => finishRecording(true)}
                aria-label="Annulla registrazione"
                title="Annulla"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-rose-100 hover:text-rose-600 dark:bg-white/[0.08] dark:text-slate-300"
              >
                <X className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => finishRecording(false)}
                aria-label="Invia messaggio vocale"
                title="Invia vocale"
                style={{ backgroundColor: theme.bubbleHex }}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95"
              >
                <Send className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="relative flex items-end gap-1.5 sm:gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFile(f);
                  e.target.value = '';
                }}
              />

              <div className="flex flex-1 items-end gap-0.5 rounded-3xl border border-slate-200 bg-slate-50 p-1.5 transition-colors focus-within:border-[#0066FF] focus-within:bg-white dark:border-white/[0.08] dark:bg-[#161B26] dark:focus-within:border-[#0066FF]">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploadingImage}
                  aria-label="Allega foto"
                  title="Foto"
                  className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#0066FF] sm:w-10 dark:text-slate-400 dark:hover:bg-white/[0.06]"
                >
                  {uploadingImage ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#0066FF]" />
                  ) : (
                    <ImagePlus className="h-5 w-5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowEmoji(false);
                    setShowThemePicker(false);
                    setPollModalOpen(true);
                  }}
                  aria-label="Crea sondaggio"
                  title="Sondaggio"
                  className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#0066FF] sm:w-10 dark:text-slate-400 dark:hover:bg-white/[0.06]"
                >
                  <BarChart2 className="h-5 w-5" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowEmoji((v) => !v)}
                    aria-label="Emoji"
                    title="Emoji"
                    className="flex h-10 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#0066FF] sm:w-10 dark:text-slate-400 dark:hover:bg-white/[0.06]"
                  >
                    <Smile className="h-5 w-5" />
                  </button>
                  {showEmoji ? (
                    <div className="absolute bottom-13 left-0 z-30 grid w-60 grid-cols-5 gap-1 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-white/[0.1] dark:bg-[#11151E]">
                      {COMPOSER_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setDraft((d) => `${d}${em}`);
                            setShowEmoji(false);
                            textareaRef.current?.focus();
                          }}
                          className="flex h-10 w-full items-center justify-center rounded-xl text-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={draft}
                  onPaste={handlePaste}
                  onChange={(e) => {
                    setDraft(e.target.value);
                    if (e.target.value.trim()) onTyping();
                    else onStopTyping();
                    if (textareaRef.current) {
                      textareaRef.current.style.height = 'auto';
                      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 128)}px`;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    } else if (e.key === 'Escape') {
                      if (showEmoji) setShowEmoji(false);
                      else if (replyTo) setReplyTo(null);
                    }
                  }}
                  placeholder="Scrivi un messaggio..."
                  className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent py-2 pr-2 text-[15px] leading-snug text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              {draft.trim() || stagedImageUrl ? (
                <button
                  type="button"
                  onClick={handleSend}
                  aria-label="Invia messaggio"
                  style={{ backgroundColor: theme.bubbleHex }}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95"
                >
                  <Send className="h-5 w-5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={startRecording}
                  aria-label="Registra messaggio vocale"
                  title="Messaggio vocale"
                  style={{ backgroundColor: theme.bubbleHex }}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white shadow-sm transition-transform active:scale-95"
                >
                  <Mic className="h-5 w-5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <PollCreatorModal
        isOpen={pollModalOpen}
        accentHex={theme.accentHex}
        onClose={() => setPollModalOpen(false)}
        onCreatePoll={(poll) => {
          onSendMessage('', {
            poll,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
      />

      <SharedBoardModal
        isOpen={boardOpen}
        conversationId={conversation.id}
        conversationTitle={title}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        accentHex={theme.accentHex}
        onClose={() => setBoardOpen(false)}
        onSendDrawing={(imageUrl, secretImage) => {
          onSendMessage('', {
            imageUrl,
            secretImage,
            replyTo: replyTo || undefined,
          });
          setReplyTo(null);
        }}
        onError={onError}
      />
    </div>
  );
}
