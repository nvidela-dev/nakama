"use client";
import { ConfigProvider, theme } from "antd";
import type { ReactNode } from "react";
import { palettes, type StyleTheme } from "./style-theme";
export function DesignProvider({ mode, children }: { mode: StyleTheme; children: ReactNode }) {
  const palette = palettes[mode];
  return (
    <ConfigProvider
      theme={{
        algorithm: mode === "night" ? theme.darkAlgorithm : theme.defaultAlgorithm,
        components: {
          Button: {
            colorError: "#aa3047",
            colorErrorHover: "#99263e",
            colorErrorActive: "#84213a",
          },
          Tabs: {
            itemSelectedColor: palette.lime,
            itemHoverColor: palette.ink,
            itemActiveColor: palette.ink,
            inkBarColor: palette.lime,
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
          colorPrimary: mode === "night" ? "#486374" : "#405869",
        },
      }}
    >
      {children}
    </ConfigProvider>
  );
}
