'use client';

import React from 'react';
import { Lock, Radiation, ZapOff, X } from 'lucide-react';
import {
  SABOTAGE_CONFIG,
  type ActiveSabotage,
  type SabotageCooldowns,
  type SabotageType,
} from '@/lib/game-types';

interface SabotageMenuProps {
  cooldowns: SabotageCooldowns;
  activeSabotage: ActiveSabotage | null;
  doorsLockedUntil: number | null;
  now: number;
  onTrigger: (type: SabotageType) => void;
  onClose: () => void;
}

const ICONS: Record<SabotageType, React.ReactNode> = {
  lights: <ZapOff className="w-5 h-5" />,
  doors: <Lock className="w-5 h-5" />,
  reactor: <Radiation className="w-5 h-5" />,
};

export function SabotageMenu({
  cooldowns,
  activeSabotage,
  doorsLockedUntil,
  now,
  onTrigger,
  onClose,
}: SabotageMenuProps) {
  const hasCriticalActive =
    activeSabotage?.type === 'lights' || activeSabotage?.type === 'reactor';

  const items: SabotageType[] = ['lights', 'doors', 'reactor'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#110b12] border border-rose-500/40 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-rose-900/50">
          <div>
            <h2 className="font-display text-lg font-bold text-rose-100">Sabotaj Menüsü</h2>
            <p className="text-xs text-rose-300/80">
              Mürettebatı yavaşlatmak için gemi sistemlerini devre dışı bırakın.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-rose-300/80 hover:text-white hover:bg-rose-950/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {items.map((type) => {
            const cfg = SABOTAGE_CONFIG[type];
            const remainingMs = Math.max(0, cooldowns[type] - now);
            const remainingSec = Math.ceil(remainingMs / 1000);
            const isDoorActive = type === 'doors' && doorsLockedUntil !== null && doorsLockedUntil > now;
            const isCriticalThis = activeSabotage?.type === type;
            const blockedByOther = type !== 'doors' && hasCriticalActive && !isCriticalThis;
            const disabled = remainingSec > 0 || isDoorActive || isCriticalThis || blockedByOther;

            return (
              <button
                key={type}
                type="button"
                disabled={disabled}
                onClick={() => onTrigger(type)}
                className={`w-full text-left rounded-xl p-4 border transition-all flex items-start gap-3.5 ${
                  isCriticalThis || isDoorActive
                    ? 'bg-rose-950/70 border-rose-400/70 text-rose-100 cursor-default'
                    : disabled
                      ? 'bg-slate-900/70 border-slate-800 text-slate-400 cursor-not-allowed'
                      : 'bg-rose-950/35 border-rose-800/60 hover:bg-rose-900/50 hover:border-rose-400 text-white cursor-pointer active:scale-[0.99]'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-xl shrink-0 flex items-center justify-center border ${
                    isCriticalThis || isDoorActive
                      ? 'bg-rose-500 text-white border-rose-300'
                      : disabled
                        ? 'bg-slate-800 text-slate-500 border-slate-700'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                  }`}
                >
                  {ICONS[type]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-base truncate">{cfg.title}</span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap shrink-0 ${
                        isCriticalThis || isDoorActive
                          ? 'text-amber-300'
                          : remainingSec > 0
                            ? 'text-slate-400'
                            : blockedByOther
                              ? 'text-slate-500'
                              : 'text-emerald-400'
                      }`}
                    >
                      {isCriticalThis
                        ? 'Aktif'
                        : isDoorActive
                          ? `Açılıyor: ${Math.ceil(((doorsLockedUntil ?? now) - now) / 1000)} sn`
                          : remainingSec > 0
                            ? `${remainingSec} sn`
                            : blockedByOther
                              ? 'Meşgul'
                              : 'Hazır'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {cfg.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
