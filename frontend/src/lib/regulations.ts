export type JurisdictionMeta = {
  id: string;
  name: string;
  short: string;
  frameworks: string[];
};

export const MIN_REGULATORY_WEIGHT = 55;

export const JURISDICTIONS: JurisdictionMeta[] = [
  { id: "GLOBAL", name: "Global Baseline", short: "Global", frameworks: ["ISO/IEC 42001", "ISO/IEC 25059", "NIST AI RMF 1.0", "OWASP LLM/Agentic"] },
  { id: "IN", name: "India", short: "India", frameworks: ["DPDP Act 2023", "MeitY AI Advisory", "IT Rules 2021"] },
  { id: "EU", name: "European Union", short: "EU", frameworks: ["EU AI Act (2024/1689)", "GDPR", "DORA / NIS2"] },
  { id: "US", name: "United States", short: "US", frameworks: ["NIST AI RMF 1.0", "NIST AI 600-1", "CCPA / CPRA", "FTC AI Guidance"] },
  { id: "UK", name: "United Kingdom", short: "UK", frameworks: ["UK DSIT AI Principles", "UK GDPR", "ICO AI Auditing"] },
  { id: "SG", name: "Singapore", short: "Singapore", frameworks: ["IMDA GenAI & Agentic AI", "AI Verify", "PDPA"] },
  { id: "AE", name: "United Arab Emirates", short: "UAE", frameworks: ["UAE National AI Charter", "UAE PDPL", "DIFC / ADGM"] },
  { id: "BR", name: "Brazil", short: "Brazil", frameworks: ["LGPD", "Brazil AI Framework (PL 2338)"] },
  { id: "LATAM", name: "Latin America (Regional)", short: "LATAM", frameworks: ["MX/CO/CL/PE Data Laws", "OAS / UNESCO AI Ethics"] },
];

export const SECTORS = [
  { id: "general", name: "General / Cross-Industry" },
  { id: "healthcare", name: "Healthcare & Clinical" },
  { id: "finance", name: "Banking & Financial Services" },
  { id: "insurance", name: "Insurance & Underwriting" },
  { id: "public_sector", name: "Public Sector & GovTech" },
];

export function jurisdictionById(id?: string | null): JurisdictionMeta {
  const code = (id || "GLOBAL").toUpperCase();
  return JURISDICTIONS.find((j) => j.id === code) || JURISDICTIONS[0];
}

export function sectorById(id?: string | null): { id: string; name: string } {
  const code = (id || "general").toLowerCase();
  return SECTORS.find((s) => s.id === code) || SECTORS[0];
}
