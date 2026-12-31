import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RecommendationModal } from "../../components/RecommendationsPanel";
import RegisterTargetModal from "../../components/RegisterTargetModal";
import { StatusBadge } from "../../components/Scorecard";
import { Donut } from "../../components/charts";
import { Kpi, PageTitle, Progress, Sim, ST, Tag, useUI } from "../../components/ui";
import { jurisdictionById } from "../../lib/regulations";
import { useApi } from "../../lib/useApi";
import { CATS, scoreColor, STATUS } from "../../lib/targets";

export default function Dashboard() {
  const nav = useNavigate();
  const ui = useUI();
  const { data: d, error, reload: reloadDash } = useApi<any>("/api/tenant/dashboard");
  const { data: s, reload: reloadSummary } = useApi<any>("/api/assurance/summary");
  const { data: certs, reload: reloadCerts } = useApi<any[]>("/api/certifications");
  const [refreshing, setRefreshing] = useState(false);

  const refreshAll = useCallback((showToast = true) => {
    setRefreshing(true);
    reloadDash();
    reloadSummary();
    reloadCerts();
    setTimeout(() => {
      setRefreshing(false);
      if (showToast) ui.toast("Dashboard refreshed with latest targets, iterations & recommendations");
    }, 350);
  }, [reloadCerts, reloadDash, reloadSummary, ui]);

  // Dynamically sync when returning to the browser tab/window after operations on other pages
  useEffect(() => {
    const onFocus = () => {
      reloadDash();
      reloadSummary();
      reloadCerts();
    };
    const onVis = () => {
      if (document.visibilityState === "visible") onFocus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [reloadCerts, reloadDash, reloadSummary]);

  if (error) return <div className="callout amb">{error}</div>;
  if (!d || !s) return <p className="muted">Loading workspace...</p>;

  const t = d.tenant;
  const p = d.plan;
  const tested = s.pass + s.warn + s.fail + (s.incomplete || 0);
  const readiness = s.readiness || {};
  const byJurisdiction: any[] = s.by_jurisdiction || [];
  const cardHealth: any[] = s.card_health || [];
  const refreshedLabel = s.refreshed_at
    ? new Date(s.refreshed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  const openRegisterModal = () => {
    ui.openModal(
      <RegisterTargetModal
        onDone={() => {
          reloadDash();
          reloadSummary();
          reloadCerts();
        }}
      />
    );
  };

  const openRecommendations = (cert: { id: string; target_name: string; version?: string; date?: string; score?: number; status?: string }) => {
    ui.openModal(
      <RecommendationModal
        cert={cert}
        onClose={ui.closeModal}
        onOpenScorecard={() => {
          ui.closeModal();
          nav(`/app/scorecards/${cert.id}`);
        }}
      />
    );
  };

  return (
    <>
      <PageTitle
        title={`${t.name} workspace`}
        sub={
          <>
            {t.industry} · {p.id} plan · {t.region} · {t.isolation} {s.mode === "live" ? null : <Sim />}
            {refreshedLabel && (
              <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>
                · Synced {refreshedLabel}
              </span>
            )}
          </>
        }
        right={
          <>
            <button
              className="btn"
              disabled={refreshing}
              onClick={() => refreshAll(true)}
              title="Refresh workspace with latest targets, iterations, regulatory scores, and recommendations"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
            <button className="btn" onClick={openRegisterModal}>
              + Register target
            </button>
            <button className="btn pri" onClick={() => nav("/app/certify")}>
              ▶ Start Journey: certify a target
            </button>
          </>
        }
      />

      {/* Executive KPI strip */}
      <div className="grid g5">
        <Kpi v={`${s.targets} / ${s.limit}`} l={`Registered targets (${s.types_covered}/27 types)`} />
        <Kpi v={s.avg_score ?? "-"} l="Average latest score" c={scoreColor(s.avg_score)} />
        <Kpi
          v={`${tested ? Math.round((s.pass / tested) * 100) : 0}%`}
          l={`PASS rate · ${readiness.market_ready ?? 0} Market Ready`}
          c="#059669"
        />
        <Kpi
          v={readiness.total_p0_blockers ?? 0}
          l={`P0 Regulatory Blockers (${readiness.total_p1_critical ?? 0} P1 · ${readiness.total_p2_improvements ?? 0} P2)`}
          c={(readiness.total_p0_blockers ?? 0) > 0 ? "#dc2626" : "#059669"}
        />
        <Kpi
          v={`${d.runs_this_month} / ${p.runs}`}
          l={`Tests this month (${s.total_iterations ?? 0} total runs)`}
        />
      </div>
      <div className="mt">
        <Progress pct={p.runs ? (d.runs_this_month / p.runs) * 100 : 0} />
      </div>

      {/* Global & Country-Specific Regulatory Compliance Posture */}
      {byJurisdiction.length > 0 && (
        <>
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginTop: 14 }}>
            <ST>Regulatory Compliance Posture by Jurisdiction</ST>
            {readiness.avg_projected_uplift > 0 && (
              <Tag kind="grn">Avg projected uplift after remediation: +{readiness.avg_projected_uplift} pts</Tag>
            )}
          </div>
          <div className="grid g4">
            {byJurisdiction.map((j: any) => {
              const n = j.targets || 1;
              return (
                <div
                  key={j.jurisdiction}
                  className="card click"
                  style={{ cursor: "pointer", borderTop: `4px solid ${j.p0_blockers > 0 ? "#dc2626" : "#0f766e"}` }}
                  onClick={() => nav("/app/targets")}
                >
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <b style={{ fontSize: 13.5 }}>{j.name}</b>
                    <Tag kind="p1">{jurisdictionById(j.jurisdiction).short}</Tag>
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 3 }}>
                    {(j.frameworks || []).slice(0, 2).join(" · ")}
                  </div>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", marginTop: 8 }}>
                    <span style={{ fontSize: 12 }}>
                      <b>{j.targets}</b> target(s)
                    </span>
                    <b style={{ fontSize: 16, color: j.avg_score != null ? scoreColor(j.avg_score) : "var(--muted)" }}>
                      {j.avg_score != null ? `${j.avg_score}/100` : "Untested"}
                    </b>
                  </div>
                  <div style={{ display: "flex", height: 8, borderRadius: 6, overflow: "hidden", margin: "8px 0", background: "#eef2f6" }}>
                    {[["PASS", "#059669"], ["WARN", "#d97706"], ["FAIL", "#dc2626"], ["INCOMPLETE", "#64748b"], ["untested", "#cbd5e1"]].map(([k, col]) => (
                      <i key={k} style={{ width: `${j.targets ? ((j[k] || 0) / n) * 100 : 0}%`, background: col }} />
                    ))}
                  </div>
                  <div className="row" style={{ justifyContent: "space-between", fontSize: 11.5, alignItems: "center" }}>
                    <span>
                      <span style={{ color: "#059669" }}>{j.PASS} pass</span> ·{" "}
                      <span style={{ color: "#dc2626" }}>{j.FAIL} fail</span>
                      {j.untested ? ` · ${j.untested} new` : ""}
                    </span>
                    {j.p0_blockers > 0 ? (
                      <Tag kind="red">{j.p0_blockers} P0</Tag>
                    ) : (
                      <Tag kind="grn">0 P0</Tag>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Assurance status by category */}
      <ST>Assurance status by category</ST>
      <div className="grid g5">
        {CATS.map((c) => {
          const x = s.by_category[c.id];
          const n = x.targets || 1;
          return (
            <div
              key={c.id}
              className="card click"
              style={{ borderTop: `4px solid ${c.color}`, cursor: "pointer" }}
              onClick={() => nav(`/app/targets?cat=${c.id}`)}
            >
              <div className="pill-num">{c.id}</div>
              <b style={{ fontSize: 13 }}>{c.name}</b>
              <div className="muted" style={{ fontSize: 12 }}>{x.targets} target(s)</div>
              <div style={{ display: "flex", height: 10, borderRadius: 6, overflow: "hidden", margin: "8px 0", background: "#eef2f6" }}>
                {[["PASS", "#059669"], ["WARN", "#d97706"], ["FAIL", "#dc2626"], ["INCOMPLETE", "#64748b"], ["untested", "#cbd5e1"]].map(([k, col]) => (
                  <i key={k} style={{ width: `${x.targets ? ((x[k] || 0) / n) * 100 : 0}%`, background: col }} />
                ))}
              </div>
              <div style={{ fontSize: 11.5 }}>
                <span style={{ color: "#059669" }}>{x.PASS} pass</span> ·{" "}
                <span style={{ color: "#d97706" }}>{x.WARN} warn</span> ·{" "}
                <span style={{ color: "#dc2626" }}>{x.FAIL} fail</span>
                {x.INCOMPLETE ? ` · ${x.INCOMPLETE} incomplete` : ""}
                {x.untested ? ` · ${x.untested} untested` : ""}
              </div>
            </div>
          );
        })}
      </div>

      {/* Weighted Evaluation Card Health roll-up */}
      {cardHealth.length > 0 && (
        <>
          <ST>Weighted Evaluation Card Health (latest iterations)</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Evaluation Card Category</th>
                  <th>Type</th>
                  <th>Avg weight</th>
                  <th>Targets measured</th>
                  <th>Average score</th>
                </tr>
                {cardHealth.map((ch: any) => (
                  <tr key={ch.card_id}>
                    <td><b>{ch.label}</b></td>
                    <td>
                      <Tag kind={ch.is_regulatory ? "red" : "grn"}>
                        {ch.is_regulatory ? "REGULATORY" : "GLOBAL STD"}
                      </Tag>
                    </td>
                    <td>{ch.avg_weight_pct != null ? `${ch.avg_weight_pct}%` : "—"}</td>
                    <td>{ch.targets_measured}</td>
                    <td style={{ minWidth: 180 }}>
                      <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "nowrap" }}>
                        <div style={{ flex: 1, height: 8, background: "#eef2f6", borderRadius: 4, overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${ch.avg_score != null ? Math.max(0, Math.min(100, ch.avg_score)) : 0}%`,
                              height: "100%",
                              background: ch.avg_score != null ? scoreColor(ch.avg_score) : "#cbd5e1",
                            }}
                          />
                        </div>
                        <b style={{ width: 42, textAlign: "right", color: ch.avg_score != null ? scoreColor(ch.avg_score) : "var(--muted)" }}>
                          {ch.avg_score != null ? ch.avg_score : "—"}
                        </b>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="grid g2 mt">
        <div>
          <ST>Needs attention &amp; Remediation Queue</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Target</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Recommendation</th>
                  <th>Action</th>
                </tr>
                {s.attention.map((a: any) => {
                  const rs = a.recommendation_summary;
                  return (
                    <tr key={a.id}>
                      <td>
                        <div>
                          <b>{a.name}</b> <Tag kind="p1">{jurisdictionById(a.jurisdiction).short}</Tag>
                        </div>
                        <div className="muted" style={{ fontSize: 11 }}>
                          {a.type_id} {a.type_name}
                          {a.iteration_count ? ` · ${a.iteration_count} run(s)` : ""}
                        </div>
                      </td>
                      <td><StatusBadge s={a.last_status} small /></td>
                      <td><b style={{ color: scoreColor(a.last_score) }}>{a.last_score}</b></td>
                      <td style={{ fontSize: 11.5 }}>
                        {rs ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                            <div className="row" style={{ gap: 4 }}>
                              {rs.p0_blockers > 0 && <Tag kind="red">{rs.p0_blockers} P0</Tag>}
                              {rs.p1_critical > 0 && <Tag kind="amb">{rs.p1_critical} P1</Tag>}
                              {rs.p2_improvements > 0 && <Tag kind="p2">{rs.p2_improvements} P2</Tag>}
                            </div>
                            {rs.top_title && <span className="muted">{rs.top_title}</span>}
                          </div>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <div className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
                          {a.last_cert_id && (
                            <button
                              className="btn sm"
                              onClick={() =>
                                openRecommendations({
                                  id: a.last_cert_id,
                                  target_name: a.name,
                                  version: a.version,
                                  score: a.last_score,
                                  status: a.last_status,
                                })
                              }
                            >
                              Fix ({rs?.total_recommendations ?? 0})
                            </button>
                          )}
                          <button className="btn sm" onClick={() => nav(`/app/certify/${a.id}`)}>
                            Re-test
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!s.attention.length && (
                  <tr>
                    <td colSpan={5} className="muted">Nothing failing — all tested targets pass.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="row mt">
            <button className="btn sm" onClick={() => nav("/app/scorecards")}>All scorecards →</button>
            <button className="btn sm" onClick={() => nav("/app/compare")}>Compare targets →</button>
            <button className="btn sm" onClick={() => nav("/app/targets")}>My Targets →</button>
            <button className="btn sm" onClick={() => nav("/app/catalog")}>Target Catalog →</button>
          </div>

          <ST>Status split (latest per target)</ST>
          <div className="row" style={{ gap: 18, flexWrap: "wrap" }}>
            {(["PASS", "WARN", "FAIL", "INCOMPLETE"] as const).map((k) => {
              const n = ({ PASS: s.pass, WARN: s.warn, FAIL: s.fail, INCOMPLETE: s.incomplete || 0 } as any)[k];
              return (
                <div key={k} style={{ textAlign: "center" }}>
                  <Donut pct={tested ? n / tested : 0} color={STATUS[k].color} label="" />
                  <div style={{ fontSize: 12, fontWeight: 700 }}>{STATUS[k].label}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{n} target(s)</div>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <ST>Latest scorecards &amp; iterations</ST>
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Date</th>
                  <th>Target</th>
                  <th>Mode</th>
                  <th>Score</th>
                  <th>Status</th>
                  <th>Recommendation</th>
                  <th>Action</th>
                </tr>
                {(certs || []).slice(0, 8).map((c) => {
                  const rs = c.recommendation_summary;
                  return (
                    <tr key={c.id}>
                      <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{c.date.slice(0, 10)}</td>
                      <td>
                        <b>{c.target_name}</b>
                        <div className="muted" style={{ fontSize: 11 }}>v{c.version}</div>
                      </td>
                      <td><Tag kind="gry">{c.mode}</Tag></td>
                      <td><b style={{ color: scoreColor(c.score) }}>{c.score}</b></td>
                      <td><StatusBadge s={c.status} small /></td>
                      <td>
                        {rs ? (
                          <button
                            className="btn sm"
                            style={{ padding: "2px 8px", fontSize: 11.5 }}
                            onClick={() => openRecommendations(c)}
                          >
                            {rs.p0_blockers > 0 ? `${rs.p0_blockers} P0 · ` : ""}View ({rs.total_recommendations})
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        <button className="btn sm" onClick={() => nav(`/app/scorecards/${c.id}`)}>
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {certs && !certs.length && (
                  <tr>
                    <td colSpan={7} className="muted">No scorecards yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <ST>Audit Readiness Summary</ST>
          <div className="card">
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <Tag kind="grn">{readiness.market_ready ?? 0} Market Ready</Tag>
              <Tag kind="amb">{readiness.conditionally_ready ?? 0} Conditionally Ready</Tag>
              <Tag kind="red">{readiness.not_market_ready ?? 0} Not Market Ready</Tag>
              <Tag kind="gry">{s.untested ?? 0} Untested</Tag>
            </div>
            <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>
              PRAVIA continuously evaluates every target iteration against its assigned global and country-specific regulatory cards (minimum 55% regulatory weight floor) and prioritizes actionable remediation steps.
            </div>
          </div>

          <ST>Team</ST>
          <div>
            {d.users.map((u: any) => (
              <div key={u.email} className="agentrow">
                <span className="dot done" />
                {u.name} <span className="muted" style={{ fontSize: 11.5 }}>{u.role}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
