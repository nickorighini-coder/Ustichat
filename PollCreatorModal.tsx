import { useState } from 'react';
import { BarChart2, Plus, Trash2, X } from 'lucide-react';
import type { PollData } from '../types/ustichat';

interface PollCreatorModalProps {
  isOpen: boolean;
  accentHex: string;
  onClose: () => void;
  onCreatePoll: (poll: PollData) => void;
}

export function PollCreatorModal({
  isOpen,
  accentHex,
  onClose,
  onCreatePoll,
}: PollCreatorModalProps) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const resetAndClose = () => {
    setQuestion('');
    setOptions(['', '']);
    setAllowMultiple(false);
    setError(null);
    onClose();
  };

  const handleOptionChange = (idx: number, value: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? value : item)));
  };

  const addOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const removeOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ) {
      setError('Scrivi una domanda per il sondaggio.');
      return;
    }
    if (cleanOpts.length < 2) {
      setError('Inserisci almeno 2 opzioni tra cui votare.');
      return;
    }
    onCreatePoll({
      question: cleanQ.slice(0, 140),
      options: cleanOpts.slice(0, 6).map((text, idx) => ({
        id: `opt_${idx + 1}`,
        text: text.slice(0, 60),
      })),
      votes: {},
      allowMultiple,
    });
    resetAndClose();
  };

  return (
    <div
      onClick={resetAndClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="poll-creator-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl sm:max-w-md sm:rounded-[28px] dark:border-slate-800 dark:bg-[#11151E]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" />
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-white/[0.06]">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: accentHex }}
            >
              <BarChart2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2
                id="poll-creator-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Nuovo sondaggio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Decidete al volo senza perdervi in mille messaggi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Chiudi"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-4 overflow-y-auto p-5">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              Domanda
            </label>
            <input
              type="text"
              autoFocus
              maxLength={140}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (error) setError(null);
              }}
              placeholder="es. Stasera pizza, sushi o panino?"
              className="mt-1 min-h-[46px] w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-[15px] text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Opzioni ({options.length}/6)
              </label>
              {options.length < 6 ? (
                <button
                  type="button"
                  onClick={addOption}
                  className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  style={{ color: accentHex }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Aggiungi</span>
                </button>
              ) : null}
            </div>

            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={opt}
                  onChange={(e) => {
                    handleOptionChange(idx, e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={`Opzione ${idx + 1}`}
                  className="min-h-[44px] flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0066FF] focus:bg-white focus:outline-none dark:border-slate-700/80 dark:bg-slate-900 dark:text-white"
                />
                {options.length > 2 ? (
                  <button
                    type="button"
                    onClick={() => removeOption(idx)}
                    aria-label="Rimuovi opzione"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-2xl bg-slate-50 px-4 py-3 dark:bg-white/[0.04]">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Scelta multipla
            </span>
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
              className="h-4.5 w-4.5 rounded accent-[#0066FF]"
            />
          </label>

          {error ? (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            style={{ backgroundColor: accentHex }}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-white shadow-sm transition-transform active:scale-[0.99]"
          >
            <BarChart2 className="h-4 w-4" />
            <span>Invia sondaggio</span>
          </button>
        </form>
      </div>
    </div>
  );
}
