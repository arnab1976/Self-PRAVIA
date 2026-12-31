import { useEffect, useState } from "react";

export type PraviaThemeId = "assurance" | "sovereign" | "obsidian";

export type PraviaThemeMeta = {
  id: PraviaThemeId;
  name: string;
  short: string;
  concept: string;
  accent: string;
  chrome: string;
  isDark: boolean;
};

export const PRAVIA_THEMES: PraviaThemeMeta[] = [
  {
    id: "assurance",
    name: "Assurance Teal",
    short: "Assurance",
    concept: "Clinical & AI Certification Standard",
    accent: "#0f9488",
    chrome: "#0f1b33",
    isDark: false,
  },
  {
    id: "sovereign",
    name: "Sovereign Indigo",
    short: "Sovereign",
    concept: "Global Regulatory & Executive Audit",
    accent: "#4338ca",
    chrome: "#131634",
    isDark: false,
  },
  {
    id: "obsidian",
    name: "Obsidian Command",
    short: "Obsidian",
    concept: "Live AI Operations & Dark Telemetry",
    accent: "#14b8a6",
    chrome: "#090f1d",
    isDark: true,
  },
];

const STORAGE_KEY = "pravia_theme";
const EVENT_NAME = "pravia-theme-change";

export function normalizeTheme(value?: string | null): PraviaThemeId {
  if (value === "sovereign" || value === "obsidian" || value === "assurance") return value;
  return "assurance";
}

export function getTheme(): PraviaThemeId {
  try {
    return normalizeTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "assurance";
  }
}

export function applyTheme(id: PraviaThemeId): PraviaThemeId {
  const valid = normalizeTheme(id);
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = valid;
  }
  try {
    localStorage.setItem(STORAGE_KEY, valid);
  } catch {
    /* ignore storage errors */
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: valid }));
  }
  return valid;
}

export function initTheme(): PraviaThemeId {
  const id = getTheme();
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = id;
  }
  return id;
}

export function useTheme(): [PraviaThemeId, (id: PraviaThemeId) => void, PraviaThemeMeta] {
  const [theme, setThemeState] = useState<PraviaThemeId>(() => getTheme());

  useEffect(() => {
    const onCustom = (e: Event) => {
      const next = normalizeTheme((e as CustomEvent<string>).detail || getTheme());
      setThemeState(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setThemeState(normalizeTheme(e.newValue));
    };
    window.addEventListener(EVENT_NAME, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setTheme = (id: PraviaThemeId) => {
    const next = applyTheme(id);
    setThemeState(next);
  };

  const meta = PRAVIA_THEMES.find((t) => t.id === theme) || PRAVIA_THEMES[0];
  return [theme, setTheme, meta];
}
