import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Eraser,
  Loader2,
  PenTool,
  Send,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import { MAX_CHAT_IMAGE_DATA_URL_LEN } from '../lib/ui';
import {
  addDrawingStrokeInDb,
  clearDrawingBoardInDb,
  deleteDrawingStrokeInDb,
  mapStroke,
} from '../lib/ustichatDb';
import type { DrawingStroke } from '../types/ustichat';

interface SharedBoardModalProps {
  isOpen: boolean;
  conversationId: string;
  conversationTitle: string;
  currentUserId: string;
  currentUserName: string;
  accentHex: string;
  onClose: () => void;
  onSendDrawing: (imageUrl: string, secretImage: boolean) => void;
  onError: (msg: string) => void;
}

const LOGICAL_W = 1000;
const LOGICAL_H = 700;
const MAX_POINTS_PER_STROKE = 280; // 140 coordinate pairs

const INK_COLORS = [
  '#111827',
  '#0066FF',
  '#E11D48',
  '#059669',
  '#EA580C',
  '#7C3AED',
] as const;

const BRUSH_SIZES = [
  { label: 'Fine', value: 4, dot: 7 },
  { label: 'Medio', value: 9, dot: 12 },
  { label: 'Spesso', value: 18, dot: 18 },
] as const;

function drawStrokeOnCtx(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  points: number[]
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const toX = (nx: number) => (nx / 1000) * LOGICAL_W;
  const toY = (ny: number) => (ny / 1000) * LOGICAL_H;

  if (points.length === 2) {
    ctx.beginPath();
    ctx.arc(toX(points[0]), toY(points[1]), width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(toX(points[0]), toY(points[1]));
  for (let i = 2; i < points.length; i += 2) {
    ctx.lineTo(toX(points[i]), toY(points[i + 1]));
  }
  ctx.stroke();
  ctx.restore();
}

export function SharedBoardModal({
  isOpen,
  conversationId,
  conversationTitle,
  currentUserId,
  currentUserName,
  accentHex,
  onClose,
  onSendDrawing,
  onError,
}: SharedBoardModalProps) {
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [loading, setLoading] = useState(true);
  const [color, setColor] = useState<string>(INK_COLORS[0]);
  const [isEraser, setIsEraser] = useState(false);
  const [brushWidth, setBrushWidth] = useState<number>(BRUSH_SIZES[1].value);
  const [sendAsSecret, setSendAsSecret] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [activePreviewPoints, setActivePreviewPoints] = useState<number[]>([]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const livePointsRef = useRef<number[]>([]);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Live subscription to shared strokes ONLY while modal is open
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const path = `conversations/${conversationId}/strokes`;
    const q = query(
      collection(db, 'conversations', conversationId, 'strokes'),
      orderBy('createdAt', 'asc'),
      limit(260)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => mapStroke(d.data(), d.id));
        setStrokes(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [isOpen, conversationId]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  // Re-render all committed strokes + current local preview stroke
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle paper dot grid (not too heavy so exported JPEG looks clean)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.05)';
    for (let y = 35; y < LOGICAL_H; y += 35) {
      for (let x = 35; x < LOGICAL_W; x += 35) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    for (const s of strokes) {
      drawStrokeOnCtx(ctx, s.color, s.width, s.points);
    }

    if (activePreviewPoints.length >= 2) {
      const effectiveColor = isEraser ? '#FFFFFF' : color;
      const effectiveWidth = isEraser ? brushWidth * 2 : brushWidth;
      drawStrokeOnCtx(ctx, effectiveColor, effectiveWidth, activePreviewPoints);
    }
  }, [isOpen, strokes, activePreviewPoints, color, isEraser, brushWidth]);

  const myLastStroke = useMemo(() => {
    for (let i = strokes.length - 1; i >= 0; i--) {
      if (strokes[i].authorId === currentUserId) return strokes[i];
    }
    return null;
  }, [strokes, currentUserId]);

  const latestAuthor = useMemo(() => {
    if (strokes.length === 0) return null;
    const last = strokes[strokes.length - 1];
    return last.authorId === currentUserId ? null : last.authorName;
  }, [strokes, currentUserId]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const nx = Math.round(((e.clientX - rect.left) / Math.max(1, rect.width)) * 1000);
    const ny = Math.round(((e.clientY - rect.top) / Math.max(1, rect.height)) * 1000);
    return [Math.max(0, Math.min(1000, nx)), Math.max(0, Math.min(1000, ny))];
  };

  const flushStroke = useCallback(
    async (pointsToSave: number[]) => {
      if (pointsToSave.length < 2) return;
      const effectiveColor = isEraser ? '#FFFFFF' : color;
      const effectiveWidth = isEraser ? Math.min(32, brushWidth * 2) : brushWidth;
      try {
        await addDrawingStrokeInDb({
          conversationId,
          authorId: currentUserId,
          authorName: currentUserName,
          color: effectiveColor,
          width: effectiveWidth,
          points: pointsToSave,
        });
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Errore salvataggio tratto.');
      }
    },
    [conversationId, currentUserId, currentUserName, color, isEraser, brushWidth, onError]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    livePointsRef.current = [pt[0], pt[1]];
    setActivePreviewPoints([pt[0], pt[1]]);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const pt = getNormalizedPoint(e);
    if (!pt) return;
    const pts = livePointsRef.current;
    const prevX = pts[pts.length - 2];
    const prevY = pts[pts.length - 1];
    const distSq = (pt[0] - prevX) ** 2 + (pt[1] - prevY) ** 2;
    if (distSq < 16) return;

    pts.push(pt[0], pt[1]);
    setActivePreviewPoints([...pts]);

    if (pts.length >= MAX_POINTS_PER_STROKE) {
      const chunk = [...pts];
      livePointsRef.current = [pt[0], pt[1]];
      setActivePreviewPoints([pt[0], pt[1]]);
      flushStroke(chunk);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const finalPts = [...livePointsRef.current];
    livePointsRef.current = [];
    setActivePreviewPoints([]);
    flushStroke(finalPts);
  };

  const handleUndo = async () => {
    if (!myLastStroke) return;
    try {
      await deleteDrawingStrokeInDb(conversationId, myLastStroke.id);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Impossibile annullare il tratto.');
    }
  };

  const handleClear = async () => {
    if (!confirmClear) {
      setConfirmClear(true);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    try {
      await clearDrawingBoardInDb(
        conversationId,
        strokes.map((s) => s.id)
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Errore pulizia lavagna.');
    }
  };

  const handleSendToChat = () => {
    const canvas = canvasRef.current;
    if (!canvas || strokes.length === 0) return;
    setSending(true);
    try {
      let dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      if (dataUrl.length > MAX_CHAT_IMAGE_DATA_URL_LEN) {
        dataUrl = canvas.toDataURL('image/jpeg', 0.62);
      }
      if (dataUrl.length > MAX_CHAT_IMAGE_DATA_URL_LEN) {
        const tmp = document.createElement('canvas');
        tmp.width = 760;
        tmp.height = 532;
        const tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.drawImage(canvas, 0, 0, tmp.width, tmp.height);
          dataUrl = tmp.toDataURL('image/jpeg', 0.68);
        }
      }
      onSendDrawing(dataUrl, sendAsSecret);
      setSendAsSecret(false);
      onClose();
    } catch {
      onError('Impossibile esportare il disegno.');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shared-board-title"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-slate-200 bg-white shadow-2xl sm:max-w-2xl sm:rounded-[28px] dark:border-slate-800 dark:bg-[#11151E]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5 dark:border-white/[0.06]">
          <div className="flex min-w-0 items-center gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: accentHex }}
            >
              <PenTool className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="shared-board-title"
                className="truncate font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Lavagna condivisa
              </h2>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {latestAuthor
                  ? `Ultimo tratto di ${latestAuthor}`
                  : `Disegna in diretta in ${conversationTitle}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi lavagna"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-slate-900 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Canvas surface */}
        <div className="relative flex-1 overflow-hidden bg-slate-100 p-3 sm:p-4 dark:bg-[#0B0E14]">
          <div className="relative mx-auto aspect-[10/7] w-full overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-inner dark:border-slate-700">
            <canvas
              ref={canvasRef}
              width={LOGICAL_W}
              height={LOGICAL_H}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ touchAction: 'none' }}
              className="h-full w-full cursor-crosshair"
            />

            {loading ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/75">
                <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
              </div>
            ) : strokes.length === 0 && activePreviewPoints.length === 0 ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-slate-400">
                <PenTool className="mb-2 h-6 w-6 opacity-50" />
                <p className="text-xs font-medium">
                  Disegna qui: ogni tratto appare subito anche ai tuoi amici
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {/* Toolbar & Send Controls */}
        <div className="space-y-3 border-t border-slate-100 bg-white px-4 py-3 pb-safe sm:px-5 dark:border-white/[0.06] dark:bg-[#11151E]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Colors + Eraser */}
            <div className="flex items-center gap-1.5">
              {INK_COLORS.map((hex) => {
                const selected = !isEraser && color === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Colore ${hex}`}
                    onClick={() => {
                      setColor(hex);
                      setIsEraser(false);
                    }}
                    style={{ backgroundColor: hex }}
                    className={`h-7 w-7 rounded-full transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-[#11151E]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  />
                );
              })}
              <button
                type="button"
                onClick={() => setIsEraser((v) => !v)}
                aria-label="Gomma"
                title="Gomma"
                className={`ml-1 flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                  isEraser
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <Eraser className="h-4 w-4" />
              </button>
            </div>

            {/* Brush sizes + Undo + Clear */}
            <div className="flex items-center gap-1.5">
              <div className="flex items-center gap-1 rounded-full bg-slate-100 p-1 dark:bg-white/[0.06]">
                {BRUSH_SIZES.map((b) => {
                  const active = brushWidth === b.value;
                  return (
                    <button
                      key={b.value}
                      type="button"
                      title={b.label}
                      aria-label={`Pennello ${b.label}`}
                      onClick={() => setBrushWidth(b.value)}
                      className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                        active ? 'bg-white shadow-xs dark:bg-slate-700' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <span
                        className="rounded-full bg-slate-800 dark:bg-white"
                        style={{ width: b.dot, height: b.dot }}
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleUndo}
                disabled={!myLastStroke}
                aria-label="Annulla ultimo tratto"
                title="Annulla"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 disabled:opacity-35 dark:bg-white/[0.06] dark:text-slate-300"
              >
                <Undo2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleClear}
                disabled={strokes.length === 0}
                aria-label="Pulisci lavagna"
                title={confirmClear ? 'Tocca di nuovo per confermare' : 'Pulisci tutto'}
                className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition-colors disabled:opacity-35 ${
                  confirmClear
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-white/[0.06] dark:text-slate-300'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmClear ? <span>Sicuro?</span> : null}
              </button>
            </div>
          </div>

          {/* Send drawing to chat */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSendAsSecret((v) => !v)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-all ${
                sendAsSecret
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-white/[0.04] dark:text-slate-200'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Trama segreta</span>
            </button>

            <button
              type="button"
              disabled={strokes.length === 0 || sending}
              onClick={handleSendToChat}
              style={{ backgroundColor: accentHex }}
              className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-xs font-bold text-white shadow-sm transition-transform active:scale-95 disabled:opacity-45"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>Invia in chat</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
