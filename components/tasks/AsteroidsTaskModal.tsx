'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Crosshair, RotateCcw, X } from 'lucide-react';
import { gameAudio } from '@/lib/audio';

interface Asteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotSpeed: number;
}

interface Burst {
  id: number;
  x: number;
  y: number;
}

const TOTAL_ASTEROIDS = 6;
const ROUND_SECONDS = 5;

function spawnAsteroids(): Asteroid[] {
  const list: Asteroid[] = [];
  for (let i = 0; i < TOTAL_ASTEROIDS; i++) {
    const fromLeft = i % 2 === 0;
    list.push({
      id: i + 1,
      x: fromLeft ? 6 + Math.random() * 20 : 74 + Math.random() * 20,
      y: 16 + (i * 12) + Math.random() * 6,
      vx: fromLeft ? 10 + Math.random() * 6 : -(10 + Math.random() * 6),
      vy: (Math.random() - 0.5) * 8,
      size: 46 + Math.random() * 14,
      rotation: Math.random() * 360,
      rotSpeed: (Math.random() - 0.5) * 140,
    });
  }
  return list;
}

interface AsteroidsTaskModalProps {
  onComplete: () => void;
  onClose: () => void;
}

export function AsteroidsTaskModal({ onComplete, onClose }: AsteroidsTaskModalProps) {
  const [asteroids, setAsteroids] = useState<Asteroid[]>(() => spawnAsteroids());
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [phase, setPhase] = useState<'playing' | 'won' | 'failed'>('playing');

  const lastTickRef = useRef<number>(0);
  const burstSeqRef = useRef<number>(0);

  const resetRound = useCallback(() => {
    gameAudio.click();
    setAsteroids(spawnAsteroids());
    setBursts([]);
    setTimeLeft(ROUND_SECONDS);
    setPhase('playing');
    lastTickRef.current = performance.now();
  }, []);

  useEffect(() => {
    if (phase !== 'playing') return;
    lastTickRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTickRef.current) / 1000, 0.08);
      lastTickRef.current = now;

      setTimeLeft((prev) => {
        const next = Math.max(0, prev - dt);
        if (next === 0) {
          setPhase((p) => (p === 'playing' ? 'failed' : p));
        }
        return next;
      });

      setAsteroids((prev) =>
        prev.map((a) => {
          let nx = a.x + a.vx * dt;
          let ny = a.y + a.vy * dt;
          let nvx = a.vx;
          let nvy = a.vy;
          // Bounce softly inside viewport so player always has a clean shot within 5s
          if (nx < 8) {
            nx = 8;
            nvx = Math.abs(nvx);
          } else if (nx > 92) {
            nx = 92;
            nvx = -Math.abs(nvx);
          }
          if (ny < 14) {
            ny = 14;
            nvy = Math.abs(nvy);
          } else if (ny > 86) {
            ny = 86;
            nvy = -Math.abs(nvy);
          }
          return {
            ...a,
            x: nx,
            y: ny,
            vx: nvx,
            vy: nvy,
            rotation: a.rotation + a.rotSpeed * dt,
          };
        })
      );

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  useEffect(() => {
    if (phase === 'won') {
      const t = setTimeout(onComplete, 650);
      return () => clearTimeout(t);
    }
    if (phase === 'failed') {
      gameAudio.error();
    }
  }, [phase, onComplete]);

  const hitAsteroid = (a: Asteroid, e: React.MouseEvent | React.PointerEvent) => {
    e.stopPropagation();
    if (phase !== 'playing') return;
    gameAudio.laserShot();
    gameAudio.asteroidPop();
    burstSeqRef.current += 1;
    const burstId = burstSeqRef.current;
    setBursts((prev) => [...prev, { id: burstId, x: a.x, y: a.y }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== burstId));
    }, 320);

    setAsteroids((prev) => {
      const next = prev.filter((item) => item.id !== a.id);
      if (next.length === 0) {
        setPhase('won');
        gameAudio.taskComplete();
      }
      return next;
    });
  };

  const remaining = asteroids.length;
  const timePercent = Math.max(0, Math.min(100, (timeLeft / ROUND_SECONDS) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0c1424] border border-slate-700/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Crosshair className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Asteroidleri Vur
              </h2>
              <p className="text-xs text-slate-400 tabular-nums">
                Reaktör · Kalan: {remaining} · {timeLeft.toFixed(1)} sn
              </p>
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

        <div className="p-5">
          {/* Timer bar */}
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden mb-3">
            <div
              className={`h-full transition-colors ${
                timeLeft < 1.8 ? 'bg-rose-500' : 'bg-sky-400'
              }`}
              style={{ width: `${timePercent}%` }}
            />
          </div>

          {/* Radar Viewport */}
          <div
            onPointerDown={() => {
              if (phase === 'playing') gameAudio.laserShot();
            }}
            className="relative w-full h-[320px] rounded-xl bg-[#040914] border border-sky-900/60 overflow-hidden cursor-crosshair select-none touch-none"
          >
            {/* Radar rings */}
            <svg
              viewBox="0 0 400 320"
              className="absolute inset-0 w-full h-full pointer-events-none opacity-25"
            >
              <circle cx="200" cy="160" r="65" fill="none" stroke="#38bdf8" strokeWidth="1" />
              <circle cx="200" cy="160" r="125" fill="none" stroke="#38bdf8" strokeWidth="1" />
              <line x1="200" y1="0" x2="200" y2="320" stroke="#38bdf8" strokeWidth="1" />
              <line x1="0" y1="160" x2="400" y2="160" stroke="#38bdf8" strokeWidth="1" />
            </svg>

            {/* Counter overlay */}
            <div className="absolute top-3 left-3 font-mono text-xs font-bold text-sky-300 tabular-nums pointer-events-none">
              Kalan: {remaining}
            </div>

            {asteroids.map((a) => (
              <button
                key={a.id}
                type="button"
                aria-label="Asteroidi vur"
                onPointerDown={(e) => hitAsteroid(a, e)}
                style={{
                  left: `${a.x}%`,
                  top: `${a.y}%`,
                  width: `${a.size}px`,
                  height: `${a.size}px`,
                  transform: `translate(-50%, -50%) rotate(${a.rotation}deg)`,
                }}
                className="absolute flex items-center justify-center rounded-full active:scale-75 transition-transform cursor-crosshair"
              >
                <svg viewBox="0 0 60 60" className="w-full h-full drop-shadow-[0_0_8px_rgba(248,113,113,0.3)]">
                  <path
                    d="M18 8 L38 5 L52 17 L55 37 L42 52 L22 54 L8 42 L6 22 Z"
                    fill="#64748b"
                    stroke="#cbd5e1"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <circle cx="22" cy="24" r="5" fill="#475569" />
                  <circle cx="38" cy="36" r="6.5" fill="#475569" />
                  <circle cx="35" cy="18" r="3" fill="#334155" />
                </svg>
              </button>
            ))}

            {bursts.map((b) => (
              <div
                key={b.id}
                style={{ left: `${b.x}%`, top: `${b.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border-2 border-amber-400 bg-orange-500/30 animate-ping pointer-events-none"
              />
            ))}

            {phase === 'failed' && (
              <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-3 p-4">
                <p className="text-base font-bold text-rose-400">
                  Süre doldu! {remaining} asteroid kaldı.
                </p>
                <button
                  type="button"
                  onClick={resetRound}
                  className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-bold flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tekrar Dene
                </button>
              </div>
            )}

            {phase === 'won' && (
              <div className="absolute inset-0 bg-emerald-950/60 flex flex-col items-center justify-center gap-2 p-4">
                <CheckCircle2 className="w-10 h-10 text-emerald-400" />
                <p className="text-base font-bold text-emerald-300">
                  Tüm asteroidler imha edildi!
                </p>
              </div>
            )}
          </div>

          <p className="mt-3 text-center text-xs text-slate-400">
            5 saniye içinde 6 hareketli asteroide dokunarak temizleyin.
          </p>
        </div>
      </div>
    </div>
  );
}
