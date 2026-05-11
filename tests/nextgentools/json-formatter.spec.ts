import { test, expect } from "@playwright/test";
import { runToolSmokeTest, runUploadFlowTest } from "../helpers/workflows";

test("NextGenTools JSON formatter flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/json-formatter", titleRegex: /json formatter/i });
  await runUploadFlowTest({ page, testInfo, route: "/tools/json-formatter", inputType: "textarea", requiresResult: false });

  await page.locator("textarea").first().fill('{"name":"ngt","ok":true}');
  const pretty = page.getByRole("button", { name: /format|beautify/i }).first();
  if (await pretty.isVisible().catch(() => false)) await pretty.click();
  await expect(page.locator("textarea").first()).toContainText(/\n|\s{2,}/);
});
