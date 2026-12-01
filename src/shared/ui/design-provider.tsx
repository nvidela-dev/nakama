"use client";
import { ConfigProvider, theme } from "antd";
import type { ReactNode } from "react";
import { accentColors, palettes, type StyleTheme } from "./style-theme";
export function DesignProvider({ mode, children }: { mode: StyleTheme; children: ReactNode }) {
  const palette = palettes[mode];
  const highlight = accentColors[mode];
  return (
    <ConfigProvider
      theme={{
        algorithm: mode === "night" ? theme.darkAlgorithm : theme.defaultAlgorithm,
        components: {
          Button: {
            colorError: palette.ink,
            colorErrorHover: palette.muted,
            colorErrorActive: palette.ink,
          },
          Tabs: {
            itemSelectedColor: highlight,
            itemHoverColor: palette.ink,
            itemActiveColor: palette.ink,
            inkBarColor: highlight,
            titleFontSizeSM: 13,
            horizontalItemPaddingSM: "0 2px",
          },
          Empty: { colorTextDescription: mode === "night" ? "#bfbfbf" : "#595959" },
        },
        token: {
          colorLink: palette.lime,
          colorLinkHover: palette.ink,
          colorLinkActive: palette.ink,
          motion: false,
          colorPrimary: palette.lime,
          colorTextLightSolid: palette.dark,
          colorInfo: palette.lime,
          colorSuccess: palette.lime,
          colorWarning: palette.muted,
          colorError: palette.ink,
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
