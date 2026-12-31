// Platform content (agents, plans, roles, isolation models, roadmap, landing copy).
// Bundled copy of backend/app/data/catalog.json so pages render instantly; keep in sync with `make sync-catalog`.
import raw from "../data/catalog.json";

export const CAT: any = raw;
export const D: any = CAT.platform;

export const agentById = (id: string) => D.agents.find((a: any) => a.id === id);
export const planById = (id: string) => D.plans.find((p: any) => p.id === id) || D.plans[0];

/** Which agent measures a parameter group for a target type (mirrors backend/app/agents/certify.py). */
const MODALITY: Record<string, string> = { A8: "vision", A9: "voice", B16: "retrieval", C20: "mlscore", C21: "mlscore", C22: "mlscore", E27: "trust" };
export function measuringAgent(typeId: string, group: string): string {
  if (group === "W") return "cost";
  if (MODALITY[typeId]) return MODALITY[typeId];
  if (group === "C") return ["A3", "A4", "B19"].includes(typeId) ? "agenttest" : "judge";
  return "traffic";
}
