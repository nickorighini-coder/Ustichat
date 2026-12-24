import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDurationSec } from '../lib/ui';

interface VoiceNotePlayerProps {
  src: string;
  durationSec?: number | null;
  isOwn: boolean;
  accentHex: string;
}

const WAVE_HEIGHTS = [35, 65, 50, 88, 70, 42, 92, 60, 48, 82, 55, 76, 40, 68, 90, 52, 62, 38];

export function VoiceNotePlayer({
  src,
  durationSec,
  isOwn,
  accentHex,
}: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [totalSec, setTotalSec] = useState<number>(durationSec || 0);

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalSec(audio.duration);
      }
    };
    const onTimeUpdate = () => {
      setCurrentSec(audio.currentTime);
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : totalSec;
      setProgress(dur > 0 ? Math.min(1, audio.currentTime / dur) : 0);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentSec(0);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
    };
  }, [src]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : totalSec;
    if (dur > 0) {
      audio.currentTime = ratio * dur;
      setProgress(ratio);
      setCurrentSec(audio.currentTime);
    }
  };

  const displayTime = formatDurationSec(playing || currentSec > 0 ? currentSec : totalSec);

  return (
    <div className="flex min-w-[210px] max-w-[260px] items-center gap-2.5 py-0.5">
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Metti in pausa' : 'Ascolta messaggio vocale'}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 ${
          isOwn ? 'bg-white/22 text-white hover:bg-white/30' : 'text-white shadow-xs'
        }`}
        style={!isOwn ? { backgroundColor: accentHex } : undefined}
      >
        {playing ? (
          <Pause className="h-4 w-4 fill-current" />
        ) : (
          <Play className="h-4 w-4 translate-x-0.5 fill-current" />
        )}
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          onClick={handleSeek}
          role="slider"
          aria-label="Avanzamento vocale"
          aria-valuenow={Math.round(progress * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-7 cursor-pointer items-center gap-[3px]"
        >
          {WAVE_HEIGHTS.map((pct, idx) => {
            const barPos = (idx + 0.5) / WAVE_HEIGHTS.length;
            const active = barPos <= progress;
            return (
              <span
                key={idx}
                style={{
                  height: `${pct}%`,
                  backgroundColor: isOwn
                    ? active
                      ? '#ffffff'
                      : 'rgba(255,255,255,0.38)'
                    : active
                    ? accentHex
                    : undefined,
                }}
                className={`w-[3px] flex-1 rounded-full transition-colors ${
                  !isOwn && !active ? 'bg-slate-300 dark:bg-slate-600' : ''
                }`}
              />
            );
          })}
        </div>
        <div
          className={`flex items-center justify-between font-mono text-[10px] tabular-nums ${
            isOwn ? 'text-white/85' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <span>{displayTime}</span>
          <span>Vocale</span>
        </div>
      </div>
    </div>
  );
}
