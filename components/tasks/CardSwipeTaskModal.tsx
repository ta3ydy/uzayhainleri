'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CreditCard, X } from 'lucide-react';
import { SUIT_COLORS } from '@/lib/game-types';
import { gameAudio } from '@/lib/audio';

interface CardSwipeTaskModalProps {
  playerName: string;
  colorId: string;
  onComplete: () => void;
  onClose: () => void;
}

export function CardSwipeTaskModal({
  playerName,
  colorId,
  onComplete,
  onClose,
}: CardSwipeTaskModalProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const startTimeRef = useRef(0);
  const startXRef = useRef(0);

  const [progress, setProgress] = useState(0); // 0 to 1
  const [status, setStatus] = useState<'idle' | 'fast' | 'slow' | 'short' | 'accepted'>('idle');
  const [feedback, setFeedback] = useState('Kartı soldan sağa dengeli hızda sürükleyin.');

  const color = SUIT_COLORS.find((c) => c.id === colorId) ?? SUIT_COLORS[0];

  useEffect(() => {
    if (status !== 'accepted') return;
    const t = setTimeout(onComplete, 700);
    return () => clearTimeout(t);
  }, [status, onComplete]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (status === 'accepted' || !trackRef.current) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
    draggingRef.current = true;
    startTimeRef.current = performance.now();
    startXRef.current = e.clientX;
    setStatus('idle');
    setFeedback('Okutuluyor...');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || !trackRef.current) return;
    const trackWidth = trackRef.current.clientWidth;
    const usable = Math.max(100, trackWidth - 132);
    const delta = e.clientX - startXRef.current;
    const next = Math.max(0, Math.min(1, delta / usable));
    setProgress(next);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    const elapsed = performance.now() - startTimeRef.current;

    if (progress < 0.85) {
      gameAudio.error();
      setStatus('short');
      setFeedback('Yetersiz Okutma! Kartı sonuna kadar geçirin.');
      setProgress(0);
      return;
    }

    if (elapsed < 420) {
      gameAudio.error();
      setStatus('fast');
      setFeedback('Çok Hızlı! Biraz daha yavaş sürükleyin.');
      setProgress(0);
      return;
    }

    if (elapsed > 1500) {
      gameAudio.error();
      setStatus('slow');
      setFeedback('Çok Yavaş! Tek seferde akıcı geçirin.');
      setProgress(0);
      return;
    }

    gameAudio.taskComplete();
    setStatus('accepted');
    setFeedback('Kabul Edildi!');
    setProgress(1);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-[#0c1424] border border-slate-700/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Kart Okutma
              </h2>
              <p className="text-xs text-slate-400">Kafe · Mürettebat kimlik doğrulama</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col gap-5">
          {/* Reader header LCD */}
          <div className="rounded-xl bg-[#070d18] border border-slate-700/80 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`text-sm font-semibold ${
                  status === 'accepted'
                    ? 'text-emerald-400'
                    : status === 'idle'
                      ? 'text-cyan-300'
                      : 'text-amber-400'
                }`}
              >
                {feedback}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span
                className={`w-3 h-3 rounded-full ${
                  status === 'fast' || status === 'slow' || status === 'short'
                    ? 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                    : 'bg-slate-700'
                }`}
              />
              <span
                className={`w-3 h-3 rounded-full ${
                  status === 'accepted'
                    ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                    : 'bg-slate-700'
                }`}
              />
            </div>
          </div>

          {/* Card swipe slot */}
          <div
            ref={trackRef}
            className="relative h-40 rounded-xl bg-slate-900/90 border border-slate-700 overflow-hidden touch-none select-none"
          >
            {/* Direction guide */}
            <div className="absolute inset-x-6 top-5 flex items-center justify-between text-xs text-slate-500 pointer-events-none">
              <span>Başlangıç</span>
              <span>Okut →</span>
              <span>Bitiş</span>
            </div>

            {/* Draggable ID Card */}
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                left: `calc(${progress} * (100% - 132px))`,
              }}
              className={`absolute top-11 w-[132px] h-20 rounded-xl border border-white/25 shadow-xl p-3 flex flex-col justify-between cursor-grab active:cursor-grabbing transition-shadow ${
                status === 'accepted' ? 'ring-2 ring-emerald-400' : ''
              }`}
            >
              <div
                className="absolute inset-0 rounded-xl opacity-95"
                style={{
                  background: `linear-gradient(135deg, ${color.primary}, ${color.shadow})`,
                }}
              />
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-white/85">
                  Kimlik
                </span>
                <span className="w-5 h-3.5 rounded-sm bg-amber-300/90" />
              </div>
              <div className="relative z-10 text-xs font-bold text-white truncate">
                {playerName}
              </div>
            </div>

            {/* Bottom metallic scanner rail covering lower lip of card */}
            <div className="absolute bottom-0 inset-x-0 h-11 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 border-t border-slate-500/80 flex items-center px-4">
              <div className="w-full h-1.5 rounded-full bg-slate-950 overflow-hidden">
                <div
                  className={`h-full transition-colors ${
                    status === 'accepted' ? 'bg-emerald-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
            {status === 'accepted' ? (
              <span className="flex items-center gap-1.5 text-emerald-400 font-semibold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Kimlik doğrulandı, görev tamamlanıyor...
              </span>
            ) : (
              <span>İdeal süre: yaklaşık 0.5 – 1.4 saniye arası akıcı sürükleme.</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
