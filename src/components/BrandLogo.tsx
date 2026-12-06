import type { SVGProps } from 'react';

interface BrandLogoProps extends SVGProps<SVGSVGElement> {
  /** Triggers the inward compression squeeze animation on the jaws & core */
  compressing?: boolean;
  /** Gentle continuous pulse/squeeze while actively encoding a video */
  looping?: boolean;
}

export function BrandLogo({
  compressing = false,
  looping = false,
  className = 'h-9 w-9',
  ...props
}: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} ${compressing ? 'logo-compressing' : ''} ${looping ? 'logo-looping' : ''}`}
      aria-hidden="true"
      {...props}
    >
      <defs>
        <linearGradient id="ci-bg" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#131926" />
          <stop offset="100%" stopColor="#090b10" />
        </linearGradient>
        <linearGradient id="ci-stroke" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.85" />
          <stop offset="50%" stopColor="#818cf8" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#e879f9" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id="ci-core" x1="22" y1="18" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#e879f9" />
        </linearGradient>
      </defs>

      {/* Outer Precision Squircle */}
      <rect
        x="3"
        y="3"
        width="58"
        height="58"
        rx="16"
        fill="url(#ci-bg)"
        stroke="url(#ci-stroke)"
        strokeWidth="2"
      />

      {/* Subtle inner glass sheen */}
      <rect
        x="5"
        y="5"
        width="54"
        height="26"
        rx="13"
        fill="white"
        fillOpacity="0.04"
      />

      {/* Left Compression Jaw (moves right during squeeze) */}
      <g className="logo-jaw-left">
        <path
          d="M15 21L23 32L15 43"
          stroke="#67e8f9"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="11"
          y1="32"
          x2="20"
          y2="32"
          stroke="#22d3ee"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
      </g>

      {/* Right Compression Jaw (moves left during squeeze) */}
      <g className="logo-jaw-right">
        <path
          d="M49 21L41 32L49 43"
          stroke="#f0abfc"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="53"
          y1="32"
          x2="44"
          y2="32"
          stroke="#e879f9"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
      </g>

      {/* Center Luminous Frame Core (squishes cleanly when jaws clamp) */}
      <g className="logo-core">
        <rect
          x="26"
          y="21"
          width="12"
          height="22"
          rx="4"
          fill="url(#ci-core)"
        />
        <path
          d="M30.4 28.1L35.4 32L30.4 35.9V28.1Z"
          fill="#06080f"
        />
      </g>
    </svg>
  );
}
