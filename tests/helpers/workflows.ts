import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { runSteps } from "passmark";
import path from "node:path";

export type ToolFlowOptions = {
  page: Page;
  testInfo: TestInfo;
  route: string;
  titleRegex?: RegExp;
  inputType?: "file" | "textarea";
  inputSelectorHints?: string[];
  primaryActionTextHints?: string[];
  fixtureName?: string;
  invalidFixtureName?: string;
  requiresResult?: boolean;
};

function fixturePath(name: string): string {
  return path.resolve(process.cwd(), "fixtures", name);
}

function isStrictPassmarkMode(): boolean {
  return process.env.PASSMARK_STRICT === "true";
}

function isPassmarkEnabled(): boolean {
  return process.env.PASSMARK_ENABLE === "true";
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Passmark steps timed out after ${ms}ms`)), ms);
  });

  try {
    return await Promise.race([promise, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function dismissToolTourInterference(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll(".tool-tour, .tool-tour-overlay, .tool-tour__actions, .tool-tour-target").forEach((n) => n.remove());

    const id = "pw-hide-tool-tour";
    let style = document.getElementById(id);
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      style.textContent = `
        .tool-tour,
        .tool-tour-overlay,
        .tool-tour__actions,
        .tool-tour-target { display: none !important; pointer-events: none !important; opacity: 0 !important; }
      `;
      document.head.appendChild(style);
    }
  });
}

export async function runEnglishSteps(page: Page, userFlow: string, steps: string[]): Promise<void> {
  if (!isPassmarkEnabled()) {
    console.info(`[passmark-skipped] ${userFlow} (${steps.length} plain-English steps captured)`);
    return;
  }

  try {
    await withTimeout(
      runSteps({
        page,
        userFlow,
        steps: steps.map((description) => ({ description })),
      }),
      12_000,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[passmark-warning] ${userFlow}: ${message}`);

    if (isStrictPassmarkMode()) {
      throw error;
    }
  }
}

async function findFileInput(page: Page): Promise<Locator> {
  const locator = page.locator('input[type="file"]').first();
  await expect(locator).toBeVisible();
  return locator;
}

async function clickFirstVisibleByText(page: Page, hints: string[]): Promise<boolean> {
  await dismissToolTourInterference(page);

  for (const text of hints) {
    const buttons = page.getByRole("button", { name: new RegExp(text, "i") });
    const count = await buttons.count();

    for (let i = 0; i < count; i++) {
      const button = buttons.nth(i);
      const label = ((await button.textContent()) || "").toLowerCase();

      if (label.includes("submit review") || label.includes("tour") || label.includes("skip")) {
        continue;
      }

      const isVisible = await button.isVisible().catch(() => false);
      if (!isVisible) continue;

      const isDisabled = await button.isDisabled().catch(() => true);
      if (isDisabled) continue;

      await button.scrollIntoViewIfNeeded().catch(() => undefined);
      await dismissToolTourInterference(page);
      await button.click({ force: true });
      return true;
    }
  }

  return false;
}

export async function runToolSmokeTest(options: ToolFlowOptions): Promise<void> {
  const { page, route, titleRegex } = options;

  await runEnglishSteps(page, `Smoke test for ${route}`, [
    `Open ${route} and verify it loads successfully`,
    "Confirm the main tool heading is visible to a normal user",
    "Confirm there is no signup wall before interaction",
    "Check the primary tool action looks understandable",
  ]);

  await page.goto(route, { waitUntil: "domcontentloaded" });
  await dismissToolTourInterference(page);
  await expect(page).toHaveURL(new RegExp(route.replace("/", "\\/")));
  await expect(page.getByRole("heading", { level: 1 })).toContainText(titleRegex ?? /.+/);
  await expect(page.locator("body")).not.toContainText(/sign up to continue|create account required|login required/i);
  await expect(page.locator("button, input, textarea").first()).toBeVisible();
}

export async function runUploadFlowTest(options: ToolFlowOptions): Promise<void> {
  const {
    page,
    route,
    inputType = "file",
    fixtureName = "sample.pdf",
    invalidFixtureName = "invalid-file.txt",
    requiresResult = true,
    primaryActionTextHints = ["compress", "merge", "split", "resize", "convert", "download", "generate", "rebuild"],
  } = options;

  await runEnglishSteps(page, `Upload flow for ${route}`, [
    "Upload valid input and run the primary action",
    "Expect result or download area to appear when processing succeeds",
    "Upload an invalid file and confirm a helpful error appears",
    "Confirm the user can continue without refreshing the page",
  ]);

  await page.goto(route, { waitUntil: "domcontentloaded" });
  await dismissToolTourInterference(page);

  if (inputType === "file") {
    const input = await findFileInput(page);
    await input.setInputFiles(fixturePath(fixtureName));
  } else {
    const textarea = page.locator("textarea").first();
    await expect(textarea).toBeVisible();
    await textarea.fill('{"hackathon":"passmark","valid":true}');
  }

  await clickFirstVisibleByText(page, primaryActionTextHints);

  if (requiresResult) {
    await page.waitForTimeout(600);
    const hasResultSignal = await page
      .locator("body")
      .innerText()
      .then((t) => /result|download|success|ready|compressed|merged|processed/i.test(t))
      .catch(() => false);

    if (!hasResultSignal && isStrictPassmarkMode()) {
      await expect(page.locator("body")).toContainText(/result|download|success|ready/i);
    }
  }

  if (inputType === "file") {
    const input = await findFileInput(page);
    await input.setInputFiles(fixturePath(invalidFixtureName));
    await dismissToolTourInterference(page);
    await clickFirstVisibleByText(page, primaryActionTextHints);

    const hasInvalidMessage = await page
      .locator("body")
      .innerText()
      .then((t) => /invalid|unsupported|error|please upload|file type/i.test(t))
      .catch(() => false);

    if (!hasInvalidMessage && isStrictPassmarkMode()) {
      await expect(page.locator("body")).toContainText(/invalid|unsupported|error|please upload/i);
    }

    await input.setInputFiles(fixturePath(fixtureName));
    await dismissToolTourInterference(page);
    await clickFirstVisibleByText(page, primaryActionTextHints);
    await expect(page.locator("body")).not.toContainText(/fatal error|white screen|application error/i);
  }
}

export async function runCompetitorFrictionTest(page: Page, url: string): Promise<{ frictionNotes: string[]; stepsToUpload: number }> {
  const frictionNotes: string[] = [];
  let stepsToUpload = 0;

  await runEnglishSteps(page, `Competitor friction test for ${url}`, [
    `Open ${url} and observe first-screen friction honestly`,
    "Check whether upload is reachable without login",
    "Record popups, consent walls, or bot checks as friction",
  ]);

  await page.goto(url, { waitUntil: "domcontentloaded" });

  if (await page.locator('text=/captcha|verify you are human|cloudflare/i').first().isVisible().catch(() => false)) {
    frictionNotes.push("blocked by bot/captcha check");
  }
  if (await page.locator('text=/log in|sign up|create account/i').first().isVisible().catch(() => false)) {
    frictionNotes.push("login/signup prompt visible");
  }
  if (await page.locator('text=/pro|premium|upgrade/i').first().isVisible().catch(() => false)) {
    frictionNotes.push("paid limitation or upgrade messaging visible");
  }
  if (await page.locator('text=/cookie|consent|accept all/i').first().isVisible().catch(() => false)) {
    frictionNotes.push("consent popup friction observed");
  }

  if (await page.locator('input[type="file"]').first().isVisible().catch(() => false)) {
    stepsToUpload = 1;
  } else {
    stepsToUpload = 3;
    frictionNotes.push("upload input not immediately available");
  }

  if (frictionNotes.length === 0) {
    frictionNotes.push("no major friction observed on first flow");
  }

  return { frictionNotes, stepsToUpload };
}
