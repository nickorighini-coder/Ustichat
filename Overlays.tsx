import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  Link2,
  Loader2,
  LogOut,
  Mail,
  Palette,
  Pin,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ACCENT_COLORS,
  CHAT_THEMES,
  MAX_AVATAR_DATA_URL_LEN,
  fileToOptimizedDataUrl,
  getChatTheme,
} from '../lib/ui';
import {
  addFriendByEmail,
  createGroupConversationInDb,
  joinGroupByCodeInDb,
  updateMyProfile,
} from '../lib/ustichatDb';
import type {
  AuthUser,
  ChatThemeId,
  Conversation,
  Message,
  PublicUser,
} from '../types/ustichat';
import { Avatar } from './Avatar';

interface ProfileEditorProps {
  me: AuthUser;
  storyCount: number;
  friendCount: number;
  onUpdated: (user: AuthUser) => void;
  onLogout: () => void;
  onClose?: () => void;
}

export function ProfileEditor({
  me,
  storyCount,
  friendCount,
  onUpdated,
  onLogout,
  onClose,
}: ProfileEditorProps) {
  const [displayName, setDisplayName] = useState(me.displayName);
  const [bio, setBio] = useState(me.bio);
  const [statusMood, setStatusMood] = useState(me.statusMood);
  const [accentColor, setAccentColor] = useState(me.accentColor);
  const [previewAvatar, setPreviewAvatar] = useState<string | null>(me.avatarUrl);
  const [newAvatarDataUrl, setNewAvatarDataUrl] = useState<string | null>(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);

  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(me.displayName);
    setBio(me.bio);
    setStatusMood(me.statusMood);
    setAccentColor(me.accentColor);
    setPreviewAvatar(me.avatarUrl);
  }, [me]);

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const optimized = await fileToOptimizedDataUrl(
        file,
        256,
        0.72,
        MAX_AVATAR_DATA_URL_LEN
      );
      setNewAvatarDataUrl(optimized);
      setPreviewAvatar(optimized);
      setRemoveAvatar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Foto non valida.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedOk(false);
    try {
      const nextAvatar = removeAvatar ? null : newAvatarDataUrl || me.avatarUrl;
      const updated = await updateMyProfile(me, {
        displayName,
        bio,
        statusMood,
        accentColor,
        avatarUrl: nextAvatar,
      });
      onUpdated(updated);
      setNewAvatarDataUrl(null);
      setRemoveAvatar(false);
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore salvataggio profilo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center text-center">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          aria-label="Cambia foto profilo"
          className="group relative rounded-full transition-transform active:scale-95"
        >
          <Avatar
            name={displayName || me.displayName}
            src={previewAvatar}
            color={accentColor}
            size="2xl"
          />
          <span className="absolute right-0 bottom-0 flex h-9 w-9 items-center justify-center rounded-full bg-[#0066FF] text-white ring-3 ring-white transition-transform group-hover:scale-105 dark:ring-[#11151E]">
            <Camera className="h-4 w-4" />
          </span>
        </button>

        <h3 className="mt-3 font-display text-xl font-bold text-slate-900 dark:text-white">
          {me.displayName}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          @{me.username} · {me.email}
        </p>

        <div className="mt-4 flex items-center gap-6">
          <div>
            <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {friendCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Amici</div>
          </div>
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-800" />
          <div>
            <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {storyCount}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Storie</div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="h-9 rounded-full bg-[#0066FF]/10 px-4 text-xs font-semibold text-[#0066FF] hover:bg-[#0066FF]/15"
        >
          Carica foto profilo
        </button>
        {previewAvatar ? (
          <button
            type="button"
            onClick={() => {
              setPreviewAvatar(null);
              setNewAvatarDataUrl(null);
              setRemoveAvatar(true);
            }}
            className="h-9 rounded-full border border-slate-200 px-3.5 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Rimuovi
          </button>
        ) : null}
      </div>

      {!previewAvatar ? (
        <div className="flex justify-center gap-2.5">
          {ACCENT_COLORS.map((hex) => (
            <button
              key={hex}
              type="button"
              aria-label={`Colore ${hex}`}
              onClick={() => setAccentColor(hex)}
              style={{ backgroundColor: hex }}
              className={`h-7 w-7 rounded-full transition-transform ${
                accentColor === hex
                  ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#11151E]'
                  : 'opacity-80 hover:opacity-100'
              }`}
            />
          ))}
        </div>
      ) : null}

      <form onSubmit={handleSave} className="space-y-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
            Nome visualizzato
          </label>
          <input
            type="text"
            required
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="mt-1 min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
            Stato breve
          </label>
          <input
            type="text"
            maxLength={32}
            value={statusMood}
            onChange={(e) => setStatusMood(e.target.value)}
            placeholder="es. Disponibile, Fuori, In giro"
            className="mt-1 min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
          />
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Visibile solo alle persone con cui hai iniziato a chattare
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
            Bio
          </label>
          <textarea
            rows={2}
            maxLength={140}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Scrivi qualcosa su di te..."
            className="mt-1 w-full resize-none rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-[15px] text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
          />
        </div>

        {error ? (
          <p className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
            {error}
          </p>
        ) : null}

        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0066FF] px-4 text-sm font-semibold text-white hover:bg-[#0052CC] disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : savedOk ? (
              <>
                <Check className="h-4 w-4" />
                <span>Salvato</span>
              </>
            ) : (
              <span>Salva profilo</span>
            )}
          </button>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-2xl border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Chiudi
            </button>
          ) : null}
        </div>
      </form>

      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <button
          type="button"
          onClick={onLogout}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-50 text-sm font-semibold text-rose-600 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
        >
          <LogOut className="h-4 w-4" />
          <span>Esci dall&apos;account</span>
        </button>
      </div>
    </div>
  );
}

interface AddFriendResult {
  friend: PublicUser;
  conversation: Conversation;
}

interface NewChatModalProps {
  isOpen: boolean;
  initialTab?: 'email' | 'group' | 'code';
  me: AuthUser;
  friends: PublicUser[];
  activeLinkPeerIds: Set<string>;
  onClose: () => void;
  onFriendAdded: (res: AddFriendResult) => void;
  onGroupCreated: (conv: Conversation) => void;
}

export function NewChatModal({
  isOpen,
  initialTab = 'email',
  me,
  friends,
  activeLinkPeerIds,
  onClose,
  onFriendAdded,
  onGroupCreated,
}: NewChatModalProps) {
  const [tab, setTab] = useState<'email' | 'group' | 'code'>(initialTab);
  const [email, setEmail] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFoundInvite, setNotFoundInvite] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setError(null);
      setNotFoundInvite(false);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAddByEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) return;
    setSubmitting(true);
    setError(null);
    setNotFoundInvite(false);
    try {
      const res = await addFriendByEmail(me, cleaned, activeLinkPeerIds);
      onFriendAdded(res);
      setEmail('');
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore ricerca email.';
      setError(msg);
      if (msg.toLowerCase().includes('nessun amico')) {
        setNotFoundInvite(true);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (groupName.trim().length < 2) return;
    setSubmitting(true);
    setError(null);
    try {
      const conv = await createGroupConversationInDb({
        creatorId: me.id,
        name: groupName.trim(),
        description: groupDesc.trim(),
        memberIds: selectedIds,
      });
      onGroupCreated(conv);
      setGroupName('');
      setGroupDesc('');
      setSelectedIds([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore creazione gruppo.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inviteCode.trim().length < 4) return;
    setSubmitting(true);
    setError(null);
    try {
      const conv = await joinGroupByCodeInDb(me.id, inviteCode);
      onGroupCreated(conv);
      setInviteCode('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Codice non trovato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl sm:max-w-md sm:rounded-[28px] dark:border-slate-800 dark:bg-[#11151E]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between px-5 pt-4 pb-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Nuova chat
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="px-5 pb-4">
          <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/90">
            {(
              [
                { id: 'email', label: 'Per email' },
                { id: 'group', label: 'Gruppo' },
                { id: 'code', label: 'Codice' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                  setNotFoundInvite(false);
                }}
                className={`min-h-[38px] rounded-xl text-xs font-semibold transition-all ${
                  tab === t.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2230] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 pb-6">
          {tab === 'email' ? (
            <form onSubmit={handleAddByEmail} className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Scrivi l&apos;email di un tuo amico già registrato su UstiChat: lo aggiungiamo subito e apriamo la chat privata.
              </p>

              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoFocus
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="amico@gmail.com"
                  className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 pr-3.5 pl-10 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {error ? (
                <div className="space-y-2.5 rounded-2xl bg-rose-50 p-3.5 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
                  <p>{error}</p>
                  {notFoundInvite ? (
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-semibold text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-500" />
                          <span>Link copiato!</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Copia link per invitarlo</span>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={submitting || !email.trim()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0066FF] text-sm font-semibold text-white hover:bg-[#0052CC] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    <span>Aggiungi e scrivi</span>
                  </>
                )}
              </button>
            </form>
          ) : tab === 'group' ? (
            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Nome del gruppo
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={42}
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="es. Uscita sabato, Vacanza..."
                  className="mt-1 min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Descrizione (opzionale)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={groupDesc}
                  onChange={(e) => setGroupDesc(e.target.value)}
                  placeholder="Di cosa parlate qui?"
                  className="mt-1 min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {friends.length > 0 ? (
                <div>
                  <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Scegli amici ({selectedIds.length})
                  </span>
                  <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto">
                    {friends.map((f) => {
                      const checked = selectedIds.includes(f.id);
                      return (
                        <li key={f.id}>
                          <button
                            type="button"
                            onClick={() => toggleMember(f.id)}
                            className={`flex min-h-[50px] w-full items-center justify-between gap-3 rounded-2xl px-2.5 py-1.5 text-left transition-colors ${
                              checked
                                ? 'bg-[#0066FF]/10'
                                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar name={f.displayName} src={f.avatarUrl} color={f.accentColor} size="sm" />
                              <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                                {f.displayName}
                              </span>
                            </div>
                            <div
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                                checked
                                  ? 'border-[#0066FF] bg-[#0066FF] text-white'
                                  : 'border-slate-300 dark:border-slate-600'
                              }`}
                            >
                              {checked ? <Check className="h-3.5 w-3.5" /> : null}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <p className="rounded-2xl bg-slate-50 px-3.5 py-3 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                  Puoi creare il gruppo anche adesso e invitare gli amici con il codice del gruppo.
                </p>
              )}

              {error ? <p className="text-xs text-rose-600">{error}</p> : null}

              <button
                type="submit"
                disabled={submitting || groupName.trim().length < 2}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0066FF] text-sm font-semibold text-white hover:bg-[#0052CC] disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Users className="h-4 w-4" />}
                <span>Crea gruppo</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoinCode} className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Inserisci il codice a 6 caratteri del gruppo creato da un tuo amico.
              </p>
              <input
                type="text"
                autoFocus
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="ES. A1B2C3"
                maxLength={10}
                className="min-h-[52px] w-full rounded-2xl border border-slate-200 bg-slate-50 text-center font-mono text-lg font-bold tracking-widest uppercase text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
              />
              {error ? <p className="text-xs text-rose-600">{error}</p> : null}
              <button
                type="submit"
                disabled={submitting || inviteCode.trim().length < 4}
                className="flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-[#0066FF] text-sm font-semibold text-white hover:bg-[#0052CC] disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Entra nel gruppo'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

interface InfoDrawerProps {
  isOpen: boolean;
  conversation: Conversation;
  messages: Message[];
  currentUserId: string;
  usersById: Map<string, PublicUser>;
  onlineUserIds: Set<string>;
  onClose: () => void;
  onOpenDm: (targetUserId: string) => void;
  onOpenLightbox: (url: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  onUnpinMessage?: (messageId: string) => void;
  onChangeTheme?: (themeId: ChatThemeId) => void;
}

export function InfoDrawer({
  isOpen,
  conversation,
  messages,
  currentUserId,
  usersById,
  onlineUserIds,
  onClose,
  onOpenDm,
  onOpenLightbox,
  onJumpToMessage,
  onUnpinMessage,
  onChangeTheme,
}: InfoDrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const peer =
    conversation.kind === 'dm'
      ? usersById.get(conversation.memberIds.find((id) => id !== currentUserId) || '')
      : undefined;

  const photos = messages.filter((m) => Boolean(m.imageUrl));
  const pinnedMessages = messages.filter((m) => Boolean(m.pinned));
  const members = conversation.memberIds
    .map((id) => usersById.get(id))
    .filter((u): u is PublicUser => Boolean(u));

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(conversation.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px] xl:static xl:z-auto xl:bg-transparent xl:backdrop-blur-none"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[320px] flex-col border-l border-slate-200/80 bg-white shadow-xl xl:shadow-none dark:border-slate-800 dark:bg-[#11151E]"
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200/80 px-5 dark:border-slate-800">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {conversation.kind === 'dm' ? 'Profilo' : 'Info gruppo'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi pannello"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-5">
          {conversation.kind === 'dm' && peer ? (
            <div className="text-center">
              <div className="mx-auto flex justify-center">
                <Avatar
                  name={peer.displayName}
                  src={peer.avatarUrl}
                  color={peer.accentColor}
                  size="2xl"
                  isOnline={onlineUserIds.has(peer.id)}
                />
              </div>
              <h4 className="mt-3 font-display text-lg font-bold text-slate-900 dark:text-white">
                {peer.displayName}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                @{peer.username}
                {peer.statusMood ? ` · ${peer.statusMood}` : ''}
              </p>
              {peer.bio ? (
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {peer.bio}
                </p>
              ) : null}
            </div>
          ) : (
            <div>
              <div className="flex items-center gap-3">
                <Avatar name={conversation.name} src={conversation.avatarUrl} color="#0066FF" size="lg" />
                <div className="min-w-0">
                  <h4 className="truncate font-display text-base font-bold text-slate-900 dark:text-white">
                    {conversation.name}
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {members.length} {members.length === 1 ? 'partecipante' : 'partecipanti'}
                  </p>
                </div>
              </div>
              {conversation.description ? (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
                  {conversation.description}
                </p>
              ) : null}

              <div className="mt-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700/80 dark:bg-slate-900">
                <div>
                  <div className="text-[10px] font-medium text-slate-500">Codice invito gruppo</div>
                  <div className="font-mono text-sm font-bold tracking-wider text-slate-900 dark:text-white">
                    {conversation.inviteCode}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex h-8 items-center gap-1 rounded-xl bg-white px-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copiato' : 'Copia'}</span>
                </button>
              </div>

              <div className="mt-5">
                <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Partecipanti
                </h5>
                <ul className="mt-2 space-y-2">
                  {members.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar
                          name={m.displayName}
                          src={m.avatarUrl}
                          color={m.accentColor}
                          size="xs"
                          isOnline={onlineUserIds.has(m.id)}
                        />
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {m.displayName}
                          {m.id === currentUserId ? ' (tu)' : ''}
                        </span>
                      </div>
                      {m.id !== currentUserId ? (
                        <button
                          type="button"
                          onClick={() => {
                            onOpenDm(m.id);
                            onClose();
                          }}
                          className="text-xs font-semibold text-[#0066FF] hover:underline"
                        >
                          Scrivi
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {onChangeTheme ? (
            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Palette className="h-3.5 w-3.5" style={{ color: getChatTheme(conversation.themeId).accentHex }} />
                <span>Stile della chat</span>
              </h5>
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                {CHAT_THEMES.map((preset) => {
                  const active = getChatTheme(conversation.themeId).id === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeTheme(preset.id)}
                      className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-all ${
                        active
                          ? 'border-slate-300 bg-slate-100 text-slate-900 dark:border-white/25 dark:bg-white/[0.08] dark:text-white'
                          : 'border-slate-200/70 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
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

          {pinnedMessages.length > 0 ? (
            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Pin className="h-3.5 w-3.5 text-[#0066FF]" />
                <span>Messaggi fissati ({pinnedMessages.length})</span>
              </h5>
              <ul className="mt-2.5 space-y-2">
                {pinnedMessages.map((pm) => {
                  const author = usersById.get(pm.authorId);
                  return (
                    <li
                      key={pm.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-slate-200/80 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToMessage?.(pm.id);
                          onClose();
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-[11px] font-semibold text-[#0066FF] dark:text-sky-400">
                          {author?.displayName || 'Amico'}
                        </div>
                        <p className="line-clamp-2 text-xs text-slate-700 dark:text-slate-300">
                          {pm.text ||
                            (pm.poll
                              ? `Sondaggio: ${pm.poll.question}`
                              : pm.audioUrl
                              ? 'Messaggio vocale'
                              : pm.secretImage
                              ? 'Foto segreta'
                              : 'Foto condivisa')}
                        </p>
                      </button>
                      {onUnpinMessage ? (
                        <button
                          type="button"
                          onClick={() => onUnpinMessage(pm.id)}
                          aria-label="Rimuovi fissaggio"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
            <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Foto condivise ({photos.length})
            </h5>
            {photos.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                Nessuna foto ancora.
              </p>
            ) : (
              <div className="mt-3 grid grid-cols-3 gap-1.5">
                {photos.map((p) =>
                  p.secretImage ? (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onJumpToMessage?.(p.id);
                        onClose();
                      }}
                      title="Foto segreta — gratta nella chat per scoprirla"
                      className="flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-200 via-slate-100 to-slate-300 text-slate-600 dark:border-slate-700 dark:from-slate-700 dark:via-slate-800 dark:to-slate-900 dark:text-slate-300"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span className="text-[9px] font-bold">Segreta</span>
                    </button>
                  ) : (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onOpenLightbox(p.imageUrl!)}
                      className="aspect-square overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                    >
                      <img src={p.imageUrl!} alt="Foto" className="h-full w-full object-cover" />
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

export function Lightbox({
  url,
  onClose,
}: {
  url: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!url) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [url, onClose]);

  if (!url) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/92 p-4 backdrop-blur-sm"
    >
      <div className="mb-3 flex w-full max-w-4xl justify-end gap-2">
        <a
          href={url}
          download="ustichat-foto.jpg"
          onClick={(e) => e.stopPropagation()}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25"
        >
          <Download className="h-4 w-4" />
          <span>Scarica</span>
        </a>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
      <img
        src={url}
        alt="Anteprima foto"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
      />
    </div>
  );
}
