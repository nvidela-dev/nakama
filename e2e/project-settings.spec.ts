import { openProjectSetup } from "./project-setup";
import { test, expect } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";

test("owner edits project metadata, preserves guided answers, and confirms deletion", async ({
  page,
}) => {
  await page.goto("/");
  await clerk.signIn({
    page,
    emailAddress: process.env.E2E_OWNER_EMAIL || "nakama-owner+clerk_test@example.com",
  });
  await page.goto("/projects");
  const original = `E2E settings ${Date.now()}`;
  await openProjectSetup(page);
  await page.getByLabel("Project name", { exact: true }).fill(original);
  await page.getByLabel("Description", { exact: true }).fill("Synthetic settings check.");
  await page.getByRole("button", { name: "Create project", exact: true }).click();
  await expect(page.getByRole("heading", { name: original, exact: true })).toBeVisible();
  const path = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Project actions", exact: true }).click();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  const form = page.locator("form[id$='-edit-project-form']");
  await form.getByLabel("Project name", { exact: true }).fill(`${original} renamed`);
  await form.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: `${original} renamed`, exact: true }),
  ).toBeVisible();
  await expect(form.getByRole("status")).toHaveText("Project updated.");
  await page.getByRole("button", { name: /Creative/ }).click();
  await expect(page.locator(".journey > table > tbody > tr[data-stage]")).toHaveCount(5);
  // Reopen after a reload to test persisted project values and a fresh revision snapshot.
  await page.reload();
  await page.getByRole("button", { name: "Project actions", exact: true }).click();
  await page.getByRole("button", { name: "Edit project", exact: true }).click();
  await form.getByLabel("Description", { exact: true }).fill("Updated synthetic project purpose.");
  await form.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(page.locator(".page-heading p")).toHaveText("Updated synthetic project purpose.");
  await page.goto(`${path}?stage=spark&node=spark-description`);
  await expect(page.getByLabel("Your answer, learning, or uncertainty")).toHaveValue(
    "Updated synthetic project purpose.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByRole("button", { name: "Project actions", exact: true }).click();
  await page.getByRole("button", { name: "Delete project", exact: true }).click();
  const deletion = page.locator("form[id$='-delete-project-form']");
  const remove = deletion.getByRole("button", { name: "Permanently delete project", exact: true });
  await expect(remove).toBeDisabled();
  await deletion.getByRole("textbox").fill("wrong");
  await expect(remove).toBeDisabled();
  await deletion.getByRole("textbox").fill(`${original} renamed`);
  await remove.click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator(`a[href="${path}"]`)).toHaveCount(0);
  await page.goto(path);
  await expect(page.getByRole("heading", { name: "This project isn't available." })).toBeVisible();
});
