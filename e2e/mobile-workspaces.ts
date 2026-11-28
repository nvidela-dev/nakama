import { expect, type Locator, type Page } from "@playwright/test";
import { translator } from "../src/shared/i18n/index";
import { switchLanguage } from "./language";

export async function checkPhoneLayouts(
  page: Page,
  exercise: (t: ReturnType<typeof translator>) => Promise<void>,
) {
  const original = page.viewportSize();
  try {
    for (const locale of ["en", "es"] as const) {
      await switchLanguage(page, locale);
      for (const [width, height] of [
        [320, 640],
        [360, 740],
        [390, 844],
        [640, 320],
      ] as const) {
        await page.setViewportSize({ width, height });
        await exercise(translator(locale));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
      }
    }
  } finally {
    if (original) await page.setViewportSize(original);
    await switchLanguage(page, "en");
  }
}

export async function openVisibleControl(page: Page, control: Locator) {
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
  await control.click();
}
