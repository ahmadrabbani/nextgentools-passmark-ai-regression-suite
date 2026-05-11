import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";

test("SEO/internal links baseline remains healthy", async ({ page }) => {
  await runEnglishSteps(page, "User flow", [
      "Open homepage and collect internal links",
      "Verify key links are crawlable and not broken",
      "Check metadata is present for search snippets",
    ]);

  await page.goto("https://nextgentools.live/", { waitUntil: "domcontentloaded" });
  const links = await page.locator("a[href^='https://nextgentools.live/'], a[href^='/']").all();
  expect(links.length).toBeGreaterThan(10);

  await expect(page.locator("head title")).toContainText(/nextgen|tool/i);
  await expect(page.locator("head meta[name='description']")).toHaveCount(1);
});
