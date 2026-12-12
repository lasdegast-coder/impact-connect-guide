// Light or dark. "auto" follows what the student's phone or computer is set to.
export type Theme = "auto" | "light" | "dark";

export const THEMES: Theme[] = ["auto", "light", "dark"];

export function pickTheme(saved: string | null): Theme {
  return saved === "light" || saved === "dark" ? saved : "auto";
}

// styles.css reads this from the page: no attribute means "follow the device".
export function applyTheme(theme: Theme) {
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
