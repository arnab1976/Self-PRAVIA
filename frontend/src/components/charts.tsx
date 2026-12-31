// Dependency-free SVG charts (line, bar, donut), matching the prototype portal.
type Series = { name: string; color: string; data: number[][] };

export function LineChart({ series, w = 760, h = 240, ylabel, xunit = "", bands = [], hlines = [], ymax }: {
  series: Series[]; w?: number; h?: number; ylabel?: string; xunit?: string; bands?: number[][]; hlines?: { v: number; label: string; c?: string }[]; ymax?: number;
}) {
  const P = { l: 46, r: 14, t: 24, b: 30 };
  const xs = series.flatMap((s) => s.data.map((d) => d[0]));
  const ys = series.flatMap((s) => s.data.map((d) => d[1]));
  if (!xs.length) return null;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = ymax || Math.max(...ys) * 1.1 || 1;
  const X = (v: number) => P.l + ((v - x0) / (x1 - x0 || 1)) * (w - P.l - P.r);
  const Y = (v: number) => h - P.b - (v / y1) * (h - P.t - P.b);
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%">
        {[0, 1, 2, 3, 4].map((i) => { const v = (y1 * i) / 4; return (<g key={i}><line x1={P.l} x2={w - P.r} y1={Y(v)} y2={Y(v)} stroke="#eef2f6" /><text x={P.l - 6} y={Y(v) + 4} fontSize="10" fill="#64748b" textAnchor="end">{v >= 10 ? Math.round(v) : v.toFixed(1)}</text></g>); })}
        {[0, 1, 2, 3, 4, 5, 6].map((i) => { const v = x0 + ((x1 - x0) * i) / 6; return <text key={i} x={X(v)} y={h - 10} fontSize="10" fill="#64748b" textAnchor="middle">{Math.round(v)}{xunit}</text>; })}
        {bands.map((b, i) => <rect key={i} x={X(b[0])} y={P.t} width={X(b[1]) - X(b[0])} height={h - P.t - P.b} fill="#fde68a" opacity={0.28} />)}
        {hlines.map((l, i) => (<g key={i}><line x1={P.l} x2={w - P.r} y1={Y(l.v)} y2={Y(l.v)} stroke={l.c || "#dc2626"} strokeDasharray="4 4" /><text x={w - P.r - 4} y={Y(l.v) - 4} fontSize="10" fill={l.c || "#dc2626"} textAnchor="end">{l.label}</text></g>))}
        {series.map((s) => <path key={s.name} d={s.data.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(Math.min(p[1], y1)).toFixed(1)}`).join("")} fill="none" stroke={s.color} strokeWidth={1.8} />)}
        {ylabel && <text x={P.l} y={12} fontSize="10" fill="#64748b">{ylabel}</text>}
      </svg>
      <div className="legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}{bands.length > 0 && <span><i style={{ background: "#fde68a" }} />burst window</span>}</div>
    </div>
  );
}

export function BarChart({ items, w = 520, left = 110, max }: { items: { label: string; v: number; color: string; text?: string }[]; w?: number; left?: number; max?: number }) {
  const rowH = 30, H = items.length * rowH + 20;
  const m = max || Math.max(...items.map((i) => i.v), 0) * 1.15 || 1;
  return (
    <div className="chart">
      <svg viewBox={`0 0 ${w} ${H}`} width="100%">
        {items.map((it, i) => {
          const y = 10 + i * rowH, bw = ((w - left - 150) * it.v) / m;
          return (<g key={i}><text x={left - 8} y={y + 16} fontSize="11.5" fill="#334155" textAnchor="end">{it.label}</text><rect x={left} y={y + 4} width={Math.max(bw, 1)} height={17} rx={4} fill={it.color} /><text x={left + bw + 6} y={y + 17} fontSize="11.5" fontWeight={700} fill="#0f172a">{it.text ?? it.v}</text></g>);
        })}
      </svg>
    </div>
  );
}

export function Donut({ pct, color, label }: { pct: number; color: string; label: string }) {
  const r = 34, c = 2 * Math.PI * r;
  return (
    <div>
      <svg viewBox="0 0 90 90" width={92}><circle cx={45} cy={45} r={r} fill="none" stroke="#eef2f6" strokeWidth={10} /><circle cx={45} cy={45} r={r} fill="none" stroke={color} strokeWidth={10} strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 45 45)" strokeLinecap="round" /><text x={45} y={49} textAnchor="middle" fontSize={15} fontWeight={800} fill="#0f172a">{Math.round(pct * 100)}%</text></svg>
      <div className="muted" style={{ fontSize: 11.5, marginTop: -4 }}>{label}</div>
    </div>
  );
}
