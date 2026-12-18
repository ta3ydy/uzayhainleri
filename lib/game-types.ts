export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'PLAYING'
  | 'MEETING'
  | 'EJECTION'
  | 'GAME_OVER';

export type PlayerRole = 'CREWMATE' | 'IMPOSTOR';

export type RoomId = 'reactor' | 'cafe' | 'electric' | 'bridge' | 'corridor';

export type TaskType = 'wiring' | 'keypad' | 'asteroids' | 'card_swipe';

export type SabotageType = 'lights' | 'doors' | 'reactor';

export type WinTeam = 'CREWMATE' | 'IMPOSTOR' | null;

export type WinReason = 'tasks' | 'impostor_ejected' | 'eliminations' | 'reactor' | null;

export interface SuitColor {
  id: string;
  label: string;
  primary: string;
  shadow: string;
  highlight: string;
}

export const SUIT_COLORS: SuitColor[] = [
  { id: 'kirmizi', label: 'Kırmızı', primary: '#E11D48', shadow: '#881337', highlight: '#FB7185' },
  { id: 'mavi', label: 'Mavi', primary: '#2563EB', shadow: '#1E3A8A', highlight: '#60A5FA' },
  { id: 'turkuaz', label: 'Turkuaz', primary: '#06B6D4', shadow: '#155E75', highlight: '#67E8F9' },
  { id: 'yesil', label: 'Yeşil', primary: '#10B981', shadow: '#065F46', highlight: '#6EE7B7' },
  { id: 'sari', label: 'Sarı', primary: '#F59E0B', shadow: '#92400E', highlight: '#FCD34D' },
  { id: 'turuncu', label: 'Turuncu', primary: '#F97316', shadow: '#9A3412', highlight: '#FDBA74' },
  { id: 'mor', label: 'Mor', primary: '#9333EA', shadow: '#581C87', highlight: '#C084FC' },
  { id: 'pembe', label: 'Pembe', primary: '#EC4899', shadow: '#9D174D', highlight: '#F472B6' },
];

export const SABOTAGE_CONFIG: Record<
  SabotageType,
  {
    id: SabotageType;
    title: string;
    shortTitle: string;
    description: string;
    alertText: string;
    fixText: string;
    cooldownMs: number;
    durationMs?: number;
  }
> = {
  lights: {
    id: 'lights',
    title: 'Işıkları Kapat',
    shortTitle: 'Işık Kesintisi',
    description: 'Mürettebatın görüş alanını ciddi şekilde daraltır. Elektrik odasından düzeltilir.',
    alertText: 'Işıklar kesildi! Elektrik odasından güç şalterini açın.',
    fixText: 'Işıklar yeniden açıldı.',
    cooldownMs: 25000,
  },
  doors: {
    id: 'doors',
    title: 'Kapıları Kilitle',
    shortTitle: 'Kapı Kilidi',
    description: 'Dört odanın giriş kapılarını 10 saniye boyunca çelik bariyerle kapatır.',
    alertText: 'Kapılar kilitlendi! Tüm oda girişleri geçici olarak kapatıldı.',
    fixText: 'Kapı kilitleri açıldı.',
    cooldownMs: 20000,
    durationMs: 10000,
  },
  reactor: {
    id: 'reactor',
    title: 'Reaktör Arızası',
    shortTitle: 'Reaktör Arızası',
    description: '30 saniyelik çöküş sayacı başlatır. Durdurulmazsa Hain kazanır.',
    alertText: 'Acil durum: Reaktör arızası! Çöküşten önce Reaktör odasında dengeleyin.',
    fixText: 'Reaktör başarıyla dengelendi.',
    cooldownMs: 35000,
    durationMs: 30000,
  },
};

export interface PlayerState {
  id: string;
  name: string;
  colorId: string;
  isHost: boolean;
  connected: boolean;
  alive: boolean;
  role: PlayerRole | null; // Masked on client unless self or GAME_OVER
  x: number;
  y: number;
  facing: 'left' | 'right';
  moving: boolean;
  completedTasks: TaskType[];
  emergencyMeetingsLeft: number;
  killCooldownEndsAt: number;
  lastSeenAt: number;
}

export interface CorpseState {
  id: string;
  victimId: string;
  victimName: string;
  colorId: string;
  x: number;
  y: number;
  roomId: RoomId;
  reported: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColorId: string;
  text: string;
  createdAt: number;
  isSystem?: boolean;
  isGhost?: boolean;
}

export interface ActiveSabotage {
  type: SabotageType;
  startedAt: number;
  endsAt: number | null; // Used by doors (auto-unlock) and reactor (meltdown deadline)
}

export interface SabotageCooldowns {
  lights: number;
  doors: number;
  reactor: number;
}

export interface MeetingState {
  callerId: string;
  callerName: string;
  reason: 'emergency' | 'body';
  victimName?: string;
  victimColorId?: string;
  startedAt: number;
  endsAt: number;
  votes: Record<string, string>; // voterId -> targetId or 'skip'
}

export interface EjectionResult {
  ejectedId: string | null;
  ejectedName: string | null;
  ejectedColorId: string | null;
  wasImpostor: boolean | null;
  reasonText: string;
  isTie: boolean;
  isSkip: boolean;
  endsAt: number;
}

export interface StatusAlert {
  id: string;
  text: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
  createdAt: number;
}

export interface RoomSnapshot {
  code: string;
  phase: GamePhase;
  phaseEndsAt: number | null;
  players: PlayerState[];
  corpses: CorpseState[];
  chat: ChatMessage[];
  activeSabotage: ActiveSabotage | null;
  doorsLockedUntil: number | null;
  sabotageCooldowns: SabotageCooldowns;
  meeting: MeetingState | null;
  ejection: EjectionResult | null;
  taskProgress: {
    completed: number;
    total: number;
    percent: number;
  };
  alert: StatusAlert | null;
  winTeam: WinTeam;
  winReason: WinReason;
  serverTime: number;
  roundNumber: number;
}

export type ClientActionPayload =
  | { type: 'update_profile'; name?: string; colorId?: string }
  | { type: 'start_game' }
  | { type: 'move'; x: number; y: number; facing: 'left' | 'right'; moving: boolean }
  | { type: 'complete_task'; taskType: TaskType }
  | { type: 'eliminate'; targetId: string }
  | { type: 'sabotage'; sabotageType: SabotageType }
  | { type: 'fix_sabotage'; sabotageType: 'lights' | 'reactor' }
  | { type: 'report_body'; corpseId: string }
  | { type: 'emergency_meeting' }
  | { type: 'chat'; text: string }
  | { type: 'vote'; targetId: string } // playerId or 'skip'
  | { type: 'reset_lobby' }
  | { type: 'leave' };

export const ALL_TASKS: TaskType[] = ['wiring', 'keypad', 'asteroids', 'card_swipe'];

export const TASK_META: Record<
  TaskType,
  { id: TaskType; title: string; shortTitle: string; roomId: RoomId; roomLabel: string; hint: string }
> = {
  wiring: {
    id: 'wiring',
    title: 'Kabloları Bağla',
    shortTitle: 'Kablolar',
    roomId: 'electric',
    roomLabel: 'Elektrik',
    hint: 'Aynı renkli fişleri doğru soketlerle eşleştirin.',
  },
  keypad: {
    id: 'keypad',
    title: 'Şifre Girişi',
    shortTitle: 'Şifre',
    roomId: 'bridge',
    roomLabel: 'Köprü',
    hint: 'Not kağıdındaki 4 haneli erişim kodunu tuşlayın.',
  },
  asteroids: {
    id: 'asteroids',
    title: 'Asteroidleri Vur',
    shortTitle: 'Asteroidler',
    roomId: 'reactor',
    roomLabel: 'Reaktör',
    hint: 'Süre dolmadan 6 hareketli asteroidi imha edin.',
  },
  card_swipe: {
    id: 'card_swipe',
    title: 'Kart Okutma',
    shortTitle: 'Kart Okut',
    roomId: 'cafe',
    roomLabel: 'Kafe',
    hint: 'Kimlik kartını okuyucudan dengeli hızda geçirin.',
  },
};

export const ROOM_LABELS: Record<RoomId, string> = {
  reactor: 'Reaktör',
  cafe: 'Kafe',
  electric: 'Elektrik',
  bridge: 'Köprü',
  corridor: 'Merkez Koridor',
};

export const MIN_PLAYERS_TO_START = 3;
export const MAX_PLAYERS_PER_ROOM = 10;
export const KILL_COOLDOWN_MS = 18000;
export const KILL_RANGE = 98;
export const REPORT_RANGE = 115;
export const INTERACT_RANGE = 112;
export const MEETING_DURATION_MS = 75000;
export const ROLE_REVEAL_MS = 4500;
export const EJECTION_DURATION_MS = 5000;
