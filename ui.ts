export const ACCENT_COLORS = [
  '#0066FF',
  '#E11D48',
  '#0D9488',
  '#D97706',
  '#4F46E5',
  '#111827',
] as const;

export const STORY_GRADIENTS: Array<{
  id: string;
  label: string;
  className: string;
  css: string;
}> = [
  {
    id: 'sunset',
    label: 'Tramonto',
    className: 'bg-gradient-to-br from-rose-500 via-orange-500 to-amber-400',
    css: 'linear-gradient(135deg, #f43f5e 0%, #f97316 55%, #fbbf24 100%)',
  },
  {
    id: 'mediterranean',
    label: 'Mare',
    className: 'bg-gradient-to-br from-blue-600 via-sky-500 to-teal-400',
    css: 'linear-gradient(135deg, #2563eb 0%, #0ea5e9 55%, #2dd4bf 100%)',
  },
  {
    id: 'cobalt',
    label: 'Notte',
    className: 'bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-700',
    css: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #4338ca 100%)',
  },
  {
    id: 'citrus',
    label: 'Estate',
    className: 'bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-500',
    css: 'linear-gradient(135deg, #10b981 0%, #14b8a6 55%, #06b6d4 100%)',
  },
  {
    id: 'berry',
    label: 'Sera',
    className: 'bg-gradient-to-br from-pink-600 via-rose-500 to-indigo-600',
    css: 'linear-gradient(135deg, #db2777 0%, #f43f5e 52%, #4f46e5 100%)',
  },
];

export const MAX_AVATAR_DATA_URL_LEN = 220_000;
export const MAX_CHAT_IMAGE_DATA_URL_LEN = 550_000;
export const MAX_STORY_IMAGE_DATA_URL_LEN = 650_000;
export const MAX_AUDIO_DATA_URL_LEN = 320_000;
export const MAX_VOICE_SECONDS = 45;

export interface ChatThemePreset {
  id: 'ocean' | 'sunset' | 'emerald' | 'violet' | 'rose' | 'graphite';
  label: string;
  swatch: string;
  bubbleHex: string;
  accentHex: string;
  canvasLight: string;
  canvasDark: string;
  dotLight: string;
  dotDark: string;
}

export const CHAT_THEMES: ChatThemePreset[] = [
  {
    id: 'ocean',
    label: 'Oceano',
    swatch: '#0066FF',
    bubbleHex: '#0066FF',
    accentHex: '#0066FF',
    canvasLight: '#F2F4F8',
    canvasDark: '#05070B',
    dotLight: 'rgba(0, 102, 255, 0.065)',
    dotDark: 'rgba(96, 165, 250, 0.08)',
  },
  {
    id: 'sunset',
    label: 'Tramonto',
    swatch: 'linear-gradient(135deg, #f43f5e, #f97316)',
    bubbleHex: '#EA580C',
    accentHex: '#EA580C',
    canvasLight: '#FFF5F0',
    canvasDark: '#120A07',
    dotLight: 'rgba(234, 88, 12, 0.085)',
    dotDark: 'rgba(251, 146, 60, 0.09)',
  },
  {
    id: 'emerald',
    label: 'Smeraldo',
    swatch: 'linear-gradient(135deg, #10b981, #0d9488)',
    bubbleHex: '#059669',
    accentHex: '#059669',
    canvasLight: '#F0FAF6',
    canvasDark: '#06110D',
    dotLight: 'rgba(5, 150, 105, 0.08)',
    dotDark: 'rgba(52, 211, 153, 0.08)',
  },
  {
    id: 'violet',
    label: 'Viola',
    swatch: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
    bubbleHex: '#6D28D9',
    accentHex: '#7C3AED',
    canvasLight: '#F5F2FF',
    canvasDark: '#0C0816',
    dotLight: 'rgba(109, 40, 217, 0.08)',
    dotDark: 'rgba(167, 139, 250, 0.09)',
  },
  {
    id: 'rose',
    label: 'Rosa',
    swatch: 'linear-gradient(135deg, #ec4899, #e11d48)',
    bubbleHex: '#E11D48',
    accentHex: '#E11D48',
    canvasLight: '#FFF1F5',
    canvasDark: '#14080D',
    dotLight: 'rgba(225, 29, 72, 0.08)',
    dotDark: 'rgba(251, 113, 133, 0.09)',
  },
  {
    id: 'graphite',
    label: 'Grafite',
    swatch: '#27272A',
    bubbleHex: '#18181B',
    accentHex: '#52525B',
    canvasLight: '#F4F4F5',
    canvasDark: '#09090B',
    dotLight: 'rgba(24, 24, 27, 0.065)',
    dotDark: 'rgba(161, 161, 170, 0.08)',
  },
];

export function getChatTheme(id: string | null | undefined): ChatThemePreset {
  return CHAT_THEMES.find((t) => t.id === id) || CHAT_THEMES[0];
}

export function formatDurationSec(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function getStoryGradient(id: string | null | undefined): string {
  return (
    STORY_GRADIENTS.find((g) => g.id === id)?.css ||
    STORY_GRADIENTS[0].css
  );
}

export const QUICK_REACTIONS = ['❤️', '😂', '🔥', '👍', '😍', '😮'] as const;

export const COMPOSER_EMOJIS = [
  '😄', '😂', '🥰', '😍', '🔥', '❤️', '🙌', '👏',
  '👍', '✨', '🎉', '😎', '🤩', '☕', '🌊', '🍕',
  '🚀', '👀', '💯', '🤝',
] as const;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function formatTime(ts: number): string {
  return new Intl.DateTimeFormat('it-IT', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

export function formatRelativeShort(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'adesso';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} min fa`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} h fa`;
  return new Intl.DateTimeFormat('it-IT', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(ts));
}

export function formatDayLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterdayStart = todayStart - 86_400_000;
  const targetStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (targetStart === todayStart) return 'Oggi';
  if (targetStart === yesterdayStart) return 'Ieri';
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d);
}

export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

/**
 * Downscales and compresses an image so it persists cleanly inside Firestore
 * documents within our security rule limits.
 */
export async function fileToOptimizedDataUrl(
  file: File,
  maxDimension = 900,
  quality = 0.72,
  maxChars = MAX_CHAT_IMAGE_DATA_URL_LEN
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Seleziona un file immagine valido (JPG, PNG, WebP o GIF).');
  }
  if (file.type === 'image/gif') {
    if (file.size > 380 * 1024) {
      throw new Error('GIF troppo grande per il cloud (usa JPG, PNG, WebP o una GIF sotto 380 KB).');
    }
    const raw = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Impossibile leggere il file.'));
      reader.readAsDataURL(file);
    });
    if (raw.length > maxChars) {
      throw new Error('GIF troppo pesante. Prova con una foto JPG, PNG o WebP.');
    }
    return raw;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere la foto selezionata.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato immagine non supportato.'));
      img.onload = () => {
        let dim = maxDimension;
        let q = quality;
        let out = '';

        for (let attempt = 0; attempt < 5; attempt++) {
          let { width, height } = img;
          if (width > dim || height > dim) {
            if (width >= height) {
              height = Math.max(1, Math.round((height * dim) / width));
              width = dim;
            } else {
              width = Math.max(1, Math.round((width * dim) / height));
              height = dim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Impossibile elaborare la foto sul dispositivo.'));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          out = canvas.toDataURL('image/jpeg', q);
          if (out.length <= maxChars) {
            resolve(out);
            return;
          }
          dim = Math.round(dim * 0.78);
          q = Math.max(0.45, q - 0.1);
        }

        reject(new Error('Foto troppo grande. Scegli un’immagine più leggera.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizeUsername(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 24);
}
