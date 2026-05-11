import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";

const routes = [
  "https://nextgentools.live/",
  "https://nextgentools.live/tools/compress-pdf",
  "https://nextgentools.live/tools/merge-pdf",
  "https://nextgentools.live/tools/split-pdf",
  "https://nextgentools.live/tools/compress-images",
  "https://nextgentools.live/tools/resize-image-to-kb",
  "https://nextgentools.live/tools/json-formatter",
  "https://nextgentools.live/tools/word-counter",
];

test("No-login-required promise holds on core routes", async ({ page }) => {
  await runEnglishSteps(page, "No-login-required flow", [
    "Open each core route as anonymous user",
    "Confirm no hard login/signup wall appears",
    "Confirm the primary action remains available",
  ]);

  for (const route of routes) {
    await page.goto(route, { waitUntil: "domcontentloaded" });

    // Detect hard gating language, not generic nav links like "Login".
    await expect(page.locator("body")).not.toContainText(
      /sign in to continue|login required|create account required|required to continue|must be logged in/i,
    );

    await expect(page.locator("button, input, textarea").first()).toBeVisible();
  }
});
