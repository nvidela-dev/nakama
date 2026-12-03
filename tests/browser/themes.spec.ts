import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { palettes, styleThemeProperties } from "../../src/shared/ui/style-theme";

function computedRgb(hex: string) {
  const channels = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  return `rgb(${channels.join(", ")})`;
}

for (const width of [390, 1440]) {
  test(`saved styles apply across reloads and remain accessible at ${width}px`, async ({
    page,
    context,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/access-required");
    const html = page.locator("html");
    const picker = page.getByLabel("Visual style");
    await expect(html).toHaveAttribute("data-theme", "day");
    await expect(picker).toHaveValue("day");
    await picker.selectOption("night");
    await expect(html).toHaveAttribute("data-theme", "night");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      computedRgb(palettes.night.bg),
    );
    const cookie = (await context.cookies()).find((entry) => entry.name === "nakama-theme");
    expect(cookie?.value).toBe("night");
    expect(cookie?.httpOnly).toBe(true);
    await page.reload();
    await expect(picker).toHaveValue("night");
    await expect(html).toHaveAttribute("data-theme", "night");
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    const results = await new AxeBuilder({ page }).disableRules(["region"]).analyze();
    expect(
      results.violations.filter((entry) => ["serious", "critical"].includes(entry.impact ?? "")),
    ).toEqual([]);
    await page.goto("/access-required");
    await expect(html).toHaveAttribute("data-theme", "night");
    await page.getByLabel("Visual style").selectOption("day");
    await expect(html).toHaveAttribute("data-theme", "day");
    await expect(page.locator("body")).toHaveCSS("background-color", computedRgb(palettes.day.bg));
    expect(
      await html.evaluate((element) => element.style.getPropertyValue("--theme-surface")),
    ).toBe(styleThemeProperties("day")["--theme-surface"]);
    await context.addCookies([{ name: "nakama-theme", value: "invalid", url: baseURL! }]);
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "day");
  });
}

test("compact language controls expose their visible codes and retain the language on reload", async ({
  page,
}) => {
  await page.goto("/access-required");
  const spanish = page.getByRole("button", { name: "ES — Español", exact: true });
  await spanish.click();
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await page.reload();
  await expect(spanish).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "EN — English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("warm glass treatment follows the workspace, leaves controls opaque, and respects accessibility preferences", async ({
  page,
}) => {
  await page.goto("/access-required");
  const scroll = page.locator("[data-workspace-background]");
  const workspaceScroll = scroll.locator("#workspace-scroll");
  await expect(workspaceScroll).toHaveCSS("overflow-y", "auto");
  expect((await workspaceScroll.boundingBox())?.height).toBe((await scroll.boundingBox())?.height);
  const card = scroll.locator(".ant-card").first();
  const email = page.getByRole("textbox", { name: "Email address" });
  const flare = /radial-gradient/;
  const glass = /rgba\(224, 216, 209, 0\.72\)/;
  const wave = scroll.locator("canvas[data-workspace-wave]");
  await expect(wave).toBeVisible();
  await expect(wave).toHaveAttribute("aria-hidden", "true");
  await expect(wave).toHaveCSS("pointer-events", "none");
  await expect(scroll).toHaveCSS("background-image", flare);
  await expect(card).toHaveCSS("background-color", glass);
  await expect(email).not.toHaveCSS("background-color", glass);
  await page.getByLabel("Visual style").selectOption("night");
  await expect(scroll).toHaveCSS("background-image", flare);
  await expect(card).toHaveCSS("background-color", "rgba(31, 31, 31, 0.74)");

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-transparency", value: "reduce" }],
  });
  await expect(scroll).toHaveCSS("background-image", "none");
  await expect(wave).toBeHidden();
  await expect(card).toHaveCSS("background-image", "none");
  await expect(card).toHaveCSS("background-color", computedRgb(palettes.night.panel));
  await cdp.detach();

  await page.emulateMedia({ forcedColors: "active" });
  await expect(scroll).toHaveCSS("background-image", "none");
  await expect(wave).toBeHidden();
  await expect(card).toHaveCSS("background-image", "none");
});

test("the signed-out dot wave uses the warm welcome background", async ({ page }) => {
  await page.goto("/");
  const welcome = page.getByRole("main", { name: "Nakama" });
  await expect(welcome).toHaveCSS("background-image", /radial-gradient/);
  await expect(welcome.locator("canvas[data-welcome-wave]")).toBeVisible();
  await expect(page.locator("canvas[data-workspace-wave]")).toBeHidden();
  await expect(welcome.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("workspace dot wave paints a still frame when motion is reduced", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/access-required");
  const wave = page.locator("canvas[data-workspace-wave]");
  await expect
    .poll(() =>
      wave.evaluate((canvas: HTMLCanvasElement) => {
        const context = canvas.getContext("2d");
        return context
          ?.getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value, index) => index % 4 === 3 && value > 18);
      }),
    )
    .toBe(true);
  const frames = await wave.evaluate(async (canvas: HTMLCanvasElement) => {
    const before = canvas.toDataURL();
    await new Promise((resolve) => setTimeout(resolve, 260));
    return [before, canvas.toDataURL()];
  });
  expect(frames[0]).toBe(frames[1]);
});
