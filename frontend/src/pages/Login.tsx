import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import ThemeSwitcher from "../components/ThemeSwitcher";
import { api, setSession } from "../lib/api";

type Demo = { provider: string; tenants: { id: string; name: string; status: string; email: string; users: { email: string; name: string; role: string }[] }[] };
const Acr = () => <span className="acr"><b>P</b>erformance, <b>R</b>eliability &amp; <b>A</b>ssurance <b>V</b>alidation for <b>I</b>nference &amp; <b>A</b>gents</span>;

export default function Login() {
  const nav = useNavigate();
  const [role, setRole] = useState<"tenant" | "provider">("tenant");
  const [demo, setDemo] = useState<Demo | null>(null);
  const [tenant, setTenant] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("demo");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Demo>("/api/auth/demo-accounts").then((d) => { setDemo(d); setTenant(d.tenants[0]?.id || ""); setEmail(d.tenants[0]?.email || ""); }).catch(() => setErr("Cannot reach the PRAVIA API. Start the backend: cd backend && uvicorn app.main:app --reload"));
  }, []);
  useEffect(() => { if (role === "provider") setEmail(demo?.provider || "admin@pravia.io"); else { const t = demo?.tenants.find((x) => x.id === tenant); setEmail(t?.users[0]?.email || ""); } }, [role, tenant, demo]);

  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await api<any>("/api/auth/login", { body: { role, email, password, tenant_id: role === "tenant" ? tenant : null } });
      setSession({ ...r, viewAs: null });
      nav(r.role === "provider" ? "/app/provider/console" : "/app/dashboard");
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const t = demo?.tenants.find((x) => x.id === tenant);

  return (
    <div id="login" style={{ display: "grid" }}>
      <div className="lgl">
        <div>
          <Link to="/" className="brand" style={{ border: 0, color: "inherit" }}><div className="logo">PV</div><div><b>PRAVIA</b><span>Evidence-grade assurance for every AI engine and agent</span></div></Link>
          <h1 style={{ fontSize: 32, margin: "40px 0 10px", letterSpacing: "-.02em" }}>Start your certification journey</h1>
          <p style={{ color: "#cbd5e1", fontSize: 13.5, margin: "0 0 12px" }}><Acr /></p>
          <p style={{ color: "#cbd5e1", maxWidth: 440 }}>Sign in as a <b>Tenant</b> user to register and certify your organisation's AI systems in an isolated workspace, or as the <b>Provider</b> to run the platform.</p>
        </div>
        <div className="card" style={{ background: "rgba(255,255,255,.06)", borderColor: "rgba(255,255,255,.12)", color: "#cbd5e1" }}>
          <b style={{ color: "#fff" }}>Demo accounts</b> <span className="tag amb">password: demo</span>
          <div style={{ fontSize: 12.5, marginTop: 6 }}>Provider: <code style={{ color: "#5eead4" }}>{demo?.provider}</code>
            {demo?.tenants.map((x) => <div key={x.id}>{x.name}: <code style={{ color: "#5eead4" }}>{x.email}</code>{x.status !== "Active" && <span style={{ color: "#f87171" }}> (suspended)</span>}</div>)}</div>
        </div>
      </div>
      <div className="lgr"><div className="lgcard">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <div><h2 style={{ margin: 0 }}>Sign in</h2><p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>Choose how you are signing in.</p></div>
          <ThemeSwitcher compact />
        </div>
        <div className="roletabs">
          <div className={`roletab ${role === "tenant" ? "on" : ""}`} onClick={() => setRole("tenant")}><b>👥 Tenant</b><div className="muted" style={{ fontSize: 12 }}>Customer organisation workspace</div></div>
          <div className={`roletab ${role === "provider" ? "on" : ""}`} onClick={() => setRole("provider")}><b>🏢 Provider</b><div className="muted" style={{ fontSize: 12 }}>Platform operator console</div></div>
        </div>
        {role === "tenant" ? (<>
          <div className="field"><label className="fl">Organisation (tenant)</label><select className="f" value={tenant} onChange={(e) => setTenant(e.target.value)}>{demo?.tenants.map((x) => <option key={x.id} value={x.id}>{x.name}{x.status !== "Active" ? " (suspended)" : ""}</option>)}</select></div>
          <div className="field"><label className="fl">Work email</label><select className="f" value={email} onChange={(e) => setEmail(e.target.value)}>{t?.users.map((u) => <option key={u.email} value={u.email}>{u.email} - {u.role}</option>)}</select></div>
        </>) : (<div className="field"><label className="fl">Provider email</label><input className="f" value={email} onChange={(e) => setEmail(e.target.value)} /></div>)}
        <div className="field"><label className="fl">Password</label><input className="f" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} /></div>
        <div className="row muted" style={{ fontSize: 12, marginBottom: 12 }}>🔒 SSO (OIDC / SAML) available on Enterprise plans</div>
        <div style={{ color: "var(--red)", fontSize: 12.5, minHeight: 18 }}>{err}</div>
        <button className="btn pri" disabled={busy} style={{ width: "100%", justifyContent: "center", padding: 12 }} onClick={submit}>{busy ? "Signing in..." : "Sign in & enter application →"}</button>
        <p style={{ textAlign: "center", marginTop: 14 }}><Link to="/">← Back to home</Link></p>
      </div></div>
    </div>
  );
}
