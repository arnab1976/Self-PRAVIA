import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import RegisterTargetModal from "../../components/RegisterTargetModal";
import { StatusBadge } from "../../components/Scorecard";
import { Chips, Kpi, PageTitle, Tabs, Tag, useUI } from "../../components/ui";
import { download } from "../../lib/api";
import { JURISDICTIONS, jurisdictionById, MIN_REGULATORY_WEIGHT, SECTORS, sectorById } from "../../lib/regulations";
import { useApi } from "../../lib/useApi";
import { inTenant, useSession } from "../../lib/useSession";
import { CATS, GROUP_COLOR, GROUP_ORDER, GROUPS, ruleTxt, scoreColor, TC, typeById, TYPES } from "../../lib/targets";

/** Explains one target type: definition, dynamic regulatory cards, all active parameters, and registered targets. */
export function TypeDetail({
  t,
  jurisdiction = "GLOBAL",
  sector = "general",
  registeredTargets = [],
  onRegister,
  onCertify,
  onOpenScorecard,
}: {
  t: any;
  jurisdiction?: string;
  sector?: string;
  registeredTargets?: any[];
  onRegister?: () => void;
  onCertify?: (targetId: string) => void;
  onOpenScorecard?: (certId: string) => void;
}) {
  const cards: any[] = t.cards || [];
  const params: any[] = t.params || [];
  const jur = jurisdictionById(jurisdiction);
  const sec = sectorById(sector);

  return (
    <>
      <p>{t.definition}</p>
      <dl className="kv mt">
        <dt>Includes</dt><dd>{t.includes}</dd>
        <dt>Not this type</dt><dd>{t.excludes.split(" · ").map((x: string) => <div key={x}>• {x}</div>)}</dd>
        <dt>Example test</dt><dd>{t.example}</dd>
        <dt>Inputs needed</dt><dd>{t.inputs}</dd>
        <dt>Module</dt><dd>{t.status === "ready" ? <Tag kind="grn">Ready</Tag> : <Tag kind="amb">Add-on: {t.module} module</Tag>}</dd>
        <dt>Preview scope</dt>
        <dd>
          <Tag kind="p1">{jur.name}</Tag> <Tag kind="gry">{sec.name}</Tag>{" "}
          {t.regulatory_weight_pct != null && (
            <Tag kind="red">{t.regulatory_weight_pct}% regulatory weight</Tag>
          )}
        </dd>
      </dl>

      {cards.length > 0 && (
        <>
          <h4 className="mt">Dynamic Evaluation Cards ({cards.length})</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {cards.map((c: any) => (
              <div
                key={c.id}
                className="card"
                style={{
                  padding: "10px 12px",
                  borderLeft: `4px solid ${c.is_regulatory ? "var(--red)" : "var(--teal)"}`,
                }}
              >
                <div className="row" style={{ justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                  <b style={{ fontSize: 12.5 }}>{c.name}</b>
                  <div className="row" style={{ gap: 4 }}>
                    <Tag kind={c.is_regulatory ? "red" : "grn"}>
                      {c.is_regulatory ? "REGULATORY" : "GLOBAL STD"}
                    </Tag>
                    <Tag kind="gry">{c.weight_pct}% wt</Tag>
                    <Tag kind="p2">{c.param_count} params</Tag>
                  </div>
                </div>
                {c.standards?.length > 0 && (
                  <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                    {c.standards.join(" · ")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {registeredTargets.length > 0 && (
        <>
          <h4 className="mt">Your registered targets of this type ({registeredTargets.length})</h4>
          <table className="t">
            <tbody>
              <tr>
                <th>Target</th>
                <th>Jurisdiction</th>
                <th>Status</th>
                <th>Score</th>
                <th>Action</th>
              </tr>
              {registeredTargets.map((rt: any) => (
                <tr key={rt.id}>
                  <td><b>{rt.name}</b> <span className="muted" style={{ fontSize: 11 }}>v{rt.version}</span></td>
                  <td><Tag kind="p1">{jurisdictionById(rt.jurisdiction).short}</Tag></td>
                  <td><StatusBadge s={rt.last_cert_id ? rt.last_status : null} small /></td>
                  <td><b style={{ color: scoreColor(rt.last_score) }}>{rt.last_score ?? "—"}</b></td>
                  <td>
                    <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                      {onCertify && <button className="btn sm pri" onClick={() => onCertify(rt.id)}>Certify</button>}
                      {rt.last_cert_id && onOpenScorecard && (
                        <button className="btn sm" onClick={() => onOpenScorecard(rt.last_cert_id)}>Scorecard</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      <h4 className="mt">
        Active Test Parameters ({params.length}
        {t.regulatory_param_count ? ` · ${t.regulatory_param_count} regulatory` : ""})
      </h4>
      <div style={{ overflowX: "auto" }}>
        <table className="t">
          <tbody>
            <tr>
              <th>Group</th>
              <th>Parameter</th>
              <th>Card</th>
              <th>Weight</th>
              <th>Pass rule</th>
            </tr>
            {params.map((p: any) => (
              <tr key={p.id}>
                <td>
                  <span className="tag" style={{ background: GROUP_COLOR[p.group] + "1f", color: GROUP_COLOR[p.group] }}>
                    {GROUPS[p.group]}
                  </span>
                </td>
                <td>
                  <div>
                    {p.name}{" "}
                    {p.is_regulatory && <Tag kind="red">REGULATORY</Tag>}
                    {p.critical && !p.is_regulatory && <Tag kind="amb">CRITICAL</Tag>}
                  </div>
                  {p.standards?.length > 0 && (
                    <div className="muted" style={{ fontSize: 10.5 }}>{p.standards.slice(0, 2).join(" · ")}</div>
                  )}
                </td>
                <td style={{ fontSize: 11.5 }}>{p.card_name || "Core"}</td>
                <td><Tag kind="gry">{p.weight ?? 1}×</Tag></td>
                <td style={{ whiteSpace: "nowrap" }}>{ruleTxt(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onRegister && (
        <button className="btn pri mt" onClick={onRegister}>
          + Register a {t.name.toLowerCase()}
        </button>
      )}
    </>
  );
}

/** Decision tree: places any system in exactly one of the 27 types. */
export function Classifier({ onPick }: { onPick: (typeId: string) => void }) {
  const tree = TC.decision_tree;
  const [i, setI] = useState(0);
  const [path, setPath] = useState<string[]>([]);
  const n = tree[i];
  const choose = (label: string, res: string) => {
    setPath([...path, `${n.q} → ${label}`]);
    if (res === "next") setI(i + 1); else onPick(res);
  };
  return (
    <div>
      <div className="muted" style={{ fontSize: 12 }}>Question {i + 1} of up to {tree.length}</div>
      <h3 style={{ margin: "6px 0 12px" }}>{n.q}</h3>
      <div className="grid g2">
        {n.yes ? (
          <>
            <div className="optcard" onClick={() => choose("Yes", n.yes)}><h4>Yes</h4></div>
            <div className="optcard" onClick={() => choose("No", "next")}><h4>No</h4></div>
          </>
        ) : (
          <>
            {n.options.map((o: string[]) => (
              <div key={o[0]} className="optcard" onClick={() => choose(o[0], o[1])}>
                <h4>{o[0]}</h4>
                {o[1] !== "next" && <p>→ {o[1]} {typeById(o[1])?.name}</p>}
              </div>
            ))}
            {i < tree.length - 1 && i > 0 && i < 4 && (
              <div className="optcard" onClick={() => choose("None of these", "next")}>
                <h4>None of these</h4>
                <p>continue</p>
              </div>
            )}
          </>
        )}
      </div>
      {path.length > 0 && <div className="mt muted" style={{ fontSize: 12 }}>{path.map((p) => <div key={p}>✓ {p}</div>)}</div>}
      {i > 0 && <button className="btn sm mt" onClick={() => { setI(0); setPath([]); }}>↺ Start again</button>}
    </div>
  );
}

export default function Catalog() {
  const ui = useUI();
  const nav = useNavigate();
  const s = useSession();
  const tenant = inTenant(s);

  const [jurisdiction, setJurisdiction] = useState("GLOBAL");
  const [sector, setSector] = useState("general");
  const [tab, setTab] = useState("table");
  const [cat, setCat] = useState("All");
  const [st, setSt] = useState("All");
  const [refreshing, setRefreshing] = useState(false);

  const liveUrl = `/api/catalog/live?jurisdiction=${encodeURIComponent(jurisdiction)}&sector=${encodeURIComponent(sector)}`;
  const { data: liveCatalog, reload: reloadCatalog } = useApi<any>(liveUrl, [jurisdiction, sector]);
  const { data: targets, reload: reloadTargets } = useApi<any[]>(tenant ? "/api/targets" : null);
  const { data: certs, reload: reloadCerts } = useApi<any[]>(tenant ? "/api/certifications" : null);
  const prov = useApi<any>(!tenant && s?.role === "provider" ? "/api/provider/certifications" : null);

  const refreshAll = useCallback((showToast = true) => {
    setRefreshing(true);
    reloadCatalog();
    if (tenant) {
      reloadTargets();
      reloadCerts();
    } else {
      prov.reload();
    }
    setTimeout(() => {
      setRefreshing(false);
      if (showToast) ui.toast("Target Catalog refreshed with latest parameters, cards & iterations");
    }, 350);
  }, [prov, reloadCatalog, reloadCerts, reloadTargets, tenant, ui]);

  // Dynamically sync when returning to this tab/window after modifications or iterations elsewhere
  useEffect(() => {
    const onFocus = () => {
      reloadCatalog();
      if (tenant) {
        reloadTargets();
        reloadCerts();
      } else {
        prov.reload();
      }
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
  }, [prov, reloadCatalog, reloadCerts, reloadTargets, tenant]);

  const liveTypes: any[] = liveCatalog?.types || TYPES;

  const latestByType = useMemo(() => {
    const m: Record<string, any[]> = {};
    (targets || []).forEach((t) => (m[t.type_id] = [...(m[t.type_id] || []), t]));
    return m;
  }, [targets]);

  const certStatsByType = useMemo(() => {
    const counts: Record<string, { runs: number; p0: number }> = {};
    const seenLatest = new Set<string>();
    (certs || []).forEach((c) => {
      const slot = (counts[c.type_id] ||= { runs: 0, p0: 0 });
      slot.runs += 1;
      if (!seenLatest.has(c.target_id)) {
        seenLatest.add(c.target_id);
        slot.p0 += c.recommendation_summary?.p0_blockers || 0;
      }
    });
    return counts;
  }, [certs]);

  const statusOf = (typeId: string) => {
    const ts = latestByType[typeId] || [];
    if (!ts.length) return null;
    return (
      ts
        .filter((x) => x.last_status)
        .sort(
          (a, b) =>
            ({ FAIL: 0, INCOMPLETE: 1, WARN: 2, PASS: 3 } as any)[a.last_status] -
              ({ FAIL: 0, INCOMPLETE: 1, WARN: 2, PASS: 3 } as any)[b.last_status] ||
            (a.last_score ?? 999) - (b.last_score ?? 999)
        )[0] || ts[0]
    );
  };

  const openRegisterModal = (initialType?: string) => {
    ui.openModal(
      <RegisterTargetModal
        initialType={initialType}
        onDone={() => {
          reloadCatalog();
          reloadTargets();
          reloadCerts();
        }}
      />
    );
  };

  const show = (t: any) => {
    const liveItem = liveTypes.find((x) => x.id === t.id) || t;
    ui.openDrawer(
      <>
        <span className="pill-num">{liveItem.cat} · {catById2(liveItem.cat)}</span>
        <h3 style={{ margin: "2px 0" }}>{liveItem.id} {liveItem.name}</h3>
      </>,
      <TypeDetail
        t={liveItem}
        jurisdiction={jurisdiction}
        sector={sector}
        registeredTargets={latestByType[liveItem.id] || []}
        onRegister={
          tenant
            ? () => {
                ui.closeDrawer();
                openRegisterModal(liveItem.id);
              }
            : undefined
        }
        onCertify={
          tenant
            ? (tid) => {
                ui.closeDrawer();
                nav(`/app/certify/${tid}`);
              }
            : undefined
        }
        onOpenScorecard={
          tenant
            ? (cid) => {
                ui.closeDrawer();
                nav(`/app/scorecards/${cid}`);
              }
            : undefined
        }
      />
    );
  };

  const [sp, setSp] = useSearchParams();
  useEffect(() => {
    const ty = sp.get("type");
    const c = sp.get("cat");
    if (c) {
      setCat(c);
      setTab("table");
    }
    if (ty) {
      const hit = liveTypes.find((x) => x.id === ty) || typeById(ty);
      if (hit) show(hit);
    }
    if (ty || c) setSp({});
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const csv = () => {
    const rows = [
      [
        "Jurisdiction",
        "Sector",
        "Category",
        "Type ID",
        "Type",
        "Status",
        "Evaluation Card",
        "Regulatory",
        "Standards",
        "Weight",
        "Parameter",
        "Group",
        "Rule",
        "Critical",
      ],
    ];
    liveTypes.forEach((t) =>
      (t.params || []).forEach((p: any) =>
        rows.push([
          jurisdictionById(jurisdiction).name,
          sectorById(sector).name,
          CATS.find((c) => c.id === t.cat)?.name || t.cat,
          t.id,
          t.name,
          t.status,
          p.card_name || "Core",
          p.is_regulatory ? "yes" : "no",
          (p.standards || []).join("; "),
          `${p.weight ?? 1}x`,
          p.name,
          GROUPS[p.group] || p.group,
          `${p.direction === "higher" ? ">=" : "<="} ${p.threshold} ${p.unit}`,
          p.critical ? "yes" : "no",
        ])
      )
    );
    download(
      `pravia_target_catalog_${jurisdiction.toLowerCase()}_${sector}.csv`,
      rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"),
      "text/csv"
    );
  };

  const rows = liveTypes.filter(
    (t) =>
      (cat === "All" || t.cat === cat) &&
      (st === "All" || (statusOf(t.id)?.last_status || "untested") === st)
  );

  const totals = liveCatalog?.totals || {
    categories: CATS.length,
    types: TYPES.length,
    base_parameters: TYPES.reduce((a: number, t: any) => a + t.params.length, 0),
    dynamic_parameters: liveTypes.reduce((a: number, t: any) => a + (t.params?.length || 0), 0),
    regulatory_parameters: liveTypes.reduce((a: number, t: any) => a + (t.regulatory_param_count || 0), 0),
    card_bundles: 11,
    jurisdictions: JURISDICTIONS.length,
    sectors: SECTORS.length,
  };

  const jurMeta = jurisdictionById(jurisdiction);
  const refreshedLabel = liveCatalog?.refreshed_at
    ? new Date(liveCatalog.refreshed_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <>
      <PageTitle
        title="Target Catalog: what PRAVIA can test"
        sub={
          <>
            {totals.categories} categories, {totals.types} target types and <b>{totals.dynamic_parameters}</b> dynamically resolved test parameters ({totals.regulatory_parameters} regulatory) across {totals.jurisdictions} jurisdictions &amp; {totals.sectors} sectors.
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
              title="Refresh Target Catalog with latest regulatory cards, parameters, targets, and iterations"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
            {tenant && (
              <button className="btn pri" onClick={() => openRegisterModal()}>
                + Register target
              </button>
            )}
            <button
              className="btn"
              onClick={() => {
                download(
                  `pravia_target_catalog_${jurisdiction.toLowerCase()}.json`,
                  JSON.stringify(liveCatalog || TC, null, 2)
                );
                ui.toast("Dynamic catalog JSON downloaded");
              }}
            >
              ⇩ Catalog JSON
            </button>
            <button
              className="btn"
              onClick={() => {
                csv();
                ui.toast("Dynamic catalog CSV downloaded");
              }}
            >
              ⇩ CSV
            </button>
          </>
        }
      />

      {/* Live Regulatory & Sector Context Switcher */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
          <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div className="field" style={{ marginBottom: 0, minWidth: 230 }}>
              <label className="fl">Preview Regulatory Jurisdiction</label>
              <select className="f" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)}>
                {JURISDICTIONS.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.name} ({j.frameworks.slice(0, 2).join(", ")})
                  </option>
                ))}
              </select>
            </div>
            <div className="field" style={{ marginBottom: 0, minWidth: 210 }}>
              <label className="fl">Preview Industry Sector</label>
              <select className="f" value={sector} onChange={(e) => setSector(e.target.value)}>
                {SECTORS.map((sec) => (
                  <option key={sec.id} value={sec.id}>{sec.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <Tag kind="red">Regulatory floor ≥ {MIN_REGULATORY_WEIGHT}%</Tag>
            {jurMeta.frameworks.map((fw) => (
              <Tag key={fw} kind="p1">{fw}</Tag>
            ))}
          </div>
        </div>
      </div>

      {/* Live Summary KPI strip */}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <Kpi v={`${totals.types}`} l={`Target types across ${totals.categories} categories`} />
        <Kpi v={`${totals.dynamic_parameters}`} l={`Dynamic test parameters (${jurMeta.short})`} c="#0f766e" />
        <Kpi v={`${totals.regulatory_parameters}`} l={`Regulatory-mapped checks (${totals.card_bundles} card bundles)`} c="#dc2626" />
        <Kpi
          v={tenant ? `${(targets || []).length}` : `${prov.data?.totals?.targets ?? 0}`}
          l={tenant ? `Your registered targets · ${(certs || []).length} total runs` : "Registered targets across tenants"}
        />
      </div>

      {/* Category cards with live dynamic target coverage */}
      <div className="grid g5">
        {CATS.map((c) => {
          const catTypes = liveTypes.filter((t) => t.cat === c.id);
          const catTargets = tenant ? (targets || []).filter((x) => x.category === c.id) : [];
          const pass = catTargets.filter((x) => x.last_status === "PASS").length;
          const fail = catTargets.filter((x) => x.last_status === "FAIL").length;
          const warn = catTargets.filter((x) => x.last_status === "WARN").length;
          const n = catTargets.length || 1;
          return (
            <div
              key={c.id}
              className="card click"
              style={{ borderTop: `4px solid ${c.color}`, cursor: "pointer" }}
              onClick={() => setCat(cat === c.id ? "All" : c.id)}
            >
              <div className="pill-num">CATEGORY {c.id}</div>
              <h3 style={{ margin: "4px 0" }}>{c.name}</h3>
              <p style={{ fontSize: 12.2 }}>{c.definition}</p>
              {tenant && (
                <>
                  <div style={{ display: "flex", height: 6, borderRadius: 4, overflow: "hidden", margin: "8px 0 6px", background: "#eef2f6" }}>
                    {[[pass, "#059669"], [warn, "#d97706"], [fail, "#dc2626"], [Math.max(0, catTargets.length - pass - warn - fail), "#cbd5e1"]].map(([cnt, col], idx) => (
                      <i key={idx} style={{ width: `${catTargets.length ? ((cnt as number) / n) * 100 : 0}%`, background: col as string }} />
                    ))}
                  </div>
                  <div className="muted" style={{ fontSize: 11 }}>
                    <b>{catTargets.length}</b> registered · <span style={{ color: "#059669" }}>{pass} pass</span> · <span style={{ color: "#dc2626" }}>{fail} fail</span>
                  </div>
                </>
              )}
              <div className="row mt" style={{ gap: 4 }}>
                <Tag kind="gry">{catTypes.length} types</Tag>
                <Tag kind="p2">{catTypes.reduce((a, t) => a + (t.params?.length || 0), 0)} params</Tag>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { v: "table", l: "Catalog table" },
            { v: "cards", l: "Type definitions" },
            { v: "classify", l: "Which type is my system?" },
            { v: "rules", l: "Regulatory cards, scoring & recommendations" },
          ]}
        />
      </div>

      {(tab === "table" || tab === "cards") && (
        <div className="filters">
          <Chips
            value={cat}
            onChange={setCat}
            items={[{ v: "All", l: "All categories" }, ...CATS.map((c) => ({ v: c.id, l: `${c.id} · ${c.name}` }))]}
          />
          {tenant && (
            <span style={{ marginLeft: 8 }}>
              <Chips
                value={st}
                onChange={setSt}
                items={["All", "PASS", "WARN", "FAIL", "INCOMPLETE", "untested"].map((v) => ({
                  v,
                  l: v === "WARN" ? "Warnings" : v === "untested" ? "Not tested" : v === "INCOMPLETE" ? "Incomplete" : v,
                }))}
              />
            </span>
          )}
        </div>
      )}

      {tab === "table" && (
        <div style={{ overflow: "auto" }}>
          <table className="t">
            <tbody>
              <tr>
                <th style={{ width: 90 }}>Category</th>
                <th style={{ width: 170 }}>What PRAVIA can test</th>
                <th style={{ minWidth: 230 }}>Definition &amp; example</th>
                <th style={{ minWidth: 240 }}>Dynamic Evaluation Cards ({jurMeta.short})</th>
                <th style={{ minWidth: 250 }}>Active Test Parameters</th>
                <th style={{ width: 195 }}>{tenant ? "Status & iterations (live)" : "Status (all tenants)"}</th>
              </tr>
              {rows.map((t) => {
                const x = statusOf(t.id);
                const c = CATS.find((k) => k.id === t.cat);
                const agg = prov.data?.types?.[t.id];
                const tTargets = latestByType[t.id] || [];
                const cStat = certStatsByType[t.id];
                const jursUsed = Array.from(new Set(tTargets.map((rt) => jurisdictionById(rt.jurisdiction).short)));
                const cards: any[] = t.cards || [];
                const orderedParams = GROUP_ORDER.flatMap((g) => (t.params || []).filter((p: any) => p.group === g));
                const previewParams = orderedParams.slice(0, 6);
                const extraCount = Math.max(0, orderedParams.length - previewParams.length);

                return (
                  <tr key={t.id} style={{ cursor: "pointer" }} onClick={() => show(t)}>
                    <td>
                      <span className="tag" style={{ background: c.color + "1f", color: c.color }}>{c.id}</span>
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>{c.name}</div>
                    </td>
                    <td>
                      <b>{t.id} {t.name}</b>
                      {t.status === "addon" && <div style={{ marginTop: 3 }}><Tag kind="amb">{t.module} add-on</Tag></div>}
                      {tenant && jursUsed.length > 0 && (
                        <div className="row" style={{ gap: 3, marginTop: 4, flexWrap: "wrap" }}>
                          {jursUsed.slice(0, 3).map((j) => <Tag key={j} kind="p1">{j}</Tag>)}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: 12.2 }}>
                      <div>{t.definition}</div>
                      <div className="muted" style={{ fontSize: 11.3, marginTop: 4 }}>
                        <b>Example:</b> {t.example}
                      </div>
                    </td>
                    <td style={{ fontSize: 11.5 }}>
                      <div className="row" style={{ gap: 4, flexWrap: "wrap", marginBottom: 4 }}>
                        <Tag kind="gry">{cards.length} cards</Tag>
                        {t.regulatory_weight_pct != null && (
                          <Tag kind="red">{t.regulatory_weight_pct}% reg wt</Tag>
                        )}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        {cards.map((card: any) => (
                          <div key={card.id} className="row" style={{ gap: 4, alignItems: "center", flexWrap: "nowrap" }}>
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: "50%",
                                background: card.is_regulatory ? "var(--red)" : "var(--teal)",
                                flexShrink: 0,
                              }}
                            />
                            <span style={{ fontSize: 11.3 }}>
                              {card.name.replace(`${t.name} · `, "")}
                            </span>
                            <span className="muted" style={{ fontSize: 10.5, marginLeft: "auto", whiteSpace: "nowrap" }}>
                              {card.weight_pct}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </td>
                    <td style={{ fontSize: 11.6 }}>
                      <div className="row" style={{ gap: 4, marginBottom: 4 }}>
                        <Tag kind="p2">{orderedParams.length} total</Tag>
                        {t.regulatory_param_count > 0 && <Tag kind="red">{t.regulatory_param_count} reg</Tag>}
                        {t.critical_param_count > 0 && <Tag kind="amb">{t.critical_param_count} critical</Tag>}
                      </div>
                      {previewParams.map((p: any) => (
                        <div key={p.id}>
                          <span style={{ color: GROUP_COLOR[p.group] }}>●</span> {p.name}{" "}
                          <span className="muted">{ruleTxt(p)}</span>
                          {p.is_regulatory ? (
                            <b style={{ color: "var(--red)" }}> ★</b>
                          ) : p.critical ? (
                            <b style={{ color: "var(--amber)" }}> ⚠</b>
                          ) : null}
                        </div>
                      ))}
                      {extraCount > 0 && (
                        <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                          + {extraCount} more parameter(s) — click row to inspect all
                        </div>
                      )}
                    </td>
                    <td>
                      {tenant ? (
                        x ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                            <div className="row" style={{ gap: 4, alignItems: "center" }}>
                              {x.last_status ? <StatusBadge s={x.last_status} small /> : <Tag kind="gry">NOT TESTED</Tag>}
                              {cStat?.p0 > 0 && <Tag kind="red">{cStat.p0} P0</Tag>}
                            </div>
                            <div style={{ fontSize: 12 }}>
                              <b>{x.last_score ?? "-"}</b> / 100 · {tTargets.length} target(s)
                            </div>
                            {cStat?.runs > 0 && (
                              <div className="muted" style={{ fontSize: 11 }}>
                                {cStat.runs} iteration(s) logged
                              </div>
                            )}
                            <div className="row" style={{ gap: 4, marginTop: 2 }}>
                              <button
                                className="btn sm"
                                style={{ padding: "2px 7px", fontSize: 11 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openRegisterModal(t.id);
                                }}
                              >
                                + Add
                              </button>
                              <button
                                className="btn sm"
                                style={{ padding: "2px 7px", fontSize: 11 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  nav(`/app/certify/${x.id}`);
                                }}
                              >
                                Certify
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            className="btn sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRegisterModal(t.id);
                            }}
                          >
                            + Register
                          </button>
                        )
                      ) : (
                        <span style={{ fontSize: 12 }}>
                          <b style={{ color: "#059669" }}>{agg?.PASS || 0}</b> pass ·{" "}
                          <b style={{ color: "#d97706" }}>{agg?.WARN || 0}</b> warn ·{" "}
                          <b style={{ color: "#dc2626" }}>{agg?.FAIL || 0}</b> fail
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="legend mt">
            {GROUP_ORDER.map((g) => (
              <span key={g}>
                <i style={{ background: GROUP_COLOR[g] }} />
                {GROUPS[g]} (group weight {TC.group_weights[g]}%)
              </span>
            ))}
            <span><b style={{ color: "var(--red)" }}>★</b>&nbsp;regulatory-mapped parameter (3×/2× weight)</span>
            <span><b style={{ color: "var(--amber)" }}>⚠</b>&nbsp;critical operational rule — breaking it forces FAIL</span>
          </div>
        </div>
      )}

      {tab === "cards" && (
        <div className="grid g3">
          {rows.map((t) => (
            <div
              key={t.id}
              className="card click"
              onClick={() => show(t)}
              style={{ borderLeft: `4px solid ${CATS.find((c) => c.id === t.cat).color}` }}
            >
              <div className="row" style={{ justifyContent: "space-between" }}>
                <b>{t.id} {t.name}</b>
                {t.status === "addon" ? <Tag kind="amb">add-on</Tag> : <Tag kind="grn">ready</Tag>}
              </div>
              <div className="row" style={{ gap: 4, marginTop: 6 }}>
                <Tag kind="p2">{t.params?.length || 0} params</Tag>
                <Tag kind="gry">{t.cards?.length || 0} cards</Tag>
                {t.regulatory_weight_pct != null && <Tag kind="red">{t.regulatory_weight_pct}% reg wt</Tag>}
              </div>
              <p className="mt" style={{ fontSize: 12.8 }}>{t.definition}</p>
              <p className="muted" style={{ fontSize: 12, marginTop: 6 }}><b>Not this type:</b> {t.excludes}</p>
            </div>
          ))}
        </div>
      )}

      {tab === "classify" && (
        <div className="grid" style={{ gridTemplateColumns: "1fr 380px" }}>
          <div className="card"><Classifier onPick={(id) => show(liveTypes.find((x) => x.id === id) || typeById(id))} /></div>
          <div className="card">
            <h3>Why every system fits exactly one type</h3>
            <ul className="clean">
              {CATS.map((c) => <li key={c.id}><b>{c.id} {c.name}:</b> {c.rule}</li>)}
            </ul>
            <p className="muted mt" style={{ fontSize: 12.5 }}>
              Questions are asked in a fixed order (people → traditional ML → infrastructure → component → complete application), so the first matching answer decides the type.
            </p>
          </div>
        </div>
      )}

      {tab === "rules" && (
        <div className="grid g2">
          <div className="card">
            <h3>Weighted Regulatory Evaluation Cards</h3>
            <ul className="clean">
              <li>Every target is evaluated against dynamically generated <b>Global Standard &amp; Country-Specific Regulatory Cards</b> across {JURISDICTIONS.length} jurisdictions and {SECTORS.length} sectors.</li>
              <li>Card weights normalize to <b>100%</b>, and regulatory cards must always remain at or above the <b>{MIN_REGULATORY_WEIGHT}% minimum regulatory floor</b>.</li>
              <li>Parameter weights prioritize compliance: <b>3×</b> Regulatory Critical, <b>2×</b> Regulatory Standard / Operational Critical, and <b>1×</b> Operational Standard.</li>
              <li>Each parameter scores 0 (worst), <b>75 (pass rule)</b>, to 100 (ideal). Tenants can tighten rules, never loosen safety/regulatory floors.</li>
            </ul>
          </div>
          <div className="card">
            <h3>Gate Status &amp; Post-Evaluation Recommendations</h3>
            {Object.entries(TC.status_rules).map(([k, v]: any) => (
              <div key={k} className="row" style={{ padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
                <StatusBadge s={k} small />
                <span style={{ fontSize: 13 }}>{v}</span>
              </div>
            ))}
            <p className="mt muted" style={{ fontSize: 12.5 }}>
              Every iteration automatically generates prioritized audit recommendations (<b>P0 Regulatory Blockers</b>, <b>P1 Critical</b>, <b>P2 Improvements</b>), projected score uplift, and iteration-over-iteration progress tracking.
            </p>
          </div>
          <div className="card" style={{ gridColumn: "1 / -1" }}>
            <h3>Test modes (work for every target type)</h3>
            <div className="grid g4">
              {TC.modes.map((m: any) => (
                <div key={m.id} className="callout">
                  <b>{m.name}</b><br />{m.desc}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
const catById2 = (id: string) => CATS.find((c) => c.id === id)?.name;
