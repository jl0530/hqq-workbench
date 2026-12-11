/** 环形进度。pct 0–100；label 为环中间的文字 */
export function Ring({
  pct, size = 96, width = 9, track = 'var(--yellow-line)', color = 'var(--yellow-strong)', fill = 'var(--card)',
  label, labelColor = 'var(--yellow-ink)', fontSize = 22, ariaLabel,
}: {
  pct: number; size?: number; width?: number; track?: string; color?: string; fill?: string;
  label?: string; labelColor?: string; fontSize?: number; ariaLabel: string;
}) {
  const r = size / 2 - width / 2 - 0.5;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel} style={{ flex: 'none' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill={fill} stroke={track} strokeWidth={width} />
      {p > 0 && (
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round"
          strokeDasharray={`${(c * p) / 100} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      )}
      {label && (
        <text x={size / 2} y={size / 2 + fontSize * 0.33} textAnchor="middle" style={{ fontFamily: 'var(--num)', fontVariantNumeric: 'tabular-nums' }}
          fontWeight={800} fontSize={fontSize} fill={labelColor}>{label}</text>
      )}
    </svg>
  );
}

export function Bar({ pct, color }: { pct: number; color: string }) {
  return <div className="bar"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: color }} /></div>;
}
