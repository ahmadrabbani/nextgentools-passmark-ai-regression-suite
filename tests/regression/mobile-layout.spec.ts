import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";

const routes = [
  "/tools/compress-pdf",
  "/tools/merge-pdf",
  "/tools/split-pdf",
  "/tools/compress-images",
  "/tools/resize-image-to-kb",
  "/tools/json-formatter",
  "/tools/word-counter",
];

test("Mobile layout remains usable on core routes", async ({ page }) => {
  await runEnglishSteps(page, "User flow", [
      "Visit core routes in mobile viewport",
      "Confirm page does not overflow horizontally",
      "Confirm a primary action remains visible",
    ]);

  for (const route of routes) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 8);
    expect(hasOverflow).toBeFalsy();
    await expect(page.locator("button, input, textarea").first()).toBeVisible();
  }
});
