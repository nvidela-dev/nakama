import { defineConfig, devices } from "@playwright/test";
import components from "./playwright.components.config";
export default defineConfig({
  ...components,
  use: { ...components.use, channel: undefined },
  testMatch: "mobile-workspaces.spec.ts",
  outputDir: ".nakama/test-results/mobile",
  projects: [
    {
      name: "Android Chrome emulation",
      use: { ...devices["Pixel 7"], browserName: "chromium", channel: "chromium" },
    },
    {
      name: "iOS Safari emulation",
      use: { ...devices["iPhone 13"], browserName: "webkit", channel: undefined },
    },
  ],
});
