import { test, expect, type Page, type Locator } from "@playwright/test";
import { testTranslator } from "../../e2e/language";
async function inReach(page: Page, control: Locator) {
  await expect(control).toBeVisible();
  await control.scrollIntoViewIfNeeded();
  const box = await control.boundingBox();
  const width = await page.evaluate(() => document.documentElement.clientWidth);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  expect(box!.height).toBeGreaterThanOrEqual(44);
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
for (const locale of ["en", "es"] as const) {
  const t = testTranslator(locale);
  for (const [width, height] of [
    [320, 640],
    [360, 740],
    [390, 844],
    [640, 320],
  ] as const) {
    test(`${width}×${height} · ${locale} · exploration, leads and sales stages`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      const story = async (id: string) => {
        await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=locale:${locale}`);
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
      };
      await story("guidance-flow-tables--register");
      const stages = page.getByRole("table", { name: t("Project stages") });
      await expect(stages.getByRole("row").nth(1)).toContainText(/\d+%/);
      await inReach(page, stages.getByRole("link").first());
      const questions = page.getByRole("table", { name: t("Questions and answers") });
      await expect(questions.getByRole("columnheader")).toHaveText([t("Question"), t("Answer")]);
      const row = questions.getByRole("row").filter({ hasText: "Saved research notes" });
      const edit = row.getByRole("link", { name: new RegExp(t("Edit")) });
      await inReach(page, edit);
      await expect(edit).toHaveAttribute("href", /stage=inquiry&node=/);
      await story("features-jobs-mobile-leads--long-title");
      const lead = page.getByRole("link", { name: /Senior engineer/ });
      await inReach(page, lead);
      await inReach(page, page.getByRole("button", { name: t("On my board"), exact: true }));
      await expect(lead).toContainText("Cooperativa de Investigación");
      await expect(lead).toContainText(t("Date found") + ": 2026-11-01");
      await expect(lead).toContainText(t("Date posted") + ": 2026-10-30");
      await expect(lead).toHaveAttribute("href", /q=research&role=example/);
      await inReach(
        page,
        page
          .getByRole("navigation", { name: t("Sort leads") })
          .getByRole("link", { name: new RegExp(t("Date found")) }),
      );
      await story("features-prospects-mobile-board--lanes");
      const picker = page.getByLabel(t("Board stage"), { exact: true });
      await inReach(page, picker);
      const move = page.getByRole("combobox", { name: /Cooperativa/ });
      await inReach(page, move);
      await move.selectOption("negotiating");
      await expect(page.getByRole("alert")).toBeVisible();
      await expect(move).toHaveValue("ready");
      await move.selectOption("attempted_contact");
      await expect(picker).toHaveValue("attempted_contact");
      await expect(move).toHaveValue("attempted_contact");
      await picker.selectOption("ready");
      await expect(
        page.getByRole("region", { name: t("Ready to call"), exact: true }).getByRole("listitem"),
      ).toHaveCount(0);
    });
  }
}
