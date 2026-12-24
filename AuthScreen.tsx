import { useEffect, useRef, useState } from 'react';
import { signInWithPopup, type User as FirebaseUser } from 'firebase/auth';
import {
  ArrowRight,
  Camera,
  Cloud,
  Loader2,
  LogOut,
  MessageCircle,
  Moon,
  Sun,
  User,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import {
  ACCENT_COLORS,
  MAX_AVATAR_DATA_URL_LEN,
  fileToOptimizedDataUrl,
  getInitials,
  sanitizeUsername,
} from '../lib/ui';
import { completeUserOnboarding } from '../lib/ustichatDb';
import type { AuthUser } from '../types/ustichat';

interface AuthScreenProps {
  isDark: boolean;
  notice?: string | null;
  onboardingUser?: FirebaseUser | null;
  onToggleTheme: () => void;
  onProfileReady: (user: AuthUser) => void;
  onSignOutOnboarding?: () => void;
}

function suggestUsername(user: FirebaseUser): string {
  const fromEmail = (user.email || '').split('@')[0] || '';
  const cleaned = sanitizeUsername(fromEmail);
  if (cleaned.length >= 3) return cleaned;
  const fromName = sanitizeUsername(user.displayName || '');
  if (fromName.length >= 3) return fromName;
  return `amico${Math.floor(100 + Math.random() * 899)}`;
}

export function AuthScreen({
  isDark,
  notice,
  onboardingUser = null,
  onToggleTheme,
  onProfileReady,
  onSignOutOnboarding,
}: AuthScreenProps) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState<string>(ACCENT_COLORS[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!onboardingUser) return;
    setUsername(suggestUsername(onboardingUser));
    setDisplayName((onboardingUser.displayName || '').slice(0, 40));
    setAvatarUrl(onboardingUser.photoURL || null);
    setError(null);
  }, [onboardingUser]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError(null);
      } else if (code === 'auth/popup-blocked') {
        setError('Il browser ha bloccato la finestra di accesso. Consenti i popup e riprova.');
      } else {
        setError('Accesso con Google non riuscito. Riprova tra un attimo.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePhotoPick = async (file: File) => {
    setError(null);
    try {
      const optimized = await fileToOptimizedDataUrl(
        file,
        256,
        0.72,
        MAX_AVATAR_DATA_URL_LEN
      );
      setAvatarUrl(optimized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento foto.');
    }
  };

  const handleFinishOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onboardingUser) return;
    const email = onboardingUser.email || '';
    if (!email) {
      setError('Account Google senza email verificata.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const profile = await completeUserOnboarding({
        uid: onboardingUser.uid,
        email,
        username,
        displayName,
        avatarUrl,
        accentColor,
      });
      onProfileReady(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile creare il profilo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-hidden bg-[#F2F4F8] px-4 py-8 text-slate-900 dark:bg-[#05070B] dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,rgba(0,102,255,0.16),transparent)] dark:bg-[radial-gradient(ellipse_75%_55%_at_50%_-10%,rgba(0,102,255,0.24),transparent)]"
      />

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={isDark ? 'Passa al tema chiaro' : 'Passa al tema scuro'}
        className="fixed top-4 right-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-600 shadow-xs backdrop-blur-md transition-colors hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/85 dark:text-slate-300"
      >
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <div className="relative z-10 w-full max-w-[400px]">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-[22px] bg-[#0066FF] text-white shadow-[0_12px_28px_-8px_rgba(0,102,255,0.55)]">
            <MessageCircle className="h-8 w-8 fill-white/15" strokeWidth={2.2} />
          </div>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            ustichat
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {onboardingUser
              ? 'Completa il tuo profilo per iniziare'
              : 'Chat private, gruppi e storie con i tuoi amici'}
          </p>
        </div>

        <div className="rounded-[28px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_20px_50px_-24px_rgba(15,23,42,0.22)] backdrop-blur-xl sm:p-6 dark:border-slate-800/90 dark:bg-[#11151E]/95 dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)]">
          {notice ? (
            <div
              role="status"
              className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              {notice}
            </div>
          ) : null}

          {!onboardingUser ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-slate-50 p-4 text-center dark:bg-slate-900/70">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#0066FF]/12 text-[#0066FF]">
                  <Cloud className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Tutte le chat salvate nel cloud
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Accedi una sola volta con Google: resti sempre dentro e ritrovi messaggi, foto e storie ogni volta che rientri.
                </p>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {error}
                </div>
              ) : null}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-[#0066FF] px-5 text-[15px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(0,102,255,0.55)] transition-all hover:bg-[#0052CC] active:scale-[0.985] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#0066FF]">
                      G
                    </span>
                    <span>Continua con Google</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <form onSubmit={handleFinishOnboarding} className="space-y-4">
              <div className="flex flex-col items-center pb-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePhotoPick(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Carica foto profilo"
                  className="group relative flex h-22 w-22 items-center justify-center rounded-full shadow-md transition-transform active:scale-95"
                  style={!avatarUrl ? { backgroundColor: accentColor } : undefined}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt="La tua foto"
                      referrerPolicy="no-referrer"
                      className="h-full w-full rounded-full object-cover ring-2 ring-white dark:ring-[#11151E]"
                    />
                  ) : (
                    <span className="font-display text-2xl font-bold text-white select-none">
                      {displayName || username ? getInitials(displayName || username) : 'UC'}
                    </span>
                  )}
                  <span className="absolute right-0 bottom-0 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-white ring-2 ring-white dark:bg-white dark:text-slate-900 dark:ring-[#11151E]">
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                </button>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-[#0066FF] hover:underline"
                  >
                    {avatarUrl ? 'Cambia foto' : 'Aggiungi foto profilo'}
                  </button>
                  {!avatarUrl ? (
                    <div className="flex items-center gap-1.5 pl-1">
                      {ACCENT_COLORS.slice(0, 5).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Colore ${hex}`}
                          onClick={() => setAccentColor(hex)}
                          style={{ backgroundColor: hex }}
                          className={`h-4 w-4 rounded-full transition-transform ${
                            accentColor === hex
                              ? 'scale-125 ring-2 ring-slate-900 ring-offset-1 dark:ring-white dark:ring-offset-[#11151E]'
                              : 'opacity-70 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAvatarUrl(null)}
                      className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      Rimuovi
                    </button>
                  )}
                </div>

                <p className="mt-2 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {onboardingUser.email}
                </p>
              </div>

              <div className="space-y-3">
                <div className="relative">
                  <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 font-mono text-sm text-slate-400">
                    @
                  </span>
                  <input
                    id="onb-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={24}
                    aria-label="Username"
                    value={username}
                    onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                    placeholder="username"
                    className="min-h-[48px] w-full rounded-2xl border border-slate-200/90 bg-slate-50 pr-3 pl-8 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-white dark:focus:border-[#0066FF] dark:focus:bg-[#171C28]"
                  />
                </div>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="onb-display-name"
                    type="text"
                    required
                    maxLength={40}
                    aria-label="Nome"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Il tuo nome"
                    className="min-h-[48px] w-full rounded-2xl border border-slate-200/90 bg-slate-50 pr-3 pl-10 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-white dark:focus:border-[#0066FF] dark:focus:bg-[#171C28]"
                  />
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200"
                >
                  {error}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0066FF] px-5 text-[15px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(0,102,255,0.55)] transition-all hover:bg-[#0052CC] active:scale-[0.985] disabled:opacity-60"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <span>Inizia su UstiChat</span>
                    <ArrowRight className="h-4.5 w-4.5" />
                  </>
                )}
              </button>

              {onSignOutOnboarding ? (
                <button
                  type="button"
                  onClick={onSignOutOnboarding}
                  className="flex w-full items-center justify-center gap-1.5 pt-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Usa un altro account Google</span>
                </button>
              ) : null}
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          Solo amici veri: aggiungi chi vuoi usando la sua email.
        </p>
      </div>
    </div>
  );
}
