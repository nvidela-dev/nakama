import { test, expect } from "@playwright/test";
import { frontendBudgets, measureFrontend } from "../../scripts/frontend-metrics";

for (const width of [1440, 390]) {
  test(`public landing route stays within JS and layout budgets at ${width}px`, async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const result = await measureFrontend(page, baseURL!, "/");
    const welcome = page.getByRole("main", { name: "Nakama" });
    const signIn = welcome.getByRole("link", { name: "Sign in" });
    await expect(signIn).toHaveAttribute("href", "/sign-in");
    await expect(page.locator(".site-header")).toBeHidden();
    await expect(welcome.locator("a, button")).toHaveCount(1);
    const bounds = await signIn.boundingBox();
    const viewport = page.viewportSize()!;
    expect(bounds).toBeTruthy();
    expect(Math.abs(bounds!.x + bounds!.width / 2 - viewport.width / 2)).toBeLessThan(1);
    expect(Math.abs(bounds!.y + bounds!.height / 2 - viewport.height / 2)).toBeLessThan(1);
    expect(result.overflow).toBe(false);
    expect(result.jsGzip).toBeLessThanOrEqual(frontendBudgets.landingInitialJsGzip);
    expect(result.cls ?? 0).toBeLessThanOrEqual(frontendBudgets.maxCls);
  });
}

test("paints the dot wave before and after entering sign-in with reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  async function paintedWave() {
    const canvas = page.locator("canvas[data-welcome-wave]");
    await expect(canvas).toBeVisible();
    await expect
      .poll(() =>
        canvas.evaluate((element: HTMLCanvasElement) => {
          const ctx = element.getContext("2d");
          const pixels = ctx?.getImageData(0, 0, element.width, element.height).data;
          return pixels?.some((value, offset) => offset % 4 === 3 && value > 40);
        }),
      )
      .toBe(true);
  }
  await paintedWave();
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in/);
  await paintedWave();
  await expect(page.locator(".site-header")).toBeHidden();
});
