import { useId } from "react";

const SIZE_CONFIG = {
  sm: {
    svgClass: "h-7 w-7",
    textClass: "text-sm tracking-[0.14em]",
    gapClass: "gap-2.5",
  },
  md: {
    svgClass: "h-8 w-8",
    textClass: "text-base tracking-[0.15em]",
    gapClass: "gap-2.5",
  },
  lg: {
    svgClass: "h-14 w-14",
    textClass: "text-2xl sm:text-3xl tracking-[0.16em]",
    gapClass: "gap-4",
  },
};

export function TrustVaultLogo({
  size = "md",
  showWordmark = true,
  stacked = false,
  className = "",
}) {
  const uid = useId().replace(/:/g, "");
  const strokeGradId = `tv-stroke-${uid}`;
  const fillGradId = `tv-fill-${uid}`;
  const cfg = SIZE_CONFIG[size] || SIZE_CONFIG.md;

  return (
    <div
      className={`inline-flex items-center ${
        stacked ? "flex-col text-center" : ""
      } ${cfg.gapClass} ${className}`}
    >
      <div className="relative inline-flex shrink-0 items-center justify-center">
        {stacked && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-3 rounded-full bg-emerald-400/20 blur-xl"
          />
        )}
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className={`relative ${cfg.svgClass} shrink-0 drop-shadow-[0_0_14px_rgba(52,211,153,0.52)]`}
        >
          <defs>
            <linearGradient id={strokeGradId} x1="5" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="50%" stopColor="#2DD4BF" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
            <linearGradient id={fillGradId} x1="16" y1="3" x2="16" y2="29" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0.32" />
            </linearGradient>
          </defs>

          <path
            d="M16 3.5L6 7.2V14.6C6 21.4 10.3 26.6 16 28.8C21.7 26.6 26 21.4 26 14.6V7.2L16 3.5Z"
            fill={`url(#${fillGradId})`}
          />

          <path
            d="M16 6.2L8.4 9.1V14.5C8.4 19.8 11.7 24 16 25.9C20.3 24 23.6 19.8 23.6 14.5V9.1L16 6.2Z"
            stroke="#6EE7B7"
            strokeOpacity="0.24"
            strokeWidth="0.9"
          />

          <path
            d="M26 11.4V14.6C26 21.4 21.7 26.6 16 28.8C10.3 26.6 6 21.4 6 14.6V7.2L16 3.5L22.8 6"
            stroke={`url(#${strokeGradId})`}
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d="M11.6 15.6L15.2 19.2L27.6 6.4"
            stroke={`url(#${strokeGradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      {showWordmark && (
        <span
          className={`font-display uppercase leading-none select-none ${cfg.textClass}`}
        >
          <span className="font-bold text-white">TRUST</span>
          <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text font-medium text-transparent">
            VAULT
          </span>
        </span>
      )}
    </div>
  );
}
