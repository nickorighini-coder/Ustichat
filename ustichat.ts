export type ChatThemeId = 'ocean' | 'sunset' | 'emerald' | 'violet' | 'rose' | 'graphite';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  statusMood: string;
  avatarUrl: string | null;
  accentColor: string;
  createdAt: number;
  lastSeenAt: number;
}

export interface AuthUser extends PublicUser {
  email: string;
  friendIds: string[];
}

export interface Conversation {
  id: string;
  kind: 'dm' | 'group';
  name: string;
  description: string;
  avatarUrl: string | null;
  memberIds: string[];
  inviteCode: string;
  createdAt: number;
  createdBy: string;
  lastMessageAt: number;
  lastMessageText: string;
  lastMessageAuthorId: string;
  messageCount: number;
  themeId: ChatThemeId;
}

export interface ReplyRef {
  messageId: string;
  authorName: string;
  excerpt: string;
}

export interface StoryReplyRef {
  storyId: string;
  authorName: string;
  previewText: string;
  imageUrl?: string | null;
  gradientId?: string | null;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollData {
  question: string;
  options: PollOption[];
  votes: Record<string, string[]>;
  allowMultiple: boolean;
}

export interface Message {
  id: string;
  tempId?: string;
  conversationId: string;
  authorId: string;
  text: string;
  imageUrl: string | null;
  secretImage?: boolean;
  audioUrl?: string | null;
  audioDurationSec?: number | null;
  poll?: PollData | null;
  createdAt: number;
  editedAt?: number;
  pinned?: boolean;
  replyTo?: ReplyRef;
  storyRef?: StoryReplyRef;
  reactions: Record<string, string[]>;
  readByUserIds: string[];
}

export interface StoryItem {
  id: string;
  authorId: string;
  kind: 'image' | 'text';
  imageUrl: string | null;
  text: string;
  caption: string;
  gradientId: string;
  createdAt: number;
  expiresAt: number;
  viewerIds: string[];
  chattedAudienceIds: string[];
}

export interface TypingUser {
  conversationId: string;
  userId: string;
}

export interface DrawingStroke {
  id: string;
  conversationId: string;
  authorId: string;
  authorName: string;
  color: string;
  width: number;
  points: number[];
  createdAt: number;
}
