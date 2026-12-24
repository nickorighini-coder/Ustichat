import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Send, Type, X } from 'lucide-react';
import {
  MAX_STORY_IMAGE_DATA_URL_LEN,
  STORY_GRADIENTS,
  fileToOptimizedDataUrl,
  getStoryGradient,
} from '../lib/ui';
import { createStoryInDb } from '../lib/ustichatDb';
import type { StoryItem } from '../types/ustichat';

interface StoryCreatorModalProps {
  isOpen: boolean;
  currentUserId: string;
  chattedUserIds: string[];
  onClose: () => void;
  onCreated: (story: StoryItem) => void;
}

export function StoryCreatorModal({
  isOpen,
  currentUserId,
  chattedUserIds,
  onClose,
  onCreated,
}: StoryCreatorModalProps) {
  const [kind, setKind] = useState<'image' | 'text'>('image');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [text, setText] = useState('');
  const [gradientId, setGradientId] = useState<string>(STORY_GRADIENTS[0].id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setImageDataUrl(null);
    setCaption('');
    setText('');
    setError(null);
    setSubmitting(false);
    onClose();
  };

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const optimized = await fileToOptimizedDataUrl(
        file,
        960,
        0.72,
        MAX_STORY_IMAGE_DATA_URL_LEN
      );
      setImageDataUrl(optimized);
      setKind('image');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossibile caricare la foto.');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (kind === 'image' && !imageDataUrl) {
      setError('Seleziona una foto dal dispositivo oppure passa a "Storia testo".');
      return;
    }
    if (kind === 'text' && !text.trim()) {
      setError('Scrivi un pensiero da pubblicare.');
      return;
    }

    setSubmitting(true);
    try {
      const story = await createStoryInDb({
        authorId: currentUserId,
        kind,
        imageUrl: kind === 'image' ? imageDataUrl : null,
        caption: caption.trim(),
        text: text.trim(),
        gradientId,
        chattedUserIds,
      });
      onCreated(story);
      resetAndClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore durante la pubblicazione.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={resetAndClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="story-creator-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white shadow-2xl sm:max-w-lg sm:rounded-3xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div>
            <h2
              id="story-creator-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Nuova storia
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Visibile per 24 ore solo a chi hai iniziato a chattare
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Chiudi"
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setKind('image')}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all ${
                kind === 'image'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <ImagePlus className="h-4 w-4" />
              <span>Foto</span>
            </button>
            <button
              type="button"
              onClick={() => setKind('text')}
              className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-all ${
                kind === 'text'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Type className="h-4 w-4" />
              <span>Testo</span>
            </button>
          </div>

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

          {kind === 'image' ? (
            <div className="space-y-3">
              {imageDataUrl ? (
                <div className="relative mx-auto aspect-[3/4] max-h-[340px] w-full max-w-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-700">
                  <img
                    src={imageDataUrl}
                    alt="Anteprima storia"
                    className="h-full w-full object-cover"
                  />
                  {caption ? (
                    <div className="absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                      <p className="text-center text-xs font-medium text-white">{caption}</p>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="absolute top-3 right-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xs hover:bg-black/75"
                  >
                    Cambia foto
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-56 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 text-slate-600 transition-colors hover:border-[#0066FF] hover:bg-[#0066FF]/5 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300 dark:hover:border-[#0066FF]"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0066FF]/10 text-[#0066FF] dark:bg-[#0066FF]/20 dark:text-sky-400">
                    <ImagePlus className="h-6 w-6" />
                  </div>
                  <div className="text-center">
                    <p className="text-sm font-semibold">Carica una foto dal dispositivo</p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      JPG, PNG, WebP o GIF leggera
                    </p>
                  </div>
                </button>
              )}

              <input
                type="text"
                maxLength={140}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Aggiungi una didascalia (opzionale)..."
                className="min-h-[46px] w-full rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          ) : (
            <div className="space-y-4">
              <div
                style={{ background: getStoryGradient(gradientId) }}
                className="flex h-64 w-full items-center justify-center rounded-2xl p-6 shadow-inner"
              >
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={220}
                  rows={4}
                  placeholder="Scrivi cosa stai facendo o dove siete stasera..."
                  className="w-full resize-none bg-transparent text-center font-display text-2xl font-bold leading-snug text-white placeholder:text-white/65 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Sfondo
                </span>
                <div className="flex items-center gap-2">
                  {STORY_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      aria-label={g.label}
                      onClick={() => setGradientId(g.id)}
                      style={{ background: g.css }}
                      className={`h-8 w-8 rounded-full transition-transform ${
                        gradientId === g.id
                          ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900'
                          : 'opacity-80 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {error ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-200"
            >
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0052CC] disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>Pubblica storia</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
