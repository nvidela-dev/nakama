import { checkPhoneLayouts, openVisibleControl } from "./mobile-workspaces";
import { test, expect } from "@playwright/test";
import { clerk } from "@clerk/testing/playwright";
import { jobDate } from "../src/features/jobs/model";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
test("owner can pursue a lead, record an interview and send it back to the backlog with history", async ({
  page,
  browser,
}) => {
  test.skip(
    !process.env.JOBS_DATABASE_URL ||
      new URL(process.env.JOBS_DATABASE_URL).hostname !== "127.0.0.1",
    "Uses a disposable local jobs database.",
  );
  page.setDefaultTimeout(15_000);
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: process.env.NAKAMA_ADMIN_EMAIL! });
  const ownerId = await page.evaluate(
    () => (window as unknown as { Clerk: { user: { id: string } } }).Clerk.user.id,
  );
  const db = new Client({ connectionString: process.env.JOBS_DATABASE_URL });
  await db.connect();
  try {
    await db.query(
      "INSERT INTO nakama_jobs.resume_profiles(owner_id,skills) VALUES ($1,ARRAY['React']) ON CONFLICT DO NOTHING",
      [ownerId],
    );
  } finally {
    await db.end();
  }
  await page.getByRole("link", { name: "Job Search" }).click();
  await expect(page.getByRole("table", { name: "Leads backlog" })).toBeVisible();
  const headers = page.getByRole("columnheader");
  await expect(headers.last()).toHaveAccessibleName("My board");
  const matchHeader = headers.nth(0);
  const dateHeader = headers.nth(1);
  for (const name of ["Date posted", "Role", "Company"]) {
    await expect(page.getByRole("columnheader", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole("columnheader", { name: "Relevance", exact: true })).toHaveCount(0);
  await expect(matchHeader).toHaveAccessibleName("Résumé match");
  await expect(dateHeader).toHaveAccessibleName("Date found");
  await expect(dateHeader).toHaveAttribute("aria-sort", "descending");
  await dateHeader.getByRole("link").click();
  await expect(dateHeader).toHaveAttribute("aria-sort", "ascending");
  await matchHeader.getByRole("link").click();
  await expect(matchHeader).toHaveAttribute("aria-sort", "descending");
  await matchHeader.getByRole("link").click();
  await expect(matchHeader).toHaveAttribute("aria-sort", "ascending");
  await dateHeader.getByRole("link").click();
  await expect(dateHeader).toHaveAttribute("aria-sort", "descending");
  const toolbar = page.getByRole("group", { name: "Job actions" });
  await toolbar.getByRole("button", { name: "Add job lead", exact: true }).click();
  await expect(toolbar.getByRole("dialog", { name: "Add job lead" })).toBeVisible();
  const role = "QA role " + randomUUID();
  await page.getByLabel("Company", { exact: true }).fill("Example Labs");
  await page.getByLabel("Role title").fill(role);
  const twoWeeksAgo = new Date(jobDate() + "T00:00:00Z");
  twoWeeksAgo.setUTCDate(twoWeeksAgo.getUTCDate() - 14);
  const foundDate = twoWeeksAgo.toISOString().slice(0, 10);
  await page.getByLabel("Date found", { exact: true }).fill(foundDate);
  const hostname = "job-boards.example.invalid";
  const url = `https://${hostname}/careers/${randomUUID()}`;
  await page.getByLabel("Source URL").fill(url);
  await page.getByLabel("Skills listed for the role").fill("React and Rust");
  await page.getByRole("button", { name: "Save lead" }).click();
  await expect(page.getByRole("heading", { name: role })).toBeVisible();
  await expect(page.getByText(foundDate, { exact: true })).toBeVisible();
  await page.goto("/jobs");
  await page.evaluate(() => document.body.setAttribute("data-jobs-document", "same-document"));
  const search = page.getByRole("searchbox", { name: "Search roles" });
  await search.fill("No matching fixture " + randomUUID());
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByText("No matching leads.")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-jobs-document", "same-document");
  await page.goBack();
  await expect(search).toHaveValue("");
  await page.goForward();
  await expect(page.getByText("No matching leads.")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(search).toHaveValue("");
  await page.getByRole("combobox", { name: "Found", exact: true }).selectOption("2");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await page.waitForURL((url) => url.searchParams.get("found") === "2");
  const group = page
    .locator("tbody")
    .filter({ has: page.getByRole("rowheader", { name: "2 weeks ago" }) });
  await expect(group.getByRole("link", { name: role })).toBeVisible();
  await expect(group.locator("time").filter({ hasText: foundDate }).first()).toBeVisible();
  const row = group.getByRole("row").filter({ has: page.getByRole("link", { name: role }) });
  await expect(row.getByRole("cell").nth(2)).toHaveText("—");
  await expect(row.getByRole("cell").nth(3)).toContainText(role);
  await expect(row.getByRole("cell").nth(4)).toHaveText("Example Labs");
  const source = row.getByRole("link", { name: hostname, exact: true });
  await expect(source).toHaveAttribute("href", url);
  await expect(source).toHaveAttribute("title", hostname);
  const sourceText = source.getByText(hostname, { exact: true });
  await expect(sourceText).toHaveCSS("white-space", "nowrap");
  await expect(sourceText).toHaveCSS("text-overflow", "ellipsis");
  const score = row.getByRole("meter", { name: "Résumé match" });
  await expect(score).toHaveAttribute("aria-valuenow", "50");
  await expect(score).toHaveAttribute("aria-valuetext", "1 of 2 listed skills");
  const count = row.getByText("1/2", { exact: true });
  await expect(count).toBeVisible();
  const percentBox = (await row.getByText("50%", { exact: true }).boundingBox())!;
  const barBox = (await score.boundingBox())!;
  const countBox = (await count.boundingBox())!;
  const summary = row.locator("summary");
  const summaryBox = (await summary.boundingBox())!;
  expect(summaryBox.height).toBeLessThan(percentBox.height * 1.5);
  expect(percentBox.x).toBeGreaterThanOrEqual(barBox.x + barBox.width);
  expect(countBox.x).toBeGreaterThanOrEqual(percentBox.x + percentBox.width);
  expect(countBox.x + countBox.width).toBeLessThanOrEqual(summaryBox.x + summaryBox.width);
  expect(Math.abs(countBox.y + countBox.height / 2 - barBox.y - barBox.height / 2)).toBeLessThan(2);
  await summary.click();
  await expect(row.getByText("On your résumé", { exact: true })).toBeVisible();
  await expect(row.getByText("Rust", { exact: true })).toBeVisible();
  await matchHeader.getByRole("link").click();
  await expect(matchHeader).toHaveAttribute("aria-sort", "descending");
  await expect(page.getByRole("rowheader")).toHaveCount(0);
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/sort=match/);
  await expect(page.getByLabel("Found", { exact: true })).toHaveValue("2");
  const jobRow = page.getByRole("row").filter({ has: page.getByRole("link", { name: role }) });
  const hand = jobRow
    .getByRole("cell")
    .last()
    .getByRole("button", { name: "Add to my board", exact: true });
  await expect(hand.locator(".lucide-hand")).toBeVisible();
  await hand.click();
  const selected = jobRow.getByRole("button", { name: "On my board", exact: true });
  await expect(selected.locator(".lucide-hand-grab")).toBeVisible();
  await expect(selected).toBeDisabled();
  await page.getByRole("link", { name: role }).click();
  await expect(page.getByRole("heading", { name: role })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create private Linear task" })).toHaveCount(0);
  await expect(page.getByLabel("Board stage")).toHaveValue("pursuing");
  await page.getByLabel("Next action").fill("Practice joins");
  await page.getByLabel("Follow-up date").fill("2026-12-03");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true }).first()).toBeVisible();
  await page.getByLabel("Event", { exact: true }).selectOption("interview");
  await page.getByLabel("Interview type").fill("Technical");
  await page.getByLabel("Round outcome").fill("Finished");
  await page.getByLabel("How did it go? (1–10)").fill("8");
  await page.getByLabel("What happened?").fill("Completed technical interview");
  await page.getByLabel("What to practice or do differently").fill("Explain the execution plan");
  await page.getByRole("button", { name: "Record event" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Completed technical interview" }),
  ).toBeVisible();
  await page.goto("/jobs?view=board");
  await page.getByRole("link", { name: role }).click();
  await expect(page.getByLabel("Next action")).toHaveValue("Practice joins");
  const rolePath = page.url();
  await page.getByLabel("Board stage").selectOption("rejected");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByLabel("Board stage")).toHaveValue("rejected");
  await expect(page).toHaveURL(rolePath);
  await page.goto("/jobs?view=board");
  await expect(page.getByRole("link", { name: role })).toHaveCount(0);
  await page.getByRole("link", { name: "Finished Processes" }).click();
  await expect(page.getByRole("link", { name: "Finished Processes" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await page.getByLabel("Outcome", { exact: true }).selectOption("rejected");
  await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page).toHaveURL(/view=finished.*stage=rejected/);
  await page.getByRole("link", { name: role, exact: false }).click();
  await expect(page.getByRole("heading", { name: role, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Jobs and interviews/ })).toHaveAttribute(
    "href",
    "/jobs?view=finished&stage=rejected",
  );
  await page.getByLabel("Board stage").selectOption("pursuing");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByLabel("Board stage")).toHaveValue("pursuing");
  await expect(page).toHaveURL(/view=finished.*role=/);
  await page.getByRole("link", { name: /Jobs and interviews/ }).click();
  await expect(page.getByRole("link", { name: role, exact: false })).toHaveCount(0);
  await page.goto(rolePath);

  await expect(page.getByText("Explain the execution plan", { exact: false }).last()).toBeVisible();
  await page.getByLabel("Board stage").selectOption("");
  await page.getByRole("button", { name: "Save plan", exact: true }).click();
  await expect(page.getByRole("button", { name: "Move to Pursuing" })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Completed technical interview" }),
  ).toBeVisible();
  const outsider = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    const other = await outsider.newPage();
    await other.goto(page.url());
    await expect(other.getByRole("heading", { name: role })).toHaveCount(0);
    await other.goto("/");
    await clerk.signIn({
      page: other,
      emailAddress: process.env.E2E_FRIEND_EMAIL || "nakama-friend+clerk_test@example.com",
    });
    await other.goto(page.url());
    await expect(other.getByRole("heading", { name: role })).toHaveCount(0);
    await expect(other.getByRole("link", { name: "Job Search", exact: true })).toHaveCount(0);
    await expect(other.getByText("Completed technical interview", { exact: true })).toHaveCount(0);
    await other.goto("/jobs?view=heuristics");
    await expect(other.getByRole("heading", { name: "Job Search Heuristics" })).toHaveCount(0);
    await expect(other.getByRole("heading", { name: "Jobs seen" })).toHaveCount(0);
  } finally {
    await outsider.close();
  }
  await page.goto("/jobs");
  await checkPhoneLayouts(page, async (t) => {
    const input = page.getByRole("searchbox", { name: t("Search roles") });
    await input.fill(role);
    await page.getByRole("button", { name: t("Apply filters") }).click();
    const leads = page.getByRole("region", { name: t("Leads backlog") });
    await openVisibleControl(
      page,
      leads
        .getByRole("navigation", { name: t("Sort leads") })
        .getByRole("link", { name: new RegExp(t("Date found")) }),
    );
    await openVisibleControl(page, leads.getByRole("link", { name: new RegExp(role) }));
    await expect(page.getByRole("heading", { name: role, exact: true })).toBeVisible();
    await page.goBack();
    await expect(input).toHaveValue(role);
    await expect(leads.getByRole("link", { name: new RegExp(role) })).toBeVisible();
    await page.getByRole("link", { name: t("Job Search Heuristics") }).click();
    await expect(page.getByRole("heading", { name: t("Job Search Heuristics") })).toBeVisible();
    await page.getByRole("button", { name: /Date filters|Filtros de fecha/ }).click();
    await expect(page.locator('input[name="from"]')).toHaveValue("2026-11-02");
    await expect(page.locator('input[name="to"]')).toHaveAttribute("min", "2026-11-02");
    await page.getByLabel(t("From date"), { exact: true }).fill(foundDate);
    await page.getByLabel(t("Through date"), { exact: true }).fill(foundDate);
    await page.getByRole("button", { name: t("Apply date range") }).click();
    await expect(page).toHaveURL(/view=heuristics.*from=/);
    const viewData = page.getByRole("button", {
      name: /View chart data as a table|Ver los datos en una tabla/,
    });
    await viewData.click();
    await expect(page.getByRole("dialog").getByRole("table")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(viewData).toBeFocused();
    await expect(page.getByRole("link", { name: t("Job Search Heuristics") })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await page.getByRole("link", { name: t("Leads backlog") }).click();
    await expect(page.getByRole("region", { name: t("Leads backlog") })).toBeVisible();
  });
});
