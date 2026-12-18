import type { RoomId, TaskType } from './game-types';

export const WORLD_WIDTH = 1800;
export const WORLD_HEIGHT = 1100;
export const PLAYER_RADIUS = 22;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RoomZone {
  id: RoomId;
  name: string;
  rect: Rect;
  floorColor: string;
  accentColor: string;
}

export interface DoorZone {
  id: string;
  roomId: RoomId;
  rect: Rect;
  orientation: 'vertical' | 'horizontal';
}

export interface TaskStation {
  id: TaskType;
  label: string;
  roomId: RoomId;
  x: number;
  y: number;
}

export interface FixStation {
  id: 'lights' | 'reactor';
  label: string;
  roomId: RoomId;
  x: number;
  y: number;
}

export interface CircleObstacle {
  x: number;
  y: number;
  r: number;
  kind: 'cafe_table' | 'reactor_core';
}

// 4-Room Cross Ship Layout connected via Merkez Koridor
export const ROOM_ZONES: RoomZone[] = [
  {
    id: 'reactor',
    name: 'Reaktör',
    rect: { x: 120, y: 220, w: 400, h: 660 },
    floorColor: '#131d2d',
    accentColor: '#38bdf8',
  },
  {
    id: 'cafe',
    name: 'Kafe',
    rect: { x: 630, y: 120, w: 540, h: 280 },
    floorColor: '#192232',
    accentColor: '#22d3ee',
  },
  {
    id: 'electric',
    name: 'Elektrik',
    rect: { x: 630, y: 700, w: 540, h: 280 },
    floorColor: '#181e2c',
    accentColor: '#f59e0b',
  },
  {
    id: 'bridge',
    name: 'Köprü',
    rect: { x: 1280, y: 220, w: 400, h: 660 },
    floorColor: '#122030',
    accentColor: '#34d399',
  },
  {
    id: 'corridor',
    name: 'Merkez Koridor',
    rect: { x: 520, y: 430, w: 760, h: 240 },
    floorColor: '#101827',
    accentColor: '#94a3b8',
  },
];

// Doorway rectangles connecting rooms to Merkez Koridor
export const DOOR_ZONES: DoorZone[] = [
  {
    id: 'door_reactor',
    roomId: 'reactor',
    rect: { x: 516, y: 475, w: 38, h: 150 },
    orientation: 'vertical',
  },
  {
    id: 'door_cafe',
    roomId: 'cafe',
    rect: { x: 825, y: 396, w: 150, h: 38 },
    orientation: 'horizontal',
  },
  {
    id: 'door_electric',
    roomId: 'electric',
    rect: { x: 825, y: 666, w: 150, h: 38 },
    orientation: 'horizontal',
  },
  {
    id: 'door_bridge',
    roomId: 'bridge',
    rect: { x: 1246, y: 475, w: 38, h: 150 },
    orientation: 'vertical',
  },
];

// Walkable floor regions (rooms + doorway bridges)
export const WALKABLE_RECTS: Rect[] = [
  ...ROOM_ZONES.map((r) => r.rect),
  { x: 510, y: 475, w: 50, h: 150 },
  { x: 825, y: 390, w: 150, h: 50 },
  { x: 825, y: 660, w: 150, h: 50 },
  { x: 1240, y: 475, w: 50, h: 150 },
];

// Visual wall blocks framing every room and corridor
export const WALL_RECTS: Rect[] = [
  // Reaktör outer walls
  { x: 96, y: 196, w: 448, h: 24 },
  { x: 96, y: 880, w: 448, h: 24 },
  { x: 96, y: 196, w: 24, h: 708 },
  // Reaktör east wall split by door (y 475..625)
  { x: 520, y: 196, w: 30, h: 279 },
  { x: 520, y: 625, w: 30, h: 279 },

  // Kafe outer walls
  { x: 606, y: 96, w: 588, h: 24 },
  { x: 606, y: 96, w: 24, h: 334 },
  { x: 1170, y: 96, w: 24, h: 334 },
  // Kafe south wall split by door (x 825..975)
  { x: 606, y: 400, w: 219, h: 30 },
  { x: 975, y: 400, w: 219, h: 30 },

  // Elektrik outer walls
  { x: 606, y: 980, w: 588, h: 24 },
  { x: 606, y: 670, w: 24, h: 334 },
  { x: 1170, y: 670, w: 24, h: 334 },
  // Elektrik north wall split by door (x 825..975)
  { x: 606, y: 670, w: 219, h: 30 },
  { x: 975, y: 670, w: 219, h: 30 },

  // Köprü outer walls
  { x: 1256, y: 196, w: 448, h: 24 },
  { x: 1256, y: 880, w: 448, h: 24 },
  { x: 1680, y: 196, w: 24, h: 708 },
  // Köprü west wall split by door (y 475..625)
  { x: 1250, y: 196, w: 30, h: 279 },
  { x: 1250, y: 625, w: 30, h: 279 },

  // Corridor top & bottom trim walls connecting rooms
  { x: 520, y: 406, w: 110, h: 24 },
  { x: 1170, y: 406, w: 110, h: 24 },
  { x: 520, y: 670, w: 110, h: 24 },
  { x: 1170, y: 670, w: 110, h: 24 },
];

// Decorative + solid props
export const CIRCLE_OBSTACLES: CircleObstacle[] = [
  { x: 900, y: 260, r: 58, kind: 'cafe_table' },
  { x: 260, y: 550, r: 58, kind: 'reactor_core' },
];

export const RECT_OBSTACLES: (Rect & { kind: string })[] = [
  // Elektrik breaker cabinets along bottom wall
  { x: 690, y: 922, w: 110, h: 40, kind: 'breaker' },
  { x: 1000, y: 922, w: 110, h: 40, kind: 'breaker' },
  // Köprü navigation consoles
  { x: 1560, y: 310, w: 80, h: 120, kind: 'console' },
  { x: 1560, y: 670, w: 80, h: 120, kind: 'console' },
  // Reaktör cooling banks
  { x: 165, y: 280, w: 72, h: 90, kind: 'cooling' },
  { x: 165, y: 730, w: 72, h: 90, kind: 'cooling' },
];

export const EMERGENCY_BUTTON_POS = { x: 900, y: 260 };

export const TASK_STATIONS: TaskStation[] = [
  { id: 'wiring', label: 'Kabloları Bağla', roomId: 'electric', x: 745, y: 890 },
  { id: 'keypad', label: 'Şifre Girişi', roomId: 'bridge', x: 1520, y: 550 },
  { id: 'asteroids', label: 'Asteroidleri Vur', roomId: 'reactor', x: 350, y: 315 },
  { id: 'card_swipe', label: 'Kart Okutma', roomId: 'cafe', x: 1100, y: 235 },
];

export const FIX_STATIONS: FixStation[] = [
  { id: 'lights', label: 'Işıkları Aç', roomId: 'electric', x: 1055, y: 890 },
  { id: 'reactor', label: 'Reaktörü Dengele', roomId: 'reactor', x: 358, y: 550 },
];

// Spawn points evenly encircling the Kafe emergency table
export function getSpawnPoint(index: number, total: number): { x: number; y: number } {
  const angle = (index / Math.max(total, 1)) * Math.PI * 2 - Math.PI / 2;
  const rx = 112;
  const ry = 88;
  return {
    x: Math.round(EMERGENCY_BUTTON_POS.x + Math.cos(angle) * rx),
    y: Math.round(EMERGENCY_BUTTON_POS.y + Math.sin(angle) * ry),
  };
}

export function getRoomAtPosition(x: number, y: number): RoomId {
  for (const room of ROOM_ZONES) {
    if (
      x >= room.rect.x &&
      x <= room.rect.x + room.rect.w &&
      y >= room.rect.y &&
      y <= room.rect.y + room.rect.h
    ) {
      return room.id;
    }
  }
  return 'corridor';
}

export function distanceBetween(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function isInsideRect(x: number, y: number, r: Rect, pad = 0): boolean {
  return x >= r.x + pad && x <= r.x + r.w - pad && y >= r.y + pad && y <= r.y + r.h - pad;
}

function pointCollidesWithRect(x: number, y: number, r: Rect, radius: number): boolean {
  const nearestX = Math.max(r.x, Math.min(x, r.x + r.w));
  const nearestY = Math.max(r.y, Math.min(y, r.y + r.h));
  const dx = x - nearestX;
  const dy = y - nearestY;
  return dx * dx + dy * dy < radius * radius;
}

export function isPositionWalkable(
  x: number,
  y: number,
  doorsLocked: boolean,
  radius = PLAYER_RADIUS
): boolean {
  // Center must be in one of the walkable regions
  const inFloor = WALKABLE_RECTS.some((rect) => isInsideRect(x, y, rect, 2));
  if (!inFloor) return false;

  // Check walls
  for (const wall of WALL_RECTS) {
    if (pointCollidesWithRect(x, y, wall, radius - 2)) return false;
  }

  // Check locked security doors
  if (doorsLocked) {
    for (const door of DOOR_ZONES) {
      if (pointCollidesWithRect(x, y, door.rect, radius - 2)) return false;
    }
  }

  // Check circular obstacles
  for (const c of CIRCLE_OBSTACLES) {
    if (distanceBetween(x, y, c.x, c.y) < c.r + radius - 2) return false;
  }

  // Check rectangular props
  for (const obj of RECT_OBSTACLES) {
    if (pointCollidesWithRect(x, y, obj, radius - 2)) return false;
  }

  return true;
}

export function resolveMove(
  prevX: number,
  prevY: number,
  targetX: number,
  targetY: number,
  doorsLocked: boolean
): { x: number; y: number } {
  if (isPositionWalkable(targetX, targetY, doorsLocked)) {
    return { x: targetX, y: targetY };
  }
  // Slide smoothly along X or Y axis independently
  if (isPositionWalkable(targetX, prevY, doorsLocked)) {
    return { x: targetX, y: prevY };
  }
  if (isPositionWalkable(prevX, targetY, doorsLocked)) {
    return { x: prevX, y: targetY };
  }
  return { x: prevX, y: prevY };
}
