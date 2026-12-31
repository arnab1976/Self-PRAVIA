import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { download } from "../lib/api";
import { jurisdictionById } from "../lib/regulations";
import { catById, GROUP_COLOR, GROUP_ORDER, GROUPS, ruleTxt, scoreColor, STATUS, typeById, valTxt } from "../lib/targets";
import { LineChart } from "./charts";
import RecommendationsPanel from "./RecommendationsPanel";
import { Tag } from "./ui";

export function StatusBadge({ s, small }: { s?: string | null; small?: boolean }) {
  if (!s) return <span className="tag gry">NOT TESTED</span>;
  const st = STATUS[s] || { label: s, cls: "gry", color: "#64748b" };
  return <span className={`tag ${st.cls}`} style={small ? {} : { fontSize: 12, padding: "3px 10px" }}>{st.label}</span>;
}

export function ScoreRing({ score, status, size = 120 }: { score: number; status: string; size?: number }) {
  const r = 46, c = 2 * Math.PI * r, col = STATUS[status]?.color || scoreColor(score);
  return (
    <svg viewBox="0 0 120 120" width={size} height={size}>
      <circle cx={60} cy={60} r={r} fill="none" stroke="#eef2f6" strokeWidth={11} />
      <circle cx={60} cy={60} r={r} fill="none" stroke={col} strokeWidth={11} strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 60 60)" strokeLinecap="round" />
      <text x={60} y={60} textAnchor="middle" fontSize={23} fontWeight={800} fill="#0f172a">{score}</text>
      <text x={60} y={78} textAnchor="middle" fontSize={10} fill="#64748b">out of 100</text>
    </svg>
  );
}

export function GroupBars({ groups }: { groups: Record<string, number> }) {
  return (
    <div>
      {GROUP_ORDER.filter((g) => groups[g] != null).map((g) => (
        <div key={g} style={{ marginBottom: 8 }}>
          <div className="row" style={{ justifyContent: "space-between", fontSize: 12.5 }}><b>{GROUPS[g]}</b><span style={{ fontWeight: 800 }}>{groups[g]}</span></div>
          <div className="progress"><i style={{ width: `${groups[g]}%`, background: GROUP_COLOR[g] }} /></div>
        </div>
      ))}
    </div>
  );
}

/** Full scorecard for one certification. */
export default function Scorecard({ c, history }: { c: any; history?: any[] }) {
  const t = typeById(c.type_id), cat = catById(c.category);
  const [log, setLog] = useState(false);
  const nav = useNavigate();
  const reg = c.pack?.regression || [];
  const outage: string = c.pack?.measurement?.model_outage || "";
  const missing = outage ? "needs model answer" : "not available";
  const notes: string[] = (c.pack?.notes || []).filter((n: string) => n !== outage);
  const jur = jurisdictionById(c.pack?.profile?.jurisdiction);
  const cardScores: any[] = c.pack?.scorecard?.card_scores || [];
  const recommendations = c.recommendations || c.pack?.recommendations || null;
  return (
    <div>
      <div className="card" style={{ borderTop: `4px solid ${(STATUS[c.status] || STATUS.INCOMPLETE).color}` }}>
        <div className="grid" style={{ gridTemplateColumns: "auto 1fr 300px", alignItems: "center", gap: 22 }}>
          <ScoreRing score={c.score} status={c.status} />
          <div>
            <div className="pill-num">{cat?.id} · {cat?.name} › {t?.id} {t?.name}</div>
            <h2 style={{ margin: "4px 0 6px", fontSize: 20 }}>{c.target_name} <span className="muted" style={{ fontSize: 14 }}>v{c.version}</span></h2>
            <div className="row"><StatusBadge s={c.status} /><Tag kind="gry">{c.mode.toUpperCase()}</Tag><Tag kind="p1">{jur.name}</Tag><span className="muted" style={{ fontSize: 12 }}>{new Date(c.date).toLocaleString()} · by {c.created_by}</span></div>
            {c.reasons.length > 0 ? <ul className="clean" style={{ marginTop: 8 }}>{c.reasons.map((r: any, i: number) => <li key={i} style={{ color: r.critical ? "var(--red)" : "var(--amber)" }}>{r.text}</li>)}</ul>
              : <p className="mt" style={{ color: "var(--green)" }}>Every rule met.</p>}
          </div>
          <GroupBars groups={c.groups} />
        </div>
      </div>
      {outage && <div className="callout amb mt">{outage}</div>}
      {cardScores.length > 0 && (
        <>
          <h2 className="st">Weighted Evaluation Cards ({jur.name} · {c.pack?.profile?.regulatory_weight_pct ?? "-"}% regulatory weight)</h2>
          <table className="t"><tbody>
            <tr><th>Evaluation Card</th><th>Type</th><th>Standard / Regulation</th><th>Weight</th><th style={{ width: 170 }}>Card score</th><th>Weighted pts</th></tr>
            {cardScores.map((cs: any) => (
              <tr key={cs.id}>
                <td><b>{cs.name}</b> <span className="muted" style={{ fontSize: 11.5 }}>({cs.measured}/{cs.total} measured)</span></td>
                <td><Tag kind={cs.is_regulatory ? "red" : "p1"}>{cs.is_regulatory ? "REGULATORY" : "GLOBAL STD"}</Tag></td>
                <td style={{ fontSize: 12 }}>{(cs.standards || []).join(" · ") || "-"}</td>
                <td><b>{cs.weight_pct}%</b></td>
                <td>{cs.score != null ? <div className="row" style={{ flexWrap: "nowrap" }}><div className="progress" style={{ flex: 1 }}><i style={{ width: `${cs.score}%`, background: scoreColor(cs.score) }} /></div><b style={{ fontSize: 12 }}>{cs.score}</b></div> : <span className="muted">{missing}</span>}</td>
                <td><b>{cs.weighted_points != null ? cs.weighted_points : "-"}</b></td>
              </tr>
            ))}
          </tbody></table>
        </>
      )}
      <RecommendationsPanel cert={c} rec={recommendations} />
      {reg.length > 0 && <div className="callout amb mt"><b>Regression check vs baseline {c.baseline_id}</b>
        <table className="t mt"><tbody><tr><th>Parameter</th><th>Before</th><th>After</th><th>Score change</th><th>Why flagged</th></tr>
          {reg.map((r: any) => <tr key={r.param}><td>{r.name}</td><td>{r.before}</td><td>{r.after}</td><td style={{ color: "var(--red)" }}>{r.delta_score}</td><td>{r.newly_failing ? "newly failing" : "critical drop ≥ 5 points"}</td></tr>)}</tbody></table></div>}
      <h2 className="st">Test parameters</h2>
      <div style={{ overflowX: "auto" }}>
      <table className="t"><tbody>
        <tr><th>Bundle</th><th>Cards</th><th>Standard / Regulation</th><th>Group</th><th>Parameter</th><th>Weight</th><th>PRAVIA value</th><th>Rule</th><th style={{ width: 150 }}>Score</th><th>Result</th></tr>
        {GROUP_ORDER.flatMap((g) => c.params.filter((p: any) => p.group === g).map((p: any) => (
          <tr key={p.id}>
            <td><span className="tag gry">{p.source_label || p.source || "Application"}</span></td>
            <td><Tag kind={p.is_regulatory ? "red" : p.card_id === "signature" ? "p3" : "p1"}>{`${c.target_name} · ${p.card_title || (p.card_name?.includes(" · ") ? p.card_name.split(" · ").slice(1).join(" · ") : (p.source === "signature" ? "Behavioural Assurance" : "Core Quality"))}`}</Tag></td>
            <td style={{ fontSize: 11.5 }}>{(p.standards || []).length ? p.standards.slice(0, 2).join(" · ") : <span className="muted">ISO/IEC 25059</span>}</td>
            <td><span className="tag" style={{ background: GROUP_COLOR[g] + "1f", color: GROUP_COLOR[g] }}>{GROUPS[g]}</span></td>
            <td><b>{p.name}</b> {p.is_regulatory && <Tag kind="amb">REGULATORY</Tag>} {p.critical && <span className="tag red" title="Breaking this rule means FAIL">CRITICAL</span>}</td>
            <td><Tag kind={(p.weight || 1) >= 3 ? "red" : (p.weight || 1) >= 2 ? "p2" : "gry"}>{p.weight || 1}×</Tag></td>
            <td>{p.value == null ? missing : valTxt(p, p.value)}</td><td className="muted">{ruleTxt(p, p.threshold)}</td>
            <td>{p.score != null ? <div className="row" style={{ flexWrap: "nowrap" }}><div className="progress" style={{ flex: 1 }}><i style={{ width: `${p.score}%`, background: scoreColor(p.score) }} /></div><b style={{ fontSize: 12 }}>{p.score}</b></div> : "-"}</td>
            <td>{p.pass == null ? <Tag kind="gry">{missing}</Tag> : p.pass ? <Tag kind="grn">✓ met</Tag> : <Tag kind={p.critical ? "red" : "amb"}>✗ missed</Tag>}</td>
          </tr>)))}
      </tbody></table>
      </div>
      {history && history.length > 1 && <div className="grid g2 mt">
        <div><h2 className="st">Score history for this target</h2>
          <LineChart series={[{ name: "Overall score", color: "#0f9488", data: history.map((h, i) => [i + 1, h.score]) }]} ymax={100} ylabel="score" xunit="" h={210}
            hlines={[{ v: 75, label: "threshold level (75)", c: "#d97706" }]} /></div>
        <div><h2 className="st">All scorecards for this target</h2>
          <table className="t"><tbody><tr><th>#</th><th>Date</th><th>Version</th><th>Mode</th><th>Score</th><th>Status</th></tr>
            {history.map((h, i) => <tr key={h.id} style={{ cursor: "pointer", background: h.id === c.id ? "var(--tealL)" : undefined }} onClick={() => nav(`/app/scorecards/${h.id}`)}>
              <td>{i + 1}</td><td>{h.date.slice(0, 10)}</td><td>v{h.version}</td><td>{h.mode}</td><td><b style={{ color: scoreColor(h.score) }}>{h.score}</b></td><td><StatusBadge s={h.status} small /></td></tr>)}</tbody></table></div>
      </div>}
      <div className="row mt">
        <button className="btn pri" onClick={() => download(`pravia_scorecard_${c.id}.json`, JSON.stringify(c.pack, null, 2))}>⇩ Download signed scorecard (JSON)</button>
        <button className="btn" onClick={() => setLog(!log)}>{log ? "Hide" : "Show"} agent log ({c.events?.length || 0})</button>
        <span className="muted" style={{ fontSize: 12 }}>Integrity: sha256:{c.pack?.integrity?.sha256?.slice(0, 24)}...</span>
      </div>
      {log && <div className="console mt" style={{ height: 300 }}>{c.events.map((e: any, i: number) => <div key={i} className="ln"><span className="ag">[{e.agent}]</span> <span className={e.level === "ok" ? "ok" : e.level === "warn" ? "wr" : e.level === "error" ? "er" : ""}>{e.message}</span></div>)}</div>}
      {c.pack?.simulated && <div className="callout amb mt">Simulated run: values come from the built-in simulator, not from the registered endpoint. Set PRAVIA_MODE=live to measure the independent application.</div>}
      {c.pack && !c.pack.simulated && <div className="callout mt">Live run against {c.pack.target?.endpoint || "the registered endpoint"} · {c.pack.measurement?.items ?? "?"} test items · {(c.pack.measurement?.measured || []).length} parameters measured.{c.pack.profile?.packs ? ` Packs: ${c.pack.profile.packs.join(", ")}.` : ""} Aggregate rates only; customer records are not stored.</div>}
      {notes.length > 0 && <div className="callout mt">{notes.map((note, i) => <div key={i}>{note}</div>)}</div>}
    </div>
  );
}
