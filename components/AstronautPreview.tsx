'use client';

import { SUIT_COLORS } from '@/lib/game-types';

interface AstronautPreviewProps {
  colorId: string;
  size?: number;
  alive?: boolean;
  facing?: 'left' | 'right';
  className?: string;
}

export function AstronautPreview({
  colorId,
  size = 64,
  alive = true,
  facing = 'right',
  className = '',
}: AstronautPreviewProps) {
  const color = SUIT_COLORS.find((c) => c.id === colorId) ?? SUIT_COLORS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      style={{
        opacity: alive ? 1 : 0.45,
        transform: facing === 'left' ? 'scaleX(-1)' : undefined,
      }}
      aria-hidden="true"
    >
      {/* Ground shadow */}
      <ellipse cx="32" cy="57" rx="16" ry="4.5" fill="rgba(0,0,0,0.45)" />

      {/* Oxygen backpack */}
      <rect
        x="11"
        y="22"
        width="10"
        height="22"
        rx="4.5"
        fill={color.shadow}
        stroke="#0f172a"
        strokeWidth="2.5"
      />

      {/* Body torso & legs */}
      <path
        d="M20 26 C20 13, 44 13, 44 26 L44 50 C44 53, 41 55, 38 55 L35 55 C33.5 55, 33 53, 33 51 L33 47 L31 47 L31 51 C31 53, 30.5 55, 29 55 L26 55 C23 55, 20 53, 20 50 Z"
        fill={color.primary}
        stroke="#0f172a"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Suit shade curve */}
      <path
        d="M21.5 34 C24 44, 34 45, 42.5 41 L42.5 50 C42.5 52, 40.5 53.5, 38 53.5 L35 53.5 L34.5 46 L29.5 46 L29 53.5 L26 53.5 C23.5 53.5, 21.5 52, 21.5 50 Z"
        fill={color.shadow}
        opacity="0.45"
      />

      {/* Top highlight */}
      <path
        d="M24 21 C26 16, 36 15, 40 19"
        stroke={color.highlight}
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
        opacity="0.7"
      />

      {/* Glass visor */}
      <rect
        x="29"
        y="21"
        width="18"
        height="12"
        rx="6"
        fill="#38bdf8"
        stroke="#0f172a"
        strokeWidth="2.5"
      />
      {/* Visor inner depth */}
      <rect x="30.5" y="23.5" width="15" height="8" rx="4" fill="#0284c7" opacity="0.5" />
      {/* Visor gloss */}
      <rect x="34" y="23" width="9" height="3.2" rx="1.6" fill="#e0f2fe" opacity="0.9" />
    </svg>
  );
}
