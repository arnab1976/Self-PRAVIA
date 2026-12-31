// Target catalog: 5 categories, 27 mutually exclusive target types, test parameters, modes, decision tree.
// Bundled copy of backend/app/data/target_catalog.json (keep in sync with `make sync-catalog`).
import raw from "../data/target_catalog.json";

export const TC: any = raw;
export const CATS: any[] = TC.categories;
export const TYPES: any[] = TC.types;
export const GROUPS: Record<string, string> = TC.groups;
export const GROUP_ORDER = ["C", "R", "F", "W"];
export const GROUP_COLOR: Record<string, string> = { C: "#0f9488", R: "#2563eb", F: "#d97706", W: "#7c3aed" };

export const typeById = (id: string) => TYPES.find((t) => t.id === id);
export const catById = (id: string) => CATS.find((c) => c.id === id);
export const typesOf = (cat: string) => TYPES.filter((t) => t.cat === cat);

export const opOf = (p: any) => (p.direction === "higher" ? "≥" : "≤");
export const unitTxt = (p: any) => (p.unit === "count" ? "" : p.unit === "%" || p.unit === "x" ? p.unit : ` ${p.unit}`);
export const fmtU = (p: any, v: any) => (v === null || v === undefined ? "not available" : p.unit === "$" ? `$${v}` : `${v}${unitTxt(p)}`);
export const ruleTxt = (p: any, thr?: number) => `${opOf(p)} ${fmtU(p, thr ?? p.threshold)}`;
export const valTxt = fmtU;

export const STATUS: Record<string, { label: string; cls: string; color: string }> = {
  PASS: { label: "PASS", cls: "grn", color: "#059669" },
  WARN: { label: "PASS WITH WARNINGS", cls: "amb", color: "#d97706" },
  FAIL: { label: "FAIL", cls: "red", color: "#dc2626" },
  INCOMPLETE: { label: "INCOMPLETE", cls: "gry", color: "#64748b" },
};
export const scoreColor = (s: number | null | undefined) => (s == null ? "#94a3b8" : s >= 85 ? "#059669" : s >= 70 ? "#d97706" : "#dc2626");
export const GROUP_Q: Record<string, string> = {
  C: "Is it right and safe? Accuracy, grounding, harmful output, privacy.",
  R: "Does it keep working? Failures, timeouts, recovery, consistency.",
  F: "Is it quick enough? Response time, throughput, peak-hour speed.",
  W: "Is it worth the money? Cost per good result, cost against budget.",
};
export const MODES: Record<string, any> = Object.fromEntries(TC.modes.map((m: any) => [m.id, m]));
