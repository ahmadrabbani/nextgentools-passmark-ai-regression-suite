import { chromium } from "@playwright/test";

async function testBlogSpeed() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1080 },
    userAgent: "Test/1.0",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);

  console.log("Testing blog page load time...");
  const start = Date.now();
  await page.goto("https://nextgentools.live/blog", { waitUntil: "domcontentloaded" });
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
  const end = Date.now();
  const loadTime = end - start;

  console.log(`Load time: ${loadTime}ms`);
  await browser.close();
}

testBlogSpeed().catch(console.error);
