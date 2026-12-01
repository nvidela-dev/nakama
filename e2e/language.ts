import { readFileSync } from "node:fs";
import { createTranslator, type Dictionary } from "../src/shared/i18n/translate";
import { expect, type Page } from "@playwright/test";

export async function switchLanguage(page: Page, code: "en" | "es") {
  await page
    .getByRole("group", { name: /^(Language|Idioma)$/ })
    .getByRole("button", { name: code === "es" ? "ES — Español" : "EN — English", exact: true })
    .click();
  await expect(page.locator("html")).toHaveAttribute("lang", code);
}

const spanish: Dictionary = JSON.parse(
  readFileSync(new URL("../src/shared/i18n/es.json", import.meta.url), "utf8"),
);
export function testTranslator(locale: "en" | "es") {
  return createTranslator(locale === "es" ? spanish : {});
}
