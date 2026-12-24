import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, Sparkles } from 'lucide-react';

interface SecretPhotoCardProps {
  src: string;
  alt?: string;
  isOwn: boolean;
  onOpenLightbox: (url: string) => void;
}

const REVEAL_THRESHOLD = 0.34;

export function SecretPhotoCard({
  src,
  alt = 'Foto segreta',
  isOwn,
  onOpenLightbox,
}: SecretPhotoCardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isScratchingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const scratchMoveCountRef = useRef(0);

  const [foilReady, setFoilReady] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [startedScratching, setStartedScratching] = useState(false);

  const paintFoil = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const w = Math.max(200, Math.round(container.clientWidth || 240));
    const h = Math.max(160, Math.round(container.clientHeight || 200));
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, w, h);

    // Metallic pearl-silver scratch card gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#94A3B8');
    grad.addColorStop(0.28, '#CBD5E1');
    grad.addColorStop(0.52, '#E2E8F0');
    grad.addColorStop(0.75, '#94A3B8');
    grad.addColorStop(1, '#64748B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle holographic diagonal sheen bands
    ctx.save();
    ctx.globalAlpha = 0.22;
    for (let x = -h; x < w + h; x += 28) {
      ctx.fillStyle = x % 56 === 0 ? '#FFFFFF' : '#475569';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 10, 0);
      ctx.lineTo(x + 10 - h * 0.65, h);
      ctx.lineTo(x - h * 0.65, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Fine metallic grain dots for tactile foil feel
    ctx.save();
    for (let i = 0; i < 240; i++) {
      const px = ((i * 73) % w);
      const py = ((i * 137) % h);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(51,65,85,0.22)';
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.restore();

    // Subtle engraved border
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    setFoilReady(true);
  }, []);

  useEffect(() => {
    if (revealed) return;
    paintFoil();
  }, [paintFoil, revealed]);

  const checkRevealRatio = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = canvas;
    if (width === 0 || height === 0) return;

    const imageData = ctx.getImageData(0, 0, width, height).data;
    let transparent = 0;
    let total = 0;
    const step = 12;

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        const idx = (y * width + x) * 4 + 3;
        total += 1;
        if (imageData[idx] < 100) transparent += 1;
      }
    }

    if (total > 0 && transparent / total >= REVEAL_THRESHOLD) {
      setRevealed(true);
    }
  }, []);

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealed) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 44;

    if (lastPointRef.current) {
      ctx.beginPath();
      ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    lastPointRef.current = { x, y };
    scratchMoveCountRef.current += 1;

    if (scratchMoveCountRef.current % 6 === 0) {
      checkRevealRatio();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.stopPropagation();
    if (revealed) return;
    isScratchingRef.current = true;
    lastPointRef.current = null;
    if (!startedScratching) setStartedScratching(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    scratchAt(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isScratchingRef.current || revealed) return;
    e.stopPropagation();
    scratchAt(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isScratchingRef.current) return;
    e.stopPropagation();
    isScratchingRef.current = false;
    lastPointRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    checkRevealRatio();
  };

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className="relative w-[240px] max-w-full overflow-hidden rounded-xl bg-slate-200 select-none sm:w-[270px] dark:bg-slate-800"
    >
      {/* Underlying photo stays hidden until scratch foil paints (prevents spoiler flash) */}
      <button
        type="button"
        disabled={!revealed}
        onClick={(e) => {
          e.stopPropagation();
          if (revealed) onOpenLightbox(src);
        }}
        className="block w-full focus:outline-none"
      >
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={() => {
            if (!revealed) paintFoil();
          }}
          className={`max-h-72 min-h-[170px] w-full rounded-xl object-cover transition-all duration-500 ${
            revealed
              ? 'opacity-100 scale-100 blur-0'
              : foilReady
              ? 'opacity-100 scale-[1.03]'
              : 'opacity-0'
          }`}
        />
      </button>

      {/* Scratch-off metallic canvas overlay */}
      {!revealed ? (
        <>
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ touchAction: 'none' }}
            className="absolute inset-0 h-full w-full cursor-crosshair rounded-xl"
          />

          {!startedScratching ? (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1.5 p-3 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/75 text-white shadow-md backdrop-blur-xs">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <span className="rounded-full bg-slate-900/75 px-3 py-1 text-[11px] font-bold tracking-wide text-white shadow-sm backdrop-blur-xs">
                {isOwn ? 'Foto segreta · Gratta' : 'Gratta per scoprire'}
              </span>
            </div>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRevealed(true);
            }}
            aria-label="Svela subito la foto"
            title="Svela subito"
            className="absolute right-2 bottom-2 z-10 inline-flex h-7 items-center gap-1 rounded-full bg-slate-900/70 px-2.5 text-[10px] font-semibold text-white backdrop-blur-xs transition-opacity hover:bg-slate-900"
          >
            <Eye className="h-3 w-3" />
            <span>Svela</span>
          </button>
        </>
      ) : null}
    </div>
  );
}
