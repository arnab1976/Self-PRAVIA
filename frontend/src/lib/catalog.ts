// Product catalog (use cases, agents, requirements, engines, tools...). Bundled copy of
// backend/app/data/catalog.json so reference pages render instantly; keep in sync with `make sync-catalog`.
import raw from "../data/catalog.json";

export const CAT: any = raw;
export const D: any = CAT.portal;
export const SIM: Record<string, any> = CAT.simProfiles;
export const GPUS: any[] = CAT.gpuProfiles;
export const SCHEMAS: any[] = CAT.schemas;

export const ucById = (id: string) => D.usecases.find((u: any) => u.id === id);
export const agentById = (id: string) => D.agents.find((a: any) => a.id === id);
export const planById = (id: string) => D.plans.find((p: any) => p.id === id) || D.plans[0];
export const engineName = (k: string) => SIM[k]?.name || k;
export const engineColor = (k: string) => SIM[k]?.color || "#64748b";
export const keyByName = (n: string) => Object.keys(SIM).find((k) => SIM[k].name === n);
