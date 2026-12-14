import { createContext, ReactNode, useCallback, useContext, useState } from "react";

/** Renders trusted catalog strings that contain HTML entities / simple markup. */
export function H({ s, className, style }: { s: string; className?: string; style?: React.CSSProperties }) {
  return <span className={className} style={style} dangerouslySetInnerHTML={{ __html: s ?? "" }} />;
}

export const Tag = ({ children, kind = "", style, onClick, title }: { children: ReactNode; kind?: string; style?: React.CSSProperties; onClick?: () => void; title?: string }) => (
  <span className={`tag ${kind}`} style={{ ...(onClick ? { cursor: "pointer" } : {}), ...style }} onClick={onClick} title={title}>{children}</span>
);
export const Prio = ({ p }: { p: string }) => <Tag kind={p.toLowerCase()}>{p}</Tag>;
export const Sim = ({ label = "SIMULATED" }: { label?: string }) => <span className="sim">{label}</span>;

export const PageTitle = ({ title, sub, right }: { title: string; sub?: ReactNode; right?: ReactNode }) => (
  <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
    <div><h1 className="pt">{title}</h1>{sub && <p className="sub">{sub}</p>}</div>
    {right && <div className="row">{right}</div>}
  </div>
);
export const ST = ({ children }: { children: ReactNode }) => <h2 className="st">{children}</h2>;

export const Kpi = ({ v, l, c }: { v: ReactNode; l: string; c?: string }) => (
  <div className="card kpi"><div className="v" style={c ? { color: c } : undefined}>{v}</div><div className="l">{l}</div></div>
);

export function Chips({ items, value, onChange }: { items: { v: string; l?: string }[]; value: string; onChange: (v: string) => void }) {
  return <>{items.map((i) => <span key={i.v} className={`chip ${i.v === value ? "on" : ""}`} onClick={() => onChange(i.v)}>{i.l ?? i.v}</span>)}</>;
}

export function Tabs({ tabs, value, onChange }: { tabs: { v: string; l: string }[]; value: string; onChange: (v: string) => void }) {
  return <div className="tabs">{tabs.map((t) => <button key={t.v} className={t.v === value ? "on" : ""} onClick={() => onChange(t.v)}>{t.l}</button>)}</div>;
}

export function Slider({ label, hint, min, max, step, value, onChange, fmt }: { label: string; hint?: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <label className="fl">{label}</label>
      {hint && <div className="hint">{hint}</div>}
      <div className="slider"><input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} /><output>{fmt ? fmt(value) : value}</output></div>
    </div>
  );
}

export const Progress = ({ pct, color }: { pct: number; color?: string }) => (
  <div className="progress"><i style={{ width: `${Math.max(0, Math.min(100, pct))}%`, ...(color ? { background: color } : {}) }} /></div>
);

export const Dot = () => <span style={{ color: "var(--teal)", fontWeight: 800 }}>&#9679;</span>;
export const NoDot = () => <span style={{ color: "#cbd5e1" }}>&middot;</span>;

/* ---------------- drawer / modal / toast ---------------- */
type UI = { openDrawer: (title: ReactNode, body: ReactNode) => void; closeDrawer: () => void; openModal: (body: ReactNode) => void; closeModal: () => void; toast: (m: string) => void };
const Ctx = createContext<UI>(null as unknown as UI);
export const useUI = () => useContext(Ctx);

export function UIProvider({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState<{ t: ReactNode; b: ReactNode } | null>(null);
  const [modal, setModal] = useState<ReactNode | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2200); }, []);
  const ui: UI = {
    openDrawer: (t, b) => setDrawer({ t, b }), closeDrawer: () => setDrawer(null),
    openModal: (b) => setModal(b), closeModal: () => setModal(null), toast,
  };
  return (
    <Ctx.Provider value={ui}>
      {children}
      <div className={`scrim ${drawer ? "on" : ""}`} onClick={() => setDrawer(null)} />
      <div className={`drawer ${drawer ? "open" : ""}`}>
        <div className="dh"><div>{drawer?.t}</div><button className="btn sm" onClick={() => setDrawer(null)}>&#10005;</button></div>
        <div className="db">{drawer?.b}</div>
      </div>
      <div className={`modal ${modal ? "on" : ""}`} onClick={(e) => { if ((e.target as HTMLElement).classList.contains("modal")) setModal(null); }}>
        <div className="mc">{modal}</div>
      </div>
      <div className={`toast ${msg ? "on" : ""}`}>{msg}</div>
    </Ctx.Provider>
  );
}
