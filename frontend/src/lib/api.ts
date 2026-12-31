// API client + session storage. Backend base URL: VITE_API_URL (defaults to same origin; Vite proxies /api in dev).
const BASE = (import.meta.env.VITE_API_URL as string | undefined) || "";

export type Session = {
  token: string;
  role: "provider" | "tenant";
  name: string;
  email: string;
  tenant_id: string | null;
  tenant_role?: string;
  tenant_name?: string | null;
  viewAs?: string | null; // provider support view (tenant id)
  viewAsName?: string | null;
};

const KEY = "pravia_session";

export function getSession(): Session | null {
  try {
    const s = localStorage.getItem(KEY);
    return s ? (JSON.parse(s) as Session) : null;
  } catch {
    return null;
  }
}

export function setSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event("pravia-session"));
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const s = getSession();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (s?.token) headers.Authorization = `Bearer ${s.token}`;
  if (s?.role === "provider" && s.viewAs) headers["X-Tenant-View"] = s.viewAs;
  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && s) {
    setSession(null);
  }
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : JSON.stringify(j.detail ?? j);
    } catch {
      /* ignore */
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

export function download(name: string, text: string, type = "application/json") {
  const b = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
