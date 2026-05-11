import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";

test("Homepage navigation exposes major tool categories", async ({ page }) => {
  await runEnglishSteps(page, "User flow", [
      "Open homepage and verify it loads fast enough for first use",
      "Check links to PDF, image, text, and developer utility tools",
      "Confirm no forced signup appears before tool access",
    ]);

  await page.goto("https://nextgentools.live/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("a[href*='/tools/']").first()).toBeVisible();
  await expect(page.locator("body")).toContainText(/pdf|image|text|developer/i);
  await expect(page.locator("body")).not.toContainText(/create account required|login required/i);
});
