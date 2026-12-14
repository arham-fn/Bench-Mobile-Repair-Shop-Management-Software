/**
 * Rounded-corner pointy-top hexagon path centered at (cx, cy) with radius r.
 */
function roundedHexPath(cx: number, cy: number, r: number, corner = 2.4): string {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const angle = ((60 * i - 90) * Math.PI) / 180;
    pts.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
  }
  const segs: string[] = [];
  for (let i = 0; i < 6; i++) {
    const prev = pts[(i + 5) % 6];
    const curr = pts[i];
    const next = pts[(i + 1) % 6];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y);
    const p1x = curr[0] + (v1x / len1) * corner;
    const p1y = curr[1] + (v1y / len1) * corner;

    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len2 = Math.hypot(v2x, v2y);
    const p2x = curr[0] + (v2x / len2) * corner;
    const p2y = curr[1] + (v2y / len2) * corner;

    segs.push(i === 0 ? `M ${p1x.toFixed(2)} ${p1y.toFixed(2)}` : `L ${p1x.toFixed(2)} ${p1y.toFixed(2)}`);
    segs.push(`Q ${curr[0].toFixed(2)} ${curr[1].toFixed(2)} ${p2x.toFixed(2)} ${p2y.toFixed(2)}`);
  }
  segs.push('Z');
  return segs.join(' ');
}

const HEX_TOP = roundedHexPath(32, 18.5, 11.2, 2.2);
const HEX_BL = roundedHexPath(20.8, 38.2, 11.2, 2.2);
const HEX_BR = roundedHexPath(43.2, 38.2, 11.2, 2.2);

export function BenchIcon({
  variant = 'blue',
  size = 32,
  className = ''
}: {
  variant?: 'blue' | 'white' | 'ink' | 'badge';
  size?: number;
  className?: string;
}) {
  if (variant === 'badge') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
        aria-label="BENCH icon"
      >
        <rect x="2" y="2" width="60" height="60" rx="14" fill="#315CE8" />
        <g transform="translate(0, 3)">
          <path d={HEX_TOP} fill="#FFFFFF" />
          <path d={HEX_BL} fill="#FFFFFF" />
          <path d={HEX_BR} fill="#FFFFFF" />
        </g>
      </svg>
    );
  }

  const fill = variant === 'white' ? '#FFFFFF' : variant === 'ink' ? '#111827' : '#315CE8';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 58"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="BENCH icon"
    >
      <path d={HEX_TOP} fill={fill} />
      <path d={HEX_BL} fill={fill} />
      <path d={HEX_BR} fill={fill} />
    </svg>
  );
}

export function BenchLogo({
  variant = 'light',
  compact = false,
  className = ''
}: {
  variant?: 'light' | 'dark' | 'mono';
  compact?: boolean;
  className?: string;
}) {
  const iconVariant = variant === 'mono' ? 'ink' : 'blue';
  const titleColor = variant === 'dark' ? '#FFFFFF' : '#111827';
  const subColor = variant === 'dark' ? '#94A3B8' : '#475569';
  const dividerColor = variant === 'dark' ? 'rgba(255,255,255,0.22)' : 'rgba(17,24,39,0.22)';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <BenchIcon variant={iconVariant} size={compact ? 28 : 34} className="shrink-0" />
      <div
        style={{ backgroundColor: dividerColor }}
        className={`${compact ? 'h-6' : 'h-8'} w-px shrink-0`}
      />
      <div className="leading-none">
        <div
          style={{ color: titleColor, fontFamily: "'Sora', 'Inter', sans-serif" }}
          className={`${compact ? 'text-[15px]' : 'text-[18px]'} font-semibold tracking-[0.06em]`}
        >
          BENCH
        </div>
        <div
          style={{ color: subColor, fontFamily: "'Sora', 'Inter', sans-serif" }}
          className={`${compact ? 'text-[7.5px]' : 'text-[8.5px]'} mt-0.5 font-medium tracking-[0.18em] uppercase`}
        >
          BY PERDURA LABS
        </div>
      </div>
    </div>
  );
}

export function PerduraIcon({
  variant = 'light',
  size = 24,
  className = ''
}: {
  variant?: 'light' | 'dark';
  size?: number;
  className?: string;
}) {
  const ink = variant === 'dark' ? '#FFFFFF' : '#111827';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Perdura Labs mark"
    >
      <path
        d="M8 38V8H21C27.5 8 32 12.2 32 17.8C32 23.4 27.5 27.5 21 27.5H8"
        stroke={ink}
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line x1="21" y1="17.8" x2="34.5" y2="17.8" stroke="#7167F5" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="35.5" cy="17.8" r="3" fill="#7167F5" />
    </svg>
  );
}

export function PerduraLogo({
  variant = 'light',
  size = 'md',
  className = ''
}: {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md';
  className?: string;
}) {
  const ink = variant === 'dark' ? '#FFFFFF' : '#111827';
  const labs = variant === 'dark' ? '#94A3B8' : '#64748B';
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <PerduraIcon variant={variant} size={size === 'sm' ? 22 : 28} className="shrink-0" />
      <div className="leading-none">
        <div
          style={{ color: ink, fontFamily: "'Sora', 'Inter', sans-serif" }}
          className={`${size === 'sm' ? 'text-[13px]' : 'text-[16px]'} font-bold tracking-[0.06em]`}
        >
          PERDURA
        </div>
        <div
          style={{ color: labs, fontFamily: "'Inter', sans-serif" }}
          className={`${size === 'sm' ? 'text-[8px]' : 'text-[9.5px]'} mt-0.5 font-medium tracking-[0.34em]`}
        >
          LABS
        </div>
      </div>
    </div>
  );
}
