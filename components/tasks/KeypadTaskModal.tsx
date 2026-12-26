'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Delete, KeyRound, X } from 'lucide-react';
import { gameAudio } from '@/lib/audio';

interface KeypadTaskModalProps {
  onComplete: () => void;
  onClose: () => void;
}

function generateAccessCode(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function KeypadTaskModal({ onComplete, onClose }: KeypadTaskModalProps) {
  const targetCode = useMemo(() => generateAccessCode(), []);

  const [input, setInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'wrong' | 'success'>('idle');
  const [message, setMessage] = useState('Not kağıdındaki 4 haneli şifreyi girin.');

  const handleDigit = useCallback(
    (d: string) => {
      if (status === 'success') return;
      if (input.length >= 4) return;
      gameAudio.keyBeep(Number(d));
      setStatus('idle');
      setInput((prev) => prev + d);
    },
    [input.length, status]
  );

  const handleClear = useCallback(() => {
    if (status === 'success') return;
    gameAudio.click();
    setInput('');
    setStatus('idle');
    setMessage('Giriş temizlendi.');
  }, [status]);

  const handleSubmit = useCallback(() => {
    if (status === 'success') return;
    if (input.length < 4) {
      gameAudio.error();
      setStatus('wrong');
      setMessage('Lütfen 4 haneli şifrenin tamamını girin.');
      return;
    }
    if (input === targetCode) {
      gameAudio.taskComplete();
      setStatus('success');
      setMessage('Erişim onaylandı! Köprü kilidi açıldı.');
    } else {
      gameAudio.error();
      setStatus('wrong');
      setMessage('Hatalı şifre! Tekrar deneyin.');
      setTimeout(() => {
        setInput('');
      }, 320);
    }
  }, [input, status, targetCode]);

  useEffect(() => {
    if (status !== 'success') return;
    const t = setTimeout(onComplete, 650);
    return () => clearTimeout(t);
  }, [status, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setInput((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleSubmit, onClose]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-[#0c1424] border border-slate-700/60 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Şifre Girişi
              </h2>
              <p className="text-xs text-slate-400">Köprü · Güvenlik terminali</p>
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

        <div className="p-5 flex flex-col items-center gap-4">
          {/* Sticky note showing the random code */}
          <div className="w-full flex items-center justify-between gap-4">
            <div
              className={`flex-1 rounded-xl px-4 py-3 border transition-colors ${
                status === 'success'
                  ? 'bg-emerald-950/70 border-emerald-500/70'
                  : status === 'wrong'
                    ? 'bg-rose-950/70 border-rose-500/70'
                    : 'bg-[#070d18] border-slate-700'
              }`}
            >
              <div className="text-[11px] text-slate-400 mb-1">Girilen Kod</div>
              <div className="font-mono text-3xl font-bold tracking-[0.35em] text-white tabular-nums h-9 flex items-center">
                {input.padEnd(4, '·')}
              </div>
            </div>

            <div className="rotate-2 shrink-0 w-28 rounded-lg bg-amber-100 text-slate-900 p-2.5 shadow-lg border border-amber-300/80">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                Bugünün Kodu
              </div>
              <div className="font-mono text-2xl font-bold tracking-widest tabular-nums text-slate-950 mt-0.5">
                {targetCode}
              </div>
            </div>
          </div>

          {/* Numeric keypad */}
          <div className="grid grid-cols-3 gap-2.5 w-full">
            {keys.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => handleDigit(digit)}
                className="h-14 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-600/60 font-mono text-xl font-bold text-white transition-all cursor-pointer"
              >
                {digit}
              </button>
            ))}

            <button
              type="button"
              onClick={handleClear}
              className="h-14 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 active:scale-95 border border-rose-700/50 text-xs font-semibold text-rose-200 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <Delete className="w-4 h-4" />
              Temizle
            </button>

            <button
              type="button"
              onClick={() => handleDigit('0')}
              className="h-14 rounded-xl bg-slate-800/90 hover:bg-slate-700 active:scale-95 border border-slate-600/60 font-mono text-xl font-bold text-white transition-all cursor-pointer"
            >
              0
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              className="h-14 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-950 text-xs font-bold flex items-center justify-center transition-all cursor-pointer"
            >
              Onayla
            </button>
          </div>

          <div
            className={`flex items-center gap-2 text-sm font-medium ${
              status === 'success'
                ? 'text-emerald-400'
                : status === 'wrong'
                  ? 'text-rose-400'
                  : 'text-slate-300'
            }`}
          >
            {status === 'success' && <CheckCircle2 className="w-4 h-4" />}
            <span>{message}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
