'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Cable, X } from 'lucide-react';
import { gameAudio } from '@/lib/audio';

interface WireDef {
  id: 'red' | 'blue' | 'yellow' | 'green';
  label: string;
  color: string;
  glow: string;
}

const WIRES: WireDef[] = [
  { id: 'red', label: 'Kırmızı', color: '#ef4444', glow: 'rgba(239,68,68,0.65)' },
  { id: 'blue', label: 'Mavi', color: '#3b82f6', glow: 'rgba(59,130,246,0.65)' },
  { id: 'yellow', label: 'Sarı', color: '#facc15', glow: 'rgba(250,204,21,0.65)' },
  { id: 'green', label: 'Yeşil', color: '#10b981', glow: 'rgba(16,185,129,0.65)' },
];

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface WiringTaskModalProps {
  onComplete: () => void;
  onClose: () => void;
}

export function WiringTaskModal({ onComplete, onClose }: WiringTaskModalProps) {
  const rightOrder = useMemo(() => {
    let shuffled = shuffle(WIRES);
    if (shuffled.every((w, i) => w.id === WIRES[i].id)) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  }, []);

  const [connections, setConnections] = useState<Partial<Record<WireDef['id'], WireDef['id']>>>({});
  const [selectedLeft, setSelectedLeft] = useState<WireDef['id'] | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number } | null>(null);
  const [feedback, setFeedback] = useState<string>('Aynı renkli fişleri soketlere bağlayın.');
  const [completed, setCompleted] = useState(false);

  const boardRef = useRef<HTMLDivElement | null>(null);

  const rowY = (index: number) => 56 + index * 86;

  const tryConnect = (leftId: WireDef['id'], rightId: WireDef['id']) => {
    if (completed) return;
    if (leftId === rightId) {
      gameAudio.cableSnap();
      setConnections((prev) => {
        const next = { ...prev, [leftId]: rightId };
        const count = Object.keys(next).length;
        if (count === WIRES.length) {
          setCompleted(true);
          setFeedback('Tüm kablolar başarıyla bağlandı!');
          gameAudio.taskComplete();
        } else {
          setFeedback(`Bağlantı kuruldu (${count}/${WIRES.length}).`);
        }
        return next;
      });
    } else {
      gameAudio.error();
      setFeedback('Renkler eşleşmiyor! Tekrar deneyin.');
    }
    setSelectedLeft(null);
    setDragPos(null);
  };

  useEffect(() => {
    if (!completed) return;
    const t = setTimeout(onComplete, 650);
    return () => clearTimeout(t);
  }, [completed, onComplete]);

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectedLeft || !boardRef.current) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 520;
    const y = ((e.clientY - rect.top) / rect.height) * 380;
    setDragPos({ x, y });
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectedLeft) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const rightEl = target?.closest('[data-right-wire]') as HTMLElement | null;
    if (rightEl) {
      const rightId = rightEl.dataset.rightWire as WireDef['id'];
      tryConnect(selectedLeft, rightId);
      return;
    }
    setDragPos(null);
  };

  const activeWire = selectedLeft ? WIRES.find((w) => w.id === selectedLeft) : null;
  const activeLeftIndex = activeWire ? WIRES.findIndex((w) => w.id === activeWire.id) : -1;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl rounded-2xl bg-[#0c1424] border border-slate-700/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <Cable className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Kabloları Bağla
              </h2>
              <p className="text-xs text-slate-400">Elektrik · {Object.keys(connections).length}/4 bağlandı</p>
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
          <div
            ref={boardRef}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerCancel={() => {
              setDragPos(null);
            }}
            className="relative w-full h-[360px] rounded-xl bg-[#070d18] border border-slate-800 select-none touch-none overflow-hidden"
          >
            {/* Subtle metallic panel lines */}
            <div className="absolute inset-0 opacity-20 pointer-events-none space-grid-bg" />

            {/* SVG glowing wires layer */}
            <svg
              viewBox="0 0 520 380"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {Object.entries(connections).map(([leftId, rightId]) => {
                const wire = WIRES.find((w) => w.id === leftId);
                if (!wire || !rightId) return null;
                const li = WIRES.findIndex((w) => w.id === leftId);
                const ri = rightOrder.findIndex((w) => w.id === rightId);
                const y1 = rowY(li);
                const y2 = rowY(ri);
                return (
                  <g key={leftId}>
                    <path
                      d={`M 92 ${y1} C 220 ${y1}, 300 ${y2}, 428 ${y2}`}
                      stroke={wire.glow}
                      strokeWidth="16"
                      strokeLinecap="round"
                      fill="none"
                      opacity="0.4"
                    />
                    <path
                      d={`M 92 ${y1} C 220 ${y1}, 300 ${y2}, 428 ${y2}`}
                      stroke={wire.color}
                      strokeWidth="8"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>
                );
              })}

              {activeWire && dragPos && activeLeftIndex >= 0 && (
                <path
                  d={`M 92 ${rowY(activeLeftIndex)} C 200 ${rowY(activeLeftIndex)}, ${Math.max(
                    180,
                    dragPos.x - 90
                  )} ${dragPos.y}, ${dragPos.x} ${dragPos.y}`}
                  stroke={activeWire.color}
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray="10 6"
                  fill="none"
                  opacity="0.9"
                />
              )}
            </svg>

            {/* Left plugs */}
            <div className="absolute left-3 top-0 bottom-0 flex flex-col justify-around py-3">
              {WIRES.map((wire) => {
                const isDone = Boolean(connections[wire.id]);
                const isSelected = selectedLeft === wire.id;
                return (
                  <button
                    key={wire.id}
                    type="button"
                    disabled={isDone || completed}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      if (isDone || completed) return;
                      gameAudio.click();
                      setSelectedLeft(wire.id);
                      if (boardRef.current) {
                        const rect = boardRef.current.getBoundingClientRect();
                        setDragPos({
                          x: ((e.clientX - rect.left) / rect.width) * 520,
                          y: ((e.clientY - rect.top) / rect.height) * 380,
                        });
                      }
                    }}
                    className={`flex items-center gap-2 pl-2.5 pr-3 h-12 rounded-xl border transition-all min-w-[104px] ${
                      isDone
                        ? 'bg-slate-900/90 border-slate-700/70 opacity-75'
                        : isSelected
                          ? 'bg-slate-800 border-white scale-105 shadow-lg'
                          : 'bg-slate-900/90 border-slate-700 hover:border-slate-400 cursor-pointer'
                    }`}
                  >
                    <span
                      className="w-4 h-4 rounded-sm shrink-0 border border-white/25"
                      style={{ backgroundColor: wire.color }}
                    />
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {wire.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Right sockets */}
            <div className="absolute right-3 top-0 bottom-0 flex flex-col justify-around py-3">
              {rightOrder.map((wire) => {
                const isDone = Boolean(connections[wire.id]);
                return (
                  <button
                    key={wire.id}
                    type="button"
                    data-right-wire={wire.id}
                    disabled={isDone || completed}
                    onClick={() => {
                      if (selectedLeft) {
                        tryConnect(selectedLeft, wire.id);
                      }
                    }}
                    className={`flex items-center justify-end gap-2 pl-3 pr-2.5 h-12 rounded-xl border transition-all min-w-[104px] ${
                      isDone
                        ? 'bg-slate-900/90 border-emerald-500/60'
                        : selectedLeft
                          ? 'bg-slate-900 border-slate-500 hover:border-white cursor-pointer'
                          : 'bg-slate-900/90 border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                      {wire.label}
                    </span>
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border-2 border-white/30"
                      style={{ backgroundColor: wire.color }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`mt-4 flex items-center justify-center gap-2 text-sm font-medium ${
              completed ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            {completed && <CheckCircle2 className="w-4 h-4" />}
            <span>{feedback}</span>
          </div>
          <p className="mt-1 text-center text-xs text-slate-500">
            İpucu: Fişe sürükleyip bırakabilir veya önce sol sonra sağ renge dokunabilirsiniz.
          </p>
        </div>
      </div>
    </div>
  );
}
