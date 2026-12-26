'use client';

import React, { useEffect, useRef } from 'react';
import {
  INTERACT_RANGE,
  KILL_RANGE,
  REPORT_RANGE,
  SUIT_COLORS,
  type ActiveSabotage,
  type CorpseState,
  type PlayerState,
  type TaskType,
} from '@/lib/game-types';
import {
  CIRCLE_OBSTACLES,
  distanceBetween,
  DOOR_ZONES,
  EMERGENCY_BUTTON_POS,
  FIX_STATIONS,
  getRoomAtPosition,
  RECT_OBSTACLES,
  resolveMove,
  ROOM_ZONES,
  TASK_STATIONS,
  WALL_RECTS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '@/lib/map-data';

export interface ProximityContext {
  currentRoomId: string;
  nearTask: TaskType | null;
  nearCorpse: CorpseState | null;
  nearKillTarget: PlayerState | null;
  nearEmergency: boolean;
  nearFix: 'lights' | 'reactor' | null;
}

interface SpaceshipCanvasProps {
  players: PlayerState[];
  corpses: CorpseState[];
  myId: string;
  phase: string;
  roundNumber: number;
  activeSabotage: ActiveSabotage | null;
  doorsLockedUntil: number | null;
  isPlaying: boolean;
  inputDisabled: boolean;
  joystickVectorRef: React.MutableRefObject<{ x: number; y: number }>;
  onMove: (x: number, y: number, facing: 'left' | 'right', moving: boolean) => void;
  onProximityChange: (ctx: ProximityContext) => void;
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  speed: number;
}

const MOVE_SPEED = 275; // px/sec
const SYNC_INTERVAL_MS = 85;

function createStars(count: number): Star[] {
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * 2400 - 300,
      y: Math.random() * 1700 - 300,
      size: 1 + Math.random() * 2.2,
      alpha: 0.25 + Math.random() * 0.7,
      speed: 2 + Math.random() * 8,
    });
  }
  return stars;
}

function getSuitColor(colorId: string) {
  return SUIT_COLORS.find((c) => c.id === colorId) ?? SUIT_COLORS[0];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawAstronaut(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colorId: string,
  name: string,
  facing: 'left' | 'right',
  moving: boolean,
  alive: boolean,
  isSelf: boolean,
  isImpostorView: boolean,
  timeSec: number,
  isKillTarget: boolean
) {
  const color = getSuitColor(colorId);
  const bob = moving ? Math.abs(Math.sin(timeSec * 12)) * 4 : Math.sin(timeSec * 2.2) * 1.2;
  const footSwing = moving ? Math.sin(timeSec * 12) * 5 : 0;

  ctx.save();
  ctx.translate(x, y);

  if (!alive) {
    ctx.globalAlpha = 0.42;
  }

  // Highlight ring around nearest valid kill target (only for impostor)
  if (isKillTarget && alive) {
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 32 + Math.sin(timeSec * 10) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Soft self indicator ring
  if (isSelf) {
    ctx.save();
    ctx.strokeStyle = isImpostorView
      ? 'rgba(244, 63, 94, 0.45)'
      : 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 18, 22, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 19, 17, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(0, -bob);
  if (facing === 'left') ctx.scale(-1, 1);

  // Backpack
  drawRoundedRect(ctx, -20, -14, 10, 22, 5);
  ctx.fillStyle = color.shadow;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#090d16';
  ctx.stroke();

  // Left & right legs
  drawRoundedRect(ctx, -10, 6 + footSwing * 0.4, 8, 12, 4);
  ctx.fillStyle = color.primary;
  ctx.fill();
  ctx.stroke();

  drawRoundedRect(ctx, 2, 6 - footSwing * 0.4, 8, 12, 4);
  ctx.fillStyle = color.primary;
  ctx.fill();
  ctx.stroke();

  // Main body capsule
  drawRoundedRect(ctx, -13, -21, 26, 33, 12);
  ctx.fillStyle = color.primary;
  ctx.fill();
  ctx.stroke();

  // Lower body shading
  drawRoundedRect(ctx, -12, 0, 24, 11, 6);
  ctx.fillStyle = color.shadow;
  ctx.globalAlpha = alive ? 0.35 : 0.2;
  ctx.fill();
  ctx.globalAlpha = alive ? 1 : 0.42;

  // Helmet top highlight
  ctx.strokeStyle = color.highlight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -9, 9.5, Math.PI * 1.15, Math.PI * 1.75);
  ctx.stroke();

  // Visor
  drawRoundedRect(ctx, -1, -14, 18, 12, 6);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.strokeStyle = '#090d16';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Visor highlight
  drawRoundedRect(ctx, 3, -12.5, 10, 3.5, 1.8);
  ctx.fillStyle = 'rgba(224,242,254,0.92)';
  ctx.fill();

  ctx.restore();

  // Nameplate
  ctx.globalAlpha = alive ? 1 : 0.65;
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = alive ? name : `${name} (Hayalet)`;
  const tw = ctx.measureText(label).width;
  drawRoundedRect(ctx, -tw / 2 - 8, -46, tw + 16, 20, 6);
  ctx.fillStyle = 'rgba(6, 10, 19, 0.78)';
  ctx.fill();
  ctx.fillStyle = isSelf && isImpostorView ? '#fb7185' : '#f8fafc';
  ctx.fillText(label, 0, -36);

  ctx.restore();
}

function drawCorpse(
  ctx: CanvasRenderingContext2D,
  corpse: CorpseState,
  nearReport: boolean,
  timeSec: number
) {
  const color = getSuitColor(corpse.colorId);
  ctx.save();
  ctx.translate(corpse.x, corpse.y);

  if (nearReport) {
    ctx.strokeStyle = `rgba(251, 113, 133, ${0.55 + Math.sin(timeSec * 8) * 0.35})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 36 + Math.sin(timeSec * 6) * 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(0, 10, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lower body lying flat
  drawRoundedRect(ctx, -18, -8, 30, 20, 9);
  ctx.fillStyle = color.primary;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#090d16';
  ctx.stroke();

  // Inner red cut ring
  ctx.fillStyle = '#991b1b';
  ctx.beginPath();
  ctx.ellipse(10, 2, 7, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bone sticking out
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.lineTo(18, 2);
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(19, -1, 3, 0, Math.PI * 2);
  ctx.arc(19, 5, 3, 0, Math.PI * 2);
  ctx.fill();

  // Small label
  ctx.font = '700 11px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fda4af';
  ctx.fillText('Bildir', 0, -22);

  ctx.restore();
}

export function SpaceshipCanvas({
  players,
  corpses,
  myId,
  phase,
  roundNumber,
  activeSabotage,
  doorsLockedUntil,
  isPlaying,
  inputDisabled,
  joystickVectorRef,
  onMove,
  onProximityChange,
}: SpaceshipCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const starsRef = useRef<Star[]>(createStars(140));
  const keysRef = useRef<Set<string>>(new Set());

  const playersRef = useRef<PlayerState[]>(players);
  const corpsesRef = useRef<CorpseState[]>(corpses);
  const sabotageRef = useRef<ActiveSabotage | null>(activeSabotage);
  const doorsLockedUntilRef = useRef<number | null>(doorsLockedUntil);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const inputDisabledRef = useRef<boolean>(inputDisabled);
  const onMoveRef = useRef(onMove);
  const onProximityChangeRef = useRef(onProximityChange);

  const localPosRef = useRef<{ x: number; y: number; facing: 'left' | 'right'; moving: boolean } | null>(null);
  const remoteInterpRef = useRef<Map<string, { x: number; y: number }>>(new Map());
  const cameraRef = useRef<{ x: number; y: number }>({ x: EMERGENCY_BUTTON_POS.x, y: EMERGENCY_BUTTON_POS.y });
  const lastSyncRef = useRef<number>(0);
  const wasMovingRef = useRef<boolean>(false);
  const lastProxKeyRef = useRef<string>('');

  useEffect(() => {
    playersRef.current = players;
  }, [players]);

  useEffect(() => {
    corpsesRef.current = corpses;
  }, [corpses]);

  useEffect(() => {
    sabotageRef.current = activeSabotage;
  }, [activeSabotage]);

  useEffect(() => {
    doorsLockedUntilRef.current = doorsLockedUntil;
  }, [doorsLockedUntil]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    inputDisabledRef.current = inputDisabled;
  }, [inputDisabled]);

  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    onProximityChangeRef.current = onProximityChange;
  }, [onProximityChange]);

  const lastSnapKeyRef = useRef<string>('');

  // Snap local position on initial spawn, phase/round reset, or large server correction
  useEffect(() => {
    const me = players.find((p) => p.id === myId);
    if (!me) return;
    const snapKey = `${phase}:${roundNumber}`;
    if (!localPosRef.current) {
      localPosRef.current = { x: me.x, y: me.y, facing: me.facing, moving: false };
      cameraRef.current = { x: me.x, y: me.y };
      lastSnapKeyRef.current = snapKey;
      return;
    }
    const phaseReset =
      lastSnapKeyRef.current !== snapKey &&
      (phase === 'ROLE_REVEAL' || phase === 'PLAYING' || phase === 'LOBBY');
    const dist = distanceBetween(localPosRef.current.x, localPosRef.current.y, me.x, me.y);
    if (phaseReset || dist > 220) {
      localPosRef.current = { x: me.x, y: me.y, facing: me.facing, moving: false };
      if (phaseReset) {
        cameraRef.current = { x: me.x, y: me.y };
        wasMovingRef.current = false;
      }
    }
    lastSnapKeyRef.current = snapKey;
  }, [players, myId, phase, roundNumber]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (inputDisabledRef.current) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => {
      keysRef.current.clear();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastFrame = performance.now();

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(parent.clientWidth * dpr);
      canvas.height = Math.floor(parent.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);
    const parentEl = canvas.parentElement;
    const ro =
      parentEl && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(resize)
        : null;
    if (parentEl && ro) ro.observe(parentEl);

    const frame = (now: number) => {
      const dt = Math.min((now - lastFrame) / 1000, 0.05);
      lastFrame = now;
      const timeSec = now / 1000;
      const wallNow = Date.now();

      const viewW = canvas.clientWidth;
      const viewH = canvas.clientHeight;
      const allPlayers = playersRef.current;
      const me = allPlayers.find((p) => p.id === myId);
      const doorsLocked = Boolean(doorsLockedUntilRef.current && doorsLockedUntilRef.current > wallNow);
      const sabotage = sabotageRef.current;
      const isImpostor = me?.role === 'IMPOSTOR';
      const isAlive = me ? me.alive : true;

      // Initialize localPos if missing
      if (me && !localPosRef.current) {
        localPosRef.current = { x: me.x, y: me.y, facing: me.facing, moving: false };
      }

      // Compute movement vector from keyboard + virtual joystick
      let vx = 0;
      let vy = 0;
      if (!inputDisabledRef.current && me) {
        const keys = keysRef.current;
        if (keys.has('w') || keys.has('arrowup')) vy -= 1;
        if (keys.has('s') || keys.has('arrowdown')) vy += 1;
        if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
        if (keys.has('d') || keys.has('arrowright')) vx += 1;

        const jx = joystickVectorRef.current.x;
        const jy = joystickVectorRef.current.y;
        if (Math.abs(jx) > 0.05 || Math.abs(jy) > 0.05) {
          vx = jx;
          vy = jy;
        }
      }

      const mag = Math.hypot(vx, vy);
      if (mag > 1) {
        vx /= mag;
        vy /= mag;
      }

      const moving = mag > 0.08;
      if (me && localPosRef.current) {
        if (moving) {
          const nextX = localPosRef.current.x + vx * MOVE_SPEED * dt;
          const nextY = localPosRef.current.y + vy * MOVE_SPEED * dt;
          const resolved = me.alive
            ? resolveMove(localPosRef.current.x, localPosRef.current.y, nextX, nextY, doorsLocked)
            : {
                x: Math.max(120, Math.min(WORLD_WIDTH - 120, nextX)),
                y: Math.max(120, Math.min(WORLD_HEIGHT - 120, nextY)),
              };
          localPosRef.current.x = resolved.x;
          localPosRef.current.y = resolved.y;
          if (Math.abs(vx) > 0.08) {
            localPosRef.current.facing = vx < 0 ? 'left' : 'right';
          }
        }
        localPosRef.current.moving = moving;

        // Throttled real-time position push to server
        if ((moving || wasMovingRef.current) && now - lastSyncRef.current >= SYNC_INTERVAL_MS) {
          lastSyncRef.current = now;
          wasMovingRef.current = moving;
          onMoveRef.current(
            Math.round(localPosRef.current.x),
            Math.round(localPosRef.current.y),
            localPosRef.current.facing,
            moving
          );
        } else if (!moving && wasMovingRef.current) {
          wasMovingRef.current = false;
          onMoveRef.current(
            Math.round(localPosRef.current.x),
            Math.round(localPosRef.current.y),
            localPosRef.current.facing,
            false
          );
        }
      }

      // Compute proximity context for contextual action buttons
      let nearTask: TaskType | null = null;
      let nearCorpse: CorpseState | null = null;
      let nearKillTarget: PlayerState | null = null;
      let nearEmergency = false;
      let nearFix: 'lights' | 'reactor' | null = null;
      let currentRoomId = 'cafe';

      if (me && localPosRef.current && isPlayingRef.current) {
        const mx = localPosRef.current.x;
        const my = localPosRef.current.y;
        currentRoomId = getRoomAtPosition(mx, my);

        if (me.alive) {
          // Nearest incomplete task station for Crewmates
          if (!isImpostor) {
            let bestDist = INTERACT_RANGE;
            for (const s of TASK_STATIONS) {
              if (me.completedTasks.includes(s.id)) continue;
              const d = distanceBetween(mx, my, s.x, s.y);
              if (d < bestDist) {
                bestDist = d;
                nearTask = s.id;
              }
            }
          }

          // Active sabotage fix station (both Crewmates and Impostors can fix to blend in)
          if (sabotage && (sabotage.type === 'lights' || sabotage.type === 'reactor')) {
            const fs = FIX_STATIONS.find((f) => f.id === sabotage.type);
            if (fs && distanceBetween(mx, my, fs.x, fs.y) < INTERACT_RANGE) {
              nearFix = fs.id;
            }
          }

          // Nearest unreported corpse
          let bestCorpse = REPORT_RANGE;
          for (const c of corpsesRef.current) {
            if (c.reported) continue;
            const d = distanceBetween(mx, my, c.x, c.y);
            if (d < bestCorpse) {
              bestCorpse = d;
              nearCorpse = c;
            }
          }

          // Nearest alive crewmate for Impostor kill button
          if (isImpostor) {
            let bestKill = KILL_RANGE;
            for (const p of allPlayers) {
              if (p.id === myId || !p.alive) continue;
              const d = distanceBetween(mx, my, p.x, p.y);
              if (d < bestKill) {
                bestKill = d;
                nearKillTarget = p;
              }
            }
          }

          // Emergency meeting button at Cafe table
          if (
            me.emergencyMeetingsLeft > 0 &&
            sabotage?.type !== 'reactor' &&
            distanceBetween(mx, my, EMERGENCY_BUTTON_POS.x, EMERGENCY_BUTTON_POS.y) < INTERACT_RANGE + 14
          ) {
            nearEmergency = true;
          }
        }
      }

      const proxKey = `${currentRoomId}|${nearTask}|${nearCorpse?.id ?? ''}|${nearKillTarget?.id ?? ''}|${nearEmergency}|${nearFix}`;
      if (proxKey !== lastProxKeyRef.current) {
        lastProxKeyRef.current = proxKey;
        onProximityChangeRef.current({
          currentRoomId,
          nearTask,
          nearCorpse,
          nearKillTarget,
          nearEmergency,
          nearFix,
        });
      }

      // Smooth camera follow
      const targetCamX = localPosRef.current?.x ?? EMERGENCY_BUTTON_POS.x;
      const targetCamY = localPosRef.current?.y ?? EMERGENCY_BUTTON_POS.y;
      cameraRef.current.x += (targetCamX - cameraRef.current.x) * Math.min(1, dt * 8);
      cameraRef.current.y += (targetCamY - cameraRef.current.y) * Math.min(1, dt * 8);

      // Dynamic zoom slightly tighter on small screens for crisp readability
      const zoom = viewW < 640 ? 0.86 : viewW < 1024 ? 0.94 : 1.02;

      // Clear background with deep obsidian space
      ctx.fillStyle = '#050811';
      ctx.fillRect(0, 0, viewW, viewH);

      // Parallax starfield
      for (const star of starsRef.current) {
        const sx = ((star.x - cameraRef.current.x * 0.16 + timeSec * star.speed) % 2400 + 2400) % 2400 - 300;
        const sy = ((star.y - cameraRef.current.y * 0.16) % 1700 + 1700) % 1700 - 300;
        if (sx < -10 || sx > viewW + 10 || sy < -10 || sy > viewH + 10) continue;
        ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle camera shake during Reactor meltdown
      const shakeX =
        sabotage?.type === 'reactor' ? Math.sin(timeSec * 38) * 2.2 : 0;
      const shakeY =
        sabotage?.type === 'reactor' ? Math.cos(timeSec * 33) * 1.8 : 0;

      // Transform into world coordinates
      ctx.save();
      ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
      ctx.scale(zoom, zoom);
      ctx.translate(-cameraRef.current.x, -cameraRef.current.y);

      // Ship outer hull shadow glow
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      for (const room of ROOM_ZONES) {
        drawRoundedRect(ctx, room.rect.x - 30, room.rect.y - 30, room.rect.w + 60, room.rect.h + 60, 26);
        ctx.fill();
      }

      // Draw room floors & subtle metallic deck plating
      for (const room of ROOM_ZONES) {
        ctx.fillStyle = room.floorColor;
        ctx.fillRect(room.rect.x, room.rect.y, room.rect.w, room.rect.h);

        // Deck grid lines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let gx = room.rect.x; gx <= room.rect.x + room.rect.w; gx += 60) {
          ctx.beginPath();
          ctx.moveTo(gx, room.rect.y);
          ctx.lineTo(gx, room.rect.y + room.rect.h);
          ctx.stroke();
        }
        for (let gy = room.rect.y; gy <= room.rect.y + room.rect.h; gy += 60) {
          ctx.beginPath();
          ctx.moveTo(room.rect.x, gy);
          ctx.lineTo(room.rect.x + room.rect.w, gy);
          ctx.stroke();
        }

        // Room perimeter accent trim
        ctx.strokeStyle = room.accentColor;
        ctx.globalAlpha = 0.14;
        ctx.lineWidth = 3;
        ctx.strokeRect(room.rect.x + 8, room.rect.y + 8, room.rect.w - 16, room.rect.h - 16);
        ctx.globalAlpha = 1;

        // Painted floor label
        ctx.font = '700 22px "Outfit", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.12)';
        const labelY =
          room.id === 'cafe'
            ? room.rect.y + 48
            : room.id === 'electric'
              ? room.rect.y + 52
              : room.id === 'reactor'
                ? room.rect.y + room.rect.h - 56
                : room.rect.y + room.rect.h / 2;
        ctx.fillText(room.name.toUpperCase(), room.rect.x + room.rect.w / 2, labelY);
      }

      // Panoramic window strip on Köprü right edge
      ctx.fillStyle = '#030712';
      ctx.fillRect(1662, 270, 18, 560);
      ctx.strokeStyle = '#34d399';
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.strokeRect(1662, 270, 18, 560);
      ctx.globalAlpha = 1;

      // Door threshold strips & locked security blast doors
      for (const door of DOOR_ZONES) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(door.rect.x, door.rect.y, door.rect.w, door.rect.h);
        if (doorsLocked) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(door.rect.x, door.rect.y, door.rect.w, door.rect.h);
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 3;
          ctx.strokeRect(door.rect.x + 2, door.rect.y + 2, door.rect.w - 4, door.rect.h - 4);
          // Hazard stripes
          ctx.save();
          ctx.beginPath();
          ctx.rect(door.rect.x, door.rect.y, door.rect.w, door.rect.h);
          ctx.clip();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
          ctx.lineWidth = 8;
          for (let offset = -180; offset < 220; offset += 26) {
            ctx.beginPath();
            ctx.moveTo(door.rect.x + offset, door.rect.y - 20);
            ctx.lineTo(door.rect.x + offset + 60, door.rect.y + door.rect.h + 20);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          // Subtle open doorway guides
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)';
          ctx.lineWidth = 2;
          ctx.strokeRect(door.rect.x + 2, door.rect.y + 2, door.rect.w - 4, door.rect.h - 4);
        }
      }

      // Rectangular props (breaker racks, bridge consoles, cooling banks)
      for (const obj of RECT_OBSTACLES) {
        drawRoundedRect(ctx, obj.x, obj.y, obj.w, obj.h, 8);
        ctx.fillStyle =
          obj.kind === 'breaker'
            ? '#334155'
            : obj.kind === 'console'
              ? '#1e293b'
              : '#1e3a5f';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#090d16';
        ctx.stroke();

        // Subtle console screens / LEDs
        if (obj.kind === 'console') {
          ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
          ctx.fillRect(obj.x + 12, obj.y + 16, obj.w - 24, 34);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.fillRect(obj.x + 12, obj.y + 64, obj.w - 24, 34);
        } else if (obj.kind === 'breaker') {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(obj.x + 14, obj.y + 10, 24, 6);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(obj.x + 48, obj.y + 10, 24, 6);
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.3)';
          ctx.fillRect(obj.x + 14, obj.y + 14, obj.w - 28, obj.h - 28);
        }
      }

      // Circular obstacles (Kafe Emergency Table & Reactor Core)
      for (const c of CIRCLE_OBSTACLES) {
        ctx.save();
        ctx.translate(c.x, c.y);

        // Shadow
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath();
        ctx.arc(0, 8, c.r + 3, 0, Math.PI * 2);
        ctx.fill();

        if (c.kind === 'cafe_table') {
          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#334155';
          ctx.stroke();

          // Emergency meeting button housing
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = nearEmergency ? '#fb7185' : '#e11d48';
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fecdd3';
          ctx.lineWidth = 2;
          ctx.stroke();

          if (nearEmergency) {
            ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fda4af';
            ctx.fillText('ACİL TOPLANTI', 0, -c.r - 16);
          }
        } else {
          const isReactorAlert = sabotage?.type === 'reactor';
          const pulse = 0.7 + Math.sin(timeSec * (isReactorAlert ? 12 : 3)) * 0.3;

          const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, c.r + 32);
          grad.addColorStop(
            0,
            isReactorAlert ? `rgba(244,63,94,${0.85 * pulse})` : `rgba(56,189,248,${0.8 * pulse})`
          );
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, c.r + 32, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.lineWidth = 5;
          ctx.strokeStyle = isReactorAlert ? '#f43f5e' : '#38bdf8';
          ctx.stroke();

          ctx.rotate(timeSec * (isReactorAlert ? 3.5 : 1.1));
          ctx.strokeStyle = isReactorAlert ? '#fda4af' : '#bae6fd';
          ctx.lineWidth = 4;
          for (let i = 0; i < 3; i++) {
            ctx.rotate((Math.PI * 2) / 3);
            ctx.beginPath();
            ctx.arc(0, 0, 32, 0, Math.PI * 0.45);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Draw task stations (visible highlights for crewmates)
      if (isPlayingRef.current && me) {
        for (const s of TASK_STATIONS) {
          const done = me.completedTasks.includes(s.id);
          const isNear = nearTask === s.id;
          ctx.save();
          ctx.translate(s.x, s.y);

          if (!isImpostor && !done) {
            const r = isNear ? 34 : 24 + Math.sin(timeSec * 4) * 3;
            ctx.strokeStyle = isNear ? '#22d3ee' : 'rgba(250, 204, 21, 0.78)';
            ctx.lineWidth = isNear ? 3.5 : 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = done
            ? '#065f46'
            : isNear
              ? '#0891b2'
              : !isImpostor
                ? '#78350f'
                : '#1e293b';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = done
            ? '#34d399'
            : isNear
              ? '#67e8f9'
              : !isImpostor
                ? '#facc15'
                : '#475569';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = done ? '#6ee7b7' : isNear ? '#a5f3fc' : '#fde68a';
          if (!isImpostor || isNear) {
            ctx.fillText(done ? 'Tamam' : s.label, 0, -28);
          }
          ctx.restore();
        }
      }

      // Draw active sabotage fix beacon
      if (sabotage && (sabotage.type === 'lights' || sabotage.type === 'reactor')) {
        const fs = FIX_STATIONS.find((f) => f.id === sabotage.type);
        if (fs) {
          ctx.save();
          ctx.translate(fs.x, fs.y);
          const r = 32 + Math.sin(timeSec * 9) * 8;
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.9)';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#be123c';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fecdd3';
          ctx.fillText(fs.label, 0, -34);
          ctx.restore();
        }
      }

      // Walls with clean bevels
      for (const wall of WALL_RECTS) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
        ctx.fillStyle = '#334155';
        ctx.fillRect(wall.x, wall.y, wall.w, Math.min(8, wall.h));
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
      }

      // Corpses
      for (const c of corpsesRef.current) {
        if (c.reported) continue;
        drawCorpse(ctx, c, nearCorpse?.id === c.id, timeSec);
      }

      // Sort players by Y coordinate for natural overlap
      const renderList = allPlayers
        .filter((p) => {
          if (p.alive) return true;
          // Dead players (ghosts) visible only to self or other dead players
          return p.id === myId || !isAlive;
        })
        .map((p) => {
          if (p.id === myId && localPosRef.current) {
            return {
              p,
              x: localPosRef.current.x,
              y: localPosRef.current.y,
              facing: localPosRef.current.facing,
              moving: localPosRef.current.moving,
            };
          }
          const interp = remoteInterpRef.current.get(p.id) ?? { x: p.x, y: p.y };
          interp.x += (p.x - interp.x) * Math.min(1, dt * 14);
          interp.y += (p.y - interp.y) * Math.min(1, dt * 14);
          remoteInterpRef.current.set(p.id, interp);
          return { p, x: interp.x, y: interp.y, facing: p.facing, moving: p.moving };
        })
        .sort((a, b) => a.y - b.y);

      for (const item of renderList) {
        drawAstronaut(
          ctx,
          item.x,
          item.y,
          item.p.colorId,
          item.p.name,
          item.facing,
          item.moving,
          item.p.alive,
          item.p.id === myId,
          Boolean(isImpostor && item.p.id === myId),
          timeSec,
          nearKillTarget?.id === item.p.id
        );
      }

      ctx.restore();

      // Screen-space lighting / sabotage darkness overlay
      const lightsOut = sabotage?.type === 'lights' && !isImpostor && isAlive && isPlayingRef.current;
      if (lightsOut && localPosRef.current) {
        const px = viewW / 2 + (localPosRef.current.x - cameraRef.current.x) * zoom;
        const py = viewH / 2 + (localPosRef.current.y - cameraRef.current.y) * zoom;
        const darkGrad = ctx.createRadialGradient(px, py, 75, px, py, 210);
        darkGrad.addColorStop(0, 'rgba(3, 6, 14, 0)');
        darkGrad.addColorStop(0.55, 'rgba(3, 6, 14, 0.72)');
        darkGrad.addColorStop(1, 'rgba(2, 4, 10, 0.96)');
        ctx.fillStyle = darkGrad;
        ctx.fillRect(0, 0, viewW, viewH);
      } else {
        // Subtle atmospheric vignette
        const vig = ctx.createRadialGradient(
          viewW / 2,
          viewH / 2,
          Math.min(viewW, viewH) * 0.35,
          viewW / 2,
          viewH / 2,
          Math.max(viewW, viewH) * 0.75
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(2,6,17,0.48)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Reactor alarm pulse vignette
      if (sabotage?.type === 'reactor' && isPlayingRef.current) {
        const alpha = 0.08 + Math.abs(Math.sin(timeSec * 4.5)) * 0.22;
        const redGrad = ctx.createRadialGradient(
          viewW / 2,
          viewH / 2,
          Math.min(viewW, viewH) * 0.28,
          viewW / 2,
          viewH / 2,
          Math.max(viewW, viewH) * 0.75
        );
        redGrad.addColorStop(0, 'rgba(225, 29, 72, 0)');
        redGrad.addColorStop(1, `rgba(225, 29, 72, ${alpha})`);
        ctx.fillStyle = redGrad;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Compact mini-map rendered top-right inside canvas
      const mmScale = viewW < 640 ? 0.072 : 0.095;
      const mmW = WORLD_WIDTH * mmScale;
      const mmH = WORLD_HEIGHT * mmScale;
      const mmX = viewW - mmW - 14;
      const mmY = viewW < 640 ? 74 : 78;

      ctx.save();
      ctx.translate(mmX, mmY);
      drawRoundedRect(ctx, -6, -6, mmW + 12, mmH + 12, 10);
      ctx.fillStyle = 'rgba(6, 10, 19, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      for (const room of ROOM_ZONES) {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
        ctx.fillRect(
          room.rect.x * mmScale,
          room.rect.y * mmScale,
          room.rect.w * mmScale,
          room.rect.h * mmScale
        );
      }

      // Mini-map task dots
      if (isPlayingRef.current && me && !isImpostor) {
        for (const s of TASK_STATIONS) {
          if (me.completedTasks.includes(s.id)) continue;
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(s.x * mmScale, s.y * mmScale, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Mini-map sabotage alert beacon
      if (sabotage && (sabotage.type === 'lights' || sabotage.type === 'reactor')) {
        const fs = FIX_STATIONS.find((f) => f.id === sabotage.type);
        if (fs) {
          ctx.fillStyle = Math.sin(timeSec * 10) > 0 ? '#f43f5e' : '#fbbf24';
          ctx.beginPath();
          ctx.arc(fs.x * mmScale, fs.y * mmScale, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Mini-map own dot
      if (localPosRef.current) {
        ctx.fillStyle = isImpostor ? '#fb7185' : '#22d3ee';
        ctx.beginPath();
        ctx.arc(
          localPosRef.current.x * mmScale,
          localPosRef.current.y * mmScale,
          3.8,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      ro?.disconnect();
    };
  }, [myId, joystickVectorRef]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full touch-none-canvas bg-[#050811]"
    />
  );
}
