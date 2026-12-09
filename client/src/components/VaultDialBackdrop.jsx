import { useId } from "react";

const TICK_COUNT = 72;

const DIAL_TICKS = Array.from({ length: TICK_COUNT }, (_, index) => {
  const angleRad = ((index * 360) / TICK_COUNT) * (Math.PI / 180);
  const isMajor = index % 6 === 0;
  const isMedium = !isMajor && index % 3 === 0;

  const innerRadius = isMajor ? 236 : isMedium ? 241 : 244;
  const outerRadius = 256;

  return {
    key: index,
    x1: (Math.cos(angleRad) * innerRadius).toFixed(2),
    y1: (Math.sin(angleRad) * innerRadius).toFixed(2),
    x2: (Math.cos(angleRad) * outerRadius).toFixed(2),
    y2: (Math.sin(angleRad) * outerRadius).toFixed(2),
    isMajor,
    isMedium,
  };
});

/**
 * Precision concentric vault-lock dial rings layered behind centered auth and landing cards.
 */
export function VaultDialBackdrop({ subtle = false }) {
  const uid = useId().replace(/:/g, "");
  const arcGradId = `tv-dial-arc-${uid}`;
  const arcGlowId = `tv-dial-glow-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none ${
        subtle ? "opacity-55" : "opacity-100"
      }`}
    >
      {/* Ambient emerald core halo behind the centered vault card */}
      <div
        className="absolute h-[560px] w-[560px] rounded-full blur-3xl sm:h-[680px] sm:w-[680px]"
        style={{
          background:
            "radial-gradient(circle, rgba(16, 185, 129, 0.16) 0%, rgba(20, 184, 166, 0.08) 42%, transparent 72%)",
        }}
      />

      <svg
        viewBox="-440 -440 880 880"
        fill="none"
        className="relative h-[740px] w-[740px] shrink-0 sm:h-[900px] sm:w-[900px]"
      >
        <defs>
          <linearGradient
            id={arcGradId}
            x1="120"
            y1="-270"
            x2="290"
            y2="160"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.1" />
            <stop offset="48%" stopColor="#6EE7B7" stopOpacity="0.85" />
            <stop offset="68%" stopColor="#A7F3D0" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.08" />
          </linearGradient>

          <filter id={arcGlowId} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outermost framing orbital ring */}
        <circle
          cx="0"
          cy="0"
          r="406"
          stroke="rgba(148, 163, 184, 0.16)"
          strokeWidth="1"
        />

        {/* Secondary outer ring */}
        <circle
          cx="0"
          cy="0"
          r="286"
          stroke="rgba(45, 212, 191, 0.22)"
          strokeWidth="1"
        />

        {/* Highlighted emerald specular arc on upper-right / 3 o'clock quadrant */}
        <path
          d="M 102 -267 A 286 286 0 0 1 258 124"
          stroke={`url(#${arcGradId})`}
          strokeWidth="1.6"
          strokeLinecap="round"
          filter={`url(#${arcGlowId})`}
        />

        {/* Outer tick boundary hairline */}
        <circle
          cx="0"
          cy="0"
          r="261"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="0.9"
        />

        {/* 72 radial vault dial ticks */}
        {DIAL_TICKS.map((tick) => (
          <line
            key={tick.key}
            x1={tick.x1}
            y1={tick.y1}
            x2={tick.x2}
            y2={tick.y2}
            stroke={
              tick.isMajor
                ? "rgba(167, 243, 208, 0.42)"
                : tick.isMedium
                  ? "rgba(148, 163, 184, 0.28)"
                  : "rgba(148, 163, 184, 0.18)"
            }
            strokeWidth={tick.isMajor ? "1.35" : tick.isMedium ? "1" : "0.85"}
            strokeLinecap="round"
          />
        ))}

        {/* Inner calibration circle & subtle dashed track */}
        <circle
          cx="0"
          cy="0"
          r="232"
          stroke="rgba(45, 212, 191, 0.20)"
          strokeWidth="1"
        />
        <circle
          cx="0"
          cy="0"
          r="210"
          stroke="rgba(255, 255, 255, 0.08)"
          strokeWidth="1"
          strokeDasharray="3 7"
        />

        {/* Subtle specular highlight glow on the 3 o'clock arc */}
        <circle
          cx="284"
          cy="34"
          r="14"
          fill="rgba(110, 231, 183, 0.18)"
          filter={`url(#${arcGlowId})`}
        />
      </svg>
    </div>
  );
}
