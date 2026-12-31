import { useState } from "react";
import { download } from "../lib/api";
import { useApi } from "../lib/useApi";
import { Chips, Tag } from "./ui";

const PRIO_COLOR: Record<string, string> = {
  P0: "var(--red)",
  P1: "var(--amber)",
  P2: "var(--blue)",
  P3: "var(--green)",
};

const PRIO_TAG: Record<string, string> = {
  P0: "red",
  P1: "amb",
  P2: "p2",
  P3: "grn",
};

function toMarkdown(cert: any, rec: any): string {
  const lines: string[] = [
    `# PRAVIA Audit Remediation Plan — ${cert.target_name} (v${cert.version})`,
    "",
    `- **Certificate ID:** ${cert.id}`,
    `- **Jurisdiction:** ${rec.jurisdiction_name} (${(rec.frameworks || []).join(", ")})`,
    `- **Current Score / Status:** ${cert.score}/100 (${cert.status})`,
    `- **Readiness Verdict:** ${rec.readiness}`,
    `- **Projected Score After Remediation:** ~${rec.summary?.projected_score ?? cert.score}/100 (+${rec.summary?.estimated_score_uplift ?? 0} pts)`,
    "",
    `> ${rec.headline}`,
    "",
  ];
  if (rec.iteration_progress) {
    const ip = rec.iteration_progress;
    lines.push(
      `## Iteration #${ip.iteration_number} Progress (vs v${ip.previous_version} · ${ip.previous_score}/100)`,
      `- **Score delta:** ${ip.score_delta >= 0 ? "+" : ""}${ip.score_delta} pts`,
      `- **Resolved since previous iteration (${ip.resolved_count}):** ${(ip.resolved || []).join(", ") || "None"}`,
      `- **Still open (${ip.persistent_count}):** ${(ip.persistent || []).join(", ") || "None"}`,
      "",
    );
  }
  lines.push("## Prioritized Action Plan", "");
  for (const item of rec.items || []) {
    lines.push(
      `### [${item.priority}] ${item.title}`,
      `- **Evaluation Card:** ${item.card_name} (${item.card_weight_pct}% weight)`,
      `- **Standards / Regulations:** ${(item.standards || []).join(", ") || "Global Standard"}`,
      `- **Owner:** ${item.owner} · **Effort:** ${item.effort} · **Est. Score Gain:** +${item.estimated_score_gain} pts`,
      `- **Diagnosis:** ${item.diagnosis}`,
    );
    if (item.gaps?.length) {
      lines.push("- **Gaps identified:**");
      for (const g of item.gaps) {
        lines.push(`  - ${g.name}: current \`${g.current}\` (rule \`${g.rule}\`)${g.regulatory ? " [REGULATORY]" : ""}${g.critical ? " [CRITICAL]" : ""}`);
      }
    }
    lines.push("- **Remediation steps:**");
    for (const step of item.actions || []) lines.push(`  1. ${step}`);
    lines.push(`- **Verification on next PRAVIA run:** ${item.verification}`, "");
  }
  return lines.join("\n");
}

export default function RecommendationsPanel({ cert, rec }: { cert: any; rec: any }) {
  const [prio, setPrio] = useState("All");
  if (!rec || !Array.isArray(rec.items) || !rec.items.length) return null;

  const items: any[] = rec.items;
  const filtered = prio === "All" ? items : items.filter((i) => i.priority === prio);
  const sum = rec.summary || {};
  const ip = rec.iteration_progress;
  const readinessKind =
    rec.readiness === "Market Ready" ? "grn" :
    rec.readiness === "Conditionally Ready" ? "amb" : "red";

  return (
    <div className="mt">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <h2 className="st" style={{ margin: "18px 0 10px" }}>
          PRAVIA Audit Recommendations &amp; Remediation Roadmap
        </h2>
        <button
          className="btn sm"
          onClick={() => download(`pravia_remediation_${cert.id}.md`, toMarkdown(cert, rec))}
        >
          ⇩ Download Remediation Plan (.md)
        </button>
      </div>

      {/* Executive readiness & score uplift banner */}
      <div
        className="card"
        style={{
          borderLeft: `5px solid ${readinessKind === "grn" ? "var(--green)" : readinessKind === "amb" ? "var(--amber)" : "var(--red)"}`,
          marginBottom: 12,
        }}
      >
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 260 }}>
            <div className="row" style={{ gap: 6, marginBottom: 6 }}>
              <Tag kind={readinessKind}>{rec.readiness?.toUpperCase()}</Tag>
              <Tag kind="p1">{rec.jurisdiction_name}</Tag>
              {ip && <Tag kind="p2">Iteration #{ip.iteration_number}</Tag>}
            </div>
            <div style={{ fontSize: 13.5, color: "var(--ink)", fontWeight: 500 }}>{rec.headline}</div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            {sum.p0_blockers > 0 && <Tag kind="red">{sum.p0_blockers} P0 Regulatory</Tag>}
            {sum.p1_critical > 0 && <Tag kind="amb">{sum.p1_critical} P1 Critical</Tag>}
            {sum.p2_improvements > 0 && <Tag kind="p2">{sum.p2_improvements} P2 Standard</Tag>}
            {sum.estimated_score_uplift > 0 && (
              <Tag kind="grn">Projected: ~{sum.projected_score}/100 (+{sum.estimated_score_uplift} pts)</Tag>
            )}
          </div>
        </div>

        {ip && (
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: "1px solid var(--line)",
              fontSize: 12.5,
              color: "var(--ink2)",
            }}
          >
            <b>Iteration #{ip.iteration_number} progress vs previous run (v{ip.previous_version} · {ip.previous_score}/100):</b>{" "}
            <b style={{ color: ip.score_delta >= 0 ? "var(--green)" : "var(--red)" }}>
              {ip.score_delta >= 0 ? `+${ip.score_delta}` : ip.score_delta} pts
            </b>
            {" · "}
            <span style={{ color: "var(--green)" }}>{ip.resolved_count} gap(s) resolved</span>
            {" · "}
            <span>{ip.persistent_count} still open</span>
            {ip.newly_failed_count > 0 && (
              <>
                {" · "}
                <span style={{ color: "var(--red)" }}>{ip.newly_failed_count} newly failed</span>
              </>
            )}
            {ip.resolved?.length > 0 && (
              <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                Resolved: {ip.resolved.join(" · ")}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Priority filter chips */}
      <div className="filters">
        <Chips
          value={prio}
          onChange={setPrio}
          items={[
            { v: "All", l: `All recommendations (${items.length})` },
            ...(sum.p0_blockers ? [{ v: "P0", l: `P0 Regulatory Blockers (${sum.p0_blockers})` }] : []),
            ...(sum.p1_critical ? [{ v: "P1", l: `P1 Critical (${sum.p1_critical})` }] : []),
            ...(sum.p2_improvements ? [{ v: "P2", l: `P2 Improvements (${sum.p2_improvements})` }] : []),
            ...(items.some((i) => i.priority === "P3") ? [{ v: "P3", l: "P3 Hardening" }] : []),
          ]}
        />
      </div>

      {/* Actionable remediation cards */}
      <div className="grid" style={{ gap: 12 }}>
        {filtered.map((item) => (
          <div
            key={item.id}
            className="card"
            style={{
              borderLeft: `4px solid ${PRIO_COLOR[item.priority] || "var(--teal)"}`,
              padding: "14px 16px",
            }}
          >
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
              <div>
                <div className="row" style={{ gap: 6, marginBottom: 4 }}>
                  <Tag kind={PRIO_TAG[item.priority] || "gry"}>{item.priority_label}</Tag>
                  <Tag kind={item.is_regulatory ? "red" : "p1"}>{item.card_name}</Tag>
                  {item.card_weight_pct > 0 && <Tag kind="gry">{item.card_weight_pct}% card wt</Tag>}
                </div>
                <h3 style={{ margin: "4px 0 4px", fontSize: 15 }}>{item.title}</h3>
                {item.standards?.length > 0 && (
                  <div style={{ marginBottom: 4 }}>
                    {item.standards.map((s: string) => <Tag key={s} kind="p3">{s}</Tag>)}
                  </div>
                )}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <Tag kind="gry">Owner: {item.owner}</Tag>
                <Tag kind="gry">Effort: {item.effort}</Tag>
                {item.estimated_score_gain > 0 && <Tag kind="grn">+{item.estimated_score_gain} pts est.</Tag>}
              </div>
            </div>

            <p style={{ fontSize: 13, marginTop: 6 }}>{item.diagnosis}</p>

            {item.gaps?.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                  FAILED / UNMEASURED PARAMETERS ({item.gaps.length})
                </div>
                <div className="row" style={{ gap: 4 }}>
                  {item.gaps.map((g: any) => (
                    <Tag key={g.id} kind={g.critical ? "red" : "amb"}>
                      {g.name}: {g.current} (rule {g.rule})
                    </Tag>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: 10 }}>
              <div className="muted" style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 4 }}>
                RECOMMENDED REMEDIATION STEPS
              </div>
              <ol style={{ margin: "4px 0 0", paddingLeft: 20, fontSize: 13, color: "var(--ink2)" }}>
                {(item.actions || []).map((step: string, idx: number) => (
                  <li key={idx} style={{ marginBottom: 4 }}>{step}</li>
                ))}
              </ol>
            </div>

            <div
              style={{
                marginTop: 10,
                paddingTop: 8,
                borderTop: "1px solid var(--line)",
                fontSize: 12,
                color: "var(--muted)",
              }}
            >
              <b>Next-iteration verification:</b> {item.verification}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RecommendationModal({
  cert,
  onClose,
  onOpenScorecard,
}: {
  cert: { id: string; target_name: string; version?: string; date?: string; score?: number; status?: string };
  onClose: () => void;
  onOpenScorecard?: () => void;
}) {
  const { data, error } = useApi<any>(`/api/certifications/${cert.id}/recommendations`, [cert.id]);
  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 10, marginBottom: 8 }}>
        <div>
          <h3 style={{ margin: 0 }}>
            {cert.target_name}
            {cert.version ? ` · v${cert.version}` : ""}
          </h3>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {cert.date ? `${cert.date.slice(0, 10)} · ` : ""}
            {cert.id}
            {cert.score != null ? ` · Score ${cert.score}/100` : ""}
            {cert.status ? ` (${cert.status})` : ""}
          </div>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: "nowrap" }}>
          {onOpenScorecard && (
            <button className="btn sm" onClick={onOpenScorecard}>
              Open scorecard
            </button>
          )}
          <button className="btn sm" onClick={onClose} aria-label="Close recommendations">
            ✕
          </button>
        </div>
      </div>
      {error && <div className="callout amb">{error}</div>}
      {!data && !error && <p className="muted">Loading PRAVIA audit recommendations...</p>}
      {data && <RecommendationsPanel cert={cert} rec={data} />}
    </div>
  );
}
