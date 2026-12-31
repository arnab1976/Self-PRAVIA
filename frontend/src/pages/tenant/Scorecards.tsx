import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { RecommendationModal } from "../../components/RecommendationsPanel";
import Scorecard, { StatusBadge } from "../../components/Scorecard";
import { Chips, PageTitle, Tag, useUI } from "../../components/ui";
import { api, download } from "../../lib/api";
import { jurisdictionById, sectorById } from "../../lib/regulations";
import { useApi } from "../../lib/useApi";
import { CATS, GROUP_ORDER, GROUPS, scoreColor, STATUS, typeById, valTxt } from "../../lib/targets";

export function ScorecardPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const ui = useUI();
  const { data, error } = useApi<any>(`/api/certifications/${id}`, [id]);
  if (error) return <div className="callout amb">{error}</div>;
  if (!data) return <p className="muted">Loading scorecard...</p>;
  const confirmDelete = () => {
    ui.openModal(
      <div style={{ maxWidth: 460 }}>
        <h3 style={{ marginTop: 0 }}>Permanently delete scorecard?</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          This will permanently delete scorecard <b>{data.id}</b> for <b>{data.target_name}</b> (v{data.version}). This action cannot be undone.
        </p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={ui.closeModal}>Cancel</button>
          <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={async () => {
            try {
              await api(`/api/certifications/${data.id}`, { method: "DELETE" });
              ui.closeModal();
              ui.toast("Scorecard permanently deleted");
              nav("/app/scorecards");
            } catch (e: any) { ui.toast(e.message); }
          }}>Delete permanently</button>
        </div>
      </div>
    );
  };
  return <><div className="row" style={{ marginBottom: 12 }}><button className="btn sm" onClick={() => nav("/app/scorecards")}>← All scorecards</button><button className="btn sm pri" onClick={() => nav(`/app/certify/${data.target_id}`)}>Re-test this target</button><button className="btn sm" style={{ marginLeft: "auto", color: "var(--red)", borderColor: "rgba(220,38,38,.35)" }} onClick={confirmDelete}>Delete scorecard</button></div><Scorecard c={data} history={data.history} /></>;
}

export default function Scorecards() {
  const nav = useNavigate();
  const ui = useUI();
  const [cat, setCat] = useState("All");
  const [st, setSt] = useState("All");
  const [mode, setMode] = useState("All");
  const [selected, setSelected] = useState<string[]>([]);
  const q = new URLSearchParams();
  if (cat !== "All") q.set("category", cat);
  if (st !== "All") q.set("status", st);
  if (mode !== "All") q.set("mode", mode);
  const { data, reload } = useApi<any[]>(`/api/certifications?${q}`, [cat, st, mode]);
  const rows = data || [];
  const visibleIds = rows.map((c) => c.id);
  const selectedVisible = selected.filter((id) => visibleIds.includes(id));
  const allChecked = visibleIds.length > 0 && selectedVisible.length === visibleIds.length;

  const toggleOne = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleAll = () => {
    setSelected(allChecked ? [] : visibleIds);
  };

  const confirmDelete = (c: any) => {
    ui.openModal(
      <div style={{ maxWidth: 460 }}>
        <h3 style={{ marginTop: 0 }}>Permanently delete scorecard?</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          This will permanently delete scorecard <b>{c.id}</b> for <b>{c.target_name}</b> ({c.date.slice(0, 10)} · score {c.score}). This action cannot be undone.
        </p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={ui.closeModal}>Cancel</button>
          <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={async () => {
            try {
              await api(`/api/certifications/${c.id}`, { method: "DELETE" });
              setSelected((prev) => prev.filter((id) => id !== c.id));
              ui.closeModal();
              ui.toast("Scorecard permanently deleted");
              reload();
            } catch (e: any) { ui.toast(e.message); }
          }}>Delete permanently</button>
        </div>
      </div>
    );
  };

  const confirmBulkDelete = () => {
    const ids = selectedVisible;
    if (!ids.length) return;
    ui.openModal(
      <div style={{ maxWidth: 460 }}>
        <h3 style={{ marginTop: 0 }}>Permanently delete {ids.length} scorecard(s)?</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          This will permanently delete <b>{ids.length}</b> selected certification scorecard(s) in one shot and update each target's latest status. This action cannot be undone.
        </p>
        <div className="row" style={{ justifyContent: "flex-end", marginTop: 16 }}>
          <button className="btn" onClick={ui.closeModal}>Cancel</button>
          <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={async () => {
            try {
              const r = await api<{ ok: boolean; deleted: number }>("/api/certifications/bulk-delete", { body: { ids } });
              setSelected([]);
              ui.closeModal();
              ui.toast(`Permanently deleted ${r.deleted} scorecard(s)`);
              reload();
            } catch (e: any) { ui.toast(e.message); }
          }}>Delete {ids.length} permanently</button>
        </div>
      </div>
    );
  };

  const openRecommendations = (c: any) => {
    ui.openModal(
      <RecommendationModal
        cert={c}
        onClose={ui.closeModal}
        onOpenScorecard={() => {
          ui.closeModal();
          nav(`/app/scorecards/${c.id}`);
        }}
      />
    );
  };

  return (
    <>
      <PageTitle title="Scorecards & Evidence" sub="Every certification, comparison, regression and monitoring run, with its signed scorecard. Only this tenant can see these records."
        right={<>
          {selectedVisible.length > 0 && (
            <>
              <button className="btn" onClick={() => setSelected([])}>Clear ({selectedVisible.length})</button>
              <button className="btn" style={{ background: "var(--red)", borderColor: "var(--red)", color: "#fff" }} onClick={confirmBulkDelete}>Delete selected ({selectedVisible.length})</button>
            </>
          )}
          <button className="btn" onClick={() => download("pravia_scorecards.json", JSON.stringify(rows, null, 2))}>⇩ Export list</button>
        </>} />
      <div className="filters"><Chips value={cat} onChange={setCat} items={[{ v: "All", l: "All categories" }, ...CATS.map((c) => ({ v: c.id, l: `${c.id} · ${c.name}` }))]} /></div>
      <div className="filters"><Chips value={st} onChange={setSt} items={["All", "PASS", "WARN", "FAIL", "INCOMPLETE"].map((v) => ({ v, l: v === "WARN" ? "Warnings" : v === "INCOMPLETE" ? "Incomplete" : v }))} />
        <span style={{ marginLeft: 12 }}><Chips value={mode} onChange={setMode} items={["All", "certify", "compare", "regression", "monitor"].map((v) => ({ v, l: v === "All" ? "All modes" : v }))} /></span></div>
      <div style={{ overflowX: "auto" }}>
        <table className="t"><tbody><tr>
          <th style={{ width: 34, textAlign: "center" }}>
            <input type="checkbox" aria-label="Select all scorecards" checked={allChecked} onChange={toggleAll} style={{ cursor: "pointer" }} />
          </th>
          <th>Date</th><th>Target</th><th>Type</th><th>Mode</th><th>Version</th><th>Score</th><th>Status</th><th>Main reason</th><th>Recommendation</th><th>Action</th></tr>
          {rows.map((c) => {
            const checked = selectedVisible.includes(c.id);
            const rs = c.recommendation_summary;
            return (
              <tr key={c.id} style={checked ? { background: "#fef2f2" } : undefined}>
                <td style={{ textAlign: "center" }}>
                  <input type="checkbox" aria-label={`Select ${c.target_name} ${c.id}`} checked={checked} onChange={() => toggleOne(c.id)} style={{ cursor: "pointer" }} />
                </td>
                <td style={{ fontSize: 12, whiteSpace: "nowrap" }}>{c.date.slice(0, 10)}</td>
                <td><b>{c.target_name}</b></td>
                <td>{c.type_id} {typeById(c.type_id)?.name}</td>
                <td><Tag kind="gry">{c.mode}</Tag></td>
                <td>v{c.version}</td>
                <td><b style={{ color: scoreColor(c.score) }}>{c.score}</b></td>
                <td><StatusBadge s={c.status} small /></td>
                <td style={{ fontSize: 12 }}>{c.reasons[0]?.text || <span className="muted">-</span>}</td>
                <td style={{ fontSize: 12, minWidth: 230 }}>
                  {rs ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div className="row" style={{ gap: 4, flexWrap: "wrap", alignItems: "center" }}>
                        {rs.p0_blockers > 0 && <Tag kind="red">{rs.p0_blockers} P0</Tag>}
                        {rs.p1_critical > 0 && <Tag kind="amb">{rs.p1_critical} P1</Tag>}
                        {rs.p2_improvements > 0 && <Tag kind="p2">{rs.p2_improvements} P2</Tag>}
                        {rs.p0_blockers === 0 && rs.p1_critical === 0 && rs.p2_improvements === 0 && (
                          <Tag kind="grn">{rs.readiness}</Tag>
                        )}
                        <button
                          className="btn sm"
                          style={{ marginLeft: "auto", padding: "2px 8px", fontSize: 11.5 }}
                          onClick={() => openRecommendations(c)}
                        >
                          View ({rs.total_recommendations})
                        </button>
                      </div>
                      {rs.top_title && (
                        <div className="muted" style={{ fontSize: 11.5, lineHeight: 1.35 }} title={rs.headline || rs.top_title}>
                          {rs.top_title}
                        </div>
                      )}
                    </div>
                  ) : (
                    <button className="btn sm" onClick={() => openRecommendations(c)}>View</button>
                  )}
                </td>
                <td>
                  <div className="row" style={{ flexWrap: "nowrap" }}>
                    <button className="btn sm" onClick={() => nav(`/app/scorecards/${c.id}`)}>Open</button>
                    <button
                      className="btn sm"
                      style={{ color: "var(--red)", borderColor: "rgba(220,38,38,.35)" }}
                      title={selectedVisible.length > 1 ? `Delete all ${selectedVisible.length} selected iterations` : `Delete ${c.target_name} scorecard`}
                      onClick={() => (selectedVisible.length > 1 ? confirmBulkDelete() : confirmDelete(c))}
                    >
                      {selectedVisible.length > 1 ? `Delete (${selectedVisible.length})` : "Delete"}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
          {data && !rows.length && <tr><td colSpan={11} className="muted">No scorecards match.</td></tr>}</tbody></table>
      </div>
    </>
  );
}

export function Compare() {
  const ui = useUI();
  const nav = useNavigate();
  const { data: targets, reload: reloadTargets } = useApi<any[]>("/api/targets");
  const [type, setType] = useState("");
  const [pick, setPick] = useState<string[]>([]);
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [paramFilter, setParamFilter] = useState<"all" | "regulatory" | "failed" | "diff">("all");
  const [cardFilter, setCardFilter] = useState<string>("all");

  const byType: Record<string, any[]> = {};
  (targets || []).forEach((t) => (byType[t.type_id] = [...(byType[t.type_id] || []), t]));
  const types = Object.keys(byType).sort();

  // Auto-select a comparable type (with >= 2 targets) on first load and prune deleted target IDs dynamically
  useEffect(() => {
    if (!targets) return;
    if (!type) {
      const multi = types.find((k) => (byType[k]?.length || 0) >= 2) || types[0] || "";
      if (multi) setType(multi);
      return;
    }
    const validIds = new Set((byType[type] || []).map((x) => x.id));
    setPick((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [targets, type]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSnapshot = useCallback(async (ids: string[], silent = false) => {
    if (ids.length < 2) {
      setRes(null);
      return;
    }
    setRefreshing(true);
    try {
      const snap = await api<any>("/api/targets/compare/snapshot", { body: { target_ids: ids } });
      setRes(snap);
    } catch (e: any) {
      if (!silent) ui.toast(e.message);
    } finally {
      setRefreshing(false);
    }
  }, [ui]);

  // Dynamically refresh the side-by-side comparison whenever selected targets change or target registry updates
  useEffect(() => {
    if (pick.length >= 2) {
      loadSnapshot(pick, true);
    } else {
      setRes(null);
    }
  }, [pick.join(","), targets]); // eslint-disable-line react-hooks/exhaustive-deps

  const refreshAll = useCallback(async (showToast = true) => {
    setRefreshing(true);
    try {
      const latestTargets = await api<any[]>("/api/targets");
      reloadTargets();
      const validIds = new Set(latestTargets.filter((x) => !type || x.type_id === type).map((x) => x.id));
      const activePick = pick.filter((id) => validIds.has(id));
      if (activePick.length !== pick.length) setPick(activePick);
      if (activePick.length >= 2) {
        const snap = await api<any>("/api/targets/compare/snapshot", { body: { target_ids: activePick } });
        setRes(snap);
      } else {
        setRes(null);
      }
      if (showToast) ui.toast("Refreshed with latest targets, evaluation cards & scorecards");
    } catch (e: any) {
      ui.toast(e.message);
    } finally {
      setRefreshing(false);
    }
  }, [pick, reloadTargets, type, ui]);

  // Auto-sync when returning to this tab/window after operations on other pages
  useEffect(() => {
    const onFocus = () => {
      reloadTargets();
      if (pick.length >= 2) loadSnapshot(pick, true);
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
  }, [loadSnapshot, pick, reloadTargets]);

  const runFresh = async () => {
    setBusy(true);
    try {
      const fresh = await api<any>("/api/targets/compare", { body: { target_ids: pick } });
      setRes(fresh);
      reloadTargets();
      ui.toast(`Fresh synchronized comparison completed across ${pick.length} targets`);
    } catch (e: any) {
      ui.toast(e.message);
    } finally {
      setBusy(false);
    }
  };

  const openRecModal = (c: any) => {
    if (!c.tested) return;
    ui.openModal(
      <RecommendationModal
        cert={c}
        onClose={ui.closeModal}
        onOpenScorecard={() => {
          ui.closeModal();
          nav(`/app/scorecards/${c.id}`);
        }}
      />
    );
  };

  const t = type ? typeById(type) : null;
  const typeTargets = type ? (byType[type] || []) : [];
  const allParams: any[] = res?.parameters_matrix || [];
  const filteredParams = allParams.filter((row) => {
    if (cardFilter !== "all" && !(row.card_ids || []).includes(cardFilter)) return false;
    if (paramFilter === "regulatory") return row.is_regulatory;
    if (paramFilter === "failed") return row.failed_any;
    if (paramFilter === "diff") return row.disagreement;
    return true;
  });

  const refreshedLabel = res?.refreshed_at
    ? new Date(res.refreshed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <>
      <PageTitle
        title="Compare targets"
        sub="Dynamically compare 2 to 4 targets of the same type across weighted regulatory evaluation cards, every active testing parameter, and audit readiness. Updates automatically with your latest runs."
        right={
          <>
            {refreshedLabel && (
              <span className="muted" style={{ fontSize: 12 }}>
                Updated {refreshedLabel}
              </span>
            )}
            <button
              className="btn"
              disabled={refreshing || busy}
              onClick={() => refreshAll(true)}
              title="Reload latest targets, evaluation cards, parameters, and scorecards"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
            {res && (
              <button
                className="btn"
                onClick={() => download(`pravia_compare_${res.type_id}.json`, JSON.stringify(res, null, 2))}
              >
                ⇩ Export comparison
              </button>
            )}
          </>
        }
      />

      <div className="card">
        <div className="grid g2">
          <div className="field">
            <label className="fl">Target type</label>
            <select
              className="f"
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setPick([]);
                setRes(null);
                setCardFilter("all");
                setParamFilter("all");
              }}
            >
              <option value="">Choose a type...</option>
              {types.map((k) => (
                <option key={k} value={k}>
                  {k} {typeById(k)?.name} ({byType[k].length} registered)
                </option>
              ))}
            </select>
          </div>
          <div className="muted" style={{ fontSize: 12.5, alignSelf: "end" }}>
            Select 2 to 4 targets below to compare their latest dynamic evaluations instantly, or run a fresh synchronized comparison test.
          </div>
        </div>

        {t && (
          <>
            <div className="grid g4 mt">
              {typeTargets.map((x) => {
                const picked = pick.includes(x.id);
                const jur = jurisdictionById(x.jurisdiction);
                return (
                  <div
                    key={x.id}
                    className={`optcard ${picked ? "on" : ""}`}
                    onClick={() =>
                      setPick(
                        picked
                          ? pick.filter((p) => p !== x.id)
                          : pick.length < 4
                            ? [...pick, x.id]
                            : pick
                      )
                    }
                  >
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 6 }}>
                      <h4 style={{ margin: 0 }}>{x.name}</h4>
                      <Tag kind="p1">{jur.short}</Tag>
                    </div>
                    <p style={{ margin: "4px 0 6px" }}>
                      v{x.version} · {x.environment} · {sectorById(x.sector).name}
                    </p>
                    <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                      <StatusBadge s={x.last_cert_id ? x.last_status : null} small />
                      <b style={{ fontSize: 13, color: scoreColor(x.last_score) }}>
                        {x.last_cert_id && x.last_score != null ? `${x.last_score}/100` : "Not tested"}
                      </b>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="row mt" style={{ alignItems: "center", gap: 8 }}>
              <button className="btn pri" disabled={pick.length < 2 || busy} onClick={runFresh}>
                {busy ? "Running fresh comparison..." : `⚖ Run fresh comparison (${pick.length} targets)`}
              </button>
              {pick.length >= 2 && (
                <button className="btn" disabled={refreshing || busy} onClick={() => refreshAll(true)}>
                  {refreshing ? "Syncing..." : "↻ Refresh latest"}
                </button>
              )}
              {typeTargets.length >= 2 && pick.length < Math.min(4, typeTargets.length) && (
                <button
                  className="btn sm"
                  onClick={() => setPick(typeTargets.slice(0, 4).map((x) => x.id))}
                >
                  Select top {Math.min(4, typeTargets.length)}
                </button>
              )}
              {pick.length > 0 && (
                <button className="btn sm" onClick={() => { setPick([]); setRes(null); }}>
                  Clear selection
                </button>
              )}
              {typeTargets.length < 2 && (
                <span className="muted">Only one {t.name.toLowerCase()} registered.</span>
              )}
            </div>
          </>
        )}
      </div>

      {res && (
        <>
          <div className="verdict pass mt" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <div>
              {res.winner ? (
                <>🏆 Winner: <b>{res.winner}</b> {res.winner_status && <span style={{ fontWeight: 500 }}>({res.winner_status})</span>}</>
              ) : (
                <>Comparison profile ready — run certification or fresh comparison to score these targets</>
              )}
            </div>
            <div className="row" style={{ gap: 6 }}>
              <Tag kind={res.source === "live" ? "grn" : "p2"}>
                {res.source === "live" ? "Fresh synchronized run" : "Latest certified runs"}
              </Tag>
              <Tag kind="gry">{res.summary?.cards_count ?? 0} eval cards</Tag>
              <Tag kind="gry">{res.summary?.total_parameters ?? 0} unique params</Tag>
              <Tag kind="red">{res.summary?.regulatory_parameters ?? 0} regulatory params</Tag>
            </div>
          </div>

          {/* Rank cards */}
          <div className="grid g4 mt">
            {res.ranking.map((c: any, i: number) => {
              const stMeta = STATUS[c.status] || { color: "#94a3b8", label: c.status };
              const rs = c.recommendation_summary;
              const pc = c.param_counts || {};
              return (
                <div key={c.id} className="card" style={{ borderTop: `4px solid ${stMeta.color}` }}>
                  <div className="row" style={{ justifyContent: "space-between", alignItems: "center" }}>
                    <div className="pill-num">RANK {i + 1}</div>
                    <Tag kind="p1">{jurisdictionById(c.jurisdiction).short}</Tag>
                  </div>
                  <h3 style={{ margin: "6px 0 2px" }}>{c.target_name}</h3>
                  <div className="muted" style={{ fontSize: 11.5, marginBottom: 8 }}>
                    v{c.version} · {sectorById(c.sector).name}
                    {c.regulatory_weight_pct != null ? ` · ${c.regulatory_weight_pct}% reg wt` : ""}
                  </div>
                  <div className="row" style={{ alignItems: "baseline", gap: 10 }}>
                    <div style={{ fontSize: 28, fontWeight: 800, color: c.score != null ? scoreColor(c.score) : "var(--muted)" }}>
                      {c.score != null ? c.score : "—"}
                    </div>
                    <StatusBadge s={c.tested ? c.status : null} small />
                  </div>
                  <div className="muted" style={{ fontSize: 11.5, marginTop: 6 }}>
                    {pc.total || 0} params · <b style={{ color: "var(--green)" }}>{pc.passed || 0} pass</b> ·{" "}
                    <b style={{ color: (pc.failed || 0) > 0 ? "var(--red)" : "var(--muted)" }}>{pc.failed || 0} fail</b>
                    {(pc.unmeasured || 0) > 0 ? ` · ${pc.unmeasured} n/a` : ""}
                  </div>
                  {rs && (
                    <div className="row" style={{ gap: 4, marginTop: 8, flexWrap: "wrap" }}>
                      {rs.p0_blockers > 0 && <Tag kind="red">{rs.p0_blockers} P0</Tag>}
                      {rs.p1_critical > 0 && <Tag kind="amb">{rs.p1_critical} P1</Tag>}
                      {rs.p2_improvements > 0 && <Tag kind="p2">{rs.p2_improvements} P2</Tag>}
                      {rs.p0_blockers === 0 && rs.p1_critical === 0 && rs.p2_improvements === 0 && (
                        <Tag kind="grn">{rs.readiness}</Tag>
                      )}
                    </div>
                  )}
                  {c.tested && (
                    <div className="row" style={{ gap: 6, marginTop: 10 }}>
                      <button className="btn sm" onClick={() => openRecModal(c)}>
                        Recommendations ({rs?.total_recommendations ?? 0})
                      </button>
                      <button className="btn sm" onClick={() => nav(`/app/scorecards/${c.id}`)}>
                        Open
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Score & Group comparison bars */}
          <div className="card mt">
            {res.ranking.map((c: any) => (
              <div key={c.id} style={{ margin: "10px 0" }}>
                <div className="row" style={{ flexWrap: "nowrap", gap: 10, alignItems: "center" }}>
                  <span style={{ width: 230, fontSize: 13, fontWeight: 600 }}>
                    {c.target_name}{" "}
                    <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>
                      ({jurisdictionById(c.jurisdiction).short})
                    </span>
                  </span>
                  <div style={{ flex: 1, height: 12, background: "#eef2f6", borderRadius: 6, overflow: "hidden" }}>
                    <div
                      style={{
                        width: `${c.score != null ? Math.max(0, Math.min(100, c.score)) : 0}%`,
                        height: "100%",
                        borderRadius: 6,
                        background: (STATUS[c.status] || { color: "#94a3b8" }).color,
                      }}
                    />
                  </div>
                  <b style={{ width: 115, fontSize: 13, textAlign: "right" }}>
                    {c.score != null ? `${c.score} · ${c.status}` : "UNTESTED"}
                  </b>
                </div>
                {c.groups && Object.keys(c.groups).length > 0 && (
                  <div className="row muted" style={{ gap: 14, fontSize: 11.5, marginLeft: 240, marginTop: 3 }}>
                    {GROUP_ORDER.map((g) => (
                      <span key={g}>
                        {GROUPS[g]}: <b style={{ color: scoreColor(c.groups[g]) }}>{c.groups[g] ?? "—"}</b>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Weighted Evaluation Cards comparison */}
          {res.cards_matrix?.length > 0 && (
            <>
              <h2 className="st">Weighted Evaluation Cards Comparison ({res.cards_matrix.length} cards)</h2>
              <div style={{ overflowX: "auto" }}>
                <table className="t">
                  <tbody>
                    <tr>
                      <th>Evaluation Card Category</th>
                      <th>Type</th>
                      {res.ranking.map((c: any) => (
                        <th key={c.id}>
                          {c.target_name}
                          <div className="muted" style={{ fontSize: 11, fontWeight: 400, color: "#cbd5e1" }}>
                            {jurisdictionById(c.jurisdiction).short} · {c.regulatory_weight_pct ?? 0}% reg wt
                          </div>
                        </th>
                      ))}
                    </tr>
                    {res.cards_matrix.map((row: any) => (
                      <tr key={row.card_id}>
                        <td><b>{row.label}</b></td>
                        <td>
                          <Tag kind={row.is_regulatory ? "red" : "grn"}>
                            {row.is_regulatory ? "REGULATORY" : "GLOBAL STD"}
                          </Tag>
                        </td>
                        {res.ranking.map((c: any) => {
                          const cell = row.cells?.[c.target_id];
                          if (!cell) {
                            return (
                              <td key={c.id} className="muted" style={{ fontSize: 12, fontStyle: "italic" }}>
                                Not in profile
                              </td>
                            );
                          }
                          return (
                            <td key={c.id} style={{ fontSize: 12 }}>
                              <div style={{ fontWeight: 600 }}>{cell.card_name}</div>
                              <div className="row" style={{ gap: 6, marginTop: 3, alignItems: "center" }}>
                                <Tag kind="gry">{cell.weight_pct ?? 0}% wt</Tag>
                                <b style={{ color: cell.score != null ? scoreColor(cell.score) : "var(--muted)" }}>
                                  {cell.score != null ? `${cell.score}/100` : "n/a"}
                                </b>
                                <span className="muted" style={{ fontSize: 11 }}>
                                  ({cell.measured ?? 0}/{cell.total ?? 0})
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Dynamic Parameter-by-Parameter comparison */}
          <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 18 }}>
            <h2 className="st" style={{ margin: "6px 0" }}>
              Parameter by parameter ({filteredParams.length} of {allParams.length})
            </h2>
            <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <Chips
                value={paramFilter}
                onChange={(v) => setParamFilter(v as any)}
                items={[
                  { v: "all", l: `All (${allParams.length})` },
                  { v: "regulatory", l: `Regulatory (${res.summary?.regulatory_parameters ?? 0})` },
                  { v: "failed", l: `Failed / gaps (${res.summary?.failed_any_count ?? 0})` },
                  { v: "diff", l: `Differences (${res.summary?.disagreement_count ?? 0})` },
                ]}
              />
              {res.cards_matrix?.length > 0 && (
                <select
                  className="f"
                  style={{ width: "auto", padding: "4px 10px", fontSize: 12.5 }}
                  value={cardFilter}
                  onChange={(e) => setCardFilter(e.target.value)}
                >
                  <option value="all">All evaluation cards</option>
                  {res.cards_matrix.map((cm: any) => (
                    <option key={cm.card_id} value={cm.card_id}>
                      {cm.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <tbody>
                <tr>
                  <th>Parameter</th>
                  <th>Standards / Regulation</th>
                  {res.ranking.map((c: any) => (
                    <th key={c.id}>{c.target_name}</th>
                  ))}
                </tr>
                {filteredParams.map((row: any) => (
                  <tr key={row.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.name}</div>
                      <div className="row" style={{ gap: 4, marginTop: 3 }}>
                        <span className="muted" style={{ fontSize: 11 }}>{GROUPS[row.group] || row.group}</span>
                        {row.is_regulatory && <Tag kind="red">REGULATORY</Tag>}
                        {row.critical && !row.is_regulatory && <Tag kind="amb">CRITICAL</Tag>}
                        {!row.shared && <Tag kind="gry">Profile-specific</Tag>}
                      </div>
                    </td>
                    <td style={{ fontSize: 11.5, maxWidth: 210 }}>
                      {row.standards?.length ? (
                        <div className="muted">{row.standards.slice(0, 3).join(" · ")}</div>
                      ) : (
                        <span className="muted">Global Standard</span>
                      )}
                    </td>
                    {res.ranking.map((c: any) => {
                      const cell = row.cells?.[c.target_id];
                      if (!cell) {
                        return (
                          <td key={c.id} className="muted" style={{ fontSize: 12, fontStyle: "italic" }}>
                            Not in profile
                          </td>
                        );
                      }
                      const unmeasured = cell.value === null || cell.value === undefined || cell.pass === null;
                      const color = unmeasured
                        ? "var(--muted)"
                        : cell.pass
                          ? "var(--green)"
                          : cell.critical || cell.is_regulatory
                            ? "var(--red)"
                            : "var(--amber)";
                      const op = cell.direction === "lower" ? "<=" : ">=";
                      return (
                        <td key={c.id}>
                          <div style={{ fontWeight: 600, color }}>
                            {unmeasured ? "not measured —" : `${valTxt(cell, cell.value)} ${cell.pass ? "✓" : "✗"}`}
                          </div>
                          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                            rule {op} {valTxt(cell, cell.threshold)} · {cell.weight}×
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                {!filteredParams.length && (
                  <tr>
                    <td colSpan={2 + res.ranking.length} className="muted">
                      No parameters match the current filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
