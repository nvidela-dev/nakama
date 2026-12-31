import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
// Playwright runs the accessibility scan after each interaction; disable the competing automatic scan for these story URLs.
async function story(page: import("@playwright/test").Page, id: string) {
  await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true`);
  await page.locator("#storybook-root").waitFor();
}
for (const theme of ["day", "night"]) {
  test(`board hand closes and shades after keyboard activation in ${theme}`, async ({ page }) => {
    await page.goto(
      `/iframe.html?id=ui-board-hand--interactive&viewMode=story&globals=theme:${theme}`,
    );
    const add = page.getByRole("button", { name: "Add to my board", exact: true });
    await expect(add.locator(".lucide-hand")).toBeVisible();
    await expect(add).toBeEnabled();
    const openTint = await add.evaluate((button) => getComputedStyle(button).backgroundColor);
    await add.press("Enter");
    const added = page.getByRole("button", { name: "On my board", exact: true });
    await expect(added.locator(".lucide-hand-grab")).toBeVisible();
    await expect(added).toBeDisabled();
    await expect(added).not.toHaveCSS("background-color", openTint);
  });
}
test("dialog traps focus, closes with Escape and restores its trigger", async ({ page }) => {
  await story(page, "ui-dialog--interactive");
  const trigger = page.getByRole("button", { name: "Open dialog" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Create a project" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Project name")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("button", { name: "Close dialog" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});
for (const width of [320, 1440]) {
  test(`comments open in a right-side drawer, retain drafts and restore focus at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 760 });
    await story(page, "collaboration-discussion-drawer--stage");
    const open = page.getByRole("button", { name: "Open comments" });
    const drawer = page.getByRole("dialog", { name: "Comments · Game concept" });
    await expect(drawer).toBeHidden();
    await open.click();
    await expect(drawer).toBeVisible();
    const bounds = (await drawer.boundingBox())!;
    expect(Math.abs(bounds.x + bounds.width - width)).toBeLessThan(1);
    expect(bounds.height).toBe(760);
    expect(bounds.width).toBeLessThanOrEqual(width);
    await expect(drawer.getByRole("button", { name: "Close comments" })).toBeFocused();
    await drawer.getByLabel("Add a comment").fill("Unsent idea");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
    await open.click();
    await expect(drawer.getByLabel("Add a comment")).toHaveValue("Unsent idea");
    const a11y = await new AxeBuilder({ page }).include("dialog[open]").analyze();
    expect(a11y.violations).toEqual([]);
  });
}

test("a comment notification opens the drawer at the referenced comment", async ({ page }) => {
  await story(page, "collaboration-discussion-drawer--notification");
  const drawer = page.getByRole("dialog", { name: "Comments · Core loop" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByText("Earlier comment")).toBeInViewport();
});

test("the pending spinner keeps the button's accessible name", async ({ page }) => {
  await story(page, "ui-button--pending");
  const save = page.getByRole("button", { name: "Saving…", exact: true });
  await expect(save).toBeDisabled();
  await expect(save).toHaveAttribute("aria-busy", "true");
});

test("tab keyboard navigation preserves drafts in inactive panels", async ({ page }) => {
  await story(page, "ui-tabs--persistent-panels");
  await page.getByLabel("Draft").fill("Keep this draft");
  await page.getByRole("tab", { name: "Project flow" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "To-do" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tabpanel")).toContainText("Plan the next small step.");
  await page.keyboard.press("Home");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Draft")).toHaveValue("Keep this draft");
});
for (const theme of ["day", "night"]) {
  test(`selected workspace tabs and flow links remain readable in ${theme}`, async ({ page }) => {
    const globals = `globals=a11y.manual:!true;theme:${theme}`;
    await page.setViewportSize({ width: 390, height: 850 });
    await page.goto(`/iframe.html?id=ui-tabs--persistent-panels&viewMode=story&${globals}`);
    const active = page.getByRole("tab", { name: "Project flow" });
    await expect(active).toHaveAttribute("aria-selected", "true");
    await expect(active).toHaveCSS("font-size", "13px");
    expect((await active.boundingBox())!.height).toBeLessThanOrEqual(36);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const tabColors = await active.evaluate((node) => ({
      text: getComputedStyle(node).color,
      bar: getComputedStyle(document.querySelector(".ant-tabs-ink-bar")!).backgroundColor,
    }));
    expect(tabColors.text).toBe(theme === "night" ? "rgb(172, 193, 205)" : "rgb(64, 88, 105)");
    expect(tabColors.bar).toBe(tabColors.text);

    await page.goto(`/iframe.html?id=guidance-flow-tables--register&viewMode=story&${globals}`);
    const stages = page.getByRole("table", { name: "Project stages" });
    const first = stages.getByRole("link").first();
    await expect(first).toHaveCSS("text-decoration-line", "underline");
    await expect(first).toHaveCSS(
      "color",
      theme === "night" ? "rgb(250, 250, 250)" : "rgb(20, 20, 20)",
    );
    await first.focus();
    await expect(first).toHaveCSS("outline-width", "2px");
    const bar = stages.getByRole("progressbar").first();
    await expect(bar).toHaveAttribute("value", "1");
    await expect(bar).toHaveCSS("height", "8px");
    await expect(stages.getByRole("progressbar").last()).toHaveAttribute("value", "0");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  });
}

test("stages expand in place, preserve the inline draft, and keep the right sidebar", async ({
  page,
}) => {
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await story(page, "guidance-flow-tables--inline-stages");
    const initialUrl = page.url();
    const work = page.getByRole("region", { name: "Exploration work" });
    const sidebar = page.getByRole("complementary", { name: "Project sidebar" });
    const stages = work.getByRole("table", { name: "Project stages" });
    const buttons = stages.locator("tr[data-stage] button[aria-expanded]");
    const first = buttons.first();
    const second = buttons.nth(1);
    await expect(first).toHaveAttribute("aria-expanded", "true");
    const answer = work.getByLabel("Your answer");
    await answer.fill("Unsaved draft");
    await second.click();
    await expect(second).toHaveAttribute("aria-expanded", "true");
    await expect(work.getByRole("table", { name: "Questions and answers" })).toHaveCount(2);
    await first.click();
    await expect(answer).toBeHidden();
    await first.click();
    await expect(answer).toHaveValue("Unsaved draft");
    await expect(page).toHaveURL(initialUrl);
    const card = (await work.boundingBox())!;
    const side = (await sidebar.boundingBox())!;
    if (width > 768) {
      expect(Math.abs(card.y - side.y)).toBeLessThan(1);
      expect(Math.abs(card.y + card.height - side.y - side.height)).toBeLessThan(1);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});

for (const [register, headers] of [
  ["explorations", [4, 6]],
  ["consultancy", [2, 5]],
  ["jobs", [0, 9]],
] as const) {
  test(`${register} uses its real column layout while loading, without a visible page title`, async ({
    page,
  }) => {
    for (const [index, width] of [320, 1440].entries()) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await story(page, `ui-register-loading--${register}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveClass("sr-only");
      await expect(page.getByRole("status")).toHaveClass("sr-only");
      const skeleton = page.locator("[data-register-skeleton]");
      const cells = skeleton.locator("th:visible");
      await expect(cells).toHaveCount(headers[index]!);
      await expect(skeleton.locator(".ant-skeleton-node:visible").first()).toBeVisible();
      await expect(skeleton.locator(".ant-skeleton-node:visible").first()).toHaveCSS(
        "height",
        "14px",
      );
      await expect(skeleton.locator("a, button, [tabindex='0']")).toHaveCount(0);
      const bodyWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(bodyWidth, `${register} at ${width}px`).toBeLessThanOrEqual(width);
    }
  });
}

test("workspace table frames apply common header and body padding", async ({ page }) => {
  for (const width of [320, 1200]) {
    await page.setViewportSize({ width, height: 720 });
    await story(page, "guidance-flow-tables--milestone-completion");
    const table = page.getByRole("table", { name: "Milestone totals" });
    for (const cell of [
      table.getByRole("columnheader").first(),
      table.getByRole("rowheader").first(),
      table.getByRole("cell").first(),
    ]) {
      await expect(cell).toHaveCSS("padding-top", "8px");
      await expect(cell).toHaveCSS("padding-left", width === 320 ? "8px" : "12px");
    }
  }
});

test("milestone progress distinguishes partial, zero, and no milestones", async ({ page }) => {
  await story(page, "guidance-flow-tables--milestone-completion");
  const table = page.getByRole("table", { name: "Milestone totals" });
  const completed = table.getByRole("progressbar", { name: "Completed milestones", exact: true });
  await expect(completed).toHaveAttribute("value", "1");
  await expect(completed).toHaveAttribute("max", "3");
  await expect(table.getByText("33%", { exact: true })).toBeVisible();
  await expect(table.getByRole("progressbar", { name: "Not started milestones" })).toHaveAttribute(
    "value",
    "0",
  );
  await expect(table.getByRole("progressbar")).toHaveCount(2);
  await expect(table.getByText("No milestones", { exact: true })).toHaveClass("sr-only");
});

for (const id of [
  "ui-button--primary",
  "ui-button--pending",
  "ui-form-controls--fields",
  "ui-form-controls--invalid",
  "ui-feedback-and-surfaces--empty",
  "ui-feedback-and-surfaces--error",
  "ui-loading--skeleton",
  "ui-loading--cards",
  "ui-loading--workspace",
  "ui-loading--compact",
  "ui-loading--map-skeleton",
  "ui-progress-marker--partial",
  "ui-markdown--document",
  "features-guided-flows-type-picker--selectable",
  "features-projects-project-timeline--compact-cards",
]) {
  test(`no serious accessibility violations: ${id}`, async ({ page }) => {
    await story(page, id);
    await page.locator("#storybook-root").locator("> *").first().waitFor();
    const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
    expect(
      results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
    ).toEqual([]);
  });
}
test("the workflow picker stays compact on a phone and supports Spanish", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    "/iframe.html?id=features-guided-flows-type-picker--selectable&viewMode=story&globals=a11y.manual:!true;locale:es;density:compact",
  );
  await expect(page.getByRole("button", { name: /Investigación/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("progress fill remains concentric", async ({ page }) => {
  await story(page, "ui-progress-marker--partial");
  const offsets = await page.locator(".progress-marker").evaluate((element) => {
    const outer = element.getBoundingClientRect();
    const fill = element.querySelector(".progress-marker-fill")!.getBoundingClientRect();
    return {
      x: fill.left + fill.width / 2 - outer.left - outer.width / 2,
      y: fill.top + fill.height / 2 - outer.top - outer.height / 2,
    };
  });
  expect(Math.abs(offsets.x)).toBeLessThan(0.1);
  expect(Math.abs(offsets.y)).toBeLessThan(0.1);
});

test("conversation actions open by keyboard, dismiss with Escape/outside click and close after selection", async ({
  page,
}) => {
  await story(page, "collaboration-conversation--messages");
  const trigger = page.getByRole("button", { name: "Comment actions", exact: true });
  const edit = page.getByRole("button", { name: "Edit comment", exact: true });
  await expect(edit).not.toBeVisible();
  await trigger.focus();
  await page.keyboard.press("Enter");
  await expect(edit).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(edit).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(edit).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole("heading", { name: "Discussion", exact: true }).click();
  await expect(edit).not.toBeVisible();
  await trigger.click();
  await edit.click();
  await expect(page.getByRole("status")).toHaveText("Edit comment");
  await expect(edit).not.toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  }
  const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
  expect(
    results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
  ).toEqual([]);
});

for (const example of ["stacked", "with-direction"]) {
  test(`answer uses the full width with status underneath: ${example}`, async ({ page }) => {
    await story(page, `features-guided-flows-answer-fields--${example}`);
    const answer = page.getByRole("textbox", { name: "Your answer, learning, or uncertainty" });
    await expect(answer).toBeEnabled();
    await answer.fill("Keep this answer while resizing");
    for (const density of ["compact", "comfortable"]) {
      await page.evaluate((value) => {
        document.documentElement.dataset.density = value;
      }, density);
      for (const width of [390, 1024, 1280, 1440, 1900]) {
        await page.setViewportSize({ width, height: 900 });
        for (const panelWidth of [260, 560]) {
          await page.locator(".answer-panel").evaluate((element, value) => {
            (element as HTMLElement).style.width = `${value}px`;
            (element as HTMLElement).style.maxWidth = "100%";
          }, panelWidth);
          const form = await page.locator(".answer-form").boundingBox();
          const area = await answer.boundingBox();
          const status = await page
            .getByLabel("Where does this stand?", { exact: true })
            .boundingBox();
          expect(area!.width).toBeGreaterThanOrEqual(form!.width - 2);
          expect(status!.y).toBeGreaterThan(area!.y + area!.height);
          expect(status!.width).toBeLessThanOrEqual(form!.width + 1);
          await expect(answer).toHaveValue("Keep this answer while resizing");
          expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
            false,
          );
        }
      }
    }
  });
}

test("chat reference picker searches, recovers from errors, inserts named links and dismisses with Escape", async ({
  page,
}) => {
  await story(page, "collaboration-reference-picker--search-and-insert");
  const trigger = page.getByRole("button", { name: "Link a project or artifact", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Link a project or artifact", exact: true });
  const search = dialog.getByLabel("Search projects and artifacts");
  await expect(search).toBeFocused();
  await expect(dialog.getByRole("button", { name: /Example project Project/ })).toBeVisible();
  await search.fill("error");
  await expect(dialog.getByRole("alert")).toHaveText("Could not load references.");
  await dialog.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Could not load references.");
  await search.fill("no-match");
  await expect(dialog).toContainText("No matching projects or artifacts.");
  await search.fill("design");
  await expect(dialog.getByRole("button", { name: /Example project Project/ })).toHaveCount(0);
  await dialog.getByRole("button", { name: /Design draft Artifact/ }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".comment-body")).toContainText("Keep this draft.");
  await expect(page.getByRole("link", { name: "Design draft", exact: true })).toHaveAttribute(
    "href",
    "/projects/00000000-0000-4000-8000-000000000001/artifacts/00000000-0000-4000-8000-000000000002",
  );
  await page.setViewportSize({ width: 390, height: 700 });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Example project Project/ })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  const accessibility = await new AxeBuilder({ page }).include("#storybook-root").analyze();
  expect(
    accessibility.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
  ).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
});

test("the real chat composer inserts a reference at the selected text and retains a rejected over-limit draft", async ({
  page,
}) => {
  await story(page, "collaboration-reference-picker--composer");
  const draft = page.getByRole("textbox", { name: "Add a comment", exact: true });
  await expect(draft).toBeEnabled();
  await draft.fill("Before selected after");
  await draft.evaluate((element) => {
    (element as HTMLTextAreaElement).setSelectionRange(7, 15);
  });
  const open = page.getByRole("button", { name: "Link a project or artifact", exact: true });
  await open.click();
  await page.getByRole("dialog").getByLabel("Search projects and artifacts").press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(draft).toHaveValue("Before selected after");
  await page.getByRole("button", { name: /Design draft Artifact/ }).click();
  await expect(draft).toHaveValue(
    "Before [Design draft](/projects/00000000-0000-4000-8000-000000000001/artifacts/00000000-0000-4000-8000-000000000002) after",
  );
  await expect(draft).toBeFocused();
  await page.getByRole("button", { name: "Post comment", exact: true }).click();
  await expect(page.getByRole("link", { name: "Design draft", exact: true })).toBeVisible();
  await expect(draft).toHaveValue("");
  await draft.fill("x".repeat(3999));
  await open.click();
  await page.getByRole("button", { name: /Design draft Artifact/ }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "This link would exceed the comment limit. Shorten your draft first.",
  );
  await expect(draft).toHaveValue("x".repeat(3999));
  await page.setViewportSize({ width: 390, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("loading skeletons render animated bones and respect reduced motion", async ({ page }) => {
  await story(page, "ui-loading--cards");
  const status = page.getByRole("status");
  await expect(status).toHaveAttribute("aria-busy", "true");
  await expect(status).toHaveText("Loading projects…");
  await expect(page.locator(".loading-placeholder")).toHaveCount(4);
  const boneCount = await page.locator(".loading-bone").count();
  expect(boneCount).toBeGreaterThanOrEqual(44);
  const animationName = await page
    .locator(".loading-bone")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe("pulse");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedAnimationName = await page
    .locator(".loading-bone")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(reducedAnimationName).toBe("none");
});

test("project cards show readable concentric progress with centered connectors", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await story(page, "features-projects-project-timeline--compact-cards");
  const metrics = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll(".project-card"));
    const card = cards[0]!;
    const placeholderCard = cards[1]!;
    const title = card.querySelector("h3")!;
    const firstItem = card.querySelector(".project-timeline li")!;
    const marker = firstItem.querySelector(".timeline-marker")!;
    const connector = getComputedStyle(firstItem.querySelector(".timeline-connector")!);
    const markerBox = marker.getBoundingClientRect();
    const itemBox = firstItem.getBoundingClientRect();
    const connectorCenterY =
      itemBox.top + parseFloat(connector.top) + parseFloat(connector.height) / 2;
    const markerCenterY = markerBox.top + markerBox.height / 2;
    return {
      cardHeight: card.getBoundingClientRect().height,
      placeholderHeight: placeholderCard
        .querySelector(".project-card-link")!
        .getBoundingClientRect().height,
      titleFontSize: parseFloat(getComputedStyle(title).fontSize),
      markerWidth: markerBox.width,
      markerHeight: markerBox.height,
      centerDeltaY: Math.abs(connectorCenterY - markerCenterY),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  expect(metrics.markerWidth).toBe(26);
  expect(metrics.markerHeight).toBe(26);
  expect(metrics.centerDeltaY).toBeLessThanOrEqual(0.5);
  expect(metrics.titleFontSize).toBeGreaterThanOrEqual(15);
  expect(metrics.cardHeight).toBeGreaterThanOrEqual(100);
  expect(metrics.cardHeight).toBeLessThan(160);
  expect(metrics.placeholderHeight).toBeLessThan(130);
  expect(metrics.overflow).toBe(false);

  const fills = await page
    .locator(".project-card")
    .first()
    .locator(".timeline-marker")
    .evaluateAll((markers) =>
      markers.map((marker) => {
        const style = getComputedStyle(marker);
        const fill = getComputedStyle(marker.querySelector(".progress-marker-fill")!);
        return {
          width: parseFloat(fill.width),
          available: marker.clientWidth,
          border: parseFloat(style.borderLeftWidth),
        };
      }),
    );
  expect(fills[0]!.width).toBeCloseTo(fills[0]!.available * 0.4, 0);
  expect(fills[0]!.width).toBeGreaterThanOrEqual(8);
  expect(fills[1]!.width).toBeCloseTo(fills[1]!.available, 0);
  expect(fills[2]!.width).toBe(0);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("project card actions stay hidden behind a chevron until opened", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await story(page, "features-projects-project-timeline--compact-cards");
  const card = page.locator(".project-card").first();
  const trigger = card.getByRole("button", { name: "Project actions", exact: true });
  const edit = card.getByRole("button", { name: "Edit project", exact: true });
  await expect(edit).not.toBeVisible();
  await expect(card.getByRole("button", { name: "Delete project", exact: true })).not.toBeVisible();
  await trigger.click();
  await expect(edit).toBeVisible();
  const [menu, nextCard] = await Promise.all([
    card.locator(".ui-action-menu-items").boundingBox(),
    page.locator(".project-card").nth(1).boundingBox(),
  ]);
  expect(menu!.width).toBeGreaterThan(100);
  expect(nextCard).not.toBeNull();
  const topElement = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest(".ui-action-menu-items") !== null,
    { x: menu!.x + menu!.width / 2, y: menu!.y + menu!.height - 4 },
  );
  expect(topElement).toBe(true);
  await page.keyboard.press("Escape");
  await expect(edit).not.toBeVisible();
  await expect(trigger).toBeFocused();
  const title = await card.locator("h3").evaluate((el) => {
    const style = getComputedStyle(el);
    return { top: parseFloat(style.paddingTop), size: parseFloat(style.fontSize) };
  });
  expect(title.top).toBeGreaterThanOrEqual(4);
  expect(title.size).toBeGreaterThanOrEqual(15);
  expect(title.size).toBeLessThanOrEqual(16);
});

for (const id of [
  "ui-button--primary",
  "ui-form-controls--fields",
  "ui-feedback-and-surfaces--error",
  "ui-markdown--document",
  "features-guided-flows-type-picker--selectable",
  "features-projects-project-timeline--compact-cards",
]) {
  test(`Daylight palette has no serious accessibility violations: ${id}`, async ({ page }) => {
    await page.goto(`/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true;theme:day`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "day");
    const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
    expect(
      results.violations.filter((entry) => ["serious", "critical"].includes(entry.impact ?? "")),
    ).toEqual([]);
  });
}

for (const width of [390, 1440]) {
  test(`project setup preserves drafts after dismissal and rejected creation at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await story(page, "features-projects-project-setup--draft");
    const trigger = page.getByRole("button", { name: "Open setup" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "New project" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Choose later", exact: true }).click();
    await dialog.getByRole("button", { name: "Continue", exact: true }).click();
    await dialog.getByLabel("Project name", { exact: true }).fill("Synthetic draft");
    await dialog.getByLabel("Description", { exact: true }).fill("No external writes");
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(dialog.getByLabel("Project name", { exact: true })).toHaveValue("Synthetic draft");
    await dialog.getByRole("button", { name: "Create project", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Preview only: your draft is still here.");
    await expect(dialog.getByLabel("Description", { exact: true })).toHaveValue(
      "No external writes",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  });
}

test("experiment lab preserves a review draft after a failed save and fits a phone", async ({
  page,
}) => {
  await story(page, "features-experiments-lab--evidence-review");
  await page
    .getByRole("button", {
      name: "Can a shorter form help participants finish without assistance?",
    })
    .click();
  await page.getByText("Review claim against evidence", { exact: true }).click();
  const rationale = page.getByLabel("Rationale, scope and remaining uncertainty", { exact: true });
  await rationale.fill("Three of five falls below the success criterion.");
  await page.getByRole("button", { name: "Record review", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Preview only");
  await expect(rationale).toHaveValue("Three of five falls below the success criterion.");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
  expect(
    results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
  ).toEqual([]);
});
test("experiment lab starts with three required fields and exposes optional detail progressively", async ({
  page,
}) => {
  await story(page, "features-experiments-lab--empty");
  await page.getByRole("button", { name: "New experiment" }).click();
  await expect(page.getByLabel("Baseline (if known)", { exact: true })).toBeHidden();
  await page
    .getByLabel("Claim · what do you want to learn?", { exact: true })
    .fill("A shorter form helps");
  await page
    .getByLabel("Method · how will you test it?", { exact: true })
    .fill("Observe a prototype");
  await page
    .getByLabel("Success criteria · what would count?", { exact: true })
    .fill("Four finish independently");
  await page.getByRole("button", { name: "Create experiment", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Preview only");
  await expect(page.getByLabel("Claim · what do you want to learn?", { exact: true })).toHaveValue(
    "A shorter form helps",
  );
  await expect(page.getByLabel("Owner / responsible person", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Baseline (if known)", { exact: true })).toHaveCount(0);
});
test("experiment lab flags changed context and previews an explicitly scoped brief", async ({
  page,
}) => {
  await story(page, "features-experiments-lab--changed-context");
  await page
    .getByRole("button", {
      name: "Can a shorter form help participants finish without assistance?",
    })
    .click();
  await expect(
    page.getByText("Context changed · reconcile before accepting results or recording a review.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByText("Scoped agent brief", { exact: true }).click();
  await page.getByRole("button", { name: "Preview brief", exact: true }).click();
  await expect(page.getByLabel("Scoped brief", { exact: true })).toHaveValue(
    "Synthetic scoped brief. External execution only.",
  );
});

test("testing an existing idea opens an editable claim without inventing a method or criterion", async ({
  page,
}) => {
  await story(page, "features-experiments-lab--from-idea");
  const capture = page.getByRole("heading", { name: "Plan an experiment" }).locator("..");
  await expect(capture).toBeVisible();
  await expect(capture.locator('textarea[name="claim"]')).toHaveValue(
    "A shorter setup could help a new user finish independently.",
  );
  await expect(capture.locator('textarea[name="method"]')).toHaveValue("");
  await expect(capture.locator('textarea[name="criteria"]')).toHaveValue("");
  await expect(
    capture.getByText("Which user outcome or recurring-value assumption needs a test?"),
  ).toBeVisible();
  await capture.locator('textarea[name="claim"]').fill("Edited claim");
  await capture.locator('textarea[name="method"]').fill("Observe five sessions");
  await capture.locator('textarea[name="criteria"]').fill("Four complete independently");
  await page.getByRole("button", { name: "Create experiment", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Draft retained");
  await expect(capture.locator('textarea[name="claim"]')).toHaveValue("Edited claim");
});

test("workspace sidebar supports keyboard disclosure and retains form input", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await story(page, "ui-workspace-layout--project");
  const input = page.getByLabel("Email address");
  await input.fill("crew@example.com");
  await page.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(input).toBeHidden();
  await page.keyboard.press("Space");
  await expect(input).toHaveValue("crew@example.com");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("milestone edits cannot be dismissed or changed while saving and failures retain the draft", async ({
  page,
}) => {
  await story(page, "features-tasks-milestone-board--failed-save");
  await page.getByRole("button", { name: "New milestone", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New milestone", exact: true });
  await dialog.getByLabel("Milestone title", { exact: true }).fill("Keep this draft");
  await dialog.getByRole("button", { name: "Save milestone", exact: true }).click();
  await expect(dialog.getByLabel("Milestone title", { exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("Your draft is still here.");
  await expect(dialog.getByLabel("Milestone title", { exact: true })).toHaveValue(
    "Keep this draft",
  );
  await expect(page.getByTestId("operation-count")).toHaveText("1");
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeEnabled();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "New milestone", exact: true })).toBeFocused();
});

for (const action of [
  "Complete milestone",
  "Archive milestone",
  "Delete milestone and keep tasks",
]) {
  test(`failed ${action} preserves the management dialog and reports the error`, async ({
    page,
  }) => {
    await story(page, "features-tasks-milestone-board--failed-save");
    await page
      .getByRole("combobox", { name: "Milestone board", exact: true })
      .selectOption("sprint");
    await page.getByRole("button", { name: "Manage milestone", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Manage milestone", exact: true });
    await dialog.getByRole("button", { name: action, exact: true }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("Your draft is still here.");
    await expect(page.getByTestId("operation-count")).toHaveText("1");
    await expect(page.getByTestId("last-operation")).toHaveText(
      action.startsWith("Delete") ? "milestone-delete:7" : "milestone-edit:7",
    );
  });
}

test("card moves support keyboard access and keep failed destinations available", async ({
  page,
}) => {
  await story(page, "features-tasks-milestone-board--failed-save");
  await page.getByRole("button", { name: "Card actions", exact: true }).focus();
  await page.keyboard.press("Enter");
  const move = page.getByRole("menuitem", { name: "Move card", exact: true });
  await expect(move).toBeVisible();
  await move.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Move card", exact: true });
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("operation-count")).toHaveText("0");
  await dialog
    .getByRole("combobox", { name: "Destination board", exact: true })
    .selectOption("sprint");
  await dialog
    .getByRole("combobox", { name: "Destination column", exact: true })
    .selectOption("review");
  await dialog.getByRole("button", { name: "Confirm move", exact: true }).click();
  await expect(
    dialog.getByRole("combobox", { name: "Destination board", exact: true }),
  ).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("alert")).toContainText("Your draft is still here.");
  await expect(
    dialog.getByRole("combobox", { name: "Destination board", exact: true }),
  ).toHaveValue("sprint");
  await expect(
    dialog.getByRole("combobox", { name: "Destination column", exact: true }),
  ).toHaveValue("review");
  await expect(page.getByTestId("operation-count")).toHaveText("1");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("button", { name: "Card actions", exact: true })).toBeFocused();
});

test("inline card saving locks the draft and board until the result is known", async ({ page }) => {
  await story(page, "features-tasks-milestone-board--failed-save");
  const ready = page.getByRole("region", { name: "Ready", exact: true });
  await ready.getByRole("button", { name: "Add card", exact: true }).click();
  const title = ready.getByRole("textbox", { name: "New card Ready", exact: true });
  await title.fill("Keep this card draft");
  await title.press("Enter");
  await expect(title).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Milestone board", exact: true })).toBeDisabled();
  await expect(title).toBeEnabled();
  await expect(title).toHaveValue("Keep this card draft");
  await expect(page.getByTestId("operation-count")).toHaveText("1");
});

test("successful milestone creation closes once and restores focus", async ({ page }) => {
  await story(page, "features-tasks-milestone-board--successful-save");
  const trigger = page.getByRole("button", { name: "New milestone", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "New milestone", exact: true });
  await dialog.getByLabel("Milestone title", { exact: true }).fill("Saved milestone");
  await dialog.getByRole("button", { name: "Save milestone", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Save milestone", exact: true })).toBeDisabled();
  await page.keyboard.press("Enter");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(page.getByTestId("operation-count")).toHaveText("1");
});

for (const theme of ["day", "night"]) {
  test(`milestone board and editor fit narrow ${theme} layouts`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(
      `/iframe.html?id=features-tasks-milestone-board--failed-save&viewMode=story&globals=a11y.manual:!true;theme:${theme}`,
    );
    await expect(page.getByRole("button", { name: "New milestone", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole("button", { name: "New milestone", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "New milestone", exact: true });
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const results = await new AxeBuilder({ page }).include("dialog").analyze();
    expect(
      results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
    ).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`milestone-${theme}-320.png`) });
  });
}

test.describe("touch layout checks", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 640 } });

  test("shared buttons and fields provide 44px touch targets", async ({ page }) => {
    await story(page, "ui-button--primary");
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);
    const primary = await page
      .getByRole("button", { name: "Save changes", exact: true })
      .boundingBox();
    expect.soft(primary!.height).toBeGreaterThanOrEqual(44);
    await story(page, "ui-button--small");
    const small = await page.getByRole("button", { name: "Go", exact: true }).boundingBox();
    expect.soft(small!.width).toBeGreaterThanOrEqual(44);
    expect.soft(small!.height).toBeGreaterThanOrEqual(44);
    await story(page, "ui-button--icon");
    const icon = await page
      .getByRole("button", { name: "Unread comments", exact: true })
      .boundingBox();
    expect.soft(icon!.width).toBeGreaterThanOrEqual(44);
    expect.soft(icon!.height).toBeGreaterThanOrEqual(44);
    await story(page, "ui-form-controls--fields");
    const input = await page
      .getByRole("textbox", { name: "Project name", exact: true })
      .boundingBox();
    const select = await page.getByRole("combobox", { name: "Status", exact: true }).boundingBox();
    expect.soft(input!.height).toBeGreaterThanOrEqual(44);
    expect.soft(select!.height).toBeGreaterThanOrEqual(44);
  });

  for (const [theme, locale] of [
    ["day", "en"],
    ["night", "en"],
    ["day", "es"],
    ["night", "es"],
  ]) {
    test(`task controls remain touchable and accessible in ${theme}/${locale}`, async ({
      page,
    }) => {
      await page.goto(
        `/iframe.html?id=features-tasks-milestone-board--failed-save&viewMode=story&globals=a11y.manual:!true;theme:${theme};locale:${locale}`,
      );
      const actions = page.getByRole("button", {
        name: locale === "es" ? "Acciones de la tarjeta" : "Card actions",
        exact: true,
      });
      await expect(actions).toBeVisible();
      const box = await actions.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await actions.tap();
      await expect(
        page.getByRole("menuitem", {
          name: locale === "es" ? "Mover tarjeta" : "Move card",
          exact: true,
        }),
      ).toBeVisible();
      await page
        .getByRole("menuitem", {
          name: locale === "es" ? "Mover tarjeta" : "Move card",
          exact: true,
        })
        .tap();
      const dialog = page.getByRole("dialog", {
        name: locale === "es" ? "Mover tarjeta" : "Move card",
        exact: true,
      });
      await expect(dialog).toBeVisible();
      const cancel = dialog.getByRole("button", {
        name: locale === "es" ? "Cancelar" : "Cancel",
        exact: true,
      });
      expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
        true,
      );
      expect((await cancel.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const results = await new AxeBuilder({ page }).include("dialog").analyze();
      expect(
        results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
      ).toEqual([]);
      await page.screenshot({
        path: test.info().outputPath(`touch-move-${theme}-${locale}-320.png`),
      });
      await cancel.tap();
      await expect(dialog).not.toBeVisible();
      await expect(page.getByTestId("operation-count")).toHaveText("0");
    });
  }

  for (const [theme, locale] of [
    ["day", "en"],
    ["night", "en"],
    ["day", "es"],
    ["night", "es"],
  ]) {
    test(`workspace stories fit touch screens in ${theme}/${locale}`, async ({ page }) => {
      for (const id of [
        "features-guided-flows-type-picker--selectable",
        "features-projects-project-timeline--compact-cards",
        "features-experiments-lab--empty",
        "features-experiments-lab--changed-context",
      ]) {
        await page.goto(
          `/iframe.html?id=${id}&viewMode=story&globals=a11y.manual:!true;theme:${theme};locale:${locale}`,
        );
        await page.locator("#storybook-root > *").first().waitFor();
        if (id.includes("experiments-lab"))
          await page.screenshot({ path: test.info().outputPath(`${id}-${theme}-${locale}.png`) });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          id,
        ).toBe(true);
        const results = await new AxeBuilder({ page }).include("#storybook-root").analyze();
        expect(
          results.violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")),
          id,
        ).toEqual([]);
      }
    });
  }

  test("experiment board stages fit narrow screens and open the saved card by touch", async ({
    page,
  }) => {
    for (const width of [320, 640, 1024]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto(
        "/iframe.html?id=features-experiments-lab--changed-context&viewMode=story&globals=a11y.manual:!true;locale:es",
      );
      await expect(page.getByRole("table", { name: "Experimentos" })).toBeVisible();
      await page.getByRole("button", { name: "Tablero", exact: true }).tap();
      const board = page.getByRole("region", { name: "Tablero de experimentos" });
      await expect(board.getByRole("heading")).toHaveCount(5);
      const card = board.getByRole("button", {
        name: "Can a shorter form help participants finish without assistance?",
      });
      expect((await card.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await card.tap();
      await expect(page.getByRole("combobox", { name: "Etapa del experimento" })).toHaveValue(
        "review",
      );
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      await page.getByRole("button", { name: "Eliminar experimento", exact: true }).tap();
      const dialog = page.getByRole("dialog", { name: "Eliminar experimento" });
      await expect(dialog).toContainText("Can a shorter form help");
      await dialog.getByRole("button", { name: "Cancelar" }).tap();
      await page.getByRole("button", { name: "Volver al tablero" }).tap();
      await expect(card).toBeVisible();
    }
  });

  test("milestone management stays scrollable on short landscape screens", async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await story(page, "features-tasks-milestone-board--failed-save");
    await page
      .getByRole("combobox", { name: "Milestone board", exact: true })
      .selectOption("sprint");
    await page.getByRole("button", { name: "Manage milestone", exact: true }).tap();
    const dialog = page.getByRole("dialog", { name: "Manage milestone", exact: true });
    await expect(dialog).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(320);
    await dialog
      .getByRole("button", { name: "Delete milestone and keep tasks", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      dialog.getByRole("button", { name: "Delete milestone and keep tasks", exact: true }),
    ).toBeInViewport();
    await page.screenshot({ path: test.info().outputPath("touch-management-landscape.png") });
    await dialog.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByTestId("operation-count")).toHaveText("0");
  });
});

test("fine-pointer shared controls retain their compact sizing", async ({ page }) => {
  await story(page, "ui-button--primary");
  expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(false);
  expect(
    (await page.getByRole("button", { name: "Save changes", exact: true }).boundingBox())!.height,
  ).toBe(32);
  await story(page, "ui-button--small");
  const small = await page.getByRole("button", { name: "Go", exact: true }).boundingBox();
  expect(small!.width).toBeLessThan(44);
  expect(small!.height).toBe(24);
  await story(page, "ui-button--icon");
  const icon = await page
    .getByRole("button", { name: "Unread comments", exact: true })
    .boundingBox();
  expect(icon!.width).toBe(32);
  expect(icon!.height).toBe(32);
  await story(page, "ui-form-controls--fields");
  expect(
    (await page.getByRole("textbox", { name: "Project name", exact: true }).boundingBox())!.height,
  ).toBe(32);
  expect(
    (await page.getByRole("combobox", { name: "Status", exact: true }).boundingBox())!.height,
  ).toBe(32);
});

test("private prospect assessment keeps separate ratings and requires deliberate advancement", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await story(page, "features-prospects-private-review--owner");
  await expect(
    page.getByLabel("What does the business sell, and what does its website do today?"),
  ).toHaveValue("Fixture notes");
  await expect(page.getByText("1 of 4 ratings entered")).toBeVisible();
  await expect(page.getByText(/Average:/)).toHaveCount(0);
  await page.getByLabel(/^Customer impact/).selectOption("3");
  await page.getByLabel(/^One-page offer fit/).selectOption("2");
  await page.getByLabel(/^Likelihood to pay/).selectOption("1");
  await expect(page.getByText(/Average: 2\.00 of 3/)).toBeVisible();
  const ready = page.getByRole("button", { name: "Mark Ready to call" });
  await expect(ready).toBeDisabled();
  await page.getByLabel("Assessment decision").selectOption("research");
  await page.getByRole("button", { name: "Save assessment" }).click();
  await expect(page.getByText("Assessment draft saved")).toBeVisible();
  await expect(ready).toBeDisabled();
  await page.getByLabel("Assessment decision").selectOption("ready");
  await ready.click();
  await expect(page.getByText("Moved deliberately")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("private prospect call debrief switches branches and saves or records the selected outcome", async ({
  page,
}) => {
  await story(page, "features-prospects-private-review--owner");
  const outcome = page.getByLabel("Call result");
  await expect(outcome).toHaveValue("voicemail");
  await expect(page.getByText("This logs an attempt without ratings.")).toBeVisible();
  await expect(page.getByLabel("Call date")).toHaveValue("2026-11-23");
  await outcome.selectOption("well");
  await expect(page.getByLabel("What clicked?")).toBeVisible();
  await expect(page.getByLabel(/^Interest/)).toBeVisible();
  await expect(page.getByLabel(/^Objection clarity/)).toHaveCount(0);
  await outcome.selectOption("poorly");
  await expect(page.getByLabel("Where did the call stall?")).toBeVisible();
  await expect(page.getByLabel(/^Recoverability/)).toBeVisible();
  await expect(page.getByLabel(/^Interest/)).toHaveCount(0);
  await page.getByLabel("Next action", { exact: true }).fill("Check Friday");
  await page.getByLabel("Due date").fill("2026-11-27");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Call draft saved")).toBeVisible();
  await expect(page.getByLabel("Next action", { exact: true })).toHaveValue("Check Friday");
  await outcome.selectOption("no_answer");
  await expect(page.getByText("This logs an attempt without ratings.")).toBeVisible();
  await expect(page.getByLabel(/^Recoverability/)).toHaveCount(0);
  await page.getByRole("button", { name: "Record call" }).click();
  await expect(page.getByText("Call recorded")).toBeVisible();
  await expect(outcome).toHaveValue("");
});

test("exact-name confirmation enables only a matching name", async ({ page }) => {
  await story(page, "ui-form-patterns--exact-name");
  const field = page.getByLabel("Enter Prototype to confirm"),
    submit = page.getByRole("button", { name: "Delete project" });
  await expect(submit).toBeDisabled();
  await field.fill("prototype");
  await expect(submit).toBeDisabled();
  await field.fill("Prototype");
  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Confirmed");
});
test("artifact lightbox navigates images and restores focus", async ({ page }) => {
  await story(page, "artifacts-lightbox--keyboard-navigation");
  const trigger = page.getByRole("button", { name: "Open preview" });
  await trigger.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("img", { name: "Small icon" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(dialog.getByRole("img", { name: "Large icon" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

for (const { width, locale, theme, height } of [
  { width: 1440, locale: "en", theme: "night", height: "32px" },
  { width: 320, locale: "es", theme: "day", height: "32px" },
]) {
  test(`workspace filters share compact, panel-free styling at ${width}px in ${locale}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const applyLabel = locale === "es" ? "Aplicar filtros" : "Apply filters";
    const globals = `theme:${theme};locale:${locale};a11y.manual:!true`;
    await page.goto(
      `/iframe.html?id=features-prospects-catalogue-toolbar--owner&viewMode=story&globals=${globals}`,
    );
    const apply = page
      .getByRole("button", { name: applyLabel, exact: true })
      .filter({ visible: true });
    const more = page.locator("summary").first();
    await expect(apply).toHaveCSS("height", height);
    await expect(more).toHaveCSS("height", height);
    await expect(apply).toHaveCSS(
      "font-size",
      await more.evaluate((node) => getComputedStyle(node).fontSize),
    );
    await expect(apply).toHaveCSS(
      "padding-inline-start",
      await more.evaluate((node) => getComputedStyle(node).paddingInlineStart),
    );
    const styles = (element: import("@playwright/test").Locator) =>
      element.evaluate((node) => {
        const { height, fontSize, lineHeight, paddingInlineStart, backgroundColor } =
          getComputedStyle(node);
        return { height, fontSize, lineHeight, paddingInlineStart, backgroundColor };
      });
    const catalogueForm = page.locator("form");
    const reference = {
      apply: await styles(apply),
      more: await styles(more),
      search: await styles(catalogueForm.getByRole("searchbox")),
      searchLabel: await catalogueForm
        .locator("label")
        .first()
        .evaluate((node) => getComputedStyle(node).fontSize),
      select: await styles(catalogueForm.getByRole("combobox").first()),
    };
    await expect(catalogueForm).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.goto(
      `/iframe.html?id=features-jobs-workspace-filters--jobs&viewMode=story&globals=${globals}`,
    );
    await expect(apply).toHaveCSS("height", height);
    const form = page.locator("form");
    expect(await styles(apply)).toEqual(reference.apply);
    expect(await styles(more)).toEqual(reference.more);
    expect(await styles(form.getByRole("searchbox"))).toEqual(reference.search);
    await expect(form.locator("label").first()).toHaveCSS("font-size", reference.searchLabel);
    expect(await styles(form.getByRole("combobox").first())).toEqual(reference.select);
    const contract = form.locator('input[name="contract"]');
    await expect(contract).toBeHidden();
    await more.press("Enter");
    await contract.fill("Full-time");
    await contract.press("Escape");
    await expect(more).toBeFocused();
    await expect(contract).toBeHidden();
    await expect(form).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(form).toHaveCSS("border-top-width", "0px");
    await form.getByRole("searchbox").fill("React");
    expect(
      await form.evaluate((node) => Object.fromEntries(new FormData(node as HTMLFormElement))),
    ).toMatchObject({ q: "React", view: "board", contract: "Full-time" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  });
}

test("catalogue toolbar groups actions and preserves advanced filters when collapsed", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await story(page, "features-prospects-catalogue-toolbar--owner");
  const toolbar = page.getByRole("group", { name: "Catalogue actions" });
  const query = toolbar.getByRole("searchbox", { name: "Find a business" });
  const advanced = toolbar.locator("summary").filter({ hasText: "More filters" });
  const evidence = toolbar.getByLabel("Evidence images");
  const apply = toolbar.getByRole("button", { name: "Apply filters", exact: true });
  await expect(query).toHaveValue("desk");
  await expect(toolbar.getByLabel("Region")).toHaveValue("Montevideo");
  await expect(evidence).not.toBeVisible();
  const searchY = (await query.boundingBox())!.y;
  expect(
    Math.abs((await toolbar.getByLabel("Assigned to").boundingBox())!.y - searchY),
  ).toBeLessThan(8);
  for (const name of ["Add business", "Import catalogue", "Catalogue access"]) {
    const trigger = toolbar.getByRole("button", { name, exact: true });
    await trigger.click();
    await expect(toolbar.getByRole("dialog", { name })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
  await advanced.focus();
  await page.keyboard.press("Enter");
  await expect(evidence).toHaveValue("no");
  const axe = await new AxeBuilder({ page }).include("#storybook-root").analyze();
  expect(
    axe.violations.filter((violation) => ["serious", "critical"].includes(violation.impact ?? "")),
  ).toEqual([]);
  await expect(toolbar.getByRole("checkbox", { name: "Web development" })).toBeChecked();
  await expect(toolbar.getByLabel("Match services")).toHaveValue("all");
  await evidence.selectOption("yes");
  await evidence.focus();
  await page.keyboard.press("Escape");
  await expect(advanced).toBeFocused();
  await expect(evidence).not.toBeVisible();
  const formValues = await apply.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement) || !button.form) return null;
    return Object.fromEntries(new FormData(button.form));
  });
  expect(formValues).toMatchObject({
    q: "desk",
    region: "Montevideo",
    images: "yes",
    service: "Web development",
    match: "all",
    focus: "1",
  });
  await expect(toolbar.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
    "href",
    "/prospects?focus=1",
  );
});

test("catalogue toolbar fits a narrow screen without exposing owner actions to members", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await story(page, "features-prospects-catalogue-toolbar--board-member");
  const toolbar = page.getByRole("group", { name: "Catalogue actions" });
  await expect(toolbar.getByRole("link", { name: "My board" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(toolbar.getByRole("button", { name: "Import catalogue" })).toHaveCount(0);
  await expect(toolbar.getByLabel("Assigned to")).toHaveCount(0);
  await expect(toolbar.getByRole("link", { name: "Clear filters" })).toHaveAttribute(
    "href",
    "/prospects?view=board",
  );
  await toolbar.locator("summary").filter({ hasText: "More filters" }).click();
  await expect(toolbar.getByRole("checkbox", { name: "Social media" })).toBeChecked();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("workspace sidebar preserves visible names without navigation badges and joins the selected tab to the content", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 720 });
  await story(page, "features-shell-workspace-sidebar--owner");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link")).toHaveCount(4);
  const active = nav.getByRole("link", { name: "Explorations" });
  await expect(active).toHaveText("Explorations");
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: /^Job Search/ })).toHaveText("Job Search");
  await expect(nav.getByRole("link", { name: /^Consultancy/ })).toHaveText("Consultancy");
  await expect(page.getByRole("link", { name: "Artifacts" })).toBeVisible();
  const rail = await page.getByRole("complementary").boundingBox();
  const tab = await active.boundingBox();
  expect(tab!.x + tab!.width).toBe(rail!.x + rail!.width);
  const canvas = page.getByRole("main");
  expect(await active.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
    await canvas.evaluate((element) => getComputedStyle(element).backgroundColor),
  );
  await story(page, "features-shell-workspace-sidebar--collaborator");
  await expect(nav.getByRole("link")).toHaveCount(3);
  await expect(nav.getByRole("link", { name: /^Job Search/ })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Consultancy", exact: true })).toHaveText(
    "Consultancy",
  );
});

for (const [width, height] of [
  [320, 568],
  [360, 640],
  [390, 844],
  [620, 250],
] as const) {
  test(`workspace drawer fits ${width}×${height} with Spanish labels and keyboard dismissal`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto(
      "/iframe.html?id=features-shell-workspace-sidebar--owner&viewMode=story&globals=a11y.manual:!true;locale:es;density:compact",
    );
    const trigger = page.getByRole("button", { name: "Abrir navegación" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    const close = dialog.getByRole("button", { name: "Cerrar navegación" });
    await expect(close).toBeFocused();
    await expect(
      dialog.getByRole("navigation", { name: "Navegación principal" }).getByRole("link"),
    ).toHaveText(["Inicio", "Exploraciones", "Consultoría", "Búsqueda laboral"]);
    for (const element of [close, ...(await dialog.getByRole("link").all())]) {
      const box = await element.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(44);
      expect(box?.width).toBeGreaterThanOrEqual(44);
    }
    expect((await dialog.boundingBox())?.height).toBe(height);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
  });
}

test("Home digest fits narrow screens, identifies source and time, links to records, and has a real empty state", async ({
  page,
}) => {
  for (const width of [320, 390, 700, 768, 1200, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    await story(page, "features-shell-home-digest--recent");
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toHaveClass("sr-only");
    const activity = page.getByRole("region", { name: "Actividad reciente" });
    const overview = page.getByRole("region", { name: "Resumen del espacio de trabajo" });
    await expect(overview.getByRole("article")).toHaveCount(3);
    const jobs = overview
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "Búsqueda laboral" }) });
    await expect(overview.getByRole("heading", { level: 3 })).toHaveText([
      /Exploraciones\s*3/,
      /Consultoría\s*1/,
      /Búsqueda laboral\s*2/,
    ]);
    await expect(jobs.getByRole("img", { name: "Puestos en seguimiento: 2" })).toHaveText("2");
    await expect(jobs.getByRole("term").first()).toHaveText("Puestos agregados esta semana");
    await expect(jobs.getByRole("definition")).toHaveText(["14", "0", "0", "0", "2", "0"]);
    const consultancy = overview.getByRole("article").filter({ hasText: "Consultoría" });
    await expect(consultancy.getByRole("term").first()).toHaveText(
      "Prospectos encontrados esta semana",
    );
    await expect(consultancy.getByRole("definition").first()).toHaveText("0");
    const exploration = overview
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: "Exploraciones" }) });
    await expect(exploration.getByText("Con flujo", { exact: true })).toBeVisible();
    await expect(exploration.getByRole("definition").first()).toHaveText("2");
    const firstEvent = activity.locator("li").first();
    expect(
      await firstEvent.evaluate((event) => getComputedStyle(event, "::before").borderLeftStyle),
    ).toBe("solid");
    const overviewBox = await overview.boundingBox();
    const activityBox = await activity.boundingBox();
    expect(activityBox!.y).toBeGreaterThan(overviewBox!.y + overviewBox!.height);
    expect(Math.abs(overviewBox!.x - activityBox!.x)).toBeLessThan(1);
    expect(Math.abs(overviewBox!.width - activityBox!.width)).toBeLessThan(1);
    const leftEdges = await Promise.all([
      overview.getByRole("heading", { level: 2 }).boundingBox(),
      activity.getByRole("heading", { level: 2 }).boundingBox(),
      activity.getByRole("heading", { level: 3 }).first().boundingBox(),
    ]);
    for (const edge of leftEdges) expect(Math.abs(edge!.x - overviewBox!.x)).toBeLessThan(1);
    await expect(activity.getByRole("heading", { level: 3 })).toHaveCount(2);
    const boxes = await Promise.all(
      (await overview.getByRole("article").all()).map((card) => card.boundingBox()),
    );
    if (width >= 768) {
      expect(Math.abs(boxes[0]!.y - boxes[2]!.y)).toBeLessThan(1);
      expect(boxes[2]!.x).toBeGreaterThan(boxes[1]!.x);
      expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x);
      expect(Math.abs(boxes[0]!.width - boxes[2]!.width)).toBeLessThan(1);
      expect(boxes[1]!.x - (boxes[0]!.x + boxes[0]!.width)).toBeCloseTo(1, 0);
    } else {
      expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y);
    }
    const links = activity.getByRole("link");
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAttribute("href", "/jobs?role=example");
    await expect(links.nth(0)).toHaveAccessibleName(/Búsqueda laboral: .*Entrevista registrada/);
    await expect(links.nth(0).getByText("Búsqueda laboral:", { exact: true })).toHaveClass(
      "sr-only",
    );
    await expect(links.nth(0).locator("time")).toHaveAttribute(
      "datetime",
      "2026-11-24T18:00:00.000Z",
    );
    await expect(links.nth(1)).toHaveAttribute("href", "/prospects?business=example");
    await expect(links.nth(1)).toHaveAccessibleName(/Example business pasó de .* a .*/);
    const rowLayout = await links.evaluateAll((rows) =>
      rows.map((link) => {
        const icon = link.children[0]!.getBoundingClientRect();
        const summary = link.children[1]!.getBoundingClientRect();
        const time = link.querySelector("time")!.getBoundingClientRect();
        return {
          yDiff: Math.abs(icon.y + icon.height / 2 - (summary.y + summary.height / 2)),
          timeYDiff: Math.abs(time.y + time.height / 2 - (summary.y + summary.height / 2)),
          timeX: time.x,
          timeRight: time.right,
          iconX: icon.x,
          summaryRight: summary.right,
          height: link.getBoundingClientRect().height,
          nowrap: getComputedStyle(link.children[1]!).whiteSpace,
        };
      }),
    );
    for (const row of rowLayout) {
      expect(row.yDiff).toBeLessThan(1);
      expect(row.timeYDiff).toBeLessThan(1);
      expect(row.timeX).toBeGreaterThan(row.summaryRight);
      expect(row.height).toBe(48);
      expect(row.timeRight).toBeCloseTo(rowLayout[0]!.timeRight);
      expect(row.iconX).toBeCloseTo(rowLayout[0]!.iconX);
      expect(row.nowrap).toBe("nowrap");
    }
    await expect(links.nth(2)).toHaveAttribute("href", "/projects/example");
    expect(
      await page
        .getByRole("main")
        .evaluate((element) => element.scrollWidth === element.clientWidth),
    ).toBe(true);
  }
  await story(page, "features-shell-home-digest--empty");
  await expect(page.getByText("No recent activity yet.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Recent activity" }).getByRole("link")).toHaveCount(
    0,
  );
  await expect(
    page.getByRole("region", { name: "Workspace overview" }).getByRole("article"),
  ).toHaveCount(1);
});

test("header indicators fit phones, align with account controls and omit private sources", async ({
  page,
}) => {
  for (const width of [320, 360, 390, 599, 600, 1200]) {
    await page.setViewportSize({ width, height: 700 });
    await story(page, "features-shell-header-indicators--owner");
    const banner = page.getByRole("banner");
    const nav = banner.getByRole("navigation", { name: "Indicadores de actividad" });
    await expect(nav.getByRole("link")).toHaveCount(1);
    await expect(nav.getByRole("link", { name: "Exploraciones: 3 en curso" })).toHaveAttribute(
      "href",
      "/projects",
    );
    await expect(banner.getByRole("button", { name: "English" })).toBeVisible();
    const prefs = await banner.getByRole("group", { name: "Workspace preferences" }).boundingBox();
    const account = await banner.getByRole("button", { name: "Account" }).boundingBox();
    if (width < 600) expect(prefs!.y).toBeGreaterThan(account!.y);
    else expect(prefs!.y).toBe(account!.y);
    const alert = await banner.getByRole("button", { name: "Alerts" }).boundingBox();
    const avatar = await banner.getByRole("button", { name: "Account" }).boundingBox();
    expect(alert?.y).toBe(avatar?.y);
    expect(alert?.height).toBe(44);
    expect(avatar?.height).toBe(44);
    expect(avatar!.x + avatar!.width).toBeLessThanOrEqual(width);
    expect(await banner.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  }
  await story(page, "features-shell-header-indicators--collaborator");
  const nav = page.getByRole("navigation", { name: "Workspace activity indicators" });
  await expect(nav.getByRole("link")).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Explorations: 3 active" })).toBeVisible();
});

test("shared route tabs keep labels, links, and the active underline on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  await story(page, "ui-route-tabs--three-views");
  const nav = page.getByRole("navigation", { name: "Views" });
  const tabs = nav.getByRole("link");
  await expect(tabs).toHaveCount(3);
  const active = nav.getByRole("link", { name: "Procesos finalizados" });
  await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  await expect(active).toHaveAttribute("aria-current", "page");
  await expect(active).toHaveAttribute("href", "/jobs?view=finished&q=desk");
  expect(await active.evaluate((el) => getComputedStyle(el).borderBottomColor)).not.toBe(
    await tabs.first().evaluate((el) => getComputedStyle(el).borderBottomColor),
  );
  for (const tab of await tabs.all()) {
    await expect(tab.locator("svg[aria-hidden=true]")).toHaveCount(1);
    const bounds = await tab.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
  }
  await tabs.first().focus();
  await page.keyboard.press("Tab");
  await expect(tabs.nth(1)).toBeFocused();
});

test("Exploration index spacing brings the first group or empty state up without shrinking actions", async ({
  page,
}) => {
  for (const width of [320, 390, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    for (const state of ["populated", "empty"]) {
      const measure = async (name: string) => {
        await story(page, `features-projects-exploration-index-spacing--${name}`);
        const firstEntry = page.getByTestId("first-entry");
        const main = page.getByRole("main");
        await expect(firstEntry).toBeVisible();
        const action = await page.getByRole("button", { name: "New Exploration" }).boundingBox();
        const entry = await firstEntry.boundingBox();
        const box = await main.boundingBox();
        expect(action!.height).toBeGreaterThanOrEqual(44);
        expect(entry!.y).toBeGreaterThanOrEqual(action!.y + action!.height);
        expect(await main.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        return entry!.y - box!.y;
      };
      const previous = await measure("prior-" + state);
      const latest = await measure(state);
      console.log(`Exploration ${width}px ${state}: ${previous} → ${latest} CSS px to first entry`);
      expect(previous - latest).toBeGreaterThanOrEqual(8);
    }
  }
});

test("Company Wiki uses available width and keeps its tabs and diagrams usable", async ({
  page,
}) => {
  for (const width of [320, 390, 760, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await story(page, "features-company-wiki--without-milestone-timeline");
    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { level: 1 })).toHaveText("Company operating handbook");
    const strategy = main.locator("figure").filter({ hasText: "Strategy map" });
    const flow = main.locator("figure").filter({ hasText: "Reinvestment flow" });
    await expect(strategy).toBeVisible();
    await expect(flow).toBeVisible();
    const strategyBox = await strategy.boundingBox();
    const flowBox = await flow.boundingBox();
    expect(flowBox?.width).toBe(strategyBox?.width);
    const { clientWidth, scrollWidth } = await main.evaluate(({ clientWidth, scrollWidth }) => ({
      clientWidth,
      scrollWidth,
    }));
    expect(clientWidth).toBeGreaterThanOrEqual(width - 40);
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    await strategy.getByRole("button", { name: "Company direction" }).press("Enter");
    await expect(main.getByRole("tab", { name: "Direction" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await main.getByRole("tab", { name: "Business system" }).click();
    const system = main.getByRole("region", { name: "Business system" });
    await expect(system).toBeVisible();
    await expect(system.locator("svg")).toHaveCount(5);
    await expect(system.getByText("Open prospects", { exact: true })).toBeVisible();
    await expect(system.getByText("Candidate ideas", { exact: true })).toBeVisible();
    await expect(system.getByText("B1", { exact: true })).toBeVisible();
    const diagram = system.locator("figure").first();
    const bounds = await diagram.evaluate(({ clientWidth, scrollWidth }) => ({
      clientWidth,
      scrollWidth,
    }));
    expect(bounds.clientWidth).toBeLessThanOrEqual(width);
    if (width === 320) expect(bounds.scrollWidth).toBeGreaterThan(bounds.clientWidth);
    await main.getByRole("tab", { name: "Operating loop" }).click();
    await expect(
      main.locator("figure").filter({ hasText: "From hypothesis to decision" }),
    ).toBeVisible();
    await expect(main.getByRole("link")).toHaveCount(0);
  }
  await story(page, "features-company-wiki--private-workspace");
  const timeline = page.locator("figure").filter({ hasText: "Milestone timeline" });
  await expect(timeline).toBeVisible();
  expect(
    (await page.locator("figure").filter({ hasText: "Reinvestment flow" }).boundingBox())?.y,
  ).toBe((await timeline.boundingBox())?.y);
});

test("daily job charts distinguish zero from unavailable and expose data at 320px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  await story(page, "jobs-job-heuristics-charts--daily");
  const total = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Jobs seen" }) });
  await expect(total).toContainText("New jobs in selected days: 10");
  const zero = total.getByRole("img", {
    name: /New jobs: 0 · Previously seen: 0 · Scan coverage: Partial/,
  });
  await zero.focus();
  await expect(zero).toBeFocused();
  await expect(total.locator("p").last()).toHaveText(/New jobs: 0/);
  await expect(total.getByRole("img", { name: /November 4, 2026/ })).toHaveCount(0);
  const stacked = total.getByRole("img", { name: /New jobs: 3 · Previously seen: 2/ });
  await expect(stacked.locator("span")).toHaveCount(2);
  await expect(stacked.locator("span").first()).toHaveCSS("background-color", "rgb(13, 148, 136)");
  await expect(stacked.locator("span").nth(1)).toHaveCSS("background-color", "rgb(100, 116, 139)");
  const match = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Average skill match" }) });
  await expect(match.getByRole("img", { name: /16.5% · 2 \/ 3 scored/ })).toHaveCount(1);
  await expect(match.getByRole("img", { name: /0% · 3 \/ 4 scored/ })).toHaveCount(1);
  await expect(match.getByRole("img", { name: /November [34], 2026/ })).toHaveCount(0);
  await expect(match.locator("polyline")).toHaveCount(1);
  const tech = page.locator("section").filter({
    has: page.getByRole("heading", { name: "Share of jobs mentioning each technology" }),
  });
  await expect(tech.getByRole("img", { name: /November [34], 2026/ })).toHaveCount(0);
  await expect(tech.getByRole("img", { name: /React: 0 \/ 2 \(0%\)/ })).toHaveCount(1);
  await expect(tech.locator("polyline")).toHaveCount(2);
  await tech.getByText("Choose technology series", { exact: true }).click();
  await expect(tech.getByRole("button", { name: "React", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await tech.getByRole("button", { name: "React", exact: true }).click();
  await expect(tech.getByRole("button", { name: "React", exact: true })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await tech.getByRole("checkbox", { name: "Languages only" }).check();
  await expect(tech.getByRole("button", { name: "React", exact: true })).toHaveCount(0);
  await expect(tech.getByRole("img", { name: /TypeScript: 1 \/ 3 \(33\.33%\)/ })).toHaveCount(1);
  await expect(tech.getByText("100%", { exact: true })).toBeVisible();
  const third = tech.getByRole("img", { name: /TypeScript: 1 \/ 3 \(33\.33%\)/ });
  expect(
    await third
      .locator("span")
      .first()
      .evaluate((mark) => parseFloat(mark.style.bottom)),
  ).toBeCloseTo(100 / 3, 2);
  const languageSeries = tech.getByRole("button", { name: "TypeScript", exact: true });
  await languageSeries.click();
  await expect(tech.getByRole("img")).toHaveCount(0);
  await expect(tech.getByText("No data to plot on these dates.")).toBeVisible();
  await languageSeries.click();
  await expect(tech.getByRole("img")).toHaveCount(4);
  const filter = page.getByRole("button", { name: "Date filters", exact: true });
  await expect(page.getByLabel("From date")).toHaveCount(0);
  await filter.click();
  await expect(filter).toHaveAttribute("aria-expanded", "true");
  const drop = page.getByRole("group", { name: "Date filters" });
  await expect(drop.getByLabel("From date")).toBeFocused();
  const filterBounds = (await drop.boundingBox())!;
  expect(filterBounds.x).toBeGreaterThanOrEqual(0);
  expect(filterBounds.x + filterBounds.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");
  await expect(filter).toBeFocused();
  await expect(drop).toHaveCount(0);
  await filter.click();
  await page.mouse.click(1, 1);
  await expect(drop).toHaveCount(0);

  const data = page.getByRole("button", { name: "View chart data as a table" });
  await expect(page.getByRole("table")).toHaveCount(0);
  await data.click();
  const modal = page.getByRole("dialog", { name: "View chart data as a table" });
  await expect(modal).toBeVisible();
  const modalBounds = (await modal.boundingBox())!;
  expect(modalBounds.x).toBeGreaterThanOrEqual(0);
  expect(modalBounds.x + modalBounds.width).toBeLessThanOrEqual(320);
  const table = modal.getByRole("table", { name: "View chart data as a table" });
  await expect(table.getByRole("columnheader", { name: "Other / unknown" })).toBeVisible();
  await expect(table.getByRole("columnheader", { name: "Previously seen" })).toBeVisible();
  await expect(table.getByRole("row", { name: /November 2, 2026/ })).toContainText("33.33%");
  await expect(table.getByRole("row", { name: /November 3, 2026/ })).toContainText("Partial");
  await expect(table.getByRole("row", { name: /November 4, 2026/ })).toContainText("Unavailable");
  const scroller = modal.getByRole("region", { name: "View chart data as a table" });
  expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(modal).not.toBeVisible();
  await expect(data).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("job heuristics fits four chart panels in the free desktop workspace", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await story(page, "jobs-job-heuristics-charts--workspace");
  const workspace = page.locator("[data-workspace-test]");
  const grid = workspace.locator("[data-heuristics-grid]");
  await expect(grid.locator("section")).toHaveCount(4);
  await expect(workspace.getByText("Date filters")).toHaveCSS("font-size", "17px");
  await expect(grid.getByRole("heading", { name: "Jobs seen" })).toHaveCSS("font-size", "17px");
  await expect(grid.getByText("Nov 2", { exact: true }).first()).toHaveCSS("font-size", "13px");
  for (const [width, height] of [
    [1440, 900],
    [1920, 900],
    [1280, 760],
  ] as const) {
    await page.setViewportSize({ width, height });
    const bounds = (await workspace.boundingBox())!;
    const layout = (await grid.boundingBox())!;
    const cards = await grid.locator("section").evaluateAll((items) =>
      items.map((item) => ({
        width: item.clientWidth,
        height: item.clientHeight,
        overflow: item.scrollHeight - item.clientHeight,
        y: item.getBoundingClientRect().top,
      })),
    );
    expect(layout.width).toBeGreaterThan(bounds.width - 50);
    expect(layout.y + layout.height).toBeLessThan(bounds.y + bounds.height);
    expect(
      cards.every((card) => card.width > card.height && card.height >= 160 && card.overflow <= 1),
    ).toBe(true);
    expect(cards[0]?.y).toBe(cards[1]?.y);
    expect(cards[2]?.y).toBe(cards[3]?.y);
    expect(await workspace.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(
      1,
    );
  }
});

test("Finance navigation requires its own permission on both layouts", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 720 });
  for (const role of ["owner", "collaborator"]) {
    await story(page, "features-shell-workspace-sidebar--" + role);
    await expect(page.getByRole("link", { name: "Artifacts" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Finance" })).toHaveCount(0);
  }
  await story(page, "features-shell-workspace-sidebar--finance-reader");
  const finance = page.getByRole("link", { name: "Finance" });
  await expect(finance).toHaveAttribute("href", "/finance");
  await expect(page.getByRole("link", { name: "Company Wiki" })).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 780 });
  await page.getByRole("button", { name: "Open navigation" }).press("Enter");
  await expect(page.getByRole("dialog").getByRole("link", { name: "Finance" })).toBeVisible();
});

test("Finance keeps currencies separate, exposes revisions by keyboard and fits narrow screens", async ({
  page,
}) => {
  for (const width of [320, 1200]) {
    await page.setViewportSize({ width, height: 800 });
    await story(page, "features-finance-reports--weekly");
    for (const currency of ["USD", "UYU"]) {
      await expect(
        page.getByRole("table", { name: "Purchases by category · " + currency }),
      ).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Earlier revision" })).toHaveAttribute(
      "href",
      /report=previous/,
    );
    await page.locator("summary").press("Enter");
    await expect(page.getByText("Classification version")).toBeVisible();
    await expect(page.getByText("Source stale at publication")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    const results = await new AxeBuilder({ page }).include("main").analyze();
    expect(results.violations).toEqual([]);
  }
  await page.setViewportSize({ width: 320, height: 720 });
  await story(page, "features-finance-reports--categories");
  await expect(page.getByText("Unused / sample", { exact: false }).first()).toBeVisible();
  const region = page.getByRole("region", { name: "Categorías" });
  expect(await region.evaluate((x) => x.scrollWidth <= x.clientWidth)).toBe(true);
  await story(page, "features-finance-reports--empty");
  await expect(page.getByText("No reports for this period yet.")).toBeVisible();
  await expect(page.getByRole("table")).toHaveCount(0);
});

test("Finance history separates dates from grouping, zooms and pans, and inspects a day in full screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1400, height: 940 });
  await story(page, "features-finance-history--explorer");
  const graph = page.getByRole("slider", { name: "Spending chart" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  await expect(graph).toHaveAttribute("aria-valuemax", "30");
  await expect(page.getByText("400 UYU per grid step")).toBeVisible();
  await button("3M").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "92");
  await button("Week").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "14");
  await button("Month").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "3");
  await button("Quarter").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "1");
  await button("All").click();
  await button("Year").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "5");
  await page.getByLabel("Calendar year").selectOption("2022");
  await page.getByLabel("Calendar month").selectOption("11");
  await expect(page.getByTitle("Custom dates")).toContainText("Nov");
  await expect(button("Year")).toHaveAttribute("aria-pressed", "true");
  await page.getByTitle("Custom dates").click();
  await page.getByLabel("From date").fill("2024-09-01");
  await page.getByLabel("Through date").fill("2024-09-30");
  await button("Apply range").click();
  await button("Day").click();
  await button("Full screen").click();
  const modal = page.getByRole("dialog", { name: "Spending history" });
  await expect(modal).toBeVisible();
  expect((await modal.boundingBox())?.width).toBe(1400);
  const box = (await graph.boundingBox())!;
  await graph.click({ position: { x: (box.width * 3.5) / 30, y: 60 } });
  const detail = page.getByRole("complementary", { name: "Category analysis" });
  await expect(detail).toContainText("Sep 4, 2024");
  await expect(detail).toContainText("1,091.05");
  await detail.getByRole("button", { name: /Market/ }).click();
  await expect(
    page
      .getByRole("region", { name: "Spending over time" })
      .getByRole("button", { name: "Market" }),
  ).toBeVisible();
  await page.getByLabel("Display currency").selectOption("UYU-USD");
  await expect(detail).toContainText("Quote date · Sep 4, 2024");
  await button("Bar chart").click();
  await page.getByLabel("Aggregation").selectOption("running");
  await expect(button("Bar chart")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(detail).toContainText("Sep 4, 2024");
  const rect = (await graph.boundingBox())!;
  await page.mouse.move(rect.x + rect.width * 0.02, rect.y + 45);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.32, rect.y + 45, { steps: 6 });
  await page.mouse.up();
  await expect(graph).toHaveAttribute("aria-valuemax", "10");
  await button("Undo range change").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "30");
  await page.getByRole("slider", { name: "Pan across history" }).press("Home");
  await expect(page.getByTitle("Custom dates")).toContainText("2020");
  await expect(graph).toHaveAttribute("aria-valuemax", "30");
});

test("Finance history distinguishes a gap, confirmed zero and missing quote on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await story(page, "features-finance-history--gaps");
  const graph = page.getByRole("slider", { name: "Spending chart" });
  const detail = page.getByRole("complementary", { name: "Category analysis" });
  await graph.press("Home");
  await expect(detail).toContainText("Confirmed zero spending");
  for (let i = 0; i < 3; i++) await graph.press("ArrowRight");
  await expect(detail).toContainText("No data for this selection");
  await graph.press("ArrowRight");
  await page.getByLabel("Display currency").selectOption("UYU+USD");
  await expect(detail).toContainText("without a usable rate");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  const audit = await new AxeBuilder({ page }).include("main").analyze();
  expect(audit.violations.map((v) => v.id)).toEqual([]);
  await story(page, "features-finance-history--empty");
  await expect(page.getByRole("slider")).toHaveCount(0);
  await expect(page.getByText(/first backfill from your Mac/)).toBeVisible();
});

test("Finance shows the same exact category and total from a stacked segment and the corresponding 3D column", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await story(page, "features-finance-history--stacked");
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const graph = page.getByRole("slider", { name: "Spending chart" });
  const panel = page.getByRole("region", { name: "Spending over time" });
  await button("Full screen").click();
  const box = (await graph.boundingBox())!;
  await graph.click({ position: { x: (box.width * 25.5) / 30, y: box.height * 0.43 } });
  await page.mouse.move(5, 10);
  await expect(panel).toContainText("Travel · 2,540.00 UYU");
  await expect(panel).toContainText("6,511.60 UYU");
  await expect(panel).toContainText("7-point mean ·");
  await button("Isometric view").click();
  await expect(graph).toHaveAttribute(
    "aria-valuetext",
    /Travel · 2,540.00 UYU · Total 6,511.60 UYU/,
  );
  await graph.press("Home");
  await graph
    .locator('[data-time="25"][data-category="6"] [data-face="top"]')
    .click({ timeout: 3000 });
  await page.mouse.move(5, 10);
  await expect(graph).toHaveAttribute(
    "aria-valuetext",
    "Sep 26, 2024 · Travel · 2,540.00 UYU · Total 6,511.60 UYU",
  );
  await expect(page.getByRole("complementary", { name: "Category analysis" })).toContainText(
    "Sep 26, 2024",
  );
  await graph.press("ArrowDown");
  await expect(graph).toHaveAttribute("aria-valuetext", /Equipment · 0.00 UYU/);
  await graph.press("ArrowDown");
  await expect(graph).toHaveAttribute("aria-valuetext", /Events · 1,300.00 UYU/);
  await graph.press("ArrowUp");
  await expect(graph).toHaveAttribute("aria-valuetext", /Equipment · 0.00 UYU/);
  await button("All").click();
  await button("Earlier periods").click();
  await expect(graph).toHaveAttribute("aria-valuenow", "1430");
  await button("Year").click();
  await expect(graph).toHaveAttribute("aria-valuemax", "5");
  await page.getByRole("button", { name: /^Mon/ }).filter({ hasText: /[0-9]/ }).click();
  await expect(page.getByText(/Monday · Covered days/)).toBeVisible();
});

test("Finance renders translucent 3D columns with the smallest active averages closest to the viewer", async ({
  page,
}) => {
  await story(page, "features-finance-history--isometric");
  const chart = page.getByRole("slider", { name: "Spending chart" });
  const legend = page
    .getByRole("group", { name: "Categories from front to back" })
    .getByRole("button");
  await expect(legend).toHaveText([
    "Transport",
    "Dining",
    "Subscriptions",
    "Supplies",
    "Market",
    "Events",
    "Equipment",
    "Travel",
  ]);
  await expect(legend.last()).toHaveAttribute("title", "Average per active period · 2,540.00 UYU");
  const column = chart.locator('[data-time="25"][data-category="6"]');
  for (const face of ["front", "side", "top"]) {
    const opacity = await column
      .locator('[data-face="' + face + '"]')
      .evaluate((node) => Number(getComputedStyle(node).fillOpacity));
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  }
  async function depths() {
    return chart.locator('[data-time="25"][data-category]').evaluateAll((rows) =>
      rows
        .map((row) => ({
          key: row.getAttribute("data-category"),
          y: row.querySelector("path")!.getBoundingClientRect().top,
        }))
        .sort((a, b) => b.y - a.y)
        .map((row) => row.key),
    );
  }
  expect(await depths()).toEqual(["1", "2", "3", "7", "0", "5", "4", "6"]);
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await expect(legend.first()).toHaveText("Subscriptions");
  await expect(legend.last()).toHaveText("Market");
  await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByLabel("Display currency").selectOption("USD");
  await expect(legend).toHaveText(["Subscriptions"]);
  await expect(legend.first()).toHaveAttribute("title", "Average per active period · 9.99 USD");
  await page.getByLabel("Display currency").selectOption("UYU");
  await page.getByRole("button", { name: "7D", exact: true }).click();
  await expect(legend.last()).toHaveText("Travel");
  // Over the final week, Dining averages 149.635 UYU and Transport averages 153.64.
  await expect(legend.first()).toHaveText("Dining");
  await expect(legend.first()).toHaveAttribute("title", "Average per active period · 149.635 UYU");
  await expect(legend.nth(1)).toHaveText("Transport");
  await expect(legend.nth(1)).toHaveAttribute("title", "Average per active period · 153.64 UYU");
});

for (const theme of ["day", "night"]) {
  test(`Finance follows the ${theme} workspace palette in the chart, category selection and full screen`, async ({
    page,
  }) => {
    await page.goto(
      `/iframe.html?id=features-finance-history--explorer&viewMode=story&globals=a11y.manual:!true;theme:${theme}`,
    );
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    const graph = page.getByRole("slider", { name: "Spending chart" });
    const main = page.getByRole("main");
    function paletteAt(el: Element) {
      const css = getComputedStyle(el);
      return {
        panel: css.getPropertyValue("--color-panel"),
        ink: css.getPropertyValue("--color-ink"),
        scheme: css.colorScheme,
      };
    }
    await expect(graph).toBeVisible();
    const skin = await page.locator("html").evaluate(paletteAt);
    expect(skin.scheme).toBe(theme === "day" ? "light" : "dark");
    expect(await main.evaluate(paletteAt)).toEqual(skin);
    const line = graph.locator('path[stroke-linejoin="round"]');
    const original = await line.evaluate((el) => getComputedStyle(el).stroke);
    const dining = page
      .getByRole("complementary", { name: "Category analysis" })
      .getByRole("button", { name: /Dining/ });
    const swatch = await dining
      .locator("span")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await dining.click();
    await expect.poll(() => line.evaluate((el) => getComputedStyle(el).stroke)).toBe(swatch);
    expect(swatch).not.toBe(original);
    await page.getByRole("button", { name: "Full screen", exact: true }).click();
    const modal = page.getByRole("dialog");
    await expect(modal).toHaveCSS("color-scheme", skin.scheme);
    await expect(modal).toHaveCSS(
      "background-color",
      theme === "day" ? "rgb(255, 255, 255)" : "rgb(31, 31, 31)",
    );
    await page.getByRole("button", { name: "Isometric view" }).click();
    await expect(graph.locator('[data-category="2"] [data-face="front"]').first()).toHaveCSS(
      "fill",
      swatch,
    );
    const audit = await new AxeBuilder({ page }).include("main").analyze();
    expect(audit.violations.map((v) => v.id)).toEqual([]);
  });
}

test("habit calendar navigates weeks and months, inspects and completes only due routines", async ({
  page,
}) => {
  await story(page, "personal-operations-habit-calendar--interactive");
  const calendar = page.getByRole("region", { name: "Personal habits calendar" });
  await expect(calendar.getByRole("heading", { name: "Friday 1 January" })).toBeVisible();
  const complete = calendar.getByRole("button", { name: "Done", exact: true });
  await expect(complete).toHaveCount(1);
  await calendar.getByRole("button", { name: "Details" }).click();
  await expect(page.getByRole("status")).toHaveText("Selected: example-floor");
  await complete.click();
  await expect(complete).toHaveCount(0);
  await expect(calendar.getByText(/Last recorded completion/)).toBeVisible();
  await calendar.getByRole("button", { name: "Next period" }).click();
  await expect(calendar.getByRole("heading", { name: "Friday 8 January" })).toBeVisible();
  await calendar.getByRole("button", { name: "Month", exact: true }).click();
  await expect(calendar.getByRole("heading", { name: "January 2027" })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 760 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});
