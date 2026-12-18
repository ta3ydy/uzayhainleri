'use client';

import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, MessageSquare, Send, ShieldAlert, SkipForward, Users } from 'lucide-react';
import {
  SUIT_COLORS,
  type ChatMessage,
  type MeetingState,
  type PlayerState,
} from '@/lib/game-types';
import { AstronautPreview } from './AstronautPreview';

interface MeetingModalProps {
  meeting: MeetingState;
  players: PlayerState[];
  chat: ChatMessage[];
  myId: string;
  now: number;
  onVote: (targetId: string) => void;
  onSendChat: (text: string) => void;
}

export function MeetingModal({
  meeting,
  players,
  chat,
  myId,
  now,
  onVote,
  onSendChat,
}: MeetingModalProps) {
  const me = players.find((p) => p.id === myId);
  const myVote = meeting.votes[myId] ?? null;
  const remainingSec = Math.max(0, Math.ceil((meeting.endsAt - now) / 1000));
  const [draft, setDraft] = useState('');
  const [mobileTab, setMobileTab] = useState<'vote' | 'chat'>('vote');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chat.length, mobileTab]);

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setDraft('');
  };

  const aliveCount = players.filter((p) => p.alive).length;
  const votedCount = Object.keys(meeting.votes).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/88 backdrop-blur-md p-2 sm:p-4">
      <div className="w-full max-w-4xl h-[92dvh] max-h-[700px] rounded-2xl bg-[#0b1220] border border-slate-700/70 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-800 bg-[#0f172a]/90">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center ${
                meeting.reason === 'body'
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                  : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
              }`}
            >
              {meeting.reason === 'body' ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {meeting.reason === 'body' ? 'Ceset Bildirildi!' : 'Acil Toplantı!'}
              </h2>
              <p className="text-xs text-slate-400 truncate">
                {meeting.reason === 'body'
                  ? `${meeting.callerName}, ${meeting.victimName ?? 'bir oyuncuyu'} buldu`
                  : `${meeting.callerName} toplantı başlattı`}
                {' · '}
                {votedCount}/{aliveCount} oy kullanıldı
              </p>
            </div>
          </div>

          <div className="shrink-0 text-right">
            <div className="text-[11px] text-slate-400">Kalan Süre</div>
            <div
              className={`font-mono text-lg font-bold tabular-nums leading-tight ${
                remainingSec <= 15 ? 'text-rose-400' : 'text-cyan-300'
              }`}
            >
              {remainingSec} sn
            </div>
          </div>
        </div>

        {/* Mobile tab switch */}
        <div className="md:hidden shrink-0 grid grid-cols-2 gap-1 p-1.5 bg-slate-900/90 border-b border-slate-800">
          <button
            type="button"
            onClick={() => setMobileTab('vote')}
            className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
              mobileTab === 'vote'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            Oylama ({votedCount}/{aliveCount})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('chat')}
            className={`py-2 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors ${
              mobileTab === 'chat'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            Sohbet ({chat.length})
          </button>
        </div>

        {/* Body: Voting Grid + Live Chat */}
        <div className="flex-1 min-h-0 grid md:grid-cols-[1.2fr_1fr] overflow-hidden">
          {/* Voting panel */}
          <div
            className={`${
              mobileTab === 'vote' ? 'flex' : 'hidden'
            } md:flex flex-col min-h-0 p-3 sm:p-4 md:border-r border-slate-800 overflow-hidden`}
          >
            <div className="flex-1 min-h-0 overflow-y-auto dark-scroll grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-1 content-start">
              {players.map((p) => {
                const hasVoted = Boolean(meeting.votes[p.id]);
                const isMyChoice = myVote === p.id;
                const canVoteTarget = Boolean(me?.alive && !myVote && p.alive);
                const suit = SUIT_COLORS.find((c) => c.id === p.colorId) ?? SUIT_COLORS[0];

                return (
                  <div
                    key={p.id}
                    className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 transition-colors ${
                      !p.alive
                        ? 'bg-slate-950/60 border-slate-800/70 opacity-55'
                        : isMyChoice
                          ? 'bg-cyan-950/50 border-cyan-400'
                          : 'bg-slate-900/75 border-slate-700/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AstronautPreview colorId={p.colorId} size={42} alive={p.alive} />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">
                          {p.name}
                          {p.id === myId ? ' (Sen)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <span>{suit.label}</span>
                          {!p.alive ? (
                            <span className="text-rose-400">· Elendi</span>
                          ) : hasVoted ? (
                            <span className="text-emerald-400 font-semibold">· Oyladı</span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {p.alive && (
                      <button
                        type="button"
                        disabled={!canVoteTarget}
                        onClick={() => onVote(p.id)}
                        className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                          isMyChoice
                            ? 'bg-cyan-500 text-slate-950 flex items-center gap-1'
                            : canVoteTarget
                              ? 'bg-rose-600 hover:bg-rose-500 text-white cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {isMyChoice ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Oy Verildi
                          </>
                        ) : (
                          'Oyla'
                        )}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="shrink-0 pt-3 mt-2 border-t border-slate-800 flex items-center justify-between gap-3">
              <div className="text-xs text-slate-400">
                {!me?.alive
                  ? 'Elendiğiniz için oy kullanamazsınız.'
                  : myVote
                    ? 'Oyunuz kaydedildi. Diğer oyuncular bekleniyor...'
                    : 'Şüpheli birini seçin veya pas geçin.'}
              </div>

              <button
                type="button"
                disabled={!me?.alive || Boolean(myVote)}
                onClick={() => onVote('skip')}
                className={`shrink-0 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  myVote === 'skip'
                    ? 'bg-slate-200 text-slate-900'
                    : me?.alive && !myVote
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600 cursor-pointer'
                      : 'bg-slate-900 text-slate-500 border border-slate-800 cursor-not-allowed'
                }`}
              >
                <SkipForward className="w-4 h-4" />
                {myVote === 'skip' ? 'Pas Geçildi' : 'Pas Geç'}
              </button>
            </div>
          </div>

          {/* Turkish live chat panel (keyboard-friendly flex column) */}
          <div
            className={`${
              mobileTab === 'chat' ? 'flex' : 'hidden'
            } md:flex flex-col min-h-0 bg-[#080e1a] overflow-hidden`}
          >
            <div className="flex-1 min-h-0 overflow-y-auto dark-scroll p-3 sm:p-4 flex flex-col gap-2.5">
              {chat.length === 0 && (
                <div className="text-center text-xs text-slate-500 my-auto">
                  Henüz mesaj yok. Şüphelerinizi paylaşın!
                </div>
              )}
              {chat.map((m) => {
                if (m.isSystem) {
                  return (
                    <div
                      key={m.id}
                      className="text-center text-[11px] text-amber-300/90 py-1 px-2 border-y border-slate-800/60"
                    >
                      {m.text}
                    </div>
                  );
                }
                const isMine = m.senderId === myId;
                const suit = SUIT_COLORS.find((c) => c.id === m.senderColorId) ?? SUIT_COLORS[0];
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mb-0.5 px-1">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: suit.primary }}
                      />
                      <span className="font-semibold text-slate-300">{m.senderName}</span>
                      {m.isGhost && <span className="text-slate-500">(Hayalet)</span>}
                    </div>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-snug break-words ${
                        isMine
                          ? 'bg-cyan-600 text-white rounded-tr-sm'
                          : 'bg-slate-800 text-slate-100 rounded-tl-sm border border-slate-700/60'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="shrink-0 p-2.5 sm:p-3 border-t border-slate-800 bg-[#0b1220] flex items-center gap-2"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={200}
                placeholder={
                  me?.alive ? 'Mesaj yazın... (Örn: Kırmızı Elektrikteydi)' : 'Hayalet sohbetine yazın...'
                }
                className="flex-1 min-w-0 h-11 rounded-xl bg-slate-900 border border-slate-700 px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                aria-label="Gönder"
                className="shrink-0 h-11 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-950 font-bold text-sm flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Gönder</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
