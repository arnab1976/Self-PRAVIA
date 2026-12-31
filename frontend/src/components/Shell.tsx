import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { download, setSession } from "../lib/api";
import { api } from "../lib/api";
import { CAT, D } from "../lib/catalog";
import { CATS, TC, TYPES } from "../lib/targets";
import { inTenant, useSession } from "../lib/useSession";
import ThemeSwitcher from "./ThemeSwitcher";
import { useUI } from "./ui";

type Item = { grp?: string; to?: string; name?: string; ic?: string };

const GUIDE: Item[] = [
  { grp: "Guide" },
  { to: "guide/how-it-works", name: "How PRAVIA Works", ic: "⚙" },
  { to: "guide/agents", name: "Agents", ic: "🤖" },
  { to: "guide/tech-stack", name: "Power by Tools & Tech Stacks", ic: "🧰" },
];
const TENANT: Item[] = [
  { grp: "Assurance" },
  { to: "dashboard", name: "Workspace Dashboard", ic: "⌂" },
  { to: "catalog", name: "Target Catalog", ic: "▤" },
  { to: "targets", name: "My Targets", ic: "◎" },
  { to: "certify", name: "Start Journey (Certify)", ic: "▶" },
  { to: "scorecards", name: "Scorecards & Evidence", ic: "🏆" },
  { to: "compare", name: "Compare Targets", ic: "⚖" },
  { grp: "Admin" },
  { to: "billing", name: "Billing & Plans", ic: "💳" },
  { to: "settings", name: "Users & Settings", ic: "👥" },
  ...GUIDE,
];
const PROVIDER: Item[] = [
  { grp: "Provider Console" },
  { to: "provider/console", name: "Platform Overview", ic: "⌂" },
  { to: "provider/tenants", name: "Tenants", ic: "🏢" },
  { to: "provider/certifications", name: "Certifications", ic: "🏆" },
  { to: "provider/billing", name: "Usage & Billing", ic: "💰" },
  { to: "provider/health", name: "Platform Health", ic: "💚" },
  { to: "provider/audit", name: "Audit Log", ic: "📜" },
  { grp: "Reference" },
  { to: "catalog", name: "Target Catalog", ic: "▤" },
  ...GUIDE.slice(1),
];

function searchIndex(nav: (p: string) => void, targets: any[]) {
  const ix: { t: string; s: string; go: () => void; txt: string }[] = [];
  TYPES.forEach((t: any) => ix.push({ t: `${t.id} ${t.name}`, s: "Target type", go: () => nav(`catalog?type=${t.id}`), txt: t.definition + " " + t.includes + " " + t.params.map((p: any) => p.name).join(" ") }));
  CATS.forEach((c: any) => ix.push({ t: `${c.id} ${c.name}`, s: "Category", go: () => nav(`catalog?cat=${c.id}`), txt: c.definition }));
  D.agents.forEach((a: any) => ix.push({ t: a.name, s: "Agent", go: () => nav(`guide/agents?agent=${a.id}`), txt: a.job }));
  targets.forEach((x: any) => ix.push({ t: x.name, s: "My target", go: () => nav(`certify/${x.id}`), txt: `${x.type_id} ${x.type_name}` }));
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
  const [mine, setMine] = useState<any[]>([]);
  const [mode, setMode] = useState("live");
  useEffect(() => { if (inTenant(s)) api<any[]>("/api/targets").then(setMine).catch(() => setMine([])); else setMine([]); }, [s.viewAs]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { api<any>("/api/meta").then((m) => setMode(m.mode || "live")).catch(() => setMode("live")); }, []);
  const ix = useMemo(() => searchIndex(go, mine), [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const hits = q.length > 1 ? ix.filter((x) => (x.t + " " + x.txt).toLowerCase().includes(q.toLowerCase())).slice(0, 14) : [];
  const current = nav.find((n) => n.to && loc.pathname.startsWith(`/app/${n.to}`)) || (loc.pathname.startsWith("/app/scorecards") ? { name: "Scorecard" } : undefined);

  const exitView = () => { setSession({ ...s, viewAs: null, viewAsName: null }); navigate("/app/provider/tenants"); };
  const logout = () => { setSession(null); navigate("/"); };

  return (
    <div className="app">
      <aside className="side">
        <Link to="/" className="brand" style={{ color: "inherit" }} title="Back to home page"><div className="logo">PV</div><div><b>PRAVIA</b><span>AI test &amp; certification centre</span></div></Link>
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
        <div className="foot">PRAVIA · multi-tenant<br />{mode === "live" ? <>Live mode: each target is <b style={{ color: "#5eead4" }}>called at its endpoint</b>.</> : <>Test results are <b style={{ color: "#fbbf24" }}>simulated</b>.</>}<div className="row" style={{ marginTop: 8 }}><Link className="btn sm" to="/">Home</Link><button className="btn sm" onClick={logout}>Sign out</button></div></div>
      </aside>
      <main className="main">
        {s.role === "provider" && s.viewAs && <div className="sbanner">⚠ Support view of tenant <b>{s.viewAsName}</b> - all actions are recorded in the audit log. <a style={{ cursor: "pointer", marginLeft: 8 }} onClick={exitView}>Exit support view</a></div>}
        <div className="topbar">
          <div className="crumb">{inTenant(s) ? (s.role === "provider" ? s.viewAsName : s.tenant_name) : "Provider"} › <b>{current?.name ?? ""}</b></div>
          <div className="search">
            <span className="si">⚲</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search target types, agents, targets..." />
            {hits.length > 0 && <div className="sres" style={{ display: "block" }}>{hits.map((h, i) => <div key={i} onClick={() => { h.go(); setQ(""); }}>{h.t}<small>{h.s}</small></div>)}</div>}
          </div>
          <ThemeSwitcher compact />
          <button className="btn sm" onClick={() => { download("pravia_portal_data.json", JSON.stringify({ platform: CAT.platform, target_catalog: TC }, null, 2)); ui.toast("Portal data exported"); }}>⇩ Data JSON</button>
          {inTenant(s) && <button className="btn sm pri" onClick={() => go("certify")}>▶ Start Journey</button>}
        </div>
        <div className="content" key={loc.pathname}><Outlet /></div>
      </main>
    </div>
  );
}
