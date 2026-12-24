import {
  Timestamp,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import type {
  AuthUser,
  ChatThemeId,
  Conversation,
  DrawingStroke,
  Message,
  PollData,
  PublicUser,
  ReplyRef,
  StoryItem,
  StoryReplyRef,
} from '../types/ustichat';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  MAX_AUDIO_DATA_URL_LEN,
  MAX_AVATAR_DATA_URL_LEN,
  MAX_CHAT_IMAGE_DATA_URL_LEN,
  MAX_STORY_IMAGE_DATA_URL_LEN,
  sanitizeUsername,
} from './ui';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;
const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function toMillis(val: unknown, fallback = Date.now()): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
    return (val as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

export function pairDocId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function dmConversationId(a: string, b: string): string {
  return `dm_${pairDocId(a, b)}`;
}

export function generateInviteCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += INVITE_CHARS[bytes[i] % INVITE_CHARS.length];
  }
  return out;
}

export function makeId(prefix = ''): string {
  const raw =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${raw}` : raw;
}

export async function hashEmail(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function mapPublicUser(data: DocumentData, statusMood = ''): PublicUser {
  return {
    id: String(data.uid || ''),
    username: String(data.username || ''),
    displayName: String(data.displayName || 'Amico'),
    bio: String(data.bio || ''),
    statusMood,
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : null,
    accentColor:
      typeof data.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.accentColor)
        ? data.accentColor
        : '#0066FF',
    createdAt: toMillis(data.createdAt),
    lastSeenAt: toMillis(data.lastSeenAt),
  };
}

const VALID_THEME_IDS: ChatThemeId[] = [
  'ocean',
  'sunset',
  'emerald',
  'violet',
  'rose',
  'graphite',
];

function normalizeThemeId(val: unknown): ChatThemeId {
  return typeof val === 'string' && VALID_THEME_IDS.includes(val as ChatThemeId)
    ? (val as ChatThemeId)
    : 'ocean';
}

export function mapConversation(data: DocumentData, fallbackId: string): Conversation {
  return {
    id: String(data.id || fallbackId),
    kind: data.kind === 'group' ? 'group' : 'dm',
    name: String(data.name || ''),
    description: String(data.description || ''),
    avatarUrl: typeof data.avatarUrl === 'string' && data.avatarUrl ? data.avatarUrl : null,
    memberIds: Array.isArray(data.memberIds) ? data.memberIds.map(String) : [],
    inviteCode: String(data.inviteCode || ''),
    createdAt: toMillis(data.createdAt),
    createdBy: String(data.createdBy || ''),
    lastMessageAt: toMillis(data.lastMessageAt),
    lastMessageText: String(data.lastMessageText || ''),
    lastMessageAuthorId: String(data.lastMessageAuthorId || ''),
    messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
    themeId: normalizeThemeId(data.themeId),
  };
}

export function mapMessage(data: DocumentData, fallbackId: string): Message {
  const reactions: Record<string, string[]> = {};
  if (data.reactions && typeof data.reactions === 'object') {
    for (const [k, v] of Object.entries(data.reactions as Record<string, unknown>)) {
      if (Array.isArray(v)) reactions[k] = v.map(String);
    }
  }

  let poll: PollData | null = null;
  if (data.poll && typeof data.poll === 'object' && Array.isArray(data.poll.options)) {
    const votes: Record<string, string[]> = {};
    if (data.poll.votes && typeof data.poll.votes === 'object') {
      for (const [k, v] of Object.entries(data.poll.votes as Record<string, unknown>)) {
        if (Array.isArray(v)) votes[k] = v.map(String);
      }
    }
    poll = {
      question: String(data.poll.question || ''),
      options: (data.poll.options as Array<Record<string, unknown>>).map((opt, idx) => ({
        id: String(opt.id || `opt_${idx}`),
        text: String(opt.text || ''),
      })),
      votes,
      allowMultiple: Boolean(data.poll.allowMultiple),
    };
  }

  return {
    id: String(data.id || fallbackId),
    conversationId: String(data.conversationId || ''),
    authorId: String(data.authorId || ''),
    text: String(data.text || ''),
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : null,
    secretImage: Boolean(data.secretImage),
    audioUrl: typeof data.audioUrl === 'string' && data.audioUrl ? data.audioUrl : null,
    audioDurationSec:
      typeof data.audioDurationSec === 'number' ? data.audioDurationSec : null,
    poll,
    createdAt: toMillis(data.createdAt),
    editedAt: data.editedAt ? toMillis(data.editedAt) : undefined,
    pinned: Boolean(data.pinned),
    replyTo:
      data.replyTo && typeof data.replyTo === 'object'
        ? {
            messageId: String(data.replyTo.messageId || ''),
            authorName: String(data.replyTo.authorName || ''),
            excerpt: String(data.replyTo.excerpt || ''),
          }
        : undefined,
    storyRef:
      data.storyRef && typeof data.storyRef === 'object'
        ? {
            storyId: String(data.storyRef.storyId || ''),
            authorName: String(data.storyRef.authorName || ''),
            previewText: String(data.storyRef.previewText || ''),
            imageUrl:
              typeof data.storyRef.imageUrl === 'string' ? data.storyRef.imageUrl : null,
            gradientId:
              typeof data.storyRef.gradientId === 'string' ? data.storyRef.gradientId : null,
          }
        : undefined,
    reactions,
    readByUserIds: Array.isArray(data.readByUserIds) ? data.readByUserIds.map(String) : [],
  };
}

export function mapStory(data: DocumentData, fallbackId: string): StoryItem {
  return {
    id: String(data.id || fallbackId),
    authorId: String(data.authorId || ''),
    kind: data.kind === 'text' ? 'text' : 'image',
    imageUrl: typeof data.imageUrl === 'string' && data.imageUrl ? data.imageUrl : null,
    text: String(data.text || ''),
    caption: String(data.caption || ''),
    gradientId: String(data.gradientId || 'sunset'),
    createdAt: toMillis(data.createdAt),
    expiresAt: toMillis(data.expiresAt),
    viewerIds: Array.isArray(data.viewerIds) ? data.viewerIds.map(String) : [],
    chattedAudienceIds: Array.isArray(data.chattedAudienceIds)
      ? data.chattedAudienceIds.map(String)
      : [],
  };
}

export async function fetchAuthUser(uid: string, fallbackEmail: string): Promise<AuthUser | null> {
  try {
    const pubSnap = await getDoc(doc(db, 'users', uid));
    if (!pubSnap.exists()) return null;

    const privSnap = await getDoc(doc(db, 'userPrivate', uid));
    const statusSnap = await getDoc(doc(db, 'userStatuses', uid));

    const statusMood = statusSnap.exists() ? String(statusSnap.data().statusMood || '') : '';
    const pub = mapPublicUser(pubSnap.data(), statusMood);
    const privData = privSnap.exists() ? privSnap.data() : {};

    return {
      ...pub,
      email: typeof privData.email === 'string' ? privData.email : fallbackEmail,
      friendIds: Array.isArray(privData.friendIds) ? privData.friendIds.map(String) : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function fetchPublicProfile(uid: string): Promise<PublicUser | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapPublicUser(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function fetchUserStatusMood(uid: string): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'userStatuses', uid));
    if (!snap.exists()) return '';
    return String(snap.data().statusMood || '');
  } catch {
    // Non-fatal if chatLink hasn't finished propagating yet
    return '';
  }
}

export async function completeUserOnboarding(params: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string | null;
  accentColor: string;
}): Promise<AuthUser> {
  const cleanUsername = sanitizeUsername(params.username);
  if (cleanUsername.length < 3) {
    throw new Error('Lo username deve avere almeno 3 caratteri (lettere, numeri, . o _).');
  }
  const cleanDisplayName = (params.displayName.trim() || cleanUsername).slice(0, 40);
  const cleanBio = (params.bio || '').trim().slice(0, 140);
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(params.accentColor)
    ? params.accentColor
    : '#0066FF';
  const safeAvatar =
    params.avatarUrl && params.avatarUrl.length <= MAX_AVATAR_DATA_URL_LEN
      ? params.avatarUrl
      : null;

  const emailHash = await hashEmail(params.email);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.uid), {
      uid: params.uid,
      username: cleanUsername,
      displayName: cleanDisplayName,
      bio: cleanBio,
      avatarUrl: safeAvatar,
      accentColor: safeAccent,
      createdAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userPrivate', params.uid), {
      uid: params.uid,
      email: params.email,
      friendIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'userStatuses', params.uid), {
      uid: params.uid,
      statusMood: 'Disponibile',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'emailDirectory', emailHash), {
      uid: params.uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  const now = Date.now();
  return {
    id: params.uid,
    username: cleanUsername,
    displayName: cleanDisplayName,
    bio: cleanBio,
    statusMood: 'Disponibile',
    avatarUrl: safeAvatar,
    accentColor: safeAccent,
    email: params.email,
    friendIds: [],
    createdAt: now,
    lastSeenAt: now,
  };
}

export async function ensureEmailDirectoryEntry(uid: string, email: string): Promise<void> {
  if (!email) return;
  const emailHash = await hashEmail(email);
  const path = `emailDirectory/${emailHash}`;
  try {
    const snap = await getDoc(doc(db, 'emailDirectory', emailHash));
    if (!snap.exists()) {
      await setDoc(doc(db, 'emailDirectory', emailHash), {
        uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal background sync
  }
  void path;
}

export async function touchLastSeen(uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal heartbeat
  }
}

export async function updateMyProfile(
  me: AuthUser,
  updates: {
    displayName: string;
    bio: string;
    statusMood: string;
    accentColor: string;
    avatarUrl: string | null;
  }
): Promise<AuthUser> {
  const cleanName = (updates.displayName.trim() || me.username).slice(0, 40);
  const cleanBio = updates.bio.trim().slice(0, 140);
  const cleanMood = updates.statusMood.trim().slice(0, 32);
  const safeAccent = /^#[0-9a-fA-F]{6}$/.test(updates.accentColor)
    ? updates.accentColor
    : me.accentColor;
  const safeAvatar =
    updates.avatarUrl && updates.avatarUrl.length <= MAX_AVATAR_DATA_URL_LEN
      ? updates.avatarUrl
      : null;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', me.id), {
      displayName: cleanName,
      bio: cleanBio,
      avatarUrl: safeAvatar,
      accentColor: safeAccent,
      lastSeenAt: serverTimestamp(),
    });
    if (cleanMood !== me.statusMood) {
      batch.set(
        doc(db, 'userStatuses', me.id),
        {
          uid: me.id,
          statusMood: cleanMood,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${me.id}`);
  }

  return {
    ...me,
    displayName: cleanName,
    bio: cleanBio,
    statusMood: cleanMood,
    accentColor: safeAccent,
    avatarUrl: safeAvatar,
    lastSeenAt: Date.now(),
  };
}

export async function ensureDmConversationInDb(
  myUid: string,
  targetUid: string
): Promise<Conversation> {
  const convId = dmConversationId(myUid, targetUid);
  const convRef = doc(db, 'conversations', convId);
  const sortedMembers = [myUid, targetUid].sort();
  try {
    const snap = await getDoc(convRef);
    if (snap.exists()) {
      return mapConversation(snap.data(), convId);
    }
    const inviteCode = generateInviteCode();
    await setDoc(convRef, {
      id: convId,
      kind: 'dm',
      name: '',
      description: 'Chat privata',
      avatarUrl: null,
      memberIds: sortedMembers,
      inviteCode,
      createdBy: myUid,
      createdAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
      lastMessageText: '',
      lastMessageAuthorId: '',
      messageCount: 0,
      themeId: 'ocean',
    });
    const now = Date.now();
    return {
      id: convId,
      kind: 'dm',
      name: '',
      description: 'Chat privata',
      avatarUrl: null,
      memberIds: sortedMembers,
      inviteCode,
      createdBy: myUid,
      createdAt: now,
      lastMessageAt: now,
      lastMessageText: '',
      lastMessageAuthorId: '',
      messageCount: 0,
      themeId: 'ocean',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }
}

export async function addFriendByEmail(
  me: AuthUser,
  rawEmail: string,
  activeLinkPeerIds: Set<string>
): Promise<{ friend: PublicUser; conversation: Conversation }> {
  const cleaned = rawEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) {
    throw new Error('Inserisci un indirizzo email valido.');
  }
  if (cleaned === me.email.trim().toLowerCase()) {
    throw new Error('Questa è la tua email! Inserisci quella di un tuo amico.');
  }

  const emailHash = await hashEmail(cleaned);
  let targetUid = '';
  try {
    const dirSnap = await getDoc(doc(db, 'emailDirectory', emailHash));
    if (!dirSnap.exists()) {
      throw new Error(
        'Nessun amico registrato con questa email. Mandagli il link di UstiChat così si registra!'
      );
    }
    targetUid = String(dirSnap.data().uid || '');
  } catch (error) {
    if (error instanceof Error && error.message.includes('Nessun amico registrato')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `emailDirectory/${emailHash}`);
  }

  if (!targetUid || targetUid === me.id) {
    throw new Error('Questa è la tua email! Inserisci quella di un tuo amico.');
  }

  const friendProfile = await fetchPublicProfile(targetUid);
  if (!friendProfile) {
    throw new Error(
      'Nessun amico registrato con questa email. Mandagli il link di UstiChat così si registra!'
    );
  }

  if (activeLinkPeerIds.has(targetUid)) {
    friendProfile.statusMood = await fetchUserStatusMood(targetUid);
  }

  try {
    if (!me.friendIds.includes(targetUid)) {
      await updateDoc(doc(db, 'userPrivate', me.id), {
        friendIds: arrayUnion(targetUid),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userPrivate/${me.id}`);
  }

  const conversation = await ensureDmConversationInDb(me.id, targetUid);
  return { friend: friendProfile, conversation };
}

export async function removeFriendFromDb(
  myUid: string,
  friendId: string,
  dmConv: Conversation | undefined
): Promise<string | null> {
  try {
    await updateDoc(doc(db, 'userPrivate', myUid), {
      friendIds: arrayRemove(friendId),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userPrivate/${myUid}`);
  }

  if (dmConv && dmConv.kind === 'dm' && dmConv.messageCount === 0) {
    try {
      await deleteDoc(doc(db, 'conversations', dmConv.id));
      return dmConv.id;
    } catch {
      // ignore if already deleted or has messages
    }
  }
  return null;
}

export async function createGroupConversationInDb(params: {
  creatorId: string;
  name: string;
  description: string;
  memberIds: string[];
}): Promise<Conversation> {
  const cleanName = params.name.trim().slice(0, 42);
  if (cleanName.length < 2) {
    throw new Error('Il nome del gruppo deve avere almeno 2 caratteri.');
  }
  const cleanDesc = (params.description.trim() || 'Gruppo privato').slice(0, 140);
  const uniqueMembers = Array.from(new Set([params.creatorId, ...params.memberIds])).slice(0, 50);
  const convId = makeId('grp');
  const inviteCode = generateInviteCode();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', convId), {
      id: convId,
      kind: 'group',
      name: cleanName,
      description: cleanDesc,
      avatarUrl: null,
      memberIds: uniqueMembers,
      inviteCode,
      createdBy: params.creatorId,
      createdAt: serverTimestamp(),
      lastMessageAt: serverTimestamp(),
      lastMessageText: '',
      lastMessageAuthorId: '',
      messageCount: 0,
      themeId: 'ocean',
    });
    batch.set(doc(db, 'groupInvites', inviteCode), {
      conversationId: convId,
      inviteCode,
      createdBy: params.creatorId,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${convId}`);
  }

  const now = Date.now();
  return {
    id: convId,
    kind: 'group',
    name: cleanName,
    description: cleanDesc,
    avatarUrl: null,
    memberIds: uniqueMembers,
    inviteCode,
    createdBy: params.creatorId,
    createdAt: now,
    lastMessageAt: now,
    lastMessageText: '',
    lastMessageAuthorId: '',
    messageCount: 0,
    themeId: 'ocean',
  };
}

export async function joinGroupByCodeInDb(
  myUid: string,
  rawCode: string
): Promise<Conversation> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new Error('Inserisci un codice gruppo valido di 6 caratteri.');
  }

  let convId = '';
  try {
    const inviteSnap = await getDoc(doc(db, 'groupInvites', code));
    if (!inviteSnap.exists()) {
      throw new Error('Codice invito gruppo non trovato.');
    }
    convId = String(inviteSnap.data().conversationId || '');
  } catch (error) {
    if (error instanceof Error && error.message.includes('Codice invito')) throw error;
    handleFirestoreError(error, OperationType.GET, `groupInvites/${code}`);
  }

  try {
    const convRef = doc(db, 'conversations', convId);
    await updateDoc(convRef, {
      memberIds: arrayUnion(myUid),
    });
    const convSnap = await getDoc(convRef);
    if (!convSnap.exists()) {
      throw new Error('Gruppo non più disponibile.');
    }
    return mapConversation(convSnap.data(), convId);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export async function sendMessageInDb(params: {
  conversation: Conversation;
  authorId: string;
  text: string;
  imageUrl?: string | null;
  secretImage?: boolean;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  poll?: PollData | null;
  replyTo?: ReplyRef;
  storyRef?: StoryReplyRef;
}): Promise<string> {
  const cleanText = params.text.trim().slice(0, 2500);
  const safeImage =
    params.imageUrl && params.imageUrl.length <= MAX_CHAT_IMAGE_DATA_URL_LEN
      ? params.imageUrl
      : null;
  const safeAudio =
    params.audioUrl && params.audioUrl.length <= MAX_AUDIO_DATA_URL_LEN
      ? params.audioUrl
      : null;
  const safePoll: PollData | null =
    params.poll && params.poll.question.trim() && params.poll.options.length >= 2
      ? {
          question: params.poll.question.trim().slice(0, 140),
          options: params.poll.options.slice(0, 6).map((opt, idx) => ({
            id: (opt.id || `opt_${idx}`).slice(0, 32),
            text: opt.text.trim().slice(0, 60),
          })),
          votes: {},
          allowMultiple: Boolean(params.poll.allowMultiple),
        }
      : null;

  if (!cleanText && !safeImage && !safeAudio && !safePoll) {
    throw new Error('Scrivi un messaggio, allega una foto, un vocale o crea un sondaggio.');
  }

  const msgId = makeId('msg');
  const payload: Record<string, unknown> = {
    id: msgId,
    conversationId: params.conversation.id,
    authorId: params.authorId,
    text: cleanText,
    imageUrl: safeImage,
    createdAt: serverTimestamp(),
    pinned: false,
    reactions: {},
    readByUserIds: [params.authorId],
  };

  if (safeImage && params.secretImage) {
    payload.secretImage = true;
  }

  if (safeAudio) {
    payload.audioUrl = safeAudio;
    payload.audioDurationSec = Math.max(
      0,
      Math.min(60, Math.round(params.audioDurationSec || 0))
    );
  }

  if (safePoll) {
    payload.poll = safePoll;
  }

  if (params.replyTo) {
    payload.replyTo = {
      messageId: params.replyTo.messageId.slice(0, 128),
      authorName: params.replyTo.authorName.slice(0, 48),
      excerpt: params.replyTo.excerpt.slice(0, 140),
    };
  }

  if (params.storyRef) {
    const storyRefPayload: Record<string, unknown> = {
      storyId: params.storyRef.storyId.slice(0, 128),
      authorName: params.storyRef.authorName.slice(0, 48),
      previewText: params.storyRef.previewText.slice(0, 140),
    };
    if (
      params.storyRef.imageUrl &&
      params.storyRef.imageUrl.length <= MAX_STORY_IMAGE_DATA_URL_LEN
    ) {
      storyRefPayload.imageUrl = params.storyRef.imageUrl;
    }
    if (params.storyRef.gradientId) {
      storyRefPayload.gradientId = params.storyRef.gradientId.slice(0, 32);
    }
    payload.storyRef = storyRefPayload;
  }

  const previewText = (
    cleanText ||
    (safePoll
      ? `Sondaggio: ${safePoll.question}`
      : safeAudio
      ? 'Messaggio vocale'
      : safeImage && params.secretImage
      ? 'Foto segreta'
      : 'Foto')
  ).slice(0, 140);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', params.conversation.id, 'messages', msgId), payload);
    batch.update(doc(db, 'conversations', params.conversation.id), {
      lastMessageAt: serverTimestamp(),
      lastMessageText: previewText,
      lastMessageAuthorId: params.authorId,
      messageCount: increment(1),
    });

    if (params.conversation.kind === 'dm' && params.conversation.memberIds.length === 2) {
      const sortedPair = [...params.conversation.memberIds].sort();
      const pid = pairDocId(sortedPair[0], sortedPair[1]);
      batch.set(doc(db, 'chatLinks', pid), {
        userIds: sortedPair,
        conversationId: params.conversation.id,
        active: true,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return msgId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `conversations/${params.conversation.id}/messages/${msgId}`
    );
  }
}

export async function updateConversationThemeInDb(
  conversationId: string,
  themeId: ChatThemeId
): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId), {
      themeId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function votePollInDb(
  conversationId: string,
  message: Message,
  optionId: string,
  userId: string
): Promise<void> {
  if (!message.poll) return;
  const poll = message.poll;
  const nextVotes: Record<string, string[]> = {};
  for (const opt of poll.options) {
    const current = Array.isArray(poll.votes[opt.id]) ? [...poll.votes[opt.id]] : [];
    if (opt.id === optionId) {
      if (current.includes(userId)) {
        nextVotes[opt.id] = current.filter((uid) => uid !== userId);
      } else {
        nextVotes[opt.id] = [...current, userId];
      }
    } else if (!poll.allowMultiple) {
      nextVotes[opt.id] = current.filter((uid) => uid !== userId);
    } else {
      nextVotes[opt.id] = current;
    }
  }

  const nextPoll: PollData = {
    question: poll.question,
    options: poll.options,
    votes: nextVotes,
    allowMultiple: poll.allowMultiple,
  };

  const path = `conversations/${conversationId}/messages/${message.id}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', message.id), {
      poll: nextPoll,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editMessageInDb(
  conversationId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const clean = newText.trim().slice(0, 2500);
  if (!clean) return;
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: clean,
      editedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMessageInDb(
  conversation: Conversation,
  messageId: string,
  remainingMessages: Message[]
): Promise<void> {
  const lastMsg = remainingMessages[remainingMessages.length - 1];
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'conversations', conversation.id, 'messages', messageId));
    batch.update(doc(db, 'conversations', conversation.id), {
      lastMessageAt: lastMsg
        ? Timestamp.fromMillis(lastMsg.createdAt)
        : Timestamp.fromMillis(conversation.createdAt),
      lastMessageText: lastMsg
        ? (
            lastMsg.text ||
            (lastMsg.poll
              ? `Sondaggio: ${lastMsg.poll.question}`
              : lastMsg.audioUrl
              ? 'Messaggio vocale'
              : lastMsg.secretImage
              ? 'Foto segreta'
              : 'Foto')
          ).slice(0, 140)
        : '',
      lastMessageAuthorId: lastMsg ? lastMsg.authorId : '',
      messageCount: remainingMessages.length,
    });
    if (
      conversation.kind === 'dm' &&
      conversation.memberIds.length === 2 &&
      remainingMessages.length === 0
    ) {
      const sortedPair = [...conversation.memberIds].sort();
      const pid = pairDocId(sortedPair[0], sortedPair[1]);
      batch.set(doc(db, 'chatLinks', pid), {
        userIds: sortedPair,
        conversationId: conversation.id,
        active: false,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `conversations/${conversation.id}/messages/${messageId}`
    );
  }
}

export async function toggleReactionInDb(
  conversationId: string,
  message: Message,
  emoji: string,
  userId: string
): Promise<void> {
  const cleanEmoji = emoji.trim().slice(0, 8);
  if (!cleanEmoji) return;
  const nextReactions: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(message.reactions || {})) {
    if (v.length > 0) nextReactions[k] = [...v];
  }
  const existing = nextReactions[cleanEmoji] || [];
  if (existing.includes(userId)) {
    const filtered = existing.filter((id) => id !== userId);
    if (filtered.length === 0) delete nextReactions[cleanEmoji];
    else nextReactions[cleanEmoji] = filtered;
  } else {
    if (Object.keys(nextReactions).length >= 24 && !nextReactions[cleanEmoji]) return;
    nextReactions[cleanEmoji] = [...existing, userId];
  }

  const path = `conversations/${conversationId}/messages/${message.id}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', message.id), {
      reactions: nextReactions,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePinMessageInDb(
  conversationId: string,
  messageId: string,
  currentPinned: boolean
): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      pinned: !currentPinned,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markMessagesReadInDb(
  conversationId: string,
  messages: Message[],
  myUid: string
): Promise<void> {
  const unread = messages.filter(
    (m) => m.authorId !== myUid && !m.readByUserIds.includes(myUid)
  );
  if (unread.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const msg of unread.slice(-40)) {
      batch.update(doc(db, 'conversations', conversationId, 'messages', msg.id), {
        readByUserIds: arrayUnion(myUid),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `conversations/${conversationId}/messages`
    );
  }
}

export async function setTypingInDb(
  conversationId: string,
  uid: string,
  isTyping: boolean
): Promise<void> {
  const ref = doc(db, 'conversations', conversationId, 'typing', uid);
  try {
    if (isTyping) {
      await setDoc(ref, { uid, updatedAt: serverTimestamp() });
    } else {
      await deleteDoc(ref);
    }
  } catch {
    // Non-fatal ephemeral indicator
  }
}

export async function createStoryInDb(params: {
  authorId: string;
  kind: 'image' | 'text';
  imageUrl?: string | null;
  text: string;
  caption: string;
  gradientId: string;
  chattedUserIds: string[];
}): Promise<StoryItem> {
  const safeImage =
    params.kind === 'image' &&
    params.imageUrl &&
    params.imageUrl.length <= MAX_STORY_IMAGE_DATA_URL_LEN
      ? params.imageUrl
      : null;
  if (params.kind === 'image' && !safeImage) {
    throw new Error('Seleziona una foto valida per la tua storia.');
  }
  const cleanText = params.text.trim().slice(0, 220);
  if (params.kind === 'text' && !cleanText) {
    throw new Error('Scrivi un pensiero per pubblicare la storia.');
  }
  const cleanCaption = params.caption.trim().slice(0, 140);
  const cleanGradient = params.gradientId.slice(0, 32) || 'sunset';
  const audience = Array.from(new Set([params.authorId, ...params.chattedUserIds])).slice(0, 100);

  const storyId = makeId('st');
  const now = Date.now();
  const expiresAtMs = now + STORY_TTL_MS;

  try {
    await setDoc(doc(db, 'stories', storyId), {
      id: storyId,
      authorId: params.authorId,
      kind: params.kind,
      imageUrl: safeImage,
      text: cleanText,
      caption: cleanCaption,
      gradientId: cleanGradient,
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromMillis(expiresAtMs),
      viewerIds: [params.authorId],
      chattedAudienceIds: audience,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `stories/${storyId}`);
  }

  return {
    id: storyId,
    authorId: params.authorId,
    kind: params.kind,
    imageUrl: safeImage,
    text: cleanText,
    caption: cleanCaption,
    gradientId: cleanGradient,
    createdAt: now,
    expiresAt: expiresAtMs,
    viewerIds: [params.authorId],
    chattedAudienceIds: audience,
  };
}

export async function markStoryViewedInDb(storyId: string, uid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'stories', storyId), {
      viewerIds: arrayUnion(uid),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `stories/${storyId}`);
  }
}

export async function deleteStoryInDb(storyId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `stories/${storyId}`);
  }
}

export async function syncMyStoriesAudienceInDb(
  myStories: StoryItem[],
  myUid: string,
  chattedUserIds: string[]
): Promise<void> {
  const nextAudience = Array.from(new Set([myUid, ...chattedUserIds]))
    .sort()
    .slice(0, 100);
  const nextKey = nextAudience.join('|');

  const toUpdate = myStories.filter((s) => {
    const curKey = Array.from(new Set(s.chattedAudienceIds || [myUid]))
      .sort()
      .join('|');
    return curKey !== nextKey;
  });

  if (toUpdate.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const s of toUpdate.slice(0, 20)) {
      batch.update(doc(db, 'stories', s.id), {
        chattedAudienceIds: nextAudience,
      });
    }
    await batch.commit();
  } catch {
    // Non-fatal audience sync
  }
}

export async function fetchConversationMessagesOnce(
  conversationId: string,
  maxItems = 50
): Promise<Message[]> {
  try {
    const q = query(collection(db, 'conversations', conversationId, 'messages'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMessage(d.data(), d.id))
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `conversations/${conversationId}/messages`
    );
  }
}

export function mapStroke(data: DocumentData, fallbackId: string): DrawingStroke {
  const pts = Array.isArray(data.points)
    ? data.points.map((n) => Math.max(0, Math.min(1000, Math.round(Number(n) || 0))))
    : [];
  return {
    id: String(data.id || fallbackId),
    conversationId: String(data.conversationId || ''),
    authorId: String(data.authorId || ''),
    authorName: String(data.authorName || 'Amico'),
    color:
      typeof data.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.color)
        ? data.color
        : '#111827',
    width: Math.max(1, Math.min(32, Math.round(Number(data.width) || 4))),
    points: pts,
    createdAt: toMillis(data.createdAt),
  };
}

export async function addDrawingStrokeInDb(params: {
  conversationId: string;
  authorId: string;
  authorName: string;
  color: string;
  width: number;
  points: number[];
}): Promise<string> {
  const cleanPoints = params.points
    .slice(0, 300)
    .map((n) => Math.max(0, Math.min(1000, Math.round(n))));
  if (cleanPoints.length < 2) return '';
  if (cleanPoints.length % 2 !== 0) cleanPoints.pop();
  if (cleanPoints.length < 2) return '';

  const strokeId = makeId('str');
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(params.color) ? params.color : '#111827';
  const safeWidth = Math.max(1, Math.min(32, Math.round(params.width)));
  const path = `conversations/${params.conversationId}/strokes/${strokeId}`;
  try {
    await setDoc(doc(db, 'conversations', params.conversationId, 'strokes', strokeId), {
      id: strokeId,
      conversationId: params.conversationId,
      authorId: params.authorId,
      authorName: params.authorName.trim().slice(0, 48) || 'Amico',
      color: safeColor,
      width: safeWidth,
      points: cleanPoints,
      createdAt: serverTimestamp(),
    });
    return strokeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteDrawingStrokeInDb(
  conversationId: string,
  strokeId: string
): Promise<void> {
  const path = `conversations/${conversationId}/strokes/${strokeId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'strokes', strokeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearDrawingBoardInDb(
  conversationId: string,
  strokeIds: string[]
): Promise<void> {
  if (strokeIds.length === 0) return;
  const path = `conversations/${conversationId}/strokes`;
  try {
    for (let i = 0; i < strokeIds.length; i += 400) {
      const batch = writeBatch(db);
      for (const sid of strokeIds.slice(i, i + 400)) {
        batch.delete(doc(db, 'conversations', conversationId, 'strokes', sid));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
