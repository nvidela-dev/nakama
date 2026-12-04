import { checkPhoneLayouts, openVisibleControl } from "./mobile-workspaces";
import { test, expect } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { Pool } from "pg";
import { createHash, randomUUID } from "node:crypto";

test("a private image follows a business from the backlog into fullscreen, its dossier and the personal board", async ({
  page,
}) => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const id = randomUUID(),
    name = "Photo workflow " + id;
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jwXsAAAAASUVORK5CYII=",
    "base64",
  );
  const hash = createHash("sha256").update(png).digest("hex");
  try {
    await page.goto("/");
    await clerk.signIn({ page, emailAddress: process.env.NAKAMA_ADMIN_EMAIL! });
    await page.goto("/prospects");
    const toolbar = page.getByRole("group", { name: "Catalogue actions" });
    for (const name of ["Add business", "Import catalogue", "Catalogue access"]) {
      const action = toolbar.getByRole("button", { name, exact: true });
      await expect(action.locator("svg")).toBeVisible();
      await action.click();
      await expect(page.getByRole("dialog", { name })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(action).toBeFocused();
    }
    const created = await page.request.put("/prospects/" + id, {
      data: { name, details: "Synthetic photo fixture" },
    });
    expect(created.status()).toBe(201);
    // Each fixture belongs to a randomly generated business in the configured browser-test database.
    await pool.query(
      "INSERT INTO prospect_image_files(catalogue_id,sha256,media_type,content) VALUES('business',$1,'image/png',$2) ON CONFLICT DO NOTHING",
      [hash, png],
    );
    await pool.query(
      "INSERT INTO prospect_image_refs(catalogue_id,prospect_id,sha256) VALUES('business',$1,$2)",
      [id, hash],
    );
    await page.goto("/prospects?q=" + encodeURIComponent(name));
    const table = page.getByRole("table", { name: "Business backlog" }),
      row = table.getByRole("row").filter({ hasText: name });
    const decoded = async () => {
      const image = page.locator('img[src*="' + hash + '"]').first();
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((img) => (img as HTMLImageElement).naturalWidth))
        .toBeGreaterThan(0);
    };
    await expect(row).toBeVisible();
    const header = table.locator("thead th");
    await expect(header).toHaveText(["Business", "City", "Industry", "Assigned to", "My board"]);
    const title = row.getByRole("link", { name, exact: true });
    await expect(title).toHaveCSS("font-size", "16px");
    await expect(title).toHaveCSS("font-weight", "700");
    const backlog = page.getByRole("region", { name: "Backlog", exact: true });
    const addToBoard = row
      .getByRole("cell")
      .last()
      .getByRole("button", { name: "Add to my board", exact: true });
    const originalViewport = page.viewportSize();
    for (const width of [320, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(addToBoard.locator(".lucide-hand")).toBeVisible();
      await expect(addToBoard).toHaveText("");
      await expect(addToBoard).toHaveAttribute("title", "Add to my board");
      await expect
        .poll(() => backlog.evaluate((frame) => frame.scrollWidth - frame.clientWidth))
        .toBeLessThanOrEqual(1);
      const frame = await backlog.boundingBox();
      const action = await addToBoard.boundingBox();
      expect(action!.x + action!.width).toBeLessThanOrEqual(frame!.x + frame!.width);
      if (width >= 1280) {
        const columnWidths = await header.evaluateAll((columns) =>
          columns.map((column) => column.getBoundingClientRect().width),
        );
        expect(columnWidths[0]).toBeGreaterThan(frame!.width * 0.3);
        expect(columnWidths[0]).toBe(Math.max(...columnWidths));
      }
    }
    if (originalViewport) await page.setViewportSize(originalViewport);
    await decoded();
    await page.getByRole("link", { name: "My board", exact: true }).click();
    await expect(page.getByRole("heading", { name: "0 businesses" })).toBeVisible();
    await page.getByRole("link", { name: "Backlog", exact: true }).click();
    await expect(row).toBeVisible();
    await page.getByRole("link", { name: "Fullscreen", exact: true }).click();
    await expect(page.getByRole("link", { name: "Exit fullscreen", exact: true })).toBeFocused();
    await decoded();
    const more = toolbar.locator("summary").filter({ hasText: "More filters" });
    await more.click();
    const images = toolbar.getByLabel("Evidence images");
    await images.selectOption("no");
    await images.focus();
    await page.keyboard.press("Escape");
    await expect(more).toBeFocused();
    await expect(toolbar.getByRole("link", { name: "Exit fullscreen" })).toBeVisible();
    const apply = toolbar.getByRole("button", { name: "Apply filters", exact: true });
    await apply.click();
    await expect(page.getByRole("heading", { name: "0 businesses" })).toBeVisible();
    await page.waitForURL((url) => {
      const p = url.searchParams;
      return p.get("focus") === "1" && p.get("images") === "no" && p.get("q") === name;
    });
    await more.click();
    await expect(images).toHaveValue("no");
    await images.selectOption("yes");
    await more.click();
    await apply.click();
    await expect(row).toBeVisible();
    await row.getByRole("link", { name, exact: true }).click();
    const gallery = page.getByRole("region", { name: "Business images" });
    await expect(gallery.getByRole("img", { name: name + " · image 1" })).toBeVisible();
    await decoded();
    const [original] = await Promise.all([
      page.waitForEvent("popup"),
      gallery.getByRole("link").first().click(),
    ]);
    await expect(original).toHaveURL(new RegExp(hash + "$"));
    await original.close();
    await page.getByLabel("Assessment decision").selectOption("ready");
    await page.getByRole("button", { name: "Mark Ready to call" }).click();
    await expect(page.getByText(/^Ready to call ·/)).toBeVisible();
    const result = page.getByLabel("Call result");
    await result.selectOption("well");
    await expect(page.getByLabel("What clicked?")).toBeVisible();
    await expect(page.getByLabel("Where did the call stall?")).toHaveCount(0);
    await result.selectOption("poorly");
    await expect(page.getByLabel("Where did the call stall?")).toBeVisible();
    await expect(page.getByLabel("What clicked?")).toHaveCount(0);
    await result.selectOption("voicemail");
    await expect(page.getByText("This logs an attempt without ratings.")).toBeVisible();
    await expect(page.getByLabel("Where did the call stall?")).toHaveCount(0);
    await page.getByRole("button", { name: "Add to my board", exact: true }).click();
    await expect(page.getByRole("button", { name: "Remove from my board" })).toBeVisible();
    await page.locator("main > nav").getByRole("link").click();
    await expect(page.getByRole("link", { name: "Exit fullscreen" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("link", { name: "Fullscreen", exact: true })).toBeVisible();
    const selected = row.getByRole("button", { name: "On my board", exact: true });
    await expect(selected.locator(".lucide-hand-grab")).toBeVisible();
    await expect(selected).toBeDisabled();
    await page.getByRole("link", { name: "My board", exact: true }).click();
    const card = page
      .getByRole("region", { name: "Ready to call", exact: true })
      .getByRole("listitem")
      .filter({ hasText: name });
    await expect(card).toBeVisible();
    await decoded();
    await card.dragTo(page.getByRole("region", { name: "Attempted contact", exact: true }), {
      sourcePosition: { x: 6, y: 5 },
      targetPosition: { x: 24, y: 65 },
    });
    const active = page
      .getByRole("region", { name: "Attempted contact", exact: true })
      .getByRole("link", { name, exact: true });
    await expect(active).toBeVisible();
    await checkPhoneLayouts(page, async (t) => {
      const picker = page.getByLabel(t("Board stage"), { exact: true });
      await picker.selectOption("attempted_contact");
      const move = page.getByRole("combobox", { name: t("Move {name} to stage", { name }) });
      await move.selectOption("ready");
      await expect(picker).toHaveValue("ready");
      await move.selectOption("attempted_contact");
      await expect(picker).toHaveValue("attempted_contact");
      const business = page.getByRole("link", { name, exact: true });
      await openVisibleControl(page, business);
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
      await page.goBack();
    });
    await page.setViewportSize({ width: 1280, height: 900 });
    await active.click();
    await page.getByLabel("Next action").fill("Call on Friday");
    await page.getByRole("button", { name: "Add to-do" }).click();
    await expect(
      page.getByRole("term").filter({ hasText: "Next follow-up" }).locator(".."),
    ).toContainText("Call on Friday");
    await page.getByRole("button", { name: "Remove from my board" }).click();
    await expect(page.getByRole("button", { name: "Add to my board" })).toBeVisible();
    await page.locator("main > nav").getByRole("link").click();
    await expect(page.getByRole("heading", { name: "0 businesses" })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("link", { name: "Backlog", exact: true }).click();
    await expect(row).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  } finally {
    await pool.query("DELETE FROM prospects WHERE id=$1 AND name=$2", [id, name]);
    await pool.query(
      "DELETE FROM prospect_image_files f WHERE f.catalogue_id='business' AND f.sha256=$1 AND NOT EXISTS(SELECT 1 FROM prospect_image_refs r WHERE r.catalogue_id=f.catalogue_id AND r.sha256=f.sha256)",
      [hash],
    );
    await pool.end();
  }
});
