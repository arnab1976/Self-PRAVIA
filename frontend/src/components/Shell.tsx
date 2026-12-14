import { useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { download, setSession } from "../lib/api";
import { CAT, D } from "../lib/catalog";
import { inTenant, useSession } from "../lib/useSession";
import { useUI } from "./ui";

type Item = { grp?: string; to?: string; name?: string; ic?: string };

const SOL: Item[] = [
  { grp: "Solution" },
  { to: "usecases", name: "Core Use Cases", ic: "☰" },
  { to: "product", name: "Product & Modules", ic: "▦" },
  { to: "personas", name: "Personas", ic: "👤" },
  { to: "metrics", name: "Metrics & CAOR", ic: "∑" },
  { to: "requirements", name: "Requirements", ic: "☑" },
  { to: "architecture", name: "Solution Architecture", ic: "☷" },
  { to: "engines", name: "Engine Comparison", ic: "⚙" },
  { to: "agents", name: "Agents", ic: "🤖" },
  { to: "tools", name: "Tools & Technology Stack", ic: "🔧" },
  { to: "schemas", name: "Input & Output Schemas", ic: "{ }" },
  { grp: "Delivery" },
  { to: "execution", name: "Execution Plan", ic: "⏰" },
  { to: "roadmap", name: "Roadmap & Releases", ic: "📅" },
  { to: "risks", name: "Risks & Success", ic: "⚠" },
];
const TENANT: Item[] = [
  { grp: "Workspace" },
  { to: "dashboard", name: "Workspace Dashboard", ic: "⌂" },
  { to: "journey", name: "Start Journey (Run)", ic: "▶" },
  { to: "runs", name: "Runs & Evidence Vault", ic: "🔒" },
  { to: "settings", name: "Users & Settings", ic: "⚙" },
  ...SOL,
];
const PROVIDER: Item[] = [
  { grp: "Provider Console" },
  { to: "provider/console", name: "Platform Overview", ic: "⌂" },
  { to: "provider/tenants", name: "Tenants", ic: "🏢" },
  { to: "provider/billing", name: "Usage & Billing", ic: "💰" },
  { to: "provider/health", name: "Platform Health", ic: "💚" },
  { to: "provider/audit", name: "Audit Log", ic: "📜" },
  ...SOL.map((i) => (i.grp === "Solution" ? { grp: "Reference" } : i)),
];

function searchIndex(nav: (p: string) => void) {
  const ix: { t: string; s: string; go: () => void; txt: string }[] = [];
  D.usecases.forEach((u: any) => ix.push({ t: `${u.id} ${u.title}`, s: "Use case", go: () => nav(`usecases/${u.id}`), txt: u.trigger }));
  D.fr.forEach((f: any) => ix.push({ t: `${f.id} ${f.text}`, s: "Functional requirement", go: () => nav("requirements"), txt: "" }));
  D.nfr.forEach((n: any) => ix.push({ t: n.area, s: "Non-functional requirement", go: () => nav("requirements"), txt: n.req }));
  D.agents.forEach((a: any) => ix.push({ t: a.name, s: "Agent", go: () => nav("agents"), txt: a.role }));
  D.toolsBuild.forEach((t: any) => ix.push({ t: t.tool, s: `Tool: ${t.cat}`, go: () => nav("tools"), txt: t.contrib }));
  D.engineCompare.forEach((e: any) => ix.push({ t: e.name, s: "Engine comparison", go: () => nav("engines"), txt: e.tech }));
  D.metrics.forEach((m: any) => ix.push({ t: m.name, s: "Metric", go: () => nav("metrics"), txt: m.def }));
  D.phases.forEach((p: any) => ix.push({ t: p.name, s: "Phase", go: () => nav("roadmap"), txt: p.deliverables }));
  CAT.schemas.forEach((s: any) => ix.push({ t: s.name, s: `${s.dir} schema`, go: () => nav(`schemas/${s.id}`), txt: s.desc }));
  return ix;
}

export default function Shell() {
  const s = useSession()!;
  const loc = useLocation();
  const navigate = useNavigate();
  const ui = useUI();
  const [q, setQ] = useState("");
  const nav: Item[] = s.role === "provider" ? (s.viewAs ? [{ grp: "Support view" }, { to: "__exit", name: "Back to Provider Console", ic: "↩" }, ...TENANT] : PROVIDER) : TENANT;
  const go = (p: string) => navigate(`/app/${p}`);
  const ix = useMemo(() => searchIndex(go), []); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = q.length > 1 ? ix.filter((x) => (x.t + " " + x.txt).toLowerCase().includes(q.toLowerCase())).slice(0, 14) : [];
  const current = nav.find((n) => n.to && loc.pathname.startsWith(`/app/${n.to}`));

  const exitView = () => { setSession({ ...s, viewAs: null, viewAsName: null }); navigate("/app/provider/tenants"); };
  const logout = () => { setSession(null); navigate("/"); };

  return (
    <div className="app">
      <aside className="side">
        <Link to="/" className="brand" style={{ color: "inherit" }} title="Back to home page"><div className="logo">PV</div><div><b>PRAVIA</b><span>Evidence-grade AI assurance</span></div></Link>
        <div className="tenantbadge">
          {s.role === "provider" ? (
            <><span className="tag" style={{ background: "#fde68a", color: "#7c2d12" }}>PROVIDER</span><div><b style={{ color: "#fff" }}>{s.name}</b><br /><span style={{ color: "#94a3b8" }}>{s.email}</span>{s.viewAs && <><br /><span style={{ color: "#fbbf24" }}>Viewing: {s.viewAsName}</span></>}</div></>
          ) : (
            <><span className="tag">TENANT</span><div><b style={{ color: "#fff" }}>{s.tenant_name}</b><br /><span style={{ color: "#94a3b8" }}>{s.name} · {s.tenant_role}</span></div></>
          )}
        </div>
        <nav className="nav">
          {nav.map((n, i) => n.grp ? <div key={i} className="navgrp">{n.grp}</div> :
            n.to === "__exit" ? <a key={i} onClick={exitView}><span className="ic">{n.ic}</span>{n.name}</a> :
            <NavLink key={i} to={`/app/${n.to}`} className={({ isActive }) => (isActive ? "active" : "")}><span className="ic">{n.ic}</span>{n.name}</NavLink>)}
        </nav>
        <div className="foot">PRAVIA v1.0 · multi-tenant<br />Simulated mode unless PRAVIA_MODE=live.<div className="row" style={{ marginTop: 8 }}><Link className="btn sm" to="/">Home</Link><button className="btn sm" onClick={logout}>Sign out</button></div></div>
      </aside>
      <main className="main">
        {s.role === "provider" && s.viewAs && <div className="sbanner">⚠ Support view of tenant <b>{s.viewAsName}</b> - all actions are recorded in the audit log. <a style={{ cursor: "pointer", marginLeft: 8 }} onClick={exitView}>Exit support view</a></div>}
        <div className="topbar">
          <div className="crumb">{inTenant(s) ? (s.role === "provider" ? s.viewAsName : s.tenant_name) : "Provider"} › <b>{current?.name ?? ""}</b></div>
          <div className="search">
            <span className="si">⚲</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search use cases, requirements, agents, tools..." />
            {hits.length > 0 && <div className="sres" style={{ display: "block" }}>{hits.map((h, i) => <div key={i} onClick={() => { h.go(); setQ(""); }}>{h.t}<small>{h.s}</small></div>)}</div>}
          </div>
          <button className="btn sm" onClick={() => { download("pravia_catalog.json", JSON.stringify(CAT, null, 2)); ui.toast("Catalog exported"); }}>⇩ Data JSON</button>
          {inTenant(s) && <button className="btn sm pri" onClick={() => go("journey")}>▶ Start Journey</button>}
        </div>
        <div className="content" key={loc.pathname}><Outlet /></div>
      </main>
    </div>
  );
}
