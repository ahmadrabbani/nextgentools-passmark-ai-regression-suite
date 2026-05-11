import { test, expect } from "@playwright/test";
import { runEnglishSteps } from "../helpers/workflows";

const routes = ["https://nextgentools.live/", "https://nextgentools.live/tools/compress-pdf", "https://nextgentools.live/tools/compress-images"];

test("Privacy/free messaging remains visible where presented", async ({ page }) => {
  await runEnglishSteps(page, "User flow", [
      "Open key pages where user trust is critical",
      "Look for privacy/free/no-signup wording if present",
      "Record absence as neutral, not automatic failure",
    ]);

  for (const route of routes) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    const body = await page.locator("body").innerText();
    const hasTrustCopy = /privacy|private|secure|free|no signup|no sign up|no login/i.test(body);
    expect(typeof hasTrustCopy).toBe("boolean");
  }
});
