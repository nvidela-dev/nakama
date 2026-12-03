import type { CSSProperties } from "react";

export const styleThemes = ["day", "night"] as const;
export type StyleTheme = (typeof styleThemes)[number];
export const defaultStyleTheme: StyleTheme = "day";
export function parseStyleTheme(value: unknown): StyleTheme {
  // Retain the light/dark intent of saved preferences from the earlier visual system.
  if (value === "zen") return "day";
  if (value === "hacker") return "night";
  return styleThemes.find((theme) => theme === value) ?? defaultStyleTheme;
}
export const palettes = {
  day: {
    ink: "#141414",
    muted: "#595959",
    bg: "#f5f5f5",
    panel: "#ffffff",
    line: "#d9d9d9",
    lime: "#242424",
    dark: "#ffffff",
    pink: "#242424",
  },
  night: {
    ink: "#fafafa",
    muted: "#bfbfbf",
    bg: "#141414",
    panel: "#1f1f1f",
    line: "#424242",
    lime: "#ededed",
    dark: "#141414",
    pink: "#ededed",
  },
} as const;
export const accentColors = { day: "#9a3412", night: "#ffe8d9" } as const;
const surfaces = {
  day: {
    control: "#8c8c8c",
    soft: "#e6e6e6",
    hover: "#141414",
    warning: "#eeeeee",
    danger: "#e8e8e8",
    dangerInk: "#242424",
  },
  night: {
    control: "#595959",
    soft: "#2c2c2c",
    hover: "#ffffff",
    warning: "#292929",
    danger: "#303030",
    dangerInk: "#ededed",
  },
};
export type ThemeStyle = CSSProperties & Partial<Record<`--${string}`, string>>;
export function styleThemeProperties(theme: StyleTheme): ThemeStyle {
  const palette = palettes[theme],
    surface = surfaces[theme];
  return {
    ...Object.fromEntries(
      Object.entries(palette).flatMap(([name, value]) => [
        [`--${name}`, value],
        [`--color-${name}`, value],
      ]),
    ),
    "--workspace-flare": theme === "day" ? "rgb(234 112 38 / 19%)" : "rgb(240 104 37 / 19%)",
    "--workspace-flare-soft": theme === "day" ? "rgb(255 166 98 / 9%)" : "rgb(197 70 24 / 10%)",
    "--workspace-glass": theme === "day" ? "rgb(255 255 255 / 71%)" : "rgb(31 31 31 / 74%)",
    "--workspace-glass-image":
      theme === "day"
        ? "linear-gradient(145deg, rgb(255 255 255 / 24%), transparent 54%)"
        : "linear-gradient(145deg, rgb(255 192 146 / 4%), transparent 54%)",
    "--workspace-rail": "color-mix(in srgb, var(--color-line) 25%, transparent)",
    "--theme-text": palette.ink,
    "--theme-on-accent": palette.dark,
    "--theme-border": surface.control,
    "--theme-illustration-shadow": surface.control,
    "--theme-surface": surface.soft,
    "--theme-surface-low": palette.panel,
    "--theme-selected": surface.soft,
    "--theme-board-column": theme === "day" ? "#d9d9d9" : "#303030",
    "--theme-chat": palette.panel,
    "--theme-chat-own": surface.soft,
    "--theme-accent-hover": surface.hover,
    "--theme-warning": surface.warning,
    "--theme-danger": surface.danger,
    "--theme-danger-ink": surface.dangerInk,
    "--theme-overlay": surface.soft,
    "--theme-glow": surface.soft,
    "--theme-map": palette.bg,
    "--color-solar": accentColors[theme],
    "--color-on-solar": "#141414",
    colorScheme: theme === "day" ? "light" : "dark",
  };
}
/** Storybook and the app use the same semantic palette. */
export function applyStyleTheme(theme: StyleTheme, root: HTMLElement): void {
  for (const [name, value] of Object.entries(styleThemeProperties(theme))) {
    if (name.startsWith("--")) root.style.setProperty(name, String(value));
  }
  root.style.colorScheme = theme === "day" ? "light" : "dark";
  root.dataset.theme = theme;
}
