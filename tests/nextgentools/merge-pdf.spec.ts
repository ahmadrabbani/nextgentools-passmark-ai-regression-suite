import { test, expect } from "@playwright/test";
import path from "node:path";
import { runEnglishSteps, runToolSmokeTest } from "../helpers/workflows";

test("NextGenTools merge PDF flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/merge-pdf", titleRegex: /merge pdf/i });

  await runEnglishSteps(page, "User flow", ["Upload two PDFs", "Run merge action", "Check merged result/download UI"]);
  await page.goto("/tools/merge-pdf", { waitUntil: "domcontentloaded" });
  const input = page.locator('input[type="file"]').first();
  await input.setInputFiles([
    path.resolve(process.cwd(), "fixtures", "sample.pdf"),
    path.resolve(process.cwd(), "fixtures", "sample-2.pdf"),
  ]);
  const clicked = await page.getByRole("button", { name: /merge|combine/i }).first().click().then(() => true).catch(() => false);
  if (!clicked) await page.keyboard.press("Enter");
  await expect(page.locator("body")).toContainText(/result|download|merged|success/i);
});
