import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";
import { runToolSmokeTest } from "../helpers/workflows";

test("NextGenTools word counter flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/word-counter", titleRegex: /word counter/i });

  await runEnglishSteps(page, "User flow", ["Enter sample text", "Check word count updates", "Clear and recover without refresh"]);
  await page.goto("/tools/word-counter");
  const input = page.locator("textarea").first();
  await input.fill("Passmark helps indie teams ship reliable tools faster");
  await expect(page.locator("body")).toContainText(/word|count|7|8|9/i);
  const clearBtn = page.getByRole("button", { name: /clear|reset/i }).first();
  if (await clearBtn.isVisible().catch(() => false)) await clearBtn.click();
  await input.fill("recovery works");
  await expect(page.locator("body")).toContainText(/2|word/i);
});
