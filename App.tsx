import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  Camera,
  Check,
  CircleDot,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { ChatView } from './components/ChatView';
import {
  InfoDrawer,
  Lightbox,
  NewChatModal,
  ProfileEditor,
} from './components/Overlays';
import { StoriesRail } from './components/StoriesRail';
import { StoryCreatorModal } from './components/StoryCreatorModal';
import { StoryViewer } from './components/StoryViewer';
import {
  OperationType,
  auth,
  db,
  handleFirestoreError,
  testConnection,
} from './lib/firebase';
import {
  formatRelativeShort,
  formatTime,
  getStoryGradient,
} from './lib/ui';
import {
  addFriendByEmail,
  deleteMessageInDb,
  deleteStoryInDb,
  editMessageInDb,
  ensureDmConversationInDb,
  ensureEmailDirectoryEntry,
  fetchAuthUser,
  fetchPublicProfile,
  fetchUserStatusMood,
  mapConversation,
  mapMessage,
  mapStory,
  markMessagesReadInDb,
  markStoryViewedInDb,
  removeFriendFromDb,
  sendMessageInDb,
  setTypingInDb,
  syncMyStoriesAudienceInDb,
  togglePinMessageInDb,
  toggleReactionInDb,
  touchLastSeen,
  updateConversationThemeInDb,
  votePollInDb,
} from './lib/ustichatDb';
import type {
  AuthUser,
  ChatThemeId,
  Conversation,
  Message,
  PollData,
  PublicUser,
  ReplyRef,
  StoryItem,
} from './types/ustichat';

type MainTab = 'chats' | 'stories' | 'friends' | 'profile';
type ChatFilter = 'all' | 'dm' | 'group';

const THEME_KEY = 'ustichat_theme_v1';
const LAST_READ_KEY = 'ustichat_last_read_v1';
const ONLINE_WINDOW_MS = 3 * 60 * 1000;
const TYPING_FRESH_MS = 6500;

function getInitialTheme(): boolean {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark';
  } catch {
    return false;
  }
}

function loadLastReadMap(uid: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${LAST_READ_KEY}_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveLastReadMap(uid: string, map: Record<string, number>): void {
  try {
    localStorage.setItem(`${LAST_READ_KEY}_${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage limits
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialTheme);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [onboardingUser, setOnboardingUser] = useState<FirebaseUser | null>(null);
  const [me, setMe] = useState<AuthUser | null>(null);

  const [peerProfiles, setPeerProfiles] = useState<Record<string, PublicUser>>({});
  const [peerStatuses, setPeerStatuses] = useState<Record<string, string>>({});
  const [activeLinkPeerIds, setActiveLinkPeerIds] = useState<Set<string>>(() => new Set());
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, Message[]>>({});
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [typingByConv, setTypingByConv] = useState<Record<string, string[]>>({});
  const [lastReadByConv, setLastReadByConv] = useState<Record<string, number>>({});
  const [clockTick, setClockTick] = useState(() => Date.now());

  const [activeTab, setActiveTab] = useState<MainTab>('chats');
  const [chatFilter, setChatFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);

  const [quickEmail, setQuickEmail] = useState('');
  const [addingFriend, setAddingFriend] = useState(false);
  const [friendFeedback, setFriendFeedback] = useState<{
    kind: 'error' | 'ok';
    text: string;
    showInvite?: boolean;
  } | null>(null);

  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isNewChatOpen, setIsNewChatOpen] = useState(false);
  const [newChatInitialTab, setNewChatInitialTab] = useState<'email' | 'group' | 'code'>('email');
  const [isStoryCreatorOpen, setIsStoryCreatorOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);
  const [toastInfo, setToastInfo] = useState<string | null>(null);
  const [jumpToMessageId, setJumpToMessageId] = useState<string | null>(null);
  const [confirmRemoveFriendId, setConfirmRemoveFriendId] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const activeConvIdRef = useRef<string | null>(activeConvId);
  const fetchedPeersRef = useRef<Set<string>>(new Set());
  const fetchedStatusesRef = useRef<Set<string>>(new Set());
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const isTypingRef = useRef(false);
  const lastAudienceSyncRef = useRef<string>('');

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    const interval = setInterval(() => setClockTick(Date.now()), 30_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!toastError) return;
    const t = setTimeout(() => setToastError(null), 4500);
    return () => clearTimeout(t);
  }, [toastError]);

  useEffect(() => {
    if (!toastInfo) return;
    const t = setTimeout(() => setToastInfo(null), 2600);
    return () => clearTimeout(t);
  }, [toastInfo]);

  // Startup connection check + persistent Google Auth readiness gate
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setOnboardingUser(null);
        setMe(null);
        setPeerProfiles({});
        setPeerStatuses({});
        setActiveLinkPeerIds(new Set());
        setConversations([]);
        setMessagesByConv({});
        setStories([]);
        setTypingByConv({});
        setLastReadByConv({});
        setActiveConvId(null);
        setIsProfileModalOpen(false);
        setIsMobileChatOpen(false);
        setActiveStoryId(null);
        fetchedPeersRef.current.clear();
        fetchedStatusesRef.current.clear();
        lastAudienceSyncRef.current = '';
        setAuthReady(true);
        return;
      }

      try {
        const profile = await fetchAuthUser(user.uid, user.email || '');
        if (!profile) {
          setMe(null);
          setOnboardingUser(user);
        } else {
          setOnboardingUser(null);
          setMe(profile);
          setLastReadByConv(loadLastReadMap(profile.id));
          ensureEmailDirectoryEntry(profile.id, profile.email);
          touchLastSeen(profile.id);
        }
      } catch (err) {
        setToastError(err instanceof Error ? err.message : 'Errore caricamento profilo.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Gentle presence heartbeat while tab is visible (every 2 min)
  const myId = me?.id || null;
  useEffect(() => {
    if (!myId) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        touchLastSeen(myId);
      }
    }, 120_000);
    return () => clearInterval(timer);
  }, [myId]);

  // Subscribe to conversations containing me (bounded & live)
  useEffect(() => {
    if (!authReady || !myId) return;
    const path = 'conversations';
    const q = query(
      collection(db, path),
      where('memberIds', 'array-contains', myId),
      limit(60)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapConversation(d.data(), d.id))
          .sort((a, b) => b.lastMessageAt - a.lastMessageAt);
        setConversations(list);
        if (list.length > 0 && !activeConvIdRef.current) {
          setActiveConvId(list[0].id);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, myId]);

  // Subscribe to active chatLinks (authorizes reading peer statusMood without permission errors)
  useEffect(() => {
    if (!authReady || !myId) return;
    const path = 'chatLinks';
    const q = query(
      collection(db, path),
      where('userIds', 'array-contains', myId),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const activePeers = new Set<string>();
        for (const d of snap.docs) {
          const data = d.data();
          if (data.active !== true || !Array.isArray(data.userIds)) continue;
          for (const uid of data.userIds) {
            if (typeof uid === 'string' && uid !== myId) activePeers.add(uid);
          }
        }
        setActiveLinkPeerIds(activePeers);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, myId]);

  // Subscribe to stories strictly scoped to chattedAudienceIds containing me
  useEffect(() => {
    if (!authReady || !myId) return;
    const path = 'stories';
    const q = query(
      collection(db, path),
      where('chattedAudienceIds', 'array-contains', myId),
      limit(40)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const now = Date.now();
        const list = snap.docs
          .map((d) => mapStory(d.data(), d.id))
          .filter((s) => s.expiresAt > now)
          .sort((a, b) => b.createdAt - a.createdAt);
        setStories(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsub;
  }, [authReady, myId]);

  // Fetch public profiles for friends & conversation members (one-time cached reads)
  const relatedPeerIdsKey = useMemo(() => {
    if (!me) return '';
    const ids = new Set<string>(me.friendIds || []);
    for (const c of conversations) {
      for (const mid of c.memberIds) {
        if (mid !== me.id) ids.add(mid);
      }
    }
    return Array.from(ids).sort().join(',');
  }, [me, conversations]);

  useEffect(() => {
    if (!authReady || !myId || !relatedPeerIdsKey) return;
    const ids = relatedPeerIdsKey.split(',').filter(Boolean);
    const missing = ids.filter((id) => !fetchedPeersRef.current.has(id));
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((id) => fetchedPeersRef.current.add(id));

    (async () => {
      const results = await Promise.all(
        missing.slice(0, 40).map(async (uid) => {
          try {
            return await fetchPublicProfile(uid);
          } catch {
            return null;
          }
        })
      );
      if (cancelled) return;
      setPeerProfiles((prev) => {
        const next = { ...prev };
        for (const p of results) {
          if (p) next[p.id] = p;
        }
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, myId, relatedPeerIdsKey]);

  // Fetch peer statusMood strictly for peers with an active chatLink
  const activeLinkKey = useMemo(
    () => Array.from(activeLinkPeerIds).sort().join(','),
    [activeLinkPeerIds]
  );

  useEffect(() => {
    if (!authReady || !myId || !activeLinkKey) return;
    const ids = activeLinkKey.split(',').filter(Boolean);
    const missing = ids.filter((id) => !fetchedStatusesRef.current.has(id));
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach((id) => fetchedStatusesRef.current.add(id));

    (async () => {
      const pairs = await Promise.all(
        missing.slice(0, 40).map(async (uid) => {
          const mood = await fetchUserStatusMood(uid);
          return [uid, mood] as const;
        })
      );
      if (cancelled) return;
      setPeerStatuses((prev) => {
        const next = { ...prev };
        for (const [uid, mood] of pairs) next[uid] = mood;
        return next;
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, myId, activeLinkKey]);

  // Clear cached statusMood if a peer's chatLink becomes inactive
  useEffect(() => {
    setPeerStatuses((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const uid of Object.keys(next)) {
        if (!activeLinkPeerIds.has(uid)) {
          delete next[uid];
          fetchedStatusesRef.current.delete(uid);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeLinkPeerIds]);

  // Live subscribe to messages & typing indicator of the active conversation
  useEffect(() => {
    if (!authReady || !myId || !activeConvId) return;
    const msgPath = `conversations/${activeConvId}/messages`;
    const msgQuery = query(
      collection(db, 'conversations', activeConvId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(120)
    );
    const unsubMsgs = onSnapshot(
      msgQuery,
      (snap) => {
        const list = snap.docs.map((d) => mapMessage(d.data(), d.id)).reverse();
        setMessagesByConv((prev) => ({ ...prev, [activeConvId]: list }));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, msgPath);
      }
    );

    const typingPath = `conversations/${activeConvId}/typing`;
    const typingQuery = query(
      collection(db, 'conversations', activeConvId, 'typing'),
      limit(20)
    );
    const unsubTyping = onSnapshot(
      typingQuery,
      (snap) => {
        const now = Date.now();
        const activeIds: string[] = [];
        for (const d of snap.docs) {
          const data = d.data();
          const uid = String(data.uid || d.id);
          if (uid === myId) continue;
          const updatedAt =
            typeof data.updatedAt?.toMillis === 'function' ? data.updatedAt.toMillis() : now;
          if (now - updatedAt < TYPING_FRESH_MS) activeIds.push(uid);
        }
        setTypingByConv((prev) => ({ ...prev, [activeConvId]: activeIds }));
      },
      () => {
        // Non-fatal typing indicator listener
      }
    );

    return () => {
      unsubMsgs();
      unsubTyping();
    };
  }, [authReady, myId, activeConvId]);

  // Automatically mark messages read & update local lastRead timestamp for active conversation
  const activeMessages = activeConvId ? messagesByConv[activeConvId] : undefined;
  useEffect(() => {
    if (!me || !activeConvId || !activeMessages) return;
    const hasUnreadFromOthers = activeMessages.some(
      (m) => m.authorId !== me.id && !m.readByUserIds.includes(me.id)
    );
    if (hasUnreadFromOthers) {
      markMessagesReadInDb(activeConvId, activeMessages, me.id).catch(() => {});
    }
    const latestTs = activeMessages[activeMessages.length - 1]?.createdAt || Date.now();
    setLastReadByConv((prev) => {
      if ((prev[activeConvId] || 0) >= latestTs) return prev;
      const next = { ...prev, [activeConvId]: latestTs };
      saveLastReadMap(me.id, next);
      return next;
    });
  }, [me, activeConvId, activeMessages]);

  // Build usersById map merging peerProfiles + chatted-only peerStatuses + me
  const usersById = useMemo(() => {
    const map = new Map<string, PublicUser>();
    for (const [uid, p] of Object.entries(peerProfiles)) {
      map.set(uid, {
        ...p,
        statusMood: activeLinkPeerIds.has(uid) ? peerStatuses[uid] || '' : '',
      });
    }
    if (me) map.set(me.id, me);
    return map;
  }, [peerProfiles, peerStatuses, activeLinkPeerIds, me]);

  const users = useMemo(() => Array.from(usersById.values()), [usersById]);

  // Compute online set gently from lastSeenAt heartbeat window
  const onlineSet = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (me && u.id === me.id) {
        set.add(u.id);
      } else if (clockTick - u.lastSeenAt < ONLINE_WINDOW_MS) {
        set.add(u.id);
      }
    }
    return set;
  }, [users, me, clockTick]);

  // Active stories filtered by expiration clock
  const liveStories = useMemo(
    () => stories.filter((s) => s.expiresAt > clockTick),
    [stories, clockTick]
  );

  const myStories = useMemo(
    () => (me ? liveStories.filter((s) => s.authorId === me.id) : []),
    [liveStories, me]
  );

  // Chatted user IDs derived from persisted conversations with messageCount > 0 OR active chatLinks
  const chattedUserIds = useMemo(() => {
    const set = new Set<string>(activeLinkPeerIds);
    if (!me) return set;
    for (const conv of conversations) {
      const localCount = messagesByConv[conv.id]?.length ?? conv.messageCount;
      if (localCount <= 0) continue;
      for (const mid of conv.memberIds) {
        if (mid !== me.id) set.add(mid);
      }
    }
    return set;
  }, [conversations, messagesByConv, activeLinkPeerIds, me]);

  // Keep my own active stories' chattedAudienceIds synced when chatted peers change (guarded diff!)
  const chattedList = useMemo(
    () => Array.from(chattedUserIds).sort(),
    [chattedUserIds]
  );
  const myStoriesIdsKey = useMemo(
    () => myStories.map((s) => s.id).sort().join(','),
    [myStories]
  );

  useEffect(() => {
    if (!me || myStories.length === 0) return;
    const sig = `${myStoriesIdsKey}::${chattedList.join(',')}`;
    if (sig === lastAudienceSyncRef.current) return;
    lastAudienceSyncRef.current = sig;
    syncMyStoriesAudienceInDb(myStories, me.id, chattedList);
  }, [me, myStories, myStoriesIdsKey, chattedList]);

  const friendStoryGroups = useMemo(() => {
    if (!me) return [];
    const grouped = new Map<string, StoryItem[]>();
    for (const s of liveStories) {
      if (s.authorId === me.id) continue;
      const list = grouped.get(s.authorId) || [];
      list.push(s);
      grouped.set(s.authorId, list);
    }
    return Array.from(grouped.entries())
      .map(([authorId, items]) => {
        const author = usersById.get(authorId);
        if (!author) return null;
        const hasUnseen = items.some((st) => !st.viewerIds.includes(me.id));
        return { author, stories: items, hasUnseen };
      })
      .filter((x): x is { author: PublicUser; stories: StoryItem[]; hasUnseen: boolean } =>
        Boolean(x)
      )
      .sort((a, b) => Number(b.hasUnseen) - Number(a.hasUnseen));
  }, [liveStories, me, usersById]);

  const authorsWithStories = useMemo(() => {
    const set = new Set<string>();
    for (const s of liveStories) set.add(s.authorId);
    return set;
  }, [liveStories]);

  const filteredConversations = useMemo(() => {
    if (!me) return [];
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((c) => {
      if (chatFilter === 'dm' && c.kind !== 'dm') return false;
      if (chatFilter === 'group' && c.kind !== 'group') return false;
      if (!q) return true;
      if (c.kind === 'group') return c.name.toLowerCase().includes(q);
      const peerId = c.memberIds.find((id) => id !== me.id);
      const peer = peerId ? usersById.get(peerId) : undefined;
      return Boolean(
        peer &&
          (peer.displayName.toLowerCase().includes(q) ||
            peer.username.toLowerCase().includes(q))
      );
    });
  }, [conversations, chatFilter, searchQuery, me, usersById]);

  const friendsList = useMemo(() => {
    if (!me) return [];
    const friendSet = new Set(me.friendIds || []);
    return users
      .filter(
        (u) => u.id !== me.id && (friendSet.has(u.id) || relatedPeerIdsKey.split(',').includes(u.id))
      )
      .sort((a, b) => Number(onlineSet.has(b.id)) - Number(onlineSet.has(a.id)));
  }, [users, me, onlineSet, relatedPeerIdsKey]);

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return friendsList.filter(
      (u) =>
        !q ||
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [friendsList, searchQuery]);

  const unreadByConv = useMemo(() => {
    const out: Record<string, number> = {};
    if (!me) return out;
    for (const c of conversations) {
      if (c.id === activeConvId && activeTab === 'chats') continue;
      const seenAt = lastReadByConv[c.id] || 0;
      if (c.messageCount > 0 && c.lastMessageAuthorId !== me.id && c.lastMessageAt > seenAt) {
        out[c.id] = 1;
      }
    }
    return out;
  }, [conversations, lastReadByConv, activeConvId, activeTab, me]);

  const totalUnread = useMemo(
    () => Object.values(unreadByConv).reduce((sum, n) => sum + n, 0),
    [unreadByConv]
  );

  useEffect(() => {
    document.title =
      totalUnread > 0
        ? `(${totalUnread}) UstiChat`
        : 'UstiChat — Chat privata e storie tra amici';
  }, [totalUnread]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const selectConversation = useCallback(
    (convId: string) => {
      setActiveConvId(convId);
      setActiveTab('chats');
      setIsMobileChatOpen(true);
      if (me) {
        setLastReadByConv((prev) => {
          const next = { ...prev, [convId]: Date.now() };
          saveLastReadMap(me.id, next);
          return next;
        });
      }
    },
    [me]
  );

  const applyAddedFriend = useCallback(
    (res: { friend: PublicUser; conversation: Conversation }) => {
      setMe((prev) =>
        prev && !prev.friendIds.includes(res.friend.id)
          ? { ...prev, friendIds: [...prev.friendIds, res.friend.id] }
          : prev
      );
      setPeerProfiles((prev) => ({ ...prev, [res.friend.id]: res.friend }));
      fetchedPeersRef.current.add(res.friend.id);
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === res.conversation.id);
        return exists ? prev : [res.conversation, ...prev];
      });
      selectConversation(res.conversation.id);
    },
    [selectConversation]
  );

  const handleRemoveFriend = async (friendId: string) => {
    if (!me) return;
    const dmConv = conversations.find(
      (c) => c.kind === 'dm' && c.memberIds.includes(friendId)
    );
    try {
      const removedConvId = await removeFriendFromDb(me.id, friendId, dmConv);
      setMe((prev) =>
        prev ? { ...prev, friendIds: prev.friendIds.filter((id) => id !== friendId) } : prev
      );
      if (removedConvId) {
        setConversations((prev) => prev.filter((c) => c.id !== removedConvId));
        if (activeConvId === removedConvId) {
          setActiveConvId(null);
          setIsMobileChatOpen(false);
        }
      }
      setConfirmRemoveFriendId(null);
      setToastInfo('Amico rimosso');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore rimozione amico.');
    }
  };

  const handleQuickAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return;
    const email = quickEmail.trim().toLowerCase();
    if (!email) return;
    setAddingFriend(true);
    setFriendFeedback(null);
    try {
      const res = await addFriendByEmail(me, email, activeLinkPeerIds);
      setQuickEmail('');
      setFriendFeedback({
        kind: 'ok',
        text: `${res.friend.displayName} aggiunto agli amici!`,
      });
      applyAddedFriend(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore ricerca email.';
      setFriendFeedback({
        kind: 'error',
        text: msg,
        showInvite: msg.toLowerCase().includes('nessun amico'),
      });
    } finally {
      setAddingFriend(false);
    }
  };

  const handleOpenDm = async (targetUserId: string) => {
    if (!me) return;
    try {
      const conv = await ensureDmConversationInDb(me.id, targetUserId);
      setConversations((prev) =>
        prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]
      );
      selectConversation(conv.id);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Impossibile aprire la chat.');
    }
  };

  const handleSendMessage = async (
    text: string,
    options?: {
      imageUrl?: string | null;
      secretImage?: boolean;
      audioUrl?: string | null;
      audioDurationSec?: number | null;
      poll?: PollData | null;
      replyTo?: ReplyRef;
    }
  ) => {
    if (!me || !activeConversation) return;
    try {
      await sendMessageInDb({
        conversation: activeConversation,
        authorId: me.id,
        text,
        imageUrl: options?.imageUrl || null,
        secretImage: Boolean(options?.secretImage),
        audioUrl: options?.audioUrl || null,
        audioDurationSec: options?.audioDurationSec ?? null,
        poll: options?.poll || null,
        replyTo: options?.replyTo,
      });
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore invio messaggio.');
    }
  };

  const handleVotePoll = async (messageId: string, optionId: string) => {
    if (!me || !activeConversation) return;
    const msg = (messagesByConv[activeConversation.id] || []).find((m) => m.id === messageId);
    if (!msg || !msg.poll) return;
    try {
      await votePollInDb(activeConversation.id, msg, optionId, me.id);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore voto sondaggio.');
    }
  };

  const handleChangeTheme = async (themeId: ChatThemeId) => {
    if (!activeConversation) return;
    if (activeConversation.themeId === themeId) return;
    try {
      await updateConversationThemeInDb(activeConversation.id, themeId);
      setToastInfo('Stile chat aggiornato');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore cambio stile chat.');
    }
  };

  const handleEditMessage = async (messageId: string, text: string) => {
    if (!activeConversation) return;
    try {
      await editMessageInDb(activeConversation.id, messageId, text);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore modifica messaggio.');
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!activeConversation) return;
    const current = messagesByConv[activeConversation.id] || [];
    const remaining = current.filter((m) => m.id !== messageId);
    try {
      await deleteMessageInDb(activeConversation, messageId, remaining);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore eliminazione messaggio.');
    }
  };

  const handleReactMessage = async (messageId: string, emoji: string) => {
    if (!me || !activeConversation) return;
    const msg = (messagesByConv[activeConversation.id] || []).find((m) => m.id === messageId);
    if (!msg) return;
    try {
      await toggleReactionInDb(activeConversation.id, msg, emoji, me.id);
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore reazione.');
    }
  };

  const handlePinMessage = async (messageId: string) => {
    if (!activeConversation) return;
    const msg = (messagesByConv[activeConversation.id] || []).find((m) => m.id === messageId);
    if (!msg) return;
    try {
      await togglePinMessageInDb(activeConversation.id, messageId, Boolean(msg.pinned));
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore fissaggio messaggio.');
    }
  };

  const handleTyping = () => {
    if (!me || !activeConvId) return;
    const now = Date.now();
    if (!isTypingRef.current || now - lastTypingSentRef.current > 3200) {
      isTypingRef.current = true;
      lastTypingSentRef.current = now;
      setTypingInDb(activeConvId, me.id, true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      isTypingRef.current = false;
      if (activeConvIdRef.current && me) {
        setTypingInDb(activeConvIdRef.current, me.id, false);
      }
    }, 3000);
  };

  const handleStopTyping = () => {
    if (!isTypingRef.current) return;
    isTypingRef.current = false;
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (activeConvId && me) setTypingInDb(activeConvId, me.id, false);
  };

  const handleOpenAuthorStories = (authorId: string) => {
    const first = liveStories.find((s) => s.authorId === authorId);
    if (first) setActiveStoryId(first.id);
  };

  const handleMarkStoryViewed = useCallback(
    async (storyId: string) => {
      if (!me) return;
      const target = stories.find((s) => s.id === storyId);
      if (!target || target.viewerIds.includes(me.id)) return;
      try {
        await markStoryViewedInDb(storyId, me.id);
      } catch {
        // non-fatal
      }
    },
    [me, stories]
  );

  const handleCloseStoryViewer = useCallback(() => {
    setActiveStoryId(null);
  }, []);

  const handleDeleteStory = async (storyId: string) => {
    try {
      await deleteStoryInDb(storyId);
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      setToastInfo('Storia eliminata');
    } catch (err) {
      setToastError(err instanceof Error ? err.message : 'Errore eliminazione storia.');
    }
  };

  const handleReplyToStory = async (story: StoryItem, text: string): Promise<boolean> => {
    const author = usersById.get(story.authorId);
    if (!author || !me || story.authorId === me.id) return false;
    try {
      const conv = await ensureDmConversationInDb(me.id, author.id);
      await sendMessageInDb({
        conversation: conv,
        authorId: me.id,
        text,
        storyRef: {
          storyId: story.id,
          authorName: author.displayName,
          previewText: story.caption || story.text,
          imageUrl: story.imageUrl,
          gradientId: story.gradientId,
        },
      });
      return true;
    } catch {
      setToastError('Impossibile inviare risposta alla storia.');
      return false;
    }
  };

  const handleCopyAppInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedInvite(true);
      setToastInfo('Link di invito copiato');
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setCopiedInvite(false);
    }
  };

  const handleLogout = async () => {
    setAuthNotice(null);
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  };

  const openAddFriendModal = (tab: 'email' | 'group' | 'code' = 'email') => {
    setNewChatInitialTab(tab);
    setIsNewChatOpen(true);
  };

  if (!authReady) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#F2F4F8] dark:bg-[#05070B]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-[#0066FF] text-white shadow-lg">
            <MessageCircle className="h-7 w-7" />
          </div>
          <Loader2 className="h-5 w-5 animate-spin text-[#0066FF]" />
        </div>
      </div>
    );
  }

  if (!firebaseUser || !me) {
    return (
      <AuthScreen
        isDark={isDark}
        notice={authNotice}
        onboardingUser={onboardingUser}
        onToggleTheme={() => setIsDark((d) => !d)}
        onProfileReady={(profile) => {
          setAuthNotice(null);
          setOnboardingUser(null);
          setMe(profile);
          setLastReadByConv(loadLastReadMap(profile.id));
        }}
        onSignOutOnboarding={handleLogout}
      />
    );
  }

  const viewerStories = [
    ...myStories,
    ...friendStoryGroups.flatMap((g) => g.stories),
  ];

  const renderConversationRow = (conv: Conversation) => {
    const peerId = conv.kind === 'dm' ? conv.memberIds.find((id) => id !== me.id) : undefined;
    const peer = peerId ? usersById.get(peerId) : undefined;
    const title = conv.kind === 'dm' ? peer?.displayName || 'Chat privata' : conv.name;
    const avatarSrc = conv.kind === 'dm' ? peer?.avatarUrl || null : conv.avatarUrl;
    const avatarColor = conv.kind === 'dm' ? peer?.accentColor || '#0066FF' : '#0066FF';
    const isSelected = activeConvId === conv.id && activeTab === 'chats';
    const loadedMsgs = messagesByConv[conv.id];
    const lastLoaded = loadedMsgs?.[loadedMsgs.length - 1];
    const hasMessages = (loadedMsgs ? loadedMsgs.length : conv.messageCount) > 0;
    const previewAuthorId = lastLoaded ? lastLoaded.authorId : conv.lastMessageAuthorId;
    const previewText = lastLoaded
      ? lastLoaded.text ||
        (lastLoaded.poll
          ? `Sondaggio: ${lastLoaded.poll.question}`
          : lastLoaded.audioUrl
          ? 'Messaggio vocale'
          : lastLoaded.secretImage
          ? 'Foto segreta'
          : 'Foto')
      : conv.lastMessageText || 'Foto';
    const previewTs = lastLoaded ? lastLoaded.createdAt : conv.lastMessageAt;
    const unread = unreadByConv[conv.id] || 0;
    const hasStory = Boolean(peer && authorsWithStories.has(peer.id));
    const isPeerOnline = Boolean(peer && onlineSet.has(peer.id));

    return (
      <button
        key={conv.id}
        type="button"
        onClick={() => selectConversation(conv.id)}
        className={`flex min-h-[70px] w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition-all active:scale-[0.99] ${
          isSelected
            ? 'bg-[#0066FF]/10 dark:bg-[#0066FF]/20'
            : 'hover:bg-slate-100/90 dark:hover:bg-white/[0.04]'
        }`}
      >
        <Avatar
          name={title}
          src={avatarSrc}
          color={avatarColor}
          size="md"
          isOnline={isPeerOnline}
          storyRing={hasStory ? 'unseen' : null}
        />

        <div className="min-w-0 flex-1 border-b border-slate-100 pb-2.5 pt-0.5 lg:border-b-0 lg:pb-0 dark:border-white/[0.05]">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-display text-[15px] font-bold text-slate-900 dark:text-white">
              {title}
            </span>
            {hasMessages ? (
              <span
                className={`shrink-0 font-mono text-[11px] tabular-nums ${
                  unread > 0
                    ? 'font-semibold text-[#0066FF]'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {formatTime(previewTs)}
              </span>
            ) : null}
          </div>

          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p
              className={`truncate text-[13.5px] ${
                unread > 0
                  ? 'font-semibold text-slate-800 dark:text-slate-100'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {hasMessages
                ? previewAuthorId === me.id
                  ? `Tu: ${previewText}`
                  : previewText
                : conv.kind === 'dm'
                ? 'Inizia la conversazione'
                : conv.description}
            </p>
            {unread > 0 ? (
              <span className="flex h-3 w-3 shrink-0 rounded-full bg-[#0066FF]" />
            ) : null}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#F2F4F8] text-slate-900 dark:bg-[#05070B] dark:text-slate-100">
      {/* Native Desktop Left App Rail */}
      <nav
        aria-label="Navigazione desktop"
        className="hidden h-full w-[70px] shrink-0 flex-col items-center justify-between border-r border-slate-200/80 bg-[#F8F9FC] py-4 lg:flex dark:border-white/[0.06] dark:bg-[#0B0E14]"
      >
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('chats')}
            title="UstiChat"
            className="flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#0066FF] text-white shadow-[0_8px_20px_-6px_rgba(0,102,255,0.6)] transition-transform active:scale-95"
          >
            <MessageCircle className="h-5.5 w-5.5" strokeWidth={2.3} />
          </button>

          <div className="h-px w-8 bg-slate-200 dark:bg-white/[0.08]" />

          {(
            [
              { id: 'chats', icon: MessageCircle, label: 'Chat', badge: totalUnread },
              { id: 'stories', icon: CircleDot, label: 'Storie', badge: 0 },
              { id: 'friends', icon: Users, label: 'Amici', badge: 0 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={item.label}
                aria-label={item.label}
                className={`relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all ${
                  active
                    ? 'bg-[#0066FF]/12 text-[#0066FF]'
                    : 'text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} />
                {item.badge > 0 ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#0066FF] px-1 font-mono text-[9px] font-bold text-white ring-2 ring-[#F8F9FC] dark:ring-[#0B0E14]">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => openAddFriendModal('email')}
            title="Aggiungi amico per email"
            aria-label="Aggiungi amico per email"
            className="flex h-11 w-11 items-center justify-center rounded-2xl border border-dashed border-slate-300 text-slate-600 transition-colors hover:border-[#0066FF] hover:text-[#0066FF] dark:border-slate-700 dark:text-slate-300"
          >
            <UserPlus className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => setIsDark((d) => !d)}
            title={isDark ? 'Tema chiaro' : 'Tema scuro'}
            aria-label={isDark ? 'Tema chiaro' : 'Tema scuro'}
            className="flex h-10 w-10 items-center justify-center rounded-2xl text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
          >
            {isDark ? <Sun className="h-4.5 w-4.5" /> : <Moon className="h-4.5 w-4.5" />}
          </button>

          <button
            type="button"
            onClick={() => setIsProfileModalOpen(true)}
            title={`${me.displayName} (@${me.username})`}
            aria-label="Apri il tuo profilo"
            className="rounded-full transition-transform hover:scale-105 active:scale-95"
          >
            <Avatar name={me.displayName} src={me.avatarUrl} color={me.accentColor} size="sm" isOnline />
          </button>
        </div>
      </nav>

      {/* Primary Sidebar / Mobile Full-Screen Tab Content */}
      <div
        className={`flex h-full w-full flex-col border-r border-slate-200/80 bg-white lg:w-[348px] lg:shrink-0 dark:border-white/[0.06] dark:bg-[#0E1219] ${
          isMobileChatOpen && activeTab === 'chats' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <header className="flex h-15 shrink-0 items-center justify-between gap-2 border-b border-slate-100 bg-white/95 px-4 backdrop-blur-xl dark:border-white/[0.05] dark:bg-[#0E1219]/95">
          <h1 className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {activeTab === 'chats'
              ? 'Chat'
              : activeTab === 'stories'
              ? 'Storie'
              : activeTab === 'friends'
              ? 'Amici'
              : 'Profilo'}
          </h1>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyAppInvite}
              aria-label="Copia link app"
              title="Invita amici su UstiChat"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 dark:bg-white/[0.06] dark:text-slate-300 dark:hover:bg-white/[0.12]"
            >
              {copiedInvite ? (
                <Check className="h-4 w-4 text-emerald-500" />
              ) : (
                <Link2 className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Tema chiaro' : 'Tema scuro'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 lg:hidden dark:bg-white/[0.06] dark:text-slate-300"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {activeTab === 'stories' ? (
              <button
                type="button"
                onClick={() => setIsStoryCreatorOpen(true)}
                aria-label="Nuova storia"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0066FF] text-white shadow-sm active:scale-95"
              >
                <Camera className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAddFriendModal('email')}
                aria-label="Aggiungi amico"
                title="Aggiungi amico per email"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0066FF] text-white shadow-sm transition-transform hover:bg-[#0052CC] active:scale-95"
              >
                <Plus className="h-5 w-5" />
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto pb-20 lg:pb-4">
          {activeTab === 'chats' ? (
            <>
              <div className="border-b border-slate-100 dark:border-white/[0.05]">
                <StoriesRail
                  me={me}
                  groups={friendStoryGroups}
                  myStories={myStories}
                  onlineUserIds={onlineSet}
                  onCreateStory={() => setIsStoryCreatorOpen(true)}
                  onOpenAuthorStories={handleOpenAuthorStories}
                />
              </div>

              <div className="space-y-2.5 px-4 pt-3 pb-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cerca chat..."
                    className="h-10 w-full rounded-2xl bg-slate-100 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-2 focus:ring-[#0066FF]/30 focus:outline-none dark:bg-white/[0.06] dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>

                {conversations.length > 0 ? (
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/[0.06]">
                    {(
                      [
                        { id: 'all', label: 'Tutte' },
                        { id: 'dm', label: 'Private' },
                        { id: 'group', label: 'Gruppi' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setChatFilter(f.id)}
                        className={`h-7 rounded-lg text-xs font-semibold transition-all ${
                          chatFilter === f.id
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2230] dark:text-white'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="space-y-0.5 px-2 py-1">
                {filteredConversations.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0066FF]/10 text-[#0066FF]">
                      <UserPlus className="h-6 w-6" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold text-slate-900 dark:text-white">
                      {conversations.length === 0 ? 'Nessuna chat ancora' : 'Nessun risultato'}
                    </h3>
                    <p className="mx-auto mt-1 max-w-[240px] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      Aggiungi un amico inserendo la sua email oppure crea un gruppo privato.
                    </p>
                    <button
                      type="button"
                      onClick={() => openAddFriendModal('email')}
                      className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-[#0066FF] px-4 text-xs font-semibold text-white shadow-sm hover:bg-[#0052CC]"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Aggiungi con email</span>
                    </button>
                  </div>
                ) : (
                  filteredConversations.map(renderConversationRow)
                )}
              </div>
            </>
          ) : activeTab === 'stories' ? (
            <div className="space-y-4 p-4">
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setIsStoryCreatorOpen(true)}
                  className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center transition-colors hover:border-[#0066FF] dark:border-slate-700 dark:bg-white/[0.03]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0066FF] text-white shadow-sm">
                    <Plus className="h-6 w-6" />
                  </div>
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    Nuova storia
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Foto o testo · 24h
                  </span>
                </button>

                {liveStories.map((st) => {
                  const author = usersById.get(st.authorId);
                  if (!author) return null;
                  const seen = st.viewerIds.includes(me.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStoryId(st.id)}
                      className="group relative aspect-[3/4] overflow-hidden rounded-3xl border border-slate-200 text-left shadow-xs dark:border-white/[0.08]"
                    >
                      {st.kind === 'image' && st.imageUrl ? (
                        <img
                          src={st.imageUrl}
                          alt={st.caption || author.displayName}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          style={{ background: getStoryGradient(st.gradientId) }}
                          className="flex h-full w-full items-center justify-center p-4 text-center"
                        >
                          <p className="line-clamp-5 font-display text-sm font-bold text-white">
                            {st.text}
                          </p>
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />
                      <div className="absolute top-3 left-3">
                        <Avatar
                          name={author.displayName}
                          src={author.avatarUrl}
                          color={author.accentColor}
                          size="xs"
                          storyRing={seen ? 'seen' : 'unseen'}
                        />
                      </div>
                      <div className="absolute right-3 bottom-3 left-3">
                        <p className="truncate text-xs font-bold text-white">
                          {st.authorId === me.id ? 'Tu' : author.displayName.split(' ')[0]}
                        </p>
                        <p className="text-[10px] text-white/75">
                          {formatRelativeShort(st.createdAt)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {liveStories.length === 0 ? (
                <p className="px-4 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Le tue storie durano 24 ore e sono visibili solo alle persone con cui hai iniziato a chattare.
                </p>
              ) : null}
            </div>
          ) : activeTab === 'friends' ? (
            <div className="space-y-4 p-4">
              <form
                onSubmit={handleQuickAddFriend}
                className="space-y-3 rounded-3xl border border-slate-200/80 bg-slate-50/90 p-4 dark:border-white/[0.07] dark:bg-white/[0.03]"
              >
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0066FF]/12 text-[#0066FF]">
                    <UserPlus className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Aggiungi amico per email
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Inserisci la sua mail per scrivergli subito
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="email"
                    required
                    value={quickEmail}
                    onChange={(e) => {
                      setQuickEmail(e.target.value);
                      if (friendFeedback) setFriendFeedback(null);
                    }}
                    placeholder="amico@gmail.com"
                    className="h-11 flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={addingFriend || !quickEmail.trim()}
                    className="flex h-11 shrink-0 items-center justify-center rounded-2xl bg-[#0066FF] px-4 text-xs font-semibold text-white hover:bg-[#0052CC] disabled:opacity-50"
                  >
                    {addingFriend ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Aggiungi'}
                  </button>
                </div>

                {friendFeedback ? (
                  <div
                    className={`rounded-2xl px-3 py-2 text-xs font-medium ${
                      friendFeedback.kind === 'ok'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-200'
                    }`}
                  >
                    <p>{friendFeedback.text}</p>
                    {friendFeedback.showInvite ? (
                      <button
                        type="button"
                        onClick={handleCopyAppInvite}
                        className="mt-2 inline-flex h-8 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        <span>{copiedInvite ? 'Link copiato!' : 'Copia link invito'}</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </form>

              {friendsList.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      I tuoi amici ({friendsList.length})
                    </span>
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filtra amici..."
                      className="h-10 w-full rounded-2xl bg-slate-100 pr-3 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:bg-white/[0.06] dark:text-white"
                    />
                  </div>

                  <ul className="space-y-1.5">
                    {filteredFriends.map((friend) => {
                      const isOnline = onlineSet.has(friend.id);
                      const hasChatted = chattedUserIds.has(friend.id);
                      const confirming = confirmRemoveFriendId === friend.id;
                      return (
                        <li
                          key={friend.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white p-3 dark:border-white/[0.05] dark:bg-white/[0.02]"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar
                              name={friend.displayName}
                              src={friend.avatarUrl}
                              color={friend.accentColor}
                              size="md"
                              isOnline={isOnline}
                              storyRing={authorsWithStories.has(friend.id) ? 'unseen' : null}
                            />
                            <div className="min-w-0">
                              <div className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                                {friend.displayName}
                              </div>
                              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                                @{friend.username}
                                {isOnline
                                  ? ' · Online'
                                  : hasChatted && friend.statusMood
                                  ? ` · ${friend.statusMood}`
                                  : ''}
                              </div>
                              <div className="truncate text-[11px] text-slate-400 dark:text-slate-500">
                                {hasChatted
                                  ? 'Vede il tuo stato e le storie'
                                  : 'Scrivi un messaggio per condividere lo stato'}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveFriend(friend.id)}
                                  className="h-8 rounded-full bg-rose-600 px-3 text-[11px] font-semibold text-white hover:bg-rose-700"
                                >
                                  Conferma
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveFriendId(null)}
                                  aria-label="Annulla"
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-slate-800"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDm(friend.id)}
                                  className="h-9 rounded-full bg-[#0066FF]/10 px-3.5 text-xs font-semibold text-[#0066FF] transition-colors hover:bg-[#0066FF] hover:text-white"
                                >
                                  Scrivi
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveFriendId(friend.id)}
                                  aria-label={`Rimuovi ${friend.displayName}`}
                                  title="Rimuovi amico"
                                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <div className="px-4 py-8 text-center">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Nessun amico aggiunto ancora
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Qui vedrai solo gli amici veri che aggiungi tramite la loro email.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-5">
              <ProfileEditor
                me={me}
                storyCount={myStories.length}
                friendCount={friendsList.length}
                onUpdated={(updated) => setMe(updated)}
                onLogout={handleLogout}
              />
            </div>
          )}
        </div>

        {/* Mobile Frosted Bottom Tab Bar */}
        <nav
          aria-label="Navigazione principale"
          className="fixed right-0 bottom-0 left-0 z-30 grid h-16 grid-cols-4 items-center border-t border-slate-200/80 bg-white/92 backdrop-blur-xl pb-safe lg:hidden dark:border-white/[0.06] dark:bg-[#0B0E14]/92"
        >
          {(
            [
              { id: 'chats', label: 'Chat', icon: MessageCircle, badge: totalUnread },
              { id: 'stories', label: 'Storie', icon: CircleDot, badge: 0 },
              { id: 'friends', label: 'Amici', icon: Users, badge: 0 },
              { id: 'profile', label: 'Profilo', icon: User, badge: 0 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileChatOpen(false);
                }}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 transition-colors ${
                  active ? 'text-[#0066FF]' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <div className="relative">
                  <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 1.9} />
                  {item.badge > 0 ? (
                    <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0066FF] px-1 font-mono text-[9px] font-bold text-white">
                      {item.badge}
                    </span>
                  ) : null}
                </div>
                <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main Conversation View */}
      <main
        className={`min-w-0 flex-1 ${
          isMobileChatOpen && activeTab === 'chats' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {activeConversation ? (
          <ChatView
            conversation={activeConversation}
            messages={messagesByConv[activeConversation.id] || []}
            currentUserId={me.id}
            currentUserName={me.displayName}
            usersById={usersById}
            onlineUserIds={onlineSet}
            typingUserIds={typingByConv[activeConversation.id] || []}
            isDark={isDark}
            jumpToMessageId={jumpToMessageId}
            onJumpHandled={() => setJumpToMessageId(null)}
            onBackMobile={() => setIsMobileChatOpen(false)}
            onOpenInfo={() => setIsInfoOpen((v) => !v)}
            onOpenUserStories={handleOpenAuthorStories}
            authorsWithStories={authorsWithStories}
            onSendMessage={handleSendMessage}
            onVotePoll={handleVotePoll}
            onChangeTheme={handleChangeTheme}
            onEditMessage={handleEditMessage}
            onDeleteMessage={handleDeleteMessage}
            onReactMessage={handleReactMessage}
            onPinMessage={handlePinMessage}
            onTyping={handleTyping}
            onStopTyping={handleStopTyping}
            onOpenLightbox={setLightboxUrl}
            onError={setToastError}
            onNotify={setToastInfo}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#F2F4F8] p-8 text-center dark:bg-[#05070B]">
            <div className="flex h-18 w-18 items-center justify-center rounded-[24px] bg-[#0066FF]/10 text-[#0066FF]">
              <MessageCircle className="h-9 w-9" />
            </div>
            <h2 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Ciao {me.displayName.split(' ')[0]}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500 dark:text-slate-400">
              Aggiungi un tuo amico con la sua email per aprire una chat privata, oppure pubblica la tua prima storia di 24 ore.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => openAddFriendModal('email')}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0066FF] px-5 text-sm font-semibold text-white shadow-sm hover:bg-[#0052CC]"
              >
                <Mail className="h-4 w-4" />
                <span>Aggiungi con email</span>
              </button>
              <button
                type="button"
                onClick={() => setIsStoryCreatorOpen(true)}
                className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#11151E] dark:text-slate-200"
              >
                <Camera className="h-4 w-4" />
                <span>Pubblica storia</span>
              </button>
            </div>
          </div>
        )}

        {activeConversation && isInfoOpen ? (
          <InfoDrawer
            isOpen={isInfoOpen}
            conversation={activeConversation}
            messages={messagesByConv[activeConversation.id] || []}
            currentUserId={me.id}
            usersById={usersById}
            onlineUserIds={onlineSet}
            onClose={() => setIsInfoOpen(false)}
            onOpenDm={handleOpenDm}
            onOpenLightbox={setLightboxUrl}
            onJumpToMessage={(messageId) => setJumpToMessageId(messageId)}
            onUnpinMessage={(messageId) => handlePinMessage(messageId)}
            onChangeTheme={handleChangeTheme}
          />
        ) : null}
      </main>

      {toastError ? (
        <div
          role="alert"
          className="fixed top-4 right-4 left-4 z-50 mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 shadow-lg dark:border-rose-900/60 dark:bg-rose-950 dark:text-rose-200"
        >
          <span>{toastError}</span>
          <button
            type="button"
            onClick={() => setToastError(null)}
            className="rounded-full p-1 hover:bg-rose-200/60 dark:hover:bg-rose-900"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {toastInfo && !toastError ? (
        <div
          role="status"
          className="fixed top-4 right-4 left-4 z-50 mx-auto flex max-w-xs items-center justify-center gap-2 rounded-full border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg dark:border-white/[0.1] dark:bg-white dark:text-slate-900"
        >
          <Check className="h-3.5 w-3.5 text-emerald-400 dark:text-emerald-600" />
          <span>{toastInfo}</span>
        </div>
      ) : null}

      {isProfileModalOpen ? (
        <div
          onClick={() => setIsProfileModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[28px] border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#11151E]"
          >
            <ProfileEditor
              me={me}
              storyCount={myStories.length}
              friendCount={friendsList.length}
              onUpdated={(updated) => setMe(updated)}
              onLogout={handleLogout}
              onClose={() => setIsProfileModalOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <NewChatModal
        isOpen={isNewChatOpen}
        initialTab={newChatInitialTab}
        me={me}
        friends={friendsList}
        activeLinkPeerIds={activeLinkPeerIds}
        onClose={() => setIsNewChatOpen(false)}
        onFriendAdded={applyAddedFriend}
        onGroupCreated={(conv) => {
          setConversations((prev) =>
            prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]
          );
          selectConversation(conv.id);
        }}
      />

      <StoryCreatorModal
        isOpen={isStoryCreatorOpen}
        currentUserId={me.id}
        chattedUserIds={chattedList}
        onClose={() => setIsStoryCreatorOpen(false)}
        onCreated={(story) => {
          setStories((prev) =>
            prev.some((s) => s.id === story.id) ? prev : [story, ...prev]
          );
          setToastInfo('Storia pubblicata');
        }}
      />

      {activeStoryId ? (
        <StoryViewer
          stories={viewerStories}
          initialStoryId={activeStoryId}
          usersById={usersById}
          currentUserId={me.id}
          onClose={handleCloseStoryViewer}
          onMarkViewed={handleMarkStoryViewed}
          onDeleteStory={handleDeleteStory}
          onReplyToStory={handleReplyToStory}
        />
      ) : null}

      <Lightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
    </div>
  );
}
