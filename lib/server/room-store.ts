import crypto from 'crypto';
import {
  ALL_TASKS,
  EJECTION_DURATION_MS,
  INTERACT_RANGE,
  KILL_COOLDOWN_MS,
  KILL_RANGE,
  MAX_PLAYERS_PER_ROOM,
  MEETING_DURATION_MS,
  MIN_PLAYERS_TO_START,
  REPORT_RANGE,
  ROLE_REVEAL_MS,
  SABOTAGE_CONFIG,
  SUIT_COLORS,
  TASK_META,
  type ActiveSabotage,
  type ChatMessage,
  type ClientActionPayload,
  type CorpseState,
  type EjectionResult,
  type GamePhase,
  type MeetingState,
  type PlayerState,
  type RoomSnapshot,
  type SabotageCooldowns,
  type StatusAlert,
  type WinReason,
  type WinTeam,
} from '../game-types';
import {
  distanceBetween,
  EMERGENCY_BUTTON_POS,
  FIX_STATIONS,
  getRoomAtPosition,
  getSpawnPoint,
  resolveMove,
  TASK_STATIONS,
} from '../map-data';

interface InternalPlayer extends PlayerState {
  sessionToken: string;
}

interface Subscriber {
  playerId: string;
  send: (snapshot: RoomSnapshot) => void;
}

interface InternalRoom {
  code: string;
  createdAt: number;
  updatedAt: number;
  phase: GamePhase;
  phaseEndsAt: number | null;
  players: InternalPlayer[];
  corpses: CorpseState[];
  chat: ChatMessage[];
  activeSabotage: ActiveSabotage | null;
  doorsLockedUntil: number | null;
  sabotageCooldowns: SabotageCooldowns;
  meeting: MeetingState | null;
  ejection: EjectionResult | null;
  alert: StatusAlert | null;
  winTeam: WinTeam;
  winReason: WinReason;
  roundNumber: number;
  subscribers: Set<Subscriber>;
}

interface RoomStoreGlobal {
  rooms: Map<string, InternalRoom>;
  ticker: ReturnType<typeof setInterval> | null;
  disconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
}

const globalForRooms = globalThis as unknown as {
  __uzayHainleriStore?: RoomStoreGlobal;
};

if (!globalForRooms.__uzayHainleriStore) {
  globalForRooms.__uzayHainleriStore = {
    rooms: new Map<string, InternalRoom>(),
    ticker: null,
    disconnectTimers: new Map<string, ReturnType<typeof setTimeout>>(),
  };
} else if (!globalForRooms.__uzayHainleriStore.disconnectTimers) {
  globalForRooms.__uzayHainleriStore.disconnectTimers = new Map();
}

const store = globalForRooms.__uzayHainleriStore;

const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVYZ';
const ROOM_IDLE_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

function randomId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!store.rooms.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function sanitizeName(raw: string | undefined): string {
  const cleaned = (raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned.length >= 2 ? cleaned : `Astronot ${Math.floor(10 + Math.random() * 89)}`;
}

function sanitizeChat(raw: string | undefined): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
}

function pickAvailableColor(room: InternalRoom, preferred?: string): string {
  const taken = new Set(room.players.map((p) => p.colorId));
  if (preferred && SUIT_COLORS.some((c) => c.id === preferred) && !taken.has(preferred)) {
    return preferred;
  }
  const open = SUIT_COLORS.find((c) => !taken.has(c.id));
  if (open) return open.id;
  return preferred && SUIT_COLORS.some((c) => c.id === preferred)
    ? preferred
    : SUIT_COLORS[0].id;
}

function setAlert(
  room: InternalRoom,
  text: string,
  tone: StatusAlert['tone'] = 'info'
) {
  room.alert = {
    id: randomId('al'),
    text,
    tone,
    createdAt: Date.now(),
  };
}

function addSystemChat(room: InternalRoom, text: string) {
  room.chat.push({
    id: randomId('msg'),
    senderId: 'system',
    senderName: 'Gemi Sistemi',
    senderColorId: 'turkuaz',
    text,
    createdAt: Date.now(),
    isSystem: true,
  });
  if (room.chat.length > 100) {
    room.chat = room.chat.slice(-100);
  }
}

function computeTaskProgress(room: InternalRoom) {
  const crewmates = room.players.filter((p) => p.role === 'CREWMATE');
  if (crewmates.length === 0) {
    return { completed: 0, total: ALL_TASKS.length, percent: 0 };
  }
  const total = crewmates.length * ALL_TASKS.length;
  const completed = crewmates.reduce((sum, p) => sum + p.completedTasks.length, 0);
  const percent = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;
  return { completed, total, percent };
}

function buildSnapshotForPlayer(room: InternalRoom, viewerId: string): RoomSnapshot {
  const viewer = room.players.find((p) => p.id === viewerId);
  const revealAllRoles = room.phase === 'GAME_OVER';
  const viewerIsDead = viewer ? !viewer.alive : false;

  const players: PlayerState[] = room.players.map((p) => {
    const canSeeRole = revealAllRoles || p.id === viewerId;
    return {
      id: p.id,
      name: p.name,
      colorId: p.colorId,
      isHost: p.isHost,
      connected: p.connected,
      alive: p.alive,
      role: canSeeRole ? p.role : null,
      x: p.x,
      y: p.y,
      facing: p.facing,
      moving: p.moving,
      completedTasks: p.id === viewerId || revealAllRoles ? [...p.completedTasks] : [],
      emergencyMeetingsLeft: p.emergencyMeetingsLeft,
      killCooldownEndsAt: p.id === viewerId ? p.killCooldownEndsAt : 0,
      lastSeenAt: p.lastSeenAt,
    };
  });

  // Alive players shouldn't read ghost chat messages
  const visibleChat = room.chat.filter((m) => !m.isGhost || viewerIsDead || revealAllRoles);

  // Only reveal sabotage cooldowns to impostors
  const sabotageCooldowns: SabotageCooldowns =
    viewer?.role === 'IMPOSTOR' || revealAllRoles
      ? { ...room.sabotageCooldowns }
      : { lights: 0, doors: 0, reactor: 0 };

  return {
    code: room.code,
    phase: room.phase,
    phaseEndsAt: room.phaseEndsAt,
    players,
    corpses: room.corpses.map((c) => ({ ...c })),
    chat: visibleChat,
    activeSabotage: room.activeSabotage ? { ...room.activeSabotage } : null,
    doorsLockedUntil: room.doorsLockedUntil,
    sabotageCooldowns,
    meeting: room.meeting ? { ...room.meeting, votes: { ...room.meeting.votes } } : null,
    ejection: room.ejection ? { ...room.ejection } : null,
    taskProgress: computeTaskProgress(room),
    alert: room.alert ? { ...room.alert } : null,
    winTeam: room.winTeam,
    winReason: room.winReason,
    serverTime: Date.now(),
    roundNumber: room.roundNumber,
  };
}

function broadcast(room: InternalRoom) {
  room.updatedAt = Date.now();
  for (const sub of room.subscribers) {
    try {
      sub.send(buildSnapshotForPlayer(room, sub.playerId));
    } catch {
      room.subscribers.delete(sub);
    }
  }
}

function checkWinConditions(room: InternalRoom): boolean {
  if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return false;

  const progress = computeTaskProgress(room);
  const aliveCrew = room.players.filter((p) => p.alive && p.role === 'CREWMATE');
  const aliveImpostors = room.players.filter((p) => p.alive && p.role === 'IMPOSTOR');

  if (aliveImpostors.length === 0) {
    room.phase = 'GAME_OVER';
    room.winTeam = 'CREWMATE';
    room.winReason = 'impostor_ejected';
    room.phaseEndsAt = null;
    room.activeSabotage = null;
    room.doorsLockedUntil = null;
    setAlert(room, 'Hain uzaya fırlatıldı! Mürettebat kazandı.', 'success');
    return true;
  }

  if (progress.total > 0 && progress.completed >= progress.total) {
    room.phase = 'GAME_OVER';
    room.winTeam = 'CREWMATE';
    room.winReason = 'tasks';
    room.phaseEndsAt = null;
    room.activeSabotage = null;
    room.doorsLockedUntil = null;
    setAlert(room, 'Tüm görevler tamamlandı! Mürettebat kazandı.', 'success');
    return true;
  }

  if (aliveCrew.length <= aliveImpostors.length) {
    room.phase = 'GAME_OVER';
    room.winTeam = 'IMPOSTOR';
    room.winReason = 'eliminations';
    room.phaseEndsAt = null;
    room.activeSabotage = null;
    room.doorsLockedUntil = null;
    setAlert(room, 'Mürettebat sayıca eşitlendi! Hain kazandı.', 'danger');
    return true;
  }

  return false;
}

function respawnPlayersAtCafe(room: InternalRoom) {
  room.players.forEach((p, idx) => {
    const pos = getSpawnPoint(idx, room.players.length);
    p.x = pos.x;
    p.y = pos.y;
    p.moving = false;
    p.facing = pos.x >= EMERGENCY_BUTTON_POS.x ? 'left' : 'right';
  });
}

function resolveMeetingVotes(room: InternalRoom) {
  if (!room.meeting) return;
  const now = Date.now();
  const counts: Record<string, number> = {};

  for (const [, target] of Object.entries(room.meeting.votes)) {
    counts[target] = (counts[target] ?? 0) + 1;
  }

  let topTarget: string | null = null;
  let topVotes = 0;
  let isTie = false;

  for (const [target, count] of Object.entries(counts)) {
    if (count > topVotes) {
      topVotes = count;
      topTarget = target;
      isTie = false;
    } else if (count === topVotes && count > 0) {
      isTie = true;
    }
  }

  let ejection: EjectionResult;

  if (!topTarget || isTie || topTarget === 'skip') {
    ejection = {
      ejectedId: null,
      ejectedName: null,
      ejectedColorId: null,
      wasImpostor: null,
      isTie: isTie && !!topTarget && topTarget !== 'skip',
      isSkip: !topTarget || topTarget === 'skip',
      reasonText:
        isTie && topTarget !== 'skip'
          ? 'Oylar eşit çıktı. Kimse uzaya fırlatılmadı.'
          : 'Kimse uzaya fırlatılmadı (Pas geçildi).',
      endsAt: now + EJECTION_DURATION_MS,
    };
  } else {
    const victim = room.players.find((p) => p.id === topTarget);
    if (victim) {
      victim.alive = false;
      const wasImpostor = victim.role === 'IMPOSTOR';
      ejection = {
        ejectedId: victim.id,
        ejectedName: victim.name,
        ejectedColorId: victim.colorId,
        wasImpostor,
        isTie: false,
        isSkip: false,
        reasonText: wasImpostor
          ? `${victim.name} bir haindi.`
          : `${victim.name} hain değildi.`,
        endsAt: now + EJECTION_DURATION_MS,
      };
      addSystemChat(room, `${victim.name} oylama sonucu gemiden atıldı.`);
    } else {
      ejection = {
        ejectedId: null,
        ejectedName: null,
        ejectedColorId: null,
        wasImpostor: null,
        isTie: false,
        isSkip: true,
        reasonText: 'Kimse uzaya fırlatılmadı.',
        endsAt: now + EJECTION_DURATION_MS,
      };
    }
  }

  room.meeting = null;
  room.ejection = ejection;
  room.phase = 'EJECTION';
  room.phaseEndsAt = ejection.endsAt;
  room.corpses = [];
  room.activeSabotage = null;
  room.doorsLockedUntil = null;
  broadcast(room);
}

function tickRooms() {
  const now = Date.now();
  for (const [code, room] of store.rooms.entries()) {
    // Cleanup stale idle rooms
    if (room.subscribers.size === 0 && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
      store.rooms.delete(code);
      continue;
    }

    let changed = false;

    // Auto-unlock doors after duration
    if (room.doorsLockedUntil && now >= room.doorsLockedUntil) {
      room.doorsLockedUntil = null;
      if (room.activeSabotage?.type === 'doors') {
        room.activeSabotage = null;
        setAlert(room, SABOTAGE_CONFIG.doors.fixText, 'success');
      }
      changed = true;
    }

    if (room.phase === 'ROLE_REVEAL' && room.phaseEndsAt && now >= room.phaseEndsAt) {
      room.phase = 'PLAYING';
      room.phaseEndsAt = null;
      for (const p of room.players) {
        if (p.role === 'IMPOSTOR') {
          p.killCooldownEndsAt = now + 10000;
        }
      }
      setAlert(room, 'Görevler başladı! Mürettebat görevleri tamamlamalı.', 'info');
      changed = true;
    } else if (
      room.phase === 'PLAYING' &&
      room.activeSabotage?.type === 'reactor' &&
      room.activeSabotage.endsAt &&
      now >= room.activeSabotage.endsAt
    ) {
      room.phase = 'GAME_OVER';
      room.winTeam = 'IMPOSTOR';
      room.winReason = 'reactor';
      room.phaseEndsAt = null;
      room.activeSabotage = null;
      room.doorsLockedUntil = null;
      setAlert(room, 'Reaktör çöktü! Hain kazandı.', 'danger');
      changed = true;
    } else if (room.phase === 'MEETING' && room.meeting && now >= room.meeting.endsAt) {
      resolveMeetingVotes(room);
      continue;
    } else if (room.phase === 'EJECTION' && room.ejection && now >= room.ejection.endsAt) {
      room.ejection = null;
      if (!checkWinConditions(room)) {
        room.phase = 'PLAYING';
        room.phaseEndsAt = null;
        room.roundNumber += 1;
        respawnPlayersAtCafe(room);
        for (const p of room.players) {
          if (p.role === 'IMPOSTOR' && p.alive) {
            p.killCooldownEndsAt = now + KILL_COOLDOWN_MS;
          }
        }
        setAlert(room, 'Oyun devam ediyor!', 'info');
      }
      changed = true;
    }

    if (changed) {
      broadcast(room);
    }
  }
}

function ensureTicker() {
  if (!store.ticker) {
    store.ticker = setInterval(tickRooms, 500);
  }
}

function promoteHostIfNeeded(room: InternalRoom) {
  if (room.players.length === 0) return;
  if (!room.players.some((p) => p.isHost)) {
    const firstConnected = room.players.find((p) => p.connected) ?? room.players[0];
    firstConnected.isHost = true;
  }
}

export function createRoom(nameRaw: string, colorIdRaw?: string) {
  ensureTicker();
  const code = generateRoomCode();
  const now = Date.now();
  const playerId = randomId('pl');
  const sessionToken = randomId('tk');

  const colorId =
    colorIdRaw && SUIT_COLORS.some((c) => c.id === colorIdRaw)
      ? colorIdRaw
      : SUIT_COLORS[0].id;

  const spawn = getSpawnPoint(0, 4);
  const host: InternalPlayer = {
    id: playerId,
    sessionToken,
    name: sanitizeName(nameRaw),
    colorId,
    isHost: true,
    connected: true,
    alive: true,
    role: null,
    x: spawn.x,
    y: spawn.y,
    facing: 'right',
    moving: false,
    completedTasks: [],
    emergencyMeetingsLeft: 1,
    killCooldownEndsAt: 0,
    lastSeenAt: now,
  };

  const room: InternalRoom = {
    code,
    createdAt: now,
    updatedAt: now,
    phase: 'LOBBY',
    phaseEndsAt: null,
    players: [host],
    corpses: [],
    chat: [
      {
        id: randomId('msg'),
        senderId: 'system',
        senderName: 'Gemi Sistemi',
        senderColorId: 'turkuaz',
        text: `${host.name} odayı oluşturdu. Oda kodu: ${code}`,
        createdAt: now,
        isSystem: true,
      },
    ],
    activeSabotage: null,
    doorsLockedUntil: null,
    sabotageCooldowns: { lights: 0, doors: 0, reactor: 0 },
    meeting: null,
    ejection: null,
    alert: null,
    winTeam: null,
    winReason: null,
    roundNumber: 1,
    subscribers: new Set(),
  };

  store.rooms.set(code, room);

  return {
    roomCode: code,
    playerId,
    sessionToken,
    snapshot: buildSnapshotForPlayer(room, playerId),
  };
}

export function getRoomPublicInfo(codeRaw: string) {
  const code = codeRaw.toUpperCase().trim();
  const room = store.rooms.get(code);
  if (!room) return null;
  return {
    code: room.code,
    phase: room.phase,
    playerCount: room.players.length,
    maxPlayers: MAX_PLAYERS_PER_ROOM,
    takenColors: room.players.map((p) => p.colorId),
  };
}

export function joinRoom(
  codeRaw: string,
  nameRaw: string,
  colorIdRaw?: string,
  existingPlayerId?: string,
  existingToken?: string
) {
  ensureTicker();
  const code = codeRaw.toUpperCase().trim();
  const room = store.rooms.get(code);
  if (!room) {
    return { error: 'Oda bulunamadı. Oda kodunu kontrol edin.' };
  }

  // Reconnect support for page refreshes / mobile background switches
  if (existingPlayerId && existingToken) {
    const existing = room.players.find(
      (p) => p.id === existingPlayerId && p.sessionToken === existingToken
    );
    if (existing) {
      existing.connected = true;
      existing.lastSeenAt = Date.now();
      broadcast(room);
      return {
        roomCode: code,
        playerId: existing.id,
        sessionToken: existing.sessionToken,
        snapshot: buildSnapshotForPlayer(room, existing.id),
      };
    }
  }

  if (room.phase !== 'LOBBY') {
    return { error: 'Bu odada oyun zaten başlamış. Lobiye dönülmesini bekleyin.' };
  }

  if (room.players.length >= MAX_PLAYERS_PER_ROOM) {
    return { error: 'Oda dolu! En fazla 10 oyuncu katılabilir.' };
  }

  const now = Date.now();
  const playerId = randomId('pl');
  const sessionToken = randomId('tk');
  const colorId = pickAvailableColor(room, colorIdRaw);
  const spawn = getSpawnPoint(room.players.length, room.players.length + 1);

  const player: InternalPlayer = {
    id: playerId,
    sessionToken,
    name: sanitizeName(nameRaw),
    colorId,
    isHost: false,
    connected: true,
    alive: true,
    role: null,
    x: spawn.x,
    y: spawn.y,
    facing: 'right',
    moving: false,
    completedTasks: [],
    emergencyMeetingsLeft: 1,
    killCooldownEndsAt: 0,
    lastSeenAt: now,
  };

  room.players.push(player);
  respawnPlayersAtCafe(room);
  addSystemChat(room, `${player.name} odaya katıldı.`);
  broadcast(room);

  return {
    roomCode: code,
    playerId,
    sessionToken,
    snapshot: buildSnapshotForPlayer(room, playerId),
  };
}

export function getRoomSnapshotForPlayer(
  codeRaw: string,
  playerId: string,
  sessionToken: string
): RoomSnapshot | null {
  ensureTicker();
  const code = codeRaw.toUpperCase().trim();
  const room = store.rooms.get(code);
  if (!room) return null;
  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return null;
  player.connected = true;
  player.lastSeenAt = Date.now();
  return buildSnapshotForPlayer(room, playerId);
}

export function subscribeToRoom(
  codeRaw: string,
  playerId: string,
  sessionToken: string,
  send: (snapshot: RoomSnapshot) => void
): (() => void) | null {
  ensureTicker();
  const code = codeRaw.toUpperCase().trim();
  const room = store.rooms.get(code);
  if (!room) return null;

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return null;

  const timerKey = `${code}:${playerId}`;
  const pendingTimer = store.disconnectTimers.get(timerKey);
  if (pendingTimer) {
    clearTimeout(pendingTimer);
    store.disconnectTimers.delete(timerKey);
  }

  player.connected = true;
  player.lastSeenAt = Date.now();

  const subscriber: Subscriber = { playerId, send };
  room.subscribers.add(subscriber);

  // Send immediate initial state
  send(buildSnapshotForPlayer(room, playerId));
  broadcast(room);

  return () => {
    room.subscribers.delete(subscriber);
    const stillConnected = Array.from(room.subscribers).some((s) => s.playerId === playerId);
    if (!stillConnected) {
      // Short grace period so page refreshes / Strict Mode remounts / brief network blips
      // don't immediately mark the player offline or transfer host privileges.
      const prevTimer = store.disconnectTimers.get(timerKey);
      if (prevTimer) clearTimeout(prevTimer);
      const timer = setTimeout(() => {
        store.disconnectTimers.delete(timerKey);
        const liveRoom = store.rooms.get(code);
        if (!liveRoom) return;
        const reconnected = Array.from(liveRoom.subscribers).some((s) => s.playerId === playerId);
        if (reconnected) return;
        const target = liveRoom.players.find((p) => p.id === playerId);
        if (!target) return;
        if (Date.now() - target.lastSeenAt < 3000) return;
        target.connected = false;
        promoteHostIfNeeded(liveRoom);
        broadcast(liveRoom);
      }, 3500);
      store.disconnectTimers.set(timerKey, timer);
    }
  };
}

export function handleRoomAction(
  codeRaw: string,
  playerId: string,
  sessionToken: string,
  action: ClientActionPayload
): { ok: true; snapshot: RoomSnapshot } | { ok: false; error: string; notFound?: boolean } {
  ensureTicker();
  const code = codeRaw.toUpperCase().trim();
  const room = store.rooms.get(code);
  if (!room) return { ok: false, error: 'Oda bulunamadı.', notFound: true };

  const player = room.players.find(
    (p) => p.id === playerId && p.sessionToken === sessionToken
  );
  if (!player) return { ok: false, error: 'Yetkisiz oyuncu oturumu.', notFound: true };

  const now = Date.now();
  player.lastSeenAt = now;
  player.connected = true;

  switch (action.type) {
    case 'update_profile': {
      if (room.phase !== 'LOBBY') {
        return { ok: false, error: 'Oyun sırasında görünüm değiştirilemez.' };
      }
      if (action.name) player.name = sanitizeName(action.name);
      if (action.colorId) player.colorId = pickAvailableColor(room, action.colorId);
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'leave': {
      room.players = room.players.filter((p) => p.id !== playerId);
      addSystemChat(room, `${player.name} odadan ayrıldı.`);
      promoteHostIfNeeded(room);
      if (room.players.length === 0) {
        store.rooms.delete(code);
      } else {
        checkWinConditions(room);
        broadcast(room);
      }
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'start_game': {
      if (!player.isHost) {
        return { ok: false, error: 'Oyunu yalnızca oda kurucusu başlatabilir.' };
      }
      if (room.phase !== 'LOBBY') {
        return { ok: false, error: 'Oyun zaten devam ediyor.' };
      }
      if (room.players.length < MIN_PLAYERS_TO_START) {
        return {
          ok: false,
          error: `Oyunu başlatmak için en az ${MIN_PLAYERS_TO_START} oyuncu gerekli.`,
        };
      }

      const impostorIdx = Math.floor(Math.random() * room.players.length);
      room.players.forEach((p, idx) => {
        p.role = idx === impostorIdx ? 'IMPOSTOR' : 'CREWMATE';
        p.alive = true;
        p.completedTasks = [];
        p.emergencyMeetingsLeft = 1;
        p.killCooldownEndsAt = now + 10000;
      });
      respawnPlayersAtCafe(room);
      room.corpses = [];
      room.meeting = null;
      room.ejection = null;
      room.activeSabotage = null;
      room.doorsLockedUntil = null;
      room.sabotageCooldowns = {
        lights: now + 8000,
        doors: now + 8000,
        reactor: now + 14000,
      };
      room.winTeam = null;
      room.winReason = null;
      room.roundNumber = 1;
      room.phase = 'ROLE_REVEAL';
      room.phaseEndsAt = now + ROLE_REVEAL_MS;
      room.chat = [
        {
          id: randomId('msg'),
          senderId: 'system',
          senderName: 'Gemi Sistemi',
          senderColorId: 'turkuaz',
          text: 'Görev başladı! Hain aramızda saklanıyor.',
          createdAt: now,
          isSystem: true,
        },
      ];
      setAlert(room, 'Roller dağıtılıyor...', 'info');
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'move': {
      if (room.phase !== 'PLAYING' && room.phase !== 'LOBBY') {
        return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
      }

      const doorsLocked = Boolean(room.doorsLockedUntil && now < room.doorsLockedUntil);
      const clampedX = Math.max(120, Math.min(1680, action.x));
      const clampedY = Math.max(120, Math.min(980, action.y));

      // Guard against excessive teleport jumps
      const dx = clampedX - player.x;
      const dy = clampedY - player.y;
      const dist = Math.hypot(dx, dy);
      let nextX = clampedX;
      let nextY = clampedY;
      const maxStep = 140;
      if (dist > maxStep) {
        const ratio = maxStep / dist;
        nextX = player.x + dx * ratio;
        nextY = player.y + dy * ratio;
      }

      const resolved = player.alive
        ? resolveMove(player.x, player.y, nextX, nextY, doorsLocked)
        : { x: clampedX, y: clampedY };

      player.x = resolved.x;
      player.y = resolved.y;
      player.facing = action.facing;
      player.moving = action.moving;
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'complete_task': {
      if (room.phase !== 'PLAYING') {
        return { ok: false, error: 'Görevler yalnızca oyun sırasında yapılabilir.' };
      }
      if (player.role !== 'CREWMATE') {
        return { ok: false, error: 'Hain gerçek görev yapamaz.' };
      }
      if (!ALL_TASKS.includes(action.taskType)) {
        return { ok: false, error: 'Geçersiz görev türü.' };
      }
      if (player.completedTasks.includes(action.taskType)) {
        return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
      }

      const station = TASK_STATIONS.find((s) => s.id === action.taskType);
      if (station && player.alive && distanceBetween(player.x, player.y, station.x, station.y) > INTERACT_RANGE + 55) {
        return { ok: false, error: 'Görev istasyonuna biraz daha yaklaşın.' };
      }

      player.completedTasks.push(action.taskType);
      const taskTitle = TASK_META[action.taskType].title;
      setAlert(room, `${taskTitle} görevi tamamlandı!`, 'success');
      checkWinConditions(room);
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'eliminate': {
      if (room.phase !== 'PLAYING') {
        return { ok: false, error: 'Şu an bu işlem yapılamaz.' };
      }
      if (player.role !== 'IMPOSTOR' || !player.alive) {
        return { ok: false, error: 'Bu eylem yalnızca hayattaki hain içindir.' };
      }
      if (now < player.killCooldownEndsAt) {
        return { ok: false, error: 'Avlama bekleme süresi henüz dolmadı.' };
      }
      const target = room.players.find(
        (p) => p.id === action.targetId && p.alive && p.role === 'CREWMATE'
      );
      if (!target) {
        return { ok: false, error: 'Geçerli bir hedef bulunamadı.' };
      }
      if (distanceBetween(player.x, player.y, target.x, target.y) > KILL_RANGE + 28) {
        return { ok: false, error: 'Hedefe yeterince yakın değilsiniz.' };
      }

      target.alive = false;
      player.killCooldownEndsAt = now + KILL_COOLDOWN_MS;
      // Slight dash onto victim position
      const resolved = resolveMove(
        player.x,
        player.y,
        target.x,
        target.y,
        Boolean(room.doorsLockedUntil && now < room.doorsLockedUntil)
      );
      player.x = resolved.x;
      player.y = resolved.y;

      room.corpses.push({
        id: randomId('body'),
        victimId: target.id,
        victimName: target.name,
        colorId: target.colorId,
        x: target.x,
        y: target.y,
        roomId: getRoomAtPosition(target.x, target.y),
        reported: false,
      });

      checkWinConditions(room);
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'sabotage': {
      if (room.phase !== 'PLAYING') {
        return { ok: false, error: 'Sabotaj yalnızca oyun sırasında başlatılabilir.' };
      }
      if (player.role !== 'IMPOSTOR' || !player.alive) {
        return { ok: false, error: 'Sabotajı yalnızca hayattaki hain başlatabilir.' };
      }

      const sabType = action.sabotageType;
      const cfg = SABOTAGE_CONFIG[sabType];
      if (!cfg) {
        return { ok: false, error: 'Geçersiz sabotaj türü.' };
      }

      if (now < room.sabotageCooldowns[sabType]) {
        const secs = Math.ceil((room.sabotageCooldowns[sabType] - now) / 1000);
        return { ok: false, error: `${cfg.title} için ${secs} sn beklemelisiniz.` };
      }

      if (sabType === 'doors') {
        const endsAt = now + (cfg.durationMs ?? 10000);
        room.doorsLockedUntil = endsAt;
        room.sabotageCooldowns.doors = now + cfg.cooldownMs;
        if (!room.activeSabotage) {
          room.activeSabotage = { type: 'doors', startedAt: now, endsAt };
        }
        setAlert(room, cfg.alertText, 'warning');
        addSystemChat(room, 'Gemi kapıları geçici olarak kilitlendi.');
        broadcast(room);
        return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
      }

      if (room.activeSabotage && (room.activeSabotage.type === 'lights' || room.activeSabotage.type === 'reactor')) {
        return { ok: false, error: 'Zaten aktif bir kritik sabotaj devam ediyor.' };
      }

      const endsAt = cfg.durationMs ? now + cfg.durationMs : null;
      room.activeSabotage = {
        type: sabType,
        startedAt: now,
        endsAt,
      };
      room.sabotageCooldowns[sabType] = now + cfg.cooldownMs;
      setAlert(room, cfg.alertText, 'danger');
      addSystemChat(room, cfg.alertText);
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'fix_sabotage': {
      if (room.phase !== 'PLAYING' || !player.alive) {
        return { ok: false, error: 'Şu an tamir işlemi yapılamaz.' };
      }
      if (!room.activeSabotage || room.activeSabotage.type !== action.sabotageType) {
        return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
      }

      const fixStation = FIX_STATIONS.find((s) => s.id === action.sabotageType);
      if (fixStation && distanceBetween(player.x, player.y, fixStation.x, fixStation.y) > INTERACT_RANGE + 55) {
        return { ok: false, error: 'Tamir paneline biraz daha yaklaşın.' };
      }

      const cfg = SABOTAGE_CONFIG[action.sabotageType];
      room.activeSabotage = null;
      setAlert(room, cfg.fixText, 'success');
      addSystemChat(room, cfg.fixText);
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'report_body': {
      if (room.phase !== 'PLAYING' || !player.alive) {
        return { ok: false, error: 'Şu an ceset bildirilemez.' };
      }
      const corpse = room.corpses.find((c) => c.id === action.corpseId && !c.reported);
      if (!corpse) {
        return { ok: false, error: 'Bildirilecek ceset bulunamadı.' };
      }
      if (distanceBetween(player.x, player.y, corpse.x, corpse.y) > REPORT_RANGE + 40) {
        return { ok: false, error: 'Cesede biraz daha yaklaşmalısınız.' };
      }

      corpse.reported = true;
      room.activeSabotage = null;
      room.doorsLockedUntil = null;
      room.phase = 'MEETING';
      room.phaseEndsAt = now + MEETING_DURATION_MS;
      room.meeting = {
        callerId: player.id,
        callerName: player.name,
        reason: 'body',
        victimName: corpse.victimName,
        victimColorId: corpse.colorId,
        startedAt: now,
        endsAt: now + MEETING_DURATION_MS,
        votes: {},
      };
      addSystemChat(
        room,
        `${player.name}, ${corpse.victimName} adlı oyuncunun cesedini bildirdi!`
      );
      setAlert(room, 'Ceset bildirildi! Tartışma ve oylama başladı.', 'danger');
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'emergency_meeting': {
      if (room.phase !== 'PLAYING' || !player.alive) {
        return { ok: false, error: 'Acil toplantı şu an başlatılamaz.' };
      }
      if (room.activeSabotage && room.activeSabotage.type === 'reactor') {
        return { ok: false, error: 'Reaktör arızası varken acil toplantı başlatılamaz!' };
      }
      if (player.emergencyMeetingsLeft <= 0) {
        return { ok: false, error: 'Acil toplantı hakkınız kalmadı.' };
      }
      if (
        distanceBetween(player.x, player.y, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y) >
        INTERACT_RANGE + 65
      ) {
        return { ok: false, error: 'Kafe masasındaki acil toplantı butonuna yaklaşın.' };
      }

      player.emergencyMeetingsLeft -= 1;
      room.activeSabotage = null;
      room.doorsLockedUntil = null;
      room.phase = 'MEETING';
      room.phaseEndsAt = now + MEETING_DURATION_MS;
      room.meeting = {
        callerId: player.id,
        callerName: player.name,
        reason: 'emergency',
        startedAt: now,
        endsAt: now + MEETING_DURATION_MS,
        votes: {},
      };
      addSystemChat(room, `${player.name} acil toplantı başlattı!`);
      setAlert(room, 'Acil toplantı başladı! Şüphelinizi tartışıp oylayın.', 'warning');
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'chat': {
      const text = sanitizeChat(action.text);
      if (!text) return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };

      const isGhost = room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER' && !player.alive;
      room.chat.push({
        id: randomId('msg'),
        senderId: player.id,
        senderName: player.name,
        senderColorId: player.colorId,
        text,
        createdAt: now,
        isGhost,
      });
      if (room.chat.length > 100) {
        room.chat = room.chat.slice(-100);
      }
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'vote': {
      if (room.phase !== 'MEETING' || !room.meeting) {
        return { ok: false, error: 'Aktif bir oylama yok.' };
      }
      if (!player.alive) {
        return { ok: false, error: 'Elendiğiniz için oy kullanamazsınız.' };
      }
      if (room.meeting.votes[player.id]) {
        return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
      }
      const validTarget =
        action.targetId === 'skip' ||
        room.players.some((p) => p.id === action.targetId && p.alive);
      if (!validTarget) {
        return { ok: false, error: 'Geçersiz oy hedefi.' };
      }

      room.meeting.votes[player.id] = action.targetId;
      addSystemChat(room, `${player.name} oyunu kullandı.`);

      const alivePlayers = room.players.filter((p) => p.alive);
      const totalVotes = Object.keys(room.meeting.votes).length;

      if (totalVotes >= alivePlayers.length) {
        resolveMeetingVotes(room);
      } else {
        broadcast(room);
      }
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    case 'reset_lobby': {
      if (!player.isHost) {
        return { ok: false, error: 'Yalnızca oda kurucusu yeni oyun başlatabilir.' };
      }
      room.phase = 'LOBBY';
      room.phaseEndsAt = null;
      room.corpses = [];
      room.meeting = null;
      room.ejection = null;
      room.activeSabotage = null;
      room.doorsLockedUntil = null;
      room.sabotageCooldowns = { lights: 0, doors: 0, reactor: 0 };
      room.winTeam = null;
      room.winReason = null;
      room.roundNumber = 1;
      room.players.forEach((p) => {
        p.alive = true;
        p.role = null;
        p.completedTasks = [];
        p.emergencyMeetingsLeft = 1;
        p.killCooldownEndsAt = 0;
      });
      respawnPlayersAtCafe(room);
      setAlert(room, 'Lobi hazır. Yeni tur için oyuncuları bekleyin.', 'info');
      addSystemChat(room, 'Oda yeni tur için sıfırlandı.');
      broadcast(room);
      return { ok: true, snapshot: buildSnapshotForPlayer(room, playerId) };
    }

    default:
      return { ok: false, error: 'Bilinmeyen işlem.' };
  }
}
