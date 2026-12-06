import type { SVGProps } from 'react';

interface BrandLogoProps extends SVGProps<SVGSVGElement> {
  /** Triggers the opening enhancement/compression pulse animation */
  compressing?: boolean;
  /** Gentle continuous pulse while actively rendering a video */
  looping?: boolean;
}

/**
 * Animated SVG companion matching the QualityMax Canva logo:
 * - Obsidian rounded tile (#06070A)
 * - Crisp electric cyan (#22D3EE) rounded video frame & centered play triangle
 * - Fuchsia (#E879F9) 4-point clarity spark at the top-right corner
 */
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
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#06070A" stroke="white" strokeOpacity="0.09" strokeWidth="1.5" />

      {/* Outer Cyan Video Frame */}
      <rect
        x="12"
        y="17"
        width="38"
        height="30"
        rx="8"
        fill="#06070A"
        stroke="#22D3EE"
        strokeWidth="2.8"
      />

      {/* Centered Cyan Play Core */}
      <g className="logo-core">
        <path d="M27.5 25.5L38.5 32L27.5 38.5V25.5Z" fill="#22D3EE" />
      </g>

      {/* Top-Right Fuchsia 4-Point Clarity Spark (matches Canva design) */}
      <g className="logo-jaw-right">
        <path
          d="M50 9.5L51.8 14.2L56.5 16L51.8 17.8L50 22.5L48.2 17.8L43.5 16L48.2 14.2L50 9.5Z"
          fill="#E879F9"
          stroke="#06070A"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
