import { BarChart2, Check } from 'lucide-react';
import type { PollData } from '../types/ustichat';

interface PollCardProps {
  poll: PollData;
  currentUserId: string;
  isOwn: boolean;
  accentHex: string;
  onVote: (optionId: string) => void;
}

export function PollCard({
  poll,
  currentUserId,
  isOwn,
  accentHex,
  onVote,
}: PollCardProps) {
  const uniqueVoters = new Set<string>();
  let totalSelections = 0;

  for (const opt of poll.options) {
    const voters = poll.votes[opt.id] || [];
    totalSelections += voters.length;
    for (const uid of voters) uniqueVoters.add(uid);
  }

  return (
    <div
      className="min-w-[230px] max-w-[300px] space-y-2.5 py-0.5"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-start gap-2">
        <div
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            isOwn ? 'bg-white/20 text-white' : 'text-white'
          }`}
          style={!isOwn ? { backgroundColor: accentHex } : undefined}
        >
          <BarChart2 className="h-3.5 w-3.5" />
        </div>
        <div className="min-w-0">
          <p className="font-display text-[14.5px] font-bold leading-snug">
            {poll.question}
          </p>
          <p
            className={`text-[10.5px] ${
              isOwn ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {poll.allowMultiple ? 'Scelta multipla' : 'Scegli un’opzione'}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        {poll.options.map((opt) => {
          const voters = poll.votes[opt.id] || [];
          const count = voters.length;
          const votedByMe = voters.includes(currentUserId);
          const denom = poll.allowMultiple ? Math.max(uniqueVoters.size, 1) : Math.max(totalSelections, 1);
          const pct = count > 0 ? Math.round((count / denom) * 100) : 0;

          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onVote(opt.id)}
              className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-left transition-all active:scale-[0.985] ${
                isOwn
                  ? votedByMe
                    ? 'border-white/70 bg-white/20 text-white'
                    : 'border-white/25 bg-white/10 text-white hover:bg-white/15'
                  : votedByMe
                  ? 'border-slate-300 bg-slate-50 text-slate-900 dark:border-white/25 dark:bg-white/[0.08] dark:text-white'
                  : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100 dark:border-white/[0.08] dark:bg-white/[0.03] dark:text-slate-100 dark:hover:bg-white/[0.07]'
              }`}
              style={
                !isOwn && votedByMe
                  ? { borderColor: accentHex }
                  : undefined
              }
            >
              {/* Animated percentage fill */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: isOwn
                    ? 'rgba(255,255,255,0.22)'
                    : `${accentHex}22`,
                }}
              />

              <div className="relative flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isOwn
                        ? votedByMe
                          ? 'border-white bg-white text-slate-900'
                          : 'border-white/60'
                        : votedByMe
                        ? 'border-transparent text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={!isOwn && votedByMe ? { backgroundColor: accentHex } : undefined}
                  >
                    {votedByMe ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
                  </span>
                  <span className="truncate text-[13px] font-semibold">{opt.text}</span>
                </div>

                {uniqueVoters.size > 0 ? (
                  <span
                    className={`shrink-0 font-mono text-[11px] font-bold tabular-nums ${
                      isOwn ? 'text-white/90' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pct}%
                  </span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      <p
        className={`text-[10.5px] font-medium ${
          isOwn ? 'text-white/75' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {uniqueVoters.size === 0
          ? 'Nessun voto ancora'
          : `${uniqueVoters.size} ${uniqueVoters.size === 1 ? 'voto' : 'voti'}`}
      </p>
    </div>
  );
}
