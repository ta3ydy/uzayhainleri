'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Crosshair,
  Link2,
  Lock,
  LogOut,
  Megaphone,
  Play,
  Radiation,
  RotateCcw,
  Send,
  ShieldAlert,
  Smartphone,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import {
  ALL_TASKS,
  MIN_PLAYERS_TO_START,
  ROOM_LABELS,
  SABOTAGE_CONFIG,
  SUIT_COLORS,
  TASK_META,
  type ClientActionPayload,
  type RoomId,
  type RoomSnapshot,
  type SabotageType,
  type TaskType,
} from '@/lib/game-types';
import { gameAudio } from '@/lib/audio';
import { AstronautPreview } from './AstronautPreview';
import { SpaceshipCanvas, type ProximityContext } from './SpaceshipCanvas';
import { VirtualJoystick } from './VirtualJoystick';
import { SabotageMenu } from './SabotageMenu';
import { MeetingModal } from './MeetingModal';
import { WiringTaskModal } from './tasks/WiringTaskModal';
import { KeypadTaskModal } from './tasks/KeypadTaskModal';
import { AsteroidsTaskModal } from './tasks/AsteroidsTaskModal';
import { CardSwipeTaskModal } from './tasks/CardSwipeTaskModal';

interface SessionInfo {
  roomCode: string;
  playerId: string;
  sessionToken: string;
}

const PROFILE_KEY = 'uzay_hainleri_profile_v1';
const SESSION_KEY = 'uzay_hainleri_session_v1';

const DEFAULT_PROXIMITY: ProximityContext = {
  currentRoomId: 'cafe',
  nearTask: null,
  nearCorpse: null,
  nearKillTarget: null,
  nearEmergency: false,
  nearFix: null,
};

export function GameClient() {
  const [nickname, setNickname] = useState('Astronot');
  const [colorId, setColorId] = useState(SUIT_COLORS[0].id);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'info' | 'warning' | 'danger' | 'success' } | null>(null);

  const [session, setSession] = useState<SessionInfo | null>(null);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(false);

  const [activeTaskModal, setActiveTaskModal] = useState<TaskType | null>(null);
  const [sabotageMenuOpen, setSabotageMenuOpen] = useState(false);
  const [taskDrawerOpen, setTaskDrawerOpen] = useState(false);
  const [lobbyChatDraft, setLobbyChatDraft] = useState('');

  const [proximity, setProximity] = useState<ProximityContext>(DEFAULT_PROXIMITY);
  const [now, setNow] = useState(() => Date.now());
  const [isTouchOrNarrow, setIsTouchOrNarrow] = useState(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState(false);
  const [portraitDismissed, setPortraitDismissed] = useState(false);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const joystickVectorRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const prevPhaseRef = useRef<string | null>(null);
  const prevSabotageRef = useRef<string | null>(null);
  const prevDoorsLockedRef = useRef<boolean>(false);
  const prevAlertIdRef = useRef<string | null>(null);
  const prevChatCountRef = useRef<number>(0);
  const lastSnapshotAtRef = useRef<number>(0);

  const safeReplaceUrl = useCallback((url: string) => {
    try {
      window.history.replaceState({}, '', url);
    } catch {
      // Sandboxed iframes or strict origins may reject history mutations
    }
  }, []);

  const resetLocalRoomState = useCallback(
    (message?: string) => {
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // Ignore storage errors
      }
      setSession(null);
      setRoom(null);
      setConnected(false);
      setActiveTaskModal(null);
      setSabotageMenuOpen(false);
      setTaskDrawerOpen(false);
      prevPhaseRef.current = null;
      prevSabotageRef.current = null;
      prevDoorsLockedRef.current = false;
      prevAlertIdRef.current = null;
      prevChatCountRef.current = 0;
      safeReplaceUrl(window.location.pathname || '/');
      if (message) {
        setErrorMsg(message);
      }
    },
    [safeReplaceUrl]
  );

  const showToast = useCallback(
    (text: string, tone: 'info' | 'warning' | 'danger' | 'success' = 'info') => {
      setToastMsg({ text, tone });
    },
    []
  );

  // Auto-hide toast after 3.8s
  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  // Clear error after 5s
  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => setErrorMsg(null), 5000);
    return () => clearTimeout(t);
  }, [errorMsg]);

  // Tick local clock for smooth cooldown timers & countdown displays
  const activePhase = room?.phase ?? null;
  useEffect(() => {
    if (!activePhase || activePhase === 'LOBBY') return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [activePhase]);

  // Detect touch device / narrow viewport (<900px) & portrait orientation
  useEffect(() => {
    const check = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const coarse =
        window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
      setIsTouchOrNarrow(coarse || w < 900);
      setIsPortraitMobile(w < 900 && h > w);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Load saved profile + URL room code + attempt session restore
  useEffect(() => {
    queueMicrotask(() => {
      try {
        let initialNick = nickname;
        let initialColor = colorId;
        const savedProfile = localStorage.getItem(PROFILE_KEY);
        if (savedProfile) {
          const parsed = JSON.parse(savedProfile);
          if (typeof parsed.nickname === 'string' && parsed.nickname.trim()) {
            initialNick = parsed.nickname;
            setNickname(parsed.nickname);
          }
          if (typeof parsed.colorId === 'string') {
            initialColor = parsed.colorId;
            setColorId(parsed.colorId);
          }
        }

        const params = new URLSearchParams(window.location.search);
        const urlCode = params.get('oda');
        if (urlCode) {
          setJoinCode(urlCode.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4));
        }

        const savedSession = sessionStorage.getItem(SESSION_KEY);
        if (savedSession) {
          const s: SessionInfo = JSON.parse(savedSession);
          if (s?.roomCode && s?.playerId && s?.sessionToken) {
            if (!urlCode || urlCode.toUpperCase() === s.roomCode.toUpperCase()) {
              fetch(`/api/rooms/${encodeURIComponent(s.roomCode)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  name: initialNick,
                  colorId: initialColor,
                  playerId: s.playerId,
                  sessionToken: s.sessionToken,
                }),
              })
                .then(async (res) => {
                  if (!res.ok) {
                    sessionStorage.removeItem(SESSION_KEY);
                    return;
                  }
                  const data = await res.json();
                  setSession({
                    roomCode: data.roomCode,
                    playerId: data.playerId,
                    sessionToken: data.sessionToken,
                  });
                  setRoom(data.snapshot);
                })
                .catch(() => {});
            }
          }
        }
      } catch {
        // Ignore storage access errors
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist profile preference
  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify({ nickname, colorId }));
    } catch {
      // Ignore
    }
  }, [nickname, colorId]);

  // Connect to SSE real-time stream with automatic HTTP polling fallback
  useEffect(() => {
    if (!session) return;
    let disposed = false;
    lastSnapshotAtRef.current = Date.now();

    const baseQuery = `playerId=${encodeURIComponent(
      session.playerId
    )}&token=${encodeURIComponent(session.sessionToken)}`;
    const streamUrl = `/api/rooms/${encodeURIComponent(session.roomCode)}/stream?${baseQuery}`;
    const stateUrl = `/api/rooms/${encodeURIComponent(session.roomCode)}/state?${baseQuery}`;

    const applySnapshot = (snap: RoomSnapshot) => {
      if (disposed) return;
      lastSnapshotAtRef.current = Date.now();
      setRoom(snap);
      setConnected(true);
    };

    const pollSnapshot = async () => {
      if (disposed) return;
      try {
        const res = await fetch(stateUrl, { cache: 'no-store' });
        if (disposed) return;
        if (res.status === 404 || res.status === 400) {
          resetLocalRoomState('Oda süresi doldu veya sunucu yeniden başlatıldı.');
          return;
        }
        if (!res.ok) return;
        const data = await res.json().catch(() => null);
        if (data?.snapshot) {
          applySnapshot(data.snapshot);
        }
      } catch {
        if (!disposed) setConnected(false);
      }
    };

    let es: EventSource | null = null;
    let sseOpen = false;
    try {
      es = new EventSource(streamUrl);
      es.onopen = () => {
        if (disposed) return;
        sseOpen = true;
        setConnected(true);
      };
      es.onmessage = (ev) => {
        try {
          const snap: RoomSnapshot = JSON.parse(ev.data);
          applySnapshot(snap);
        } catch {
          // Ignore malformed packet
        }
      };
      es.addEventListener('error', (ev) => {
        if (disposed) return;
        sseOpen = false;
        setConnected(false);
        const maybeData = (ev as MessageEvent)?.data;
        if (typeof maybeData === 'string' && maybeData.includes('geçersiz')) {
          es?.close();
          resetLocalRoomState('Oda süresi doldu veya sunucu yeniden başlatıldı.');
          return;
        }
        void pollSnapshot();
      });
    } catch {
      sseOpen = false;
      void pollSnapshot();
    }

    // Safety fallback poll if SSE is buffered or disconnected behind a proxy
    const pollId = setInterval(() => {
      if (disposed) return;
      const staleMs = Date.now() - lastSnapshotAtRef.current;
      if (!sseOpen || staleMs > 2400) {
        void pollSnapshot();
      }
    }, 1000);

    return () => {
      disposed = true;
      clearInterval(pollId);
      es?.close();
      setConnected(false);
    };
  }, [session, resetLocalRoomState]);

  const me = useMemo(
    () => (room && session ? room.players.find((p) => p.id === session.playerId) ?? null : null),
    [room, session]
  );

  // Trigger audio & toast side-effects when real-time room state changes
  useEffect(() => {
    if (!room) return;
    const serverNow = room.serverTime;

    if (room.alert && room.alert.id !== prevAlertIdRef.current) {
      prevAlertIdRef.current = room.alert.id;
      const alertData = room.alert;
      if (room.phase !== 'LOBBY') {
        queueMicrotask(() => showToast(alertData.text, alertData.tone));
      }
    }

    if (room.phase !== prevPhaseRef.current) {
      const prev = prevPhaseRef.current;
      prevPhaseRef.current = room.phase;

      if (room.phase === 'MEETING') {
        queueMicrotask(() => {
          setActiveTaskModal(null);
          setSabotageMenuOpen(false);
        });
        gameAudio.emergency();
      } else if (room.phase === 'ROLE_REVEAL') {
        queueMicrotask(() => {
          setActiveTaskModal(null);
          setSabotageMenuOpen(false);
          setTaskDrawerOpen(false);
        });
        gameAudio.taskComplete();
      } else if (room.phase === 'GAME_OVER' && prev !== 'GAME_OVER') {
        queueMicrotask(() => {
          setActiveTaskModal(null);
          setSabotageMenuOpen(false);
        });
        const iWon = me?.role === room.winTeam;
        if (iWon) gameAudio.victory();
        else gameAudio.defeat();
      } else if (room.phase === 'LOBBY') {
        queueMicrotask(() => {
          setActiveTaskModal(null);
          setSabotageMenuOpen(false);
        });
      }
    }

    const sabType = room.activeSabotage?.type ?? null;
    if (sabType !== prevSabotageRef.current) {
      prevSabotageRef.current = sabType;
      if (sabType === 'reactor') gameAudio.sabotageAlarm();
      if (sabType === 'lights') gameAudio.lightsOff();
    }

    const doorsLockedNow = Boolean(room.doorsLockedUntil && room.doorsLockedUntil > serverNow);
    if (doorsLockedNow && !prevDoorsLockedRef.current) {
      gameAudio.doorLock();
    }
    prevDoorsLockedRef.current = doorsLockedNow;

    if (room.chat.length > prevChatCountRef.current && prevChatCountRef.current > 0) {
      const latest = room.chat[room.chat.length - 1];
      if (!latest.isSystem && latest.senderId !== session?.playerId) {
        gameAudio.chatMessage();
      }
    }
    prevChatCountRef.current = room.chat.length;
  }, [room, me?.role, session?.playerId, showToast]);

  const sendAction = useCallback(
    async (action: ClientActionPayload, silent = false) => {
      if (!session) return false;
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(session.roomCode)}/action`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerId: session.playerId,
            sessionToken: session.sessionToken,
            action,
          }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          if (res.status === 404 || data?.notFound) {
            resetLocalRoomState('Oda süresi doldu veya sunucu yeniden başlatıldı.');
            return false;
          }
          if (!silent && data?.error) setErrorMsg(data.error);
          return false;
        }
        if (data?.snapshot) {
          lastSnapshotAtRef.current = Date.now();
          setRoom(data.snapshot);
        }
        return true;
      } catch {
        if (!silent) setErrorMsg('Sunucuya bağlanılamadı.');
        return false;
      }
    },
    [session, resetLocalRoomState]
  );

  const handleMove = useCallback(
    (x: number, y: number, facing: 'left' | 'right', moving: boolean) => {
      void sendAction({ type: 'move', x, y, facing, moving }, true);
    },
    [sendAction]
  );

  const handleCreateRoom = async () => {
    gameAudio.click();
    const cleaned = nickname.trim();
    if (cleaned.length < 2) {
      setErrorMsg('Lütfen en az 2 harfli bir takma ad girin.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleaned, colorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Oda oluşturulamadı.');
        return;
      }
      const nextSession: SessionInfo = {
        roomCode: data.roomCode,
        playerId: data.playerId,
        sessionToken: data.sessionToken,
      };
      setSession(nextSession);
      setRoom(data.snapshot);
      lastSnapshotAtRef.current = Date.now();
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } catch {
        // Ignore storage errors inside sandboxed iframes
      }
      safeReplaceUrl(`?oda=${data.roomCode}`);
    } catch {
      setErrorMsg('Sunucuya ulaşılamadı. Tekrar deneyin.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    gameAudio.click();
    const cleaned = nickname.trim();
    const code = joinCode.trim().toUpperCase();
    if (cleaned.length < 2) {
      setErrorMsg('Lütfen en az 2 harfli bir takma ad girin.');
      return;
    }
    if (code.length !== 4) {
      setErrorMsg('Lütfen 4 harfli oda kodunu girin.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleaned, colorId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? 'Odaya katılınamadı.');
        return;
      }
      const nextSession: SessionInfo = {
        roomCode: data.roomCode,
        playerId: data.playerId,
        sessionToken: data.sessionToken,
      };
      setSession(nextSession);
      setRoom(data.snapshot);
      lastSnapshotAtRef.current = Date.now();
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } catch {
        // Ignore storage errors inside sandboxed iframes
      }
      safeReplaceUrl(`?oda=${data.roomCode}`);
    } catch {
      setErrorMsg('Odaya bağlanırken hata oluştu.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    gameAudio.click();
    if (session) {
      await sendAction({ type: 'leave' }, true);
    }
    resetLocalRoomState();
  };

  const handleCopy = async (kind: 'code' | 'link') => {
    if (!room) return;
    gameAudio.click();
    const value =
      kind === 'code'
        ? room.code
        : `${window.location.origin}${window.location.pathname}?oda=${room.code}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      showToast(kind === 'code' ? 'Oda kodu kopyalandı.' : 'Davet bağlantısı kopyalandı.', 'success');
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      showToast('Kopyalama desteklenmedi.', 'warning');
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    gameAudio.muted = next;
    if (!next) gameAudio.click();
  };

  const handleTriggerSabotage = async (type: SabotageType) => {
    const ok = await sendAction({ type: 'sabotage', sabotageType: type });
    if (ok) {
      setSabotageMenuOpen(false);
    }
  };

  const handlePrimaryUseAction = () => {
    gameAudio.click();
    if (proximity.nearFix) {
      void sendAction({ type: 'fix_sabotage', sabotageType: proximity.nearFix });
      gameAudio.taskComplete();
      return;
    }
    if (proximity.nearTask) {
      setActiveTaskModal(proximity.nearTask);
      return;
    }
    if (proximity.nearEmergency) {
      void sendAction({ type: 'emergency_meeting' });
    }
  };

  const handleCompleteTask = useCallback(
    async (taskType: TaskType) => {
      setActiveTaskModal(null);
      await sendAction({ type: 'complete_task', taskType });
    },
    [sendAction]
  );

  const handleReportBody = () => {
    if (!proximity.nearCorpse) return;
    gameAudio.click();
    void sendAction({ type: 'report_body', corpseId: proximity.nearCorpse.id });
  };

  const handleEliminate = () => {
    if (!proximity.nearKillTarget) return;
    gameAudio.eliminate();
    void sendAction({ type: 'eliminate', targetId: proximity.nearKillTarget.id });
  };

  // --- Computed HUD Helpers ---
  const isImpostor = me?.role === 'IMPOSTOR';
  const killCooldownSec = me ? Math.max(0, Math.ceil((me.killCooldownEndsAt - now) / 1000)) : 0;
  const doorsLockedSec =
    room?.doorsLockedUntil && room.doorsLockedUntil > now
      ? Math.ceil((room.doorsLockedUntil - now) / 1000)
      : 0;
  const reactorSec =
    room?.activeSabotage?.type === 'reactor' && room.activeSabotage.endsAt
      ? Math.max(0, Math.ceil((room.activeSabotage.endsAt - now) / 1000))
      : 0;

  const primaryUseEnabled = Boolean(
    proximity.nearFix || proximity.nearTask || proximity.nearEmergency
  );
  const primaryUseLabel = proximity.nearFix
    ? proximity.nearFix === 'reactor'
      ? 'Dengele'
      : 'Tamir Et'
    : proximity.nearTask
      ? 'Görevi Yap'
      : proximity.nearEmergency
        ? 'Toplantı'
        : 'Görevi Yap';

  // --- 1. HOME / ENTRY VIEW ---
  if (!session || !room) {
    return (
      <main className="relative min-h-[100dvh] w-full flex flex-col overflow-hidden bg-[#060a13]">
        <div className="fixed inset-0 z-0 pointer-events-none">
          <Image
            src="/images/space-backdrop.jpg"
            alt="Uzay istasyonu ve yıldızlı gökyüzü"
            fill
            priority
            referrerPolicy="no-referrer"
            className="object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060a13]/75 via-[#060a13]/65 to-[#060a13]/95" />
        </div>

        <header className="relative z-10 flex items-center justify-between gap-4 px-6 sm:px-10 py-5 max-w-6xl w-full mx-auto">
          <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0">
            Uzay Hainleri
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            className="w-10 h-10 rounded-xl bg-slate-900/70 border border-slate-700/60 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </header>

        <section className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 pb-10">
          <div className="w-full max-w-5xl grid lg:grid-cols-[1.1fr_1fr] gap-8 lg:gap-12 items-center">
            {/* Hero copy */}
            <div className="space-y-5 text-center lg:text-left">
              <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                Mürettebatı tamamla, aramızdaki haini bul.
              </h1>
              <p className="text-base sm:text-lg text-slate-300 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Arkadaşlarınızla gerçek zamanlı oynayabileceğiniz çok oyunculu Türkçe sosyal çıkarım oyunu. Dört etkileşimli görevi tamamlayın, sabotajları durdurun ve acil toplantılarda oylayarak haini ortaya çıkarın.
              </p>
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-400">
                <span>3 – 10 Oyuncu</span>
                <span aria-hidden="true">·</span>
                <span>4 Etkileşimli Görev</span>
                <span aria-hidden="true">·</span>
                <span>Gerçek Zamanlı Oda</span>
              </div>
            </div>

            {/* Join / Create Card */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28 }}
              className="rounded-2xl bg-[#0c1424]/92 backdrop-blur-md border border-slate-700/60 shadow-2xl p-5 sm:p-6 space-y-5"
            >
              {/* Suit preview & Nickname */}
              <div className="flex items-center gap-4">
                <div className="shrink-0 w-20 h-20 rounded-2xl bg-[#070d18] border border-slate-700/80 flex items-center justify-center">
                  <AstronautPreview colorId={colorId} size={64} />
                </div>
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="nickname-input"
                    className="block text-xs font-semibold text-slate-300 mb-1.5"
                  >
                    Takma Adınız
                  </label>
                  <input
                    id="nickname-input"
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    maxLength={16}
                    placeholder="Örn: YıldızKaptan"
                    className="w-full h-11 rounded-xl bg-slate-900 border border-slate-700 px-3.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              {/* Color selector */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">
                  Uzay Giysisi Rengi —{' '}
                  <span className="text-white">
                    {SUIT_COLORS.find((c) => c.id === colorId)?.label}
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-2">
                  {SUIT_COLORS.map((c) => {
                    const selected = colorId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-label={c.label}
                        title={c.label}
                        onClick={() => {
                          gameAudio.click();
                          setColorId(c.id);
                        }}
                        className={`aspect-square rounded-xl border-2 transition-transform cursor-pointer ${
                          selected
                            ? 'border-white scale-110 shadow-lg'
                            : 'border-slate-900/60 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.primary }}
                      />
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                  {errorMsg}
                </div>
              )}

              {/* Create Room primary action */}
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateRoom}
                className="w-full h-12 rounded-xl bg-cyan-500 hover:bg-cyan-400 active:scale-[0.99] text-slate-950 font-display font-bold text-base flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60"
              >
                <Play className="w-4 h-4 fill-current" />
                Oda Oluştur
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-slate-800" />
                <span className="px-3 text-xs text-slate-500">veya kod ile katıl</span>
                <div className="flex-1 border-t border-slate-800" />
              </div>

              {/* Join Room */}
              <form onSubmit={handleJoinRoom} className="flex items-center gap-2.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) =>
                    setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))
                  }
                  placeholder="KOD"
                  maxLength={4}
                  className="w-28 sm:w-32 h-11 rounded-xl bg-slate-900 border border-slate-700 px-3 text-center font-mono text-base font-bold tracking-[0.25em] text-white placeholder:text-slate-600 focus:outline-none focus:border-cyan-400 uppercase"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-[0.99] border border-slate-600/80 text-white font-semibold text-sm transition-all cursor-pointer disabled:opacity-60"
                >
                  Odaya Katıl
                </button>
              </form>
            </motion.div>
          </div>
        </section>
      </main>
    );
  }

  // --- 2. LOBBY VIEW ---
  if (room.phase === 'LOBBY') {
    const canStart = Boolean(me?.isHost && room.players.length >= MIN_PLAYERS_TO_START);
    const takenColors = new Set(
      room.players.filter((p) => p.id !== myPlayerId(session)).map((p) => p.colorId)
    );

    const handleLobbyChat = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = lobbyChatDraft.trim();
      if (!trimmed) return;
      void sendAction({ type: 'chat', text: trimmed });
      setLobbyChatDraft('');
    };

    return (
      <main className="relative min-h-[100dvh] w-full flex flex-col bg-[#060a13] overflow-x-hidden">
        <div className="fixed inset-0 z-0 pointer-events-none">
          <Image
            src="/images/space-backdrop.jpg"
            alt="Uzay istasyonu arka planı"
            fill
            referrerPolicy="no-referrer"
            className="object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060a13]/85 via-[#060a13]/80 to-[#060a13]" />
        </div>

        <header className="relative z-10 flex items-center justify-between gap-4 px-4 sm:px-8 py-4 border-b border-slate-800/80 max-w-6xl w-full mx-auto">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display text-lg font-extrabold text-white whitespace-nowrap shrink-0">
              Uzay Hainleri
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs sm:text-sm text-slate-300 truncate">
              {connected ? 'Bağlı' : 'Yeniden bağlanıyor...'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
              className="w-9 h-9 rounded-lg bg-slate-900/80 border border-slate-700/70 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleLeave}
              className="h-9 px-3 rounded-lg bg-slate-900/80 hover:bg-rose-950/70 border border-slate-700/70 hover:border-rose-500/60 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Ayrıl
            </button>
          </div>
        </header>

        <div className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 grid lg:grid-cols-[1.3fr_1fr] gap-6">
          {/* Players & Room Code */}
          <div className="flex flex-col gap-5">
            {/* Room Code strip */}
            <div className="rounded-2xl bg-[#0c1424]/92 border border-slate-700/60 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-slate-400">Oda Kodu</div>
                <div className="font-mono text-3xl sm:text-4xl font-bold tracking-[0.28em] text-cyan-300 tabular-nums mt-0.5">
                  {room.code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('code')}
                  className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600/70 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copiedType === 'code' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  Kodu Kopyala
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy('link')}
                  className="h-10 px-3.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-xs font-semibold text-cyan-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copiedType === 'link' ? <Check className="w-4 h-4 text-emerald-400" /> : <Link2 className="w-4 h-4" />}
                  Bağlantıyı Paylaş
                </button>
              </div>
            </div>

            {/* Players Grid */}
            <div className="rounded-2xl bg-[#0c1424]/92 border border-slate-700/60 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-cyan-400" />
                  Bekleme Odası ({room.players.length}/10)
                </h2>
                <span className="text-xs text-slate-400">
                  En az {MIN_PLAYERS_TO_START} oyuncu
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {room.players.map((p) => {
                  const suit = SUIT_COLORS.find((c) => c.id === p.colorId) ?? SUIT_COLORS[0];
                  return (
                    <div
                      key={p.id}
                      className={`rounded-xl p-3 border flex items-center gap-3 ${
                        p.id === session.playerId
                          ? 'bg-cyan-950/35 border-cyan-500/50'
                          : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <AstronautPreview colorId={p.colorId} size={46} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-white truncate">
                          {p.name}
                          {p.id === session.playerId ? ' (Sen)' : ''}
                        </div>
                        <div className="text-xs text-slate-400 flex items-center gap-1.5">
                          <span>{suit.label}</span>
                          {p.isHost && <span className="text-amber-400 font-semibold">· Kurucu</span>}
                          {!p.connected && <span className="text-rose-400">· Bağlantı Koptu</span>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Quick suit swap in lobby */}
              <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-400">Renk Değiştir:</span>
                <div className="flex items-center gap-1.5">
                  {SUIT_COLORS.map((c) => {
                    const isMine = me?.colorId === c.id;
                    const isTaken = takenColors.has(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        disabled={isTaken}
                        title={isTaken ? `${c.label} (Alındı)` : c.label}
                        onClick={() => {
                          gameAudio.click();
                          setColorId(c.id);
                          void sendAction({ type: 'update_profile', colorId: c.id });
                        }}
                        className={`w-7 h-7 rounded-lg border-2 transition-transform ${
                          isMine
                            ? 'border-white scale-110'
                            : isTaken
                              ? 'border-transparent opacity-25 cursor-not-allowed'
                              : 'border-slate-900 hover:scale-105 cursor-pointer'
                        }`}
                        style={{ backgroundColor: c.primary }}
                      />
                    );
                  })}
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-rose-950/70 border border-rose-500/50 px-3.5 py-2 text-xs text-rose-200">
                  {errorMsg}
                </div>
              )}

              {me?.isHost ? (
                <button
                  type="button"
                  disabled={!canStart}
                  onClick={() => {
                    gameAudio.click();
                    void sendAction({ type: 'start_game' });
                  }}
                  className={`w-full h-12 rounded-xl font-display font-bold text-base flex items-center justify-center gap-2 transition-all ${
                    canStart
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer active:scale-[0.99]'
                      : 'bg-slate-800 text-slate-400 border border-slate-700 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {canStart
                    ? 'Oyunu Başlat'
                    : `Oyunu Başlat (${room.players.length}/${MIN_PLAYERS_TO_START})`}
                </button>
              ) : (
                <div className="text-center text-sm text-slate-300 py-3 rounded-xl bg-slate-900/60 border border-slate-800">
                  Oda kurucusunun oyunu başlatması bekleniyor...
                </div>
              )}
            </div>
          </div>

          {/* Lobby Chat */}
          <div className="rounded-2xl bg-[#0c1424]/92 border border-slate-700/60 flex flex-col h-[420px] lg:h-auto lg:min-h-[460px] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 text-sm font-bold text-white">
              Lobi Sohbeti
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto dark-scroll p-4 flex flex-col gap-2">
              {room.chat.map((m) =>
                m.isSystem ? (
                  <div
                    key={m.id}
                    className="text-center text-[11px] text-cyan-300/85 py-1 border-y border-slate-800/50"
                  >
                    {m.text}
                  </div>
                ) : (
                  <div key={m.id} className="text-sm leading-snug">
                    <span className="font-bold text-slate-200 mr-1.5">{m.senderName}:</span>
                    <span className="text-slate-300 break-words">{m.text}</span>
                  </div>
                )
              )}
            </div>
            <form
              onSubmit={handleLobbyChat}
              className="p-3 border-t border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                value={lobbyChatDraft}
                onChange={(e) => setLobbyChatDraft(e.target.value)}
                maxLength={200}
                placeholder="Sohbete yazın..."
                className="flex-1 min-w-0 h-10 rounded-xl bg-slate-900 border border-slate-700 px-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                aria-label="Gönder"
                className="h-10 px-3.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      </main>
    );
  }

  // --- 3. GAMEPLAY / OVERLAYS (locked to 100dvh) ---
  return (
    <div className="relative h-[100dvh] w-full overflow-hidden overscroll-none bg-[#050811] select-none">
      {/* Live 2D Spaceship Canvas */}
      <SpaceshipCanvas
        players={room.players}
        corpses={room.corpses}
        myId={session.playerId}
        phase={room.phase}
        roundNumber={room.roundNumber}
        activeSabotage={room.activeSabotage}
        doorsLockedUntil={room.doorsLockedUntil}
        isPlaying={room.phase === 'PLAYING'}
        inputDisabled={
          room.phase !== 'PLAYING' ||
          Boolean(activeTaskModal) ||
          sabotageMenuOpen
        }
        joystickVectorRef={joystickVectorRef}
        onMove={handleMove}
        onProximityChange={setProximity}
      />

      {/* Top HUD Bar */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        {/* Top-Left: Shared Task Bar + Room name + Tasks Toggle */}
        <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[260px] sm:max-w-[300px] w-full">
          <div className="rounded-xl bg-[#060a13]/82 backdrop-blur-md border border-slate-700/60 px-3 py-2">
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
              <span className="text-slate-200">Görev Çubuğu</span>
              <span className="font-mono text-emerald-400 tabular-nums">
                %{room.taskProgress.percent} ({room.taskProgress.completed}/{room.taskProgress.total})
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{ width: `${room.taskProgress.percent}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#060a13]/78 border border-slate-700/50 text-xs font-semibold text-slate-200 whitespace-nowrap">
              {ROOM_LABELS[proximity.currentRoomId as RoomId] ?? 'Merkez Koridor'}
            </span>
            {me?.role === 'CREWMATE' && room.phase === 'PLAYING' && (
              <button
                type="button"
                onClick={() => setTaskDrawerOpen((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-[#060a13]/82 hover:bg-slate-800 border border-slate-700/60 text-xs font-semibold text-cyan-300 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ClipboardList className="w-3.5 h-3.5" />
                Görevler ({me.completedTasks.length}/{ALL_TASKS.length})
              </button>
            )}
          </div>

          {/* Expandable task list */}
          {taskDrawerOpen && me?.role === 'CREWMATE' && (
            <div className="rounded-xl bg-[#0b1220]/95 backdrop-blur-md border border-slate-700/70 p-3 space-y-2 shadow-xl">
              {ALL_TASKS.map((t) => {
                const meta = TASK_META[t];
                const done = me.completedTasks.includes(t);
                return (
                  <div
                    key={t}
                    className={`flex items-center justify-between gap-2 text-xs ${
                      done ? 'text-emerald-400 line-through opacity-80' : 'text-slate-200'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 font-medium truncate">
                      {done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                      )}
                      {meta.title}
                    </span>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">
                      {meta.roomLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top-Right: Role label + Audio + Exit */}
        <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
          {me?.role && (
            <span
              className={`px-3 h-9 rounded-lg border text-xs font-bold flex items-center whitespace-nowrap ${
                isImpostor
                  ? 'bg-rose-950/85 border-rose-500/50 text-rose-300'
                  : 'bg-cyan-950/85 border-cyan-500/50 text-cyan-200'
              }`}
            >
              {isImpostor ? 'Hain' : 'Mürettebat'}
              {!me.alive ? ' (Hayalet)' : ''}
            </span>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
            className="w-9 h-9 rounded-lg bg-[#060a13]/82 border border-slate-700/60 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleLeave}
            aria-label="Odadan ayrıl"
            className="w-9 h-9 rounded-lg bg-[#060a13]/82 border border-slate-700/60 flex items-center justify-center text-slate-300 hover:text-rose-400 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Active Sabotage Warning Banner */}
      {room.phase === 'PLAYING' && (room.activeSabotage || doorsLockedSec > 0) && (
        <div className="pointer-events-none fixed top-16 sm:top-5 inset-x-0 z-20 flex justify-center px-3">
          <div className="rounded-xl bg-rose-950/92 backdrop-blur-md border border-rose-400/70 px-4 py-2 shadow-2xl flex items-center gap-2.5 text-rose-100 max-w-md">
            {room.activeSabotage?.type === 'reactor' ? (
              <Radiation className="w-5 h-5 text-rose-400 shrink-0 animate-spin" />
            ) : room.activeSabotage?.type === 'lights' ? (
              <ZapOff className="w-5 h-5 text-amber-300 shrink-0" />
            ) : (
              <Lock className="w-5 h-5 text-amber-300 shrink-0" />
            )}
            <div className="text-xs sm:text-sm font-bold leading-tight">
              {room.activeSabotage?.type === 'reactor' ? (
                <>
                  Reaktör Arızası! Çöküşe:{' '}
                  <span className="font-mono tabular-nums text-amber-300">{reactorSec} sn</span>
                </>
              ) : room.activeSabotage?.type === 'lights' ? (
                <span>Işıklar Kesildi! Elektrik odasından açın.</span>
              ) : (
                <>
                  Kapılar Kilitli!{' '}
                  <span className="font-mono tabular-nums text-amber-300">{doorsLockedSec} sn</span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Portrait Mobile Hint Toast */}
      {isPortraitMobile && !portraitDismissed && room.phase === 'PLAYING' && (
        <div className="fixed top-28 inset-x-4 z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-slate-900/92 border border-slate-600/70 px-3.5 py-2 text-xs text-slate-200 shadow-xl">
            <Smartphone className="w-4 h-4 text-cyan-400 shrink-0 rotate-90" />
            <span>En iyi deneyim için telefonu yatay çevirin.</span>
            <button
              type="button"
              onClick={() => setPortraitDismissed(true)}
              aria-label="Kapat"
              className="text-slate-400 hover:text-white ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Transient Alert Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4 ${
              room.activeSabotage || doorsLockedSec > 0 ? 'top-28 sm:top-20' : 'top-20'
            }`}
          >
            <div
              className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold border shadow-xl backdrop-blur-md ${
                toastMsg.tone === 'success'
                  ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200'
                  : toastMsg.tone === 'danger'
                    ? 'bg-rose-950/90 border-rose-400/60 text-rose-200'
                    : toastMsg.tone === 'warning'
                      ? 'bg-amber-950/90 border-amber-400/60 text-amber-200'
                      : 'bg-slate-900/90 border-slate-600 text-slate-100'
              }`}
            >
              {toastMsg.text}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Left: Virtual Joystick (ONLY touch devices or < 900px) */}
      {room.phase === 'PLAYING' && isTouchOrNarrow && (
        <div className="fixed left-4 bottom-5 sm:left-6 sm:bottom-6 z-20">
          <VirtualJoystick
            onVectorChange={(x, y) => {
              joystickVectorRef.current = { x, y };
            }}
          />
        </div>
      )}

      {/* Desktop keyboard hint */}
      {room.phase === 'PLAYING' && !isTouchOrNarrow && (
        <div className="pointer-events-none fixed left-5 bottom-4 z-20 text-xs text-slate-400/80 bg-[#060a13]/70 border border-slate-800/80 rounded-lg px-3 py-1.5">
          Hareket: WASD veya Ok Tuşları
        </div>
      )}

      {/* Bottom-Right: Context-Aware Circular Action Buttons */}
      {room.phase === 'PLAYING' && me?.alive && (
        <div className="fixed right-4 bottom-5 sm:right-6 sm:bottom-6 z-20 flex flex-col items-end gap-3">
          {/* Top row for Impostor: Sabotaj & Avla */}
          {isImpostor && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  gameAudio.click();
                  setSabotageMenuOpen(true);
                }}
                className="w-[70px] h-[70px] sm:w-[76px] sm:h-[76px] rounded-full bg-amber-600/90 hover:bg-amber-500 active:scale-95 border-2 border-amber-200/80 shadow-xl flex flex-col items-center justify-center gap-0.5 text-white transition-all cursor-pointer"
              >
                <ZapOff className="w-5 h-5" />
                <span className="text-[11px] font-bold leading-none">Sabotaj</span>
              </button>

              <button
                type="button"
                disabled={!proximity.nearKillTarget || killCooldownSec > 0}
                onClick={handleEliminate}
                className={`w-[74px] h-[74px] sm:w-[80px] sm:h-[80px] rounded-full border-2 shadow-xl flex flex-col items-center justify-center gap-0.5 transition-all ${
                  proximity.nearKillTarget && killCooldownSec === 0
                    ? 'bg-rose-600 hover:bg-rose-500 active:scale-95 border-rose-200 text-white shadow-[0_0_24px_rgba(225,29,72,0.65)] cursor-pointer'
                    : 'bg-slate-900/75 border-slate-700 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Crosshair className="w-6 h-6" />
                <span className="text-[11px] font-bold leading-none tabular-nums">
                  {killCooldownSec > 0 ? `${killCooldownSec} sn` : 'Avla'}
                </span>
              </button>
            </div>
          )}

          {/* Bottom row: Bildir & Görevi Yap / Tamir Et / Toplantı */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={!proximity.nearCorpse}
              onClick={handleReportBody}
              className={`w-[70px] h-[70px] sm:w-[76px] sm:h-[76px] rounded-full border-2 shadow-xl flex flex-col items-center justify-center gap-0.5 transition-all ${
                proximity.nearCorpse
                  ? 'bg-rose-600 hover:bg-rose-500 active:scale-95 border-white text-white shadow-[0_0_24px_rgba(244,63,94,0.65)] cursor-pointer'
                  : 'bg-slate-900/70 border-slate-700/80 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Megaphone className="w-5 h-5" />
              <span className="text-[11px] font-bold leading-none">Bildir</span>
            </button>

            <button
              type="button"
              disabled={!primaryUseEnabled}
              onClick={handlePrimaryUseAction}
              className={`w-[76px] h-[76px] sm:w-[82px] sm:h-[82px] rounded-full border-2 shadow-xl flex flex-col items-center justify-center gap-0.5 transition-all ${
                primaryUseEnabled
                  ? proximity.nearFix
                    ? 'bg-amber-500 hover:bg-amber-400 active:scale-95 border-white text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.55)] cursor-pointer'
                    : proximity.nearEmergency
                      ? 'bg-rose-500 hover:bg-rose-400 active:scale-95 border-white text-white shadow-[0_0_24px_rgba(244,63,94,0.55)] cursor-pointer'
                      : 'bg-cyan-500 hover:bg-cyan-400 active:scale-95 border-white text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.55)] cursor-pointer'
                  : 'bg-slate-900/70 border-slate-700/80 text-slate-500 cursor-not-allowed'
              }`}
            >
              {proximity.nearFix ? (
                <Wrench className="w-6 h-6" />
              ) : proximity.nearEmergency ? (
                <AlertTriangle className="w-6 h-6" />
              ) : (
                <ClipboardList className="w-6 h-6" />
              )}
              <span className="text-[11px] font-bold leading-tight text-center px-1">
                {primaryUseLabel}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* --- MODALS & PHASE OVERLAYS --- */}

      {/* Role Reveal Overlay */}
      {room.phase === 'ROLE_REVEAL' && me?.role && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040711]/95 backdrop-blur-md p-6 text-center">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4 }}
            className="flex flex-col items-center gap-4 max-w-md"
          >
            <AstronautPreview colorId={me.colorId} size={96} />
            <div className="text-sm font-medium text-slate-400">Rolünüz</div>
            <h2
              className={`font-display text-5xl sm:text-6xl font-extrabold tracking-tight ${
                isImpostor ? 'text-rose-500' : 'text-cyan-400'
              }`}
            >
              {isImpostor ? 'HAİN' : 'MÜRETTEBAT'}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {isImpostor
                ? 'Mürettebatı gizlice avla, sabotaj başlat ve kendini belli etmeden sayıları eşitle.'
                : 'Görev istasyonlarına gidip 4 görevi tamamla ve aranızdaki haini oylayarak gemiden at.'}
            </p>
          </motion.div>
        </div>
      )}

      {/* Interactive Mini-Game Modals */}
      {activeTaskModal === 'wiring' && (
        <WiringTaskModal
          onComplete={() => handleCompleteTask('wiring')}
          onClose={() => setActiveTaskModal(null)}
        />
      )}
      {activeTaskModal === 'keypad' && (
        <KeypadTaskModal
          onComplete={() => handleCompleteTask('keypad')}
          onClose={() => setActiveTaskModal(null)}
        />
      )}
      {activeTaskModal === 'asteroids' && (
        <AsteroidsTaskModal
          onComplete={() => handleCompleteTask('asteroids')}
          onClose={() => setActiveTaskModal(null)}
        />
      )}
      {activeTaskModal === 'card_swipe' && me && (
        <CardSwipeTaskModal
          playerName={me.name}
          colorId={me.colorId}
          onComplete={() => handleCompleteTask('card_swipe')}
          onClose={() => setActiveTaskModal(null)}
        />
      )}

      {/* Impostor Sabotage Menu */}
      {sabotageMenuOpen && isImpostor && (
        <SabotageMenu
          cooldowns={room.sabotageCooldowns}
          activeSabotage={room.activeSabotage}
          doorsLockedUntil={room.doorsLockedUntil}
          now={now}
          onTrigger={handleTriggerSabotage}
          onClose={() => setSabotageMenuOpen(false)}
        />
      )}

      {/* Emergency Meeting / Voting Modal */}
      {room.phase === 'MEETING' && room.meeting && (
        <MeetingModal
          meeting={room.meeting}
          players={room.players}
          chat={room.chat}
          myId={session.playerId}
          now={now}
          onVote={(targetId) => {
            gameAudio.voteLock();
            void sendAction({ type: 'vote', targetId });
          }}
          onSendChat={(text) => {
            void sendAction({ type: 'chat', text });
          }}
        />
      )}

      {/* Ejection Announcement Overlay */}
      {room.phase === 'EJECTION' && room.ejection && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#030610]/96 p-6 text-center">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center gap-5 max-w-md"
          >
            {room.ejection.ejectedColorId ? (
              <motion.div
                animate={{ rotate: 360, x: [0, 36] }}
                transition={{ duration: 4.5, ease: 'easeInOut' }}
              >
                <AstronautPreview colorId={room.ejection.ejectedColorId} size={86} />
              </motion.div>
            ) : (
              <ShieldAlert className="w-16 h-16 text-slate-400" />
            )}
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
              {room.ejection.reasonText}
            </h2>
            <p className="text-sm text-slate-400">Oyun birkaç saniye içinde devam ediyor...</p>
          </motion.div>
        </div>
      )}

      {/* Game Over Victory / Defeat Modal */}
      {room.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#040711]/92 backdrop-blur-md p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-xl rounded-2xl bg-[#0c1424] border border-slate-700/70 shadow-2xl p-6 flex flex-col gap-5 text-center"
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 mb-1">Oyun Bitti</div>
              <h2
                className={`font-display text-3xl sm:text-4xl font-extrabold tracking-tight ${
                  room.winTeam === 'CREWMATE' ? 'text-cyan-400' : 'text-rose-500'
                }`}
              >
                {room.winTeam === 'CREWMATE' ? 'MÜRETTEBAT KAZANDI' : 'HAİN KAZANDI'}
              </h2>
              <p className="text-sm text-slate-300 mt-1.5">
                {room.winReason === 'tasks'
                  ? 'Tüm gemi görevleri eksiksiz tamamlandı.'
                  : room.winReason === 'impostor_ejected'
                    ? 'Hain oylama sonucu gemiden uzaklaştırıldı.'
                    : room.winReason === 'reactor'
                      ? 'Reaktör arızası zamanında durdurulamadı.'
                      : 'Hain, mürettebat sayısını eşitleyerek gemiyi ele geçirdi.'}
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`rounded-xl p-3 border flex flex-col items-center gap-1 ${
                    p.role === 'IMPOSTOR'
                      ? 'bg-rose-950/50 border-rose-500/60'
                      : 'bg-slate-900/75 border-slate-700/70'
                  }`}
                >
                  <AstronautPreview colorId={p.colorId} size={44} alive={p.alive} />
                  <div className="text-xs font-bold text-white truncate max-w-full">{p.name}</div>
                  <div
                    className={`text-[11px] font-bold ${
                      p.role === 'IMPOSTOR' ? 'text-rose-400' : 'text-cyan-300'
                    }`}
                  >
                    {p.role === 'IMPOSTOR' ? 'Hain' : 'Mürettebat'}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-center gap-3 pt-1">
              {me?.isHost ? (
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.click();
                    void sendAction({ type: 'reset_lobby' });
                  }}
                  className="h-11 px-6 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tekrar Oyna
                </button>
              ) : (
                <span className="text-xs text-slate-400">
                  Kurucunun yeni turu başlatması bekleniyor...
                </span>
              )}
              <button
                type="button"
                onClick={handleLeave}
                className="h-11 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-semibold text-sm cursor-pointer"
              >
                Çıkış
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* Keep SABOTAGE_CONFIG referenced to ensure consistent copy */}
      <span className="sr-only">{SABOTAGE_CONFIG.lights.title}</span>
    </div>
  );
}

function myPlayerId(session: SessionInfo | null): string {
  return session?.playerId ?? '';
}
