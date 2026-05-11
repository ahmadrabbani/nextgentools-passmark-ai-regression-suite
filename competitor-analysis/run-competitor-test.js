import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { chromium } from "@playwright/test";
import { competitorToolTests } from "./tests/index.js";

const args = parseArgs(process.argv.slice(2));
const toolConfig = competitorToolTests[args.tool];

if (!args.url || !args.tool || !toolConfig) {
  failAndExit(`Usage: node run-competitor-test.js --url <public-url> --tool <tool-slug> [--runId 123]`);
}

const scriptRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname));
const repoRoot = path.resolve(scriptRoot, "..");
const screenshotDir = path.resolve(repoRoot, "public", "competitor-analysis");
const resultDir = path.resolve(repoRoot, "competitor-analysis", "results");
fs.mkdirSync(screenshotDir, { recursive: true });
fs.mkdirSync(resultDir, { recursive: true });

const runId = args.runId || `manual-${Date.now()}`;
const screenshotName = `competitor-analysis-${sanitize(toolConfig.tool)}-${sanitize(String(runId))}.png`;
const screenshotAbsolutePath = path.join(screenshotDir, screenshotName);
const screenshotRelativePath = `/competitor-analysis/${screenshotName}`;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1080 },
  userAgent: "NextGenToolsCompetitorAuditBot/1.0 (public-page-low-volume-audit)",
});
const page = await context.newPage();

page.setDefaultTimeout(45000);

const consoleErrors = [];
page.on("console", (message) => {
  if (message.type() === "error") {
    consoleErrors.push(message.text());
  }
});

const errorSummary = {
  pageErrors: [],
};

page.on("pageerror", (error) => {
  errorSummary.pageErrors.push(error.message);
});

let result;

try {
  const startAt = Date.now();
  const response = await page.goto(args.url, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });

  await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);

  const audit = await page.evaluate((config) => {
    const text = (element) => (element?.textContent || "").trim();
    const visible = (element) => {
      if (!(element instanceof HTMLElement)) {
        return false;
      }

      const style = window.getComputedStyle(element);
      const rect = element.getBoundingClientRect();

      return style.visibility !== "hidden" && style.display !== "none" && rect.width > 0 && rect.height > 0;
    };

    const bodyText = (document.body?.innerText || "").toLowerCase();
    const title = document.title.trim();
    const description = document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() || "";
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || "";
    const h1 = document.querySelector("h1");
    const main = document.querySelector("main");
    const structuredDataNodes = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
    const uploadElements = Array.from(document.querySelectorAll('input[type="file"], [data-dropzone], [class*="dropzone"], [class*="upload"], [aria-label*="upload" i], button, a'));
    const visibleUploadElements = uploadElements.filter(visible);
    const adSelectors = [
      '[id*="ad"]',
      '[class*="ad-"]',
      '[class*="ads"]',
      'iframe[src*="doubleclick"]',
      'iframe[src*="googlesyndication"]',
      'iframe[src*="adservice"]',
    ];

    const titleLower = title.toLowerCase();
    const descriptionLower = description.toLowerCase();
    const h1Lower = text(h1).toLowerCase();

    const hasHeadingMatch = config.headingKeywords.every((keyword) => h1Lower.includes(keyword) || titleLower.includes(keyword));
    const hasPurposeMatch = config.purposeKeywords.some((keyword) => bodyText.includes(keyword) || descriptionLower.includes(keyword));
    const ctaMatches = visibleUploadElements
      .map((element) => text(element).toLowerCase() || (element.getAttribute("aria-label") || "").toLowerCase() || (element.getAttribute("placeholder") || "").toLowerCase())
      .filter(Boolean);

    const hasUploadCTA = ctaMatches.some((candidate) => config.ctaKeywords.some((keyword) => candidate.includes(keyword)));
    const visibleAds = adSelectors.reduce((total, selector) => total + document.querySelectorAll(selector).length, 0);
    const loginRequiredEarly = /(log in|login|sign in|sign up|start free trial|upgrade to pro|continue with google)/i.test(bodyText)
      && bodyText.indexOf("login") < 6000;
    const paywallDetected = /(pro only|premium|upgrade|free trial|pricing plan|subscription)/i.test(bodyText);
    const fatalVisible = /(something went wrong|error|failed|unavailable|worker failed)/i.test(bodyText);
    const totalImages = document.images.length;
    const imagesWithoutAlt = Array.from(document.images).filter((image) => !(image.getAttribute("alt") || "").trim()).length;
    const buttonsWithoutLabel = Array.from(document.querySelectorAll("button")).filter((button) => {
      const aria = button.getAttribute("aria-label") || "";
      return !aria.trim() && !text(button);
    }).length;
    const unlabeledInputs = Array.from(document.querySelectorAll("input, textarea, select")).filter((input) => {
      const aria = input.getAttribute("aria-label") || "";
      const id = input.getAttribute("id");
      const linkedLabel = id ? document.querySelector(`label[for="${id}"]`) : null;
      return !aria.trim() && !linkedLabel && input.getAttribute("type") !== "hidden";
    }).length;

    const navigationEntry = performance.getEntriesByType("navigation")[0];
    const loadTimeMs = navigationEntry ? Math.round(navigationEntry.loadEventEnd || navigationEntry.duration || 0) : 0;

    return {
      title,
      description,
      h1: text(h1),
      metrics: {
        loadTimeMs,
        hasTitle: title.length > 0,
        hasMetaDescription: description.length > 0,
        hasH1: !!h1,
        hasCanonical: canonical.length > 0,
        hasStructuredContent: structuredDataNodes.length > 0 || !!main,
        hasUploadCTA,
        hasClearHeading: hasHeadingMatch,
        hasVisiblePurpose: hasPurposeMatch,
        loginRequiredEarly,
        paywallDetected,
        fatalVisible,
        visibleAds,
        totalImages,
        imagesWithoutAlt,
        buttonsWithoutLabel,
        unlabeledInputs,
      },
    };
  }, toolConfig);

  await page.screenshot({
    path: screenshotAbsolutePath,
    fullPage: true,
  });

  const statusCode = response?.status() ?? 0;
  const findings = buildFindings(audit.metrics, toolConfig, statusCode, consoleErrors, errorSummary.pageErrors);
  const scores = buildScores(audit.metrics);
  const endAt = Date.now();

  result = {
    url: args.url,
    tool: toolConfig.tool,
    status: scores.overall >= 45 ? "passed" : "failed",
    scores,
    metrics: {
      statusCode,
      loadTimeMs: audit.metrics.loadTimeMs,
      hasTitle: audit.metrics.hasTitle,
      hasMetaDescription: audit.metrics.hasMetaDescription,
      hasH1: audit.metrics.hasH1,
      hasUploadCTA: audit.metrics.hasUploadCTA,
      loginRequiredEarly: audit.metrics.loginRequiredEarly,
      paywallDetected: audit.metrics.paywallDetected,
      hasCanonical: audit.metrics.hasCanonical,
      hasStructuredContent: audit.metrics.hasStructuredContent,
      visibleAds: audit.metrics.visibleAds,
      imagesWithoutAlt: audit.metrics.imagesWithoutAlt,
      buttonsWithoutLabel: audit.metrics.buttonsWithoutLabel,
      unlabeledInputs: audit.metrics.unlabeledInputs,
      consoleErrorCount: consoleErrors.length,
      pageErrorCount: errorSummary.pageErrors.length,
      startedAt: new Date(startAt).toISOString(),
      completedAt: new Date(endAt).toISOString(),
      durationMs: endAt - startAt,
    },
    findings,
    summary: buildSummary(toolConfig, scores, findings, audit.metrics),
    screenshot: screenshotRelativePath,
  };
} catch (error) {
  result = {
    url: args.url,
    tool: args.tool,
    status: "failed",
    scores: {
      performance: 0,
      seo: 0,
      ux: 0,
      accessibility: 0,
      conversion: 0,
      overall: 0,
    },
    metrics: {
      loadTimeMs: 0,
      hasTitle: false,
      hasMetaDescription: false,
      hasH1: false,
      hasUploadCTA: false,
      loginRequiredEarly: false,
      paywallDetected: false,
    },
    findings: [
      {
        category: "error",
        severity: "critical",
        title: "Runner execution error",
        details: error instanceof Error ? error.message : String(error),
        recommendation: "Verify the target page remains public and that Playwright can load it without extra anti-bot or authentication steps.",
      },
    ],
    summary: "The competitor analysis runner failed before the audit could finish.",
    screenshot: fs.existsSync(screenshotAbsolutePath) ? screenshotRelativePath : null,
  };
} finally {
  await context.close();
  await browser.close();
}

const resultPath = path.resolve(resultDir, `run-${sanitize(String(runId))}.json`);
fs.writeFileSync(resultPath, JSON.stringify(result, null, 2));
process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

function parseArgs(argv) {
  const parsed = {};

  for (let index = 0; index < argv.length; index += 1) {
    const part = argv[index];
    if (!part.startsWith("--")) {
      continue;
    }

    parsed[part.slice(2)] = argv[index + 1];
    index += 1;
  }

  return parsed;
}

function buildScores(metrics) {
  const performance = metrics.loadTimeMs <= 0 ? 40
    : metrics.loadTimeMs <= 1800 ? 95
    : metrics.loadTimeMs <= 2500 ? 85
    : metrics.loadTimeMs <= 3500 ? 72
    : metrics.loadTimeMs <= 5000 ? 58
    : 40;

  let seo = 0;
  seo += metrics.hasTitle ? 22 : 0;
  seo += metrics.hasMetaDescription ? 20 : 0;
  seo += metrics.hasH1 ? 18 : 0;
  seo += metrics.hasCanonical ? 20 : 0;
  seo += metrics.hasStructuredContent ? 20 : 0;

  let ux = 0;
  ux += metrics.hasUploadCTA ? 30 : 0;
  ux += metrics.hasClearHeading ? 25 : 0;
  ux += metrics.hasVisiblePurpose ? 25 : 0;
  ux += metrics.fatalVisible ? 0 : 20;

  let accessibility = 100;
  accessibility -= Math.min(30, metrics.imagesWithoutAlt * 5);
  accessibility -= Math.min(25, metrics.buttonsWithoutLabel * 8);
  accessibility -= Math.min(25, metrics.unlabeledInputs * 8);
  accessibility = Math.max(0, accessibility);

  let conversion = 100;
  conversion -= metrics.loginRequiredEarly ? 30 : 0;
  conversion -= metrics.paywallDetected ? 20 : 0;
  conversion -= Math.min(25, metrics.visibleAds * 5);
  conversion -= metrics.hasUploadCTA ? 0 : 25;
  conversion = Math.max(0, conversion);

  const overall = Math.round((performance + seo + ux + accessibility + conversion) / 5);

  return { performance, seo, ux, accessibility, conversion, overall };
}

function buildFindings(metrics, toolConfig, statusCode, consoleErrors, pageErrors) {
  const findings = [];

  if (statusCode >= 400 || statusCode === 0) {
    findings.push({
      category: "error",
      severity: "critical",
      title: "Page failed to load cleanly",
      details: `The target URL returned HTTP ${statusCode || "unknown"} during the audit.`,
      recommendation: "Verify that the page is public, stable, and not redirecting to an unavailable or blocked route.",
    });
  }

  if (!metrics.hasMetaDescription) {
    findings.push({
      category: "seo",
      severity: "medium",
      title: "Meta description missing",
      details: "The page does not expose a useful meta description.",
      recommendation: "Add a keyword-rich meta description aligned with the tool intent and conversion promise.",
    });
  }

  if (!metrics.hasCanonical) {
    findings.push({
      category: "seo",
      severity: "medium",
      title: "Canonical link missing",
      details: "No canonical URL was detected on the page.",
      recommendation: "Add a canonical tag to reduce duplicate-indexation risk across variants and campaign URLs.",
    });
  }

  if (!metrics.hasStructuredContent) {
    findings.push({
      category: "seo",
      severity: "low",
      title: "Structured content signals are thin",
      details: "The page shows weak semantic or structured-data signals for search engines.",
      recommendation: "Add schema markup or clearer semantic structure around the tool purpose and FAQ/help content.",
    });
  }

  if (!metrics.hasUploadCTA && !["json-formatter", "character-counter"].includes(toolConfig.tool)) {
    findings.push({
      category: "ux",
      severity: "high",
      title: "Primary upload CTA is not obvious",
      details: "The audit could not detect a visible upload or start CTA near the public tool interface.",
      recommendation: "Make the main call to action larger, visible above the fold, and explicitly tied to the tool task.",
    });
  }

  if (metrics.loginRequiredEarly) {
    findings.push({
      category: "conversion",
      severity: "high",
      title: "Login friction appears before basic evaluation",
      details: "The page surfaces login or account prompts very early in the public flow.",
      recommendation: "Delay login pressure until after the visitor understands the tool value or completes a lightweight first action.",
    });
  }

  if (metrics.paywallDetected) {
    findings.push({
      category: "conversion",
      severity: "medium",
      title: "Paywall or upgrade messaging is prominent",
      details: "Premium or upgrade messaging is visible during the initial public page evaluation.",
      recommendation: "Balance upsell prompts with clearer proof of free utility to reduce friction on first visit.",
    });
  }

  if (metrics.visibleAds >= 3) {
    findings.push({
      category: "conversion",
      severity: "medium",
      title: "Visible distractions compete with the core CTA",
      details: `The audit found approximately ${metrics.visibleAds} potential ad or distraction containers on the page.`,
      recommendation: "Reduce visual clutter around the fold so the main tool CTA stays dominant.",
    });
  }

  if (metrics.imagesWithoutAlt > 0 || metrics.buttonsWithoutLabel > 0 || metrics.unlabeledInputs > 0) {
    findings.push({
      category: "accessibility",
      severity: "medium",
      title: "Basic accessibility labeling gaps detected",
      details: `Missing alt text: ${metrics.imagesWithoutAlt}, unlabeled buttons: ${metrics.buttonsWithoutLabel}, unlabeled inputs: ${metrics.unlabeledInputs}.`,
      recommendation: "Add alt text, aria labels, and linked form labels to tighten baseline accessibility.",
    });
  }

  if (metrics.loadTimeMs > 3500) {
    findings.push({
      category: "performance",
      severity: metrics.loadTimeMs > 5000 ? "high" : "medium",
      title: "Initial load time is slower than ideal",
      details: `The page reached load completion in about ${metrics.loadTimeMs}ms during this audit.`,
      recommendation: "Trim blocking scripts, reduce asset weight, and prioritize above-the-fold tool UI rendering.",
    });
  }

  if (consoleErrors.length > 0 || pageErrors.length > 0 || metrics.fatalVisible) {
    findings.push({
      category: "error",
      severity: "high",
      title: "Runtime errors or fatal UI language detected",
      details: `Console errors: ${consoleErrors.length}. Page errors: ${pageErrors.length}. Fatal UI text detected: ${metrics.fatalVisible ? "yes" : "no"}.`,
      recommendation: "Review console/runtime failures and any broken-state copy visible during the first user interaction window.",
    });
  }

  return findings;
}

function buildSummary(toolConfig, scores, findings, metrics) {
  const strengths = [];
  const weaknesses = [];

  if (scores.performance >= 80) strengths.push("loads relatively quickly");
  if (scores.seo >= 80) strengths.push("has solid baseline SEO signals");
  if (scores.ux >= 80) strengths.push("communicates the tool purpose clearly");
  if (scores.conversion >= 80) strengths.push("keeps early conversion friction low");

  if (metrics.loginRequiredEarly) weaknesses.push("introduces account friction early");
  if (!metrics.hasMetaDescription) weaknesses.push("misses a useful meta description");
  if (!metrics.hasUploadCTA && !["json-formatter", "character-counter"].includes(toolConfig.tool)) weaknesses.push("does not surface the main CTA clearly");
  if (metrics.visibleAds >= 3) weaknesses.push("shows noticeable visual distractions");
  if (metrics.loadTimeMs > 3500) weaknesses.push("loads slower than ideal");

  const strengthText = strengths.length > 0 ? strengths.join(", ") : "provides a usable public-page baseline";
  const weaknessText = weaknesses.length > 0 ? weaknesses.join(", ") : "shows no major first-pass issues in the measured public-page heuristics";

  return `${toolConfig.label} on this public page ${strengthText}, but ${weaknessText}. ${findings.length} notable findings were recorded in this run.`;
}

function sanitize(value) {
  return value.toLowerCase().replace(/[^a-z0-9-_]+/g, "-");
}

function failAndExit(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
