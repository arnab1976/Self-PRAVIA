import { PRAVIA_THEMES, useTheme } from "../lib/theme";

export default function ThemeSwitcher({
  variant = "auto",
  compact = false,
}: {
  variant?: "auto" | "dark";
  compact?: boolean;
}) {
  const [theme, setTheme] = useTheme();
  return (
    <div
      className={`theme-sw ${variant === "dark" ? "on-dark" : ""}`}
      role="group"
      aria-label="Application theme selector"
      title="Select theme (applies across Home Page and entire PRAVIA journey)"
    >
      {PRAVIA_THEMES.map((t) => {
        const active = theme === t.id;
        return (
          <button
            key={t.id}
            type="button"
            className={`theme-opt ${active ? "on" : ""}`}
            onClick={() => setTheme(t.id)}
            title={`${t.name} — ${t.concept}`}
          >
            <span
              className="theme-dot"
              style={{
                background: `linear-gradient(135deg, ${t.accent} 55%, ${t.chrome} 55%)`,
              }}
            />
            <span>{compact ? t.short : t.name}</span>
          </button>
        );
      })}
    </div>
  );
}
