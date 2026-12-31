import type { ReactNode } from "react";
import { JURISDICTIONS, jurisdictionById, SECTORS } from "../lib/regulations";

export const ADAPTERS = [
  { v: "openai_compat", l: "OpenAI-compatible" },
  { v: "ollama", l: "Ollama" },
  { v: "cloud", l: "Cloud / LiteLLM" },
  { v: "http_json", l: "Generic JSON HTTP" },
];

export type ConnectWhere = "localhost" | "production";

export type ConnectValues = {
  name: string;
  where: ConnectWhere;
  endpoint: string;
  adapter: string;
  model_name: string;
  api_key: string;
  jurisdiction?: string;
  sector?: string;
  login_email?: string;
  login_password?: string;
  admin_login_email?: string;
  admin_login_password?: string;
};

export function hostKind(url: string): ConnectWhere {
  return /localhost|127\.0\.0\.1|\[::1\]/i.test(url || "") ? "localhost" : "production";
}

export function endpointHost(url: string) {
  try { return new URL(url).host; } catch { return ""; }
}

export function validateConnect(v: ConnectValues, people: boolean) {
  if (v.name.trim().length < 2) return "Enter the application name";
  if (people) return "";
  const endpoint = v.endpoint.trim();
  if (!endpoint) return "Enter the application endpoint";
  if (!/^https?:\/\//i.test(endpoint)) return "Endpoint must start with http:// or https://";
  if (v.where === "localhost" && hostKind(endpoint) !== "localhost") return "Localhost needs a URL such as http://127.0.0.1:8000/v1";
  if (v.where === "production" && hostKind(endpoint) === "localhost") return "This URL is localhost. Switch to Localhost, or enter the production URL.";
  return "";
}

export function ConnectApplicationFields({
  values, onChange, people, busy, onConnect, hasApiKey, adapterHint, extraOptional,
}: {
  values: ConnectValues;
  onChange: (next: ConnectValues) => void;
  people?: boolean;
  busy?: boolean;
  onConnect?: () => void;
  hasApiKey?: boolean;
  adapterHint?: string;
  extraOptional?: ReactNode;
}) {
  const host = endpointHost(values.endpoint);
  const set = (patch: Partial<ConnectValues>) => onChange({ ...values, ...patch });
  return (
    <>
      <div className="field">
        <label className="fl">Application name</label>
        <input className="f" name="pravia-app-name" autoComplete="off" autoFocus value={values.name}
          onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Customer Care Bot" />
      </div>
      <div className="grid g2">
        <div className="field">
          <label className="fl">Country / Regulatory jurisdiction</label>
          <select className="f" value={values.jurisdiction || "GLOBAL"} onChange={(e) => set({ jurisdiction: e.target.value })}>
            {JURISDICTIONS.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
          </select>
          <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
            Frameworks: {jurisdictionById(values.jurisdiction).frameworks.join(" · ")}
          </div>
        </div>
        <div className="field">
          <label className="fl">Industry sector (optional)</label>
          <select className="f" value={values.sector || "general"} onChange={(e) => set({ sector: e.target.value })}>
            {SECTORS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>
      {people ? <div className="callout">This target is a people review. PRAVIA connects to uploaded review outcomes, not an HTTP endpoint.</div> : <>
        <div className="grid g2" style={{ marginBottom: 12 }}>
          <div className={`optcard ${values.where === "localhost" ? "on" : ""}`} onClick={() => set({ where: "localhost" })}>
            <h4>Localhost</h4><p>Application running on this machine</p>
          </div>
          <div className={`optcard ${values.where === "production" ? "on" : ""}`} onClick={() => set({ where: "production" })}>
            <h4>Production</h4><p>Application running on a hosted or production URL</p>
          </div>
        </div>
        <div className="field">
          <label className="fl">Application endpoint</label>
          <div className="connect-row">
            <input className="f" name="pravia-endpoint" autoComplete="off" value={values.endpoint}
              onChange={(e) => set({ endpoint: e.target.value, where: e.target.value.trim() ? hostKind(e.target.value) : values.where })}
              onKeyDown={(e) => e.key === "Enter" && onConnect?.()}
              placeholder={values.where === "localhost" ? "http://127.0.0.1:8000/v1" : "https://api.company.com/v1"} />
            {onConnect && <button className="btn pri" type="button" disabled={busy} onClick={onConnect}>{busy ? "Connecting…" : "Connect"}</button>}
          </div>
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
            {values.endpoint.trim()
              ? <>{values.where === "localhost" ? "Localhost" : "Production"}{host ? ` · ${host}` : ""}</>
              : values.where === "localhost" ? "Required. A UI URL such as http://localhost:5177/ is accepted; PRAVIA looks for the application API on the same host." : "Required. Example: https://api.company.com/v1"}
          </div>
        </div>
        <div className="grid g2">
          <div className="field">
            <label className="fl">Chat login email {hasApiKey ? "(optional if a chat token is already stored)" : "(needed when chat requires login)"}</label>
            <input className="f" name="pravia-login-email" autoComplete="off" value={values.login_email || ""}
              onChange={(e) => set({ login_email: e.target.value })} placeholder="Test user or admin email" />
          </div>
          <div className="field">
            <label className="fl">Chat login password</label>
            <input className="f" type="password" name="pravia-login-password" autoComplete="new-password" value={values.login_password || ""}
              onChange={(e) => set({ login_password: e.target.value })} placeholder="Used once to obtain a chat token" />
          </div>
        </div>
        <div className="grid g2">
          <div className="field">
            <label className="fl">Admin login email (optional)</label>
            <input className="f" name="pravia-admin-email" autoComplete="off" value={values.admin_login_email || ""}
              onChange={(e) => set({ admin_login_email: e.target.value })} placeholder="Application admin email" />
          </div>
          <div className="field">
            <label className="fl">Admin login password</label>
            <input className="f" type="password" name="pravia-admin-password" autoComplete="new-password" value={values.admin_login_password || ""}
              onChange={(e) => set({ admin_login_password: e.target.value })} placeholder="Used once to obtain an admin token" />
          </div>
        </div>
        <div className="field">
          <label className="fl">API key / access token {hasApiKey ? "(leave blank to keep the stored token)" : "(optional if you enter the application login)"}</label>
          <input className="f" type="password" name="pravia-api-key" autoComplete="new-password" value={values.api_key}
            onChange={(e) => set({ api_key: e.target.value })} placeholder="Or paste a chat access token." />
          <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>PRAVIA signs in to the application and stores only the returned tokens. Passwords are not kept. For PRISM, PRAVIA uses the evaluation route, so no care plan is needed; a paired local PRISM needs no login, and other deployments need an admin login. PRAVIA calculates the scorecard from those answers and does not copy the application dashboard.</div>
        </div>
        <details className="connect-more">
          <summary>Optional settings</summary>
          <p className="muted" style={{ fontSize: 12, margin: "8px 0" }}>Adapter and model are optional. PRAVIA uses a default adapter for this application type unless you change it.</p>
          <div className="grid g2">
            <div className="field"><label className="fl">Adapter (optional)</label>
              <select className="f" value={values.adapter} onChange={(e) => set({ adapter: e.target.value })}>
                <option value="">{adapterHint || "Default for this application type"}</option>
                {ADAPTERS.map((a) => <option key={a.v} value={a.v}>{a.l}</option>)}
              </select>
            </div>
            <div className="field"><label className="fl">Model / deployment (optional)</label>
              <input className="f" name="pravia-model" autoComplete="off" value={values.model_name} onChange={(e) => set({ model_name: e.target.value })} />
            </div>
          </div>
          {extraOptional}
        </details>
      </>}
    </>
  );
}
