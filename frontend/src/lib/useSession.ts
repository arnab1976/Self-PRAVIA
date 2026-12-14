import { useEffect, useState } from "react";
import { getSession, Session } from "./api";

export function useSession(): Session | null {
  const [s, setS] = useState<Session | null>(getSession());
  useEffect(() => {
    const h = () => setS(getSession());
    window.addEventListener("pravia-session", h);
    return () => window.removeEventListener("pravia-session", h);
  }, []);
  return s;
}

/** True when the user is working inside a tenant workspace (tenant user, or provider in support view). */
export const inTenant = (s: Session | null) => !!s && (s.role === "tenant" || !!s.viewAs);
