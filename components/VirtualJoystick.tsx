'use client';

import React, { useRef, useState } from 'react';

interface VirtualJoystickProps {
  onVectorChange: (vx: number, vy: number) => void;
}

const MAX_RADIUS = 44;

export function VirtualJoystick({ onVectorChange }: VirtualJoystickProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromClientPos = (clientX: number, clientY: number) => {
    const base = baseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, MAX_RADIUS);
    const angle = Math.atan2(dy, dx);

    const kx = dist > 0 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0 ? Math.sin(angle) * clamped : 0;

    setKnob({ x: kx, y: ky });

    if (dist < 6) {
      onVectorChange(0, 0);
    } else {
      onVectorChange(kx / MAX_RADIUS, ky / MAX_RADIUS);
    }
  };

  const reset = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnob({ x: 0, y: 0 });
    onVectorChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Hareket kontrol kolu"
      onPointerDown={(e) => {
        if (pointerIdRef.current !== null) return;
        e.preventDefault();
        e.stopPropagation();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Some mobile browsers throw if pointer is already released
        }
        setActive(true);
        updateFromClientPos(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        updateFromClientPos(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        e.preventDefault();
        reset();
      }}
      onPointerCancel={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        reset();
      }}
      className={`relative w-32 h-32 rounded-full border-2 flex items-center justify-center touch-none select-none transition-colors ${
        active
          ? 'bg-slate-900/65 border-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.2)]'
          : 'bg-slate-950/45 border-slate-400/35'
      } backdrop-blur-sm`}
    >
      {/* Subtle direction notches */}
      <div className="absolute top-2.5 w-2 h-2 rounded-full bg-slate-300/35 pointer-events-none" />
      <div className="absolute bottom-2.5 w-2 h-2 rounded-full bg-slate-300/35 pointer-events-none" />
      <div className="absolute left-2.5 w-2 h-2 rounded-full bg-slate-300/35 pointer-events-none" />
      <div className="absolute right-2.5 w-2 h-2 rounded-full bg-slate-300/35 pointer-events-none" />

      {/* Inner thumb knob */}
      <div
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
        className={`w-14 h-14 rounded-full border-2 pointer-events-none transition-colors ${
          active
            ? 'bg-cyan-400/80 border-white shadow-[0_0_18px_rgba(34,211,238,0.55)]'
            : 'bg-slate-200/30 border-slate-200/55'
        }`}
      />
    </div>
  );
}
