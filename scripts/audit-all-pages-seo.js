import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import xml2js from "xml2js";

const __filename = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(__filename), "..");
const resultsDir = path.resolve(projectRoot, "results");
const reportFile = path.resolve(resultsDir, "seo-audit-all-pages.json");

async function fetchSitemap(url) {
  try {
    const response = await fetch(url);
    const xml = await response.text();
    const parser = new xml2js.Parser();
    const result = await parser.parseStringPromise(xml);
    return result.urlset.url.map((entry) => entry.loc[0]);
  } catch (error) {
    console.error("Failed to fetch sitemap:", error.message);
    return [];
  }
}

async function auditPage(page, url) {
  const startAt = Date.now();
  const consoleErrors = [];
  const pageErrors = [];

  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text());
    }
  });

  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  try {
    const response = await page.goto(url, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(500);

    const audit = await page.evaluate(() => {
      const title = document.title.trim();
      const description = document.querySelector('meta[name="description"]')?.getAttribute("content")?.trim() || "";
      const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || "";
      const h1 = document.querySelector("h1");
      const h1Text = (h1?.textContent || "").trim();
      const headings = {
        h1: document.querySelectorAll("h1").length,
        h2: document.querySelectorAll("h2").length,
        h3: document.querySelectorAll("h3").length,
      };
      const internalLinks = Array.from(document.querySelectorAll("a[href^='/'], a[href*='nextgentools']")).length;
      const externalLinks = Array.from(document.querySelectorAll("a[href^='http']:not([href*='nextgentools'])")).filter(
        (link) =>
          !link.href.includes("javascript:") &&
          !link.href.includes("mailto:") &&
          !link.href.includes("tel:")
      ).length;
      const images = document.images.length;
      const imagesWithoutAlt = Array.from(document.images).filter((img) => !(img.getAttribute("alt") || "").trim()).length;
      const bodyText = document.body?.innerText || "";
      const wordCount = bodyText.split(/\s+/).filter(Boolean).length;
      const structuredData = document.querySelectorAll('script[type="application/ld+json"]').length;
      const viewport = document.querySelector('meta[name="viewport"]');
      const robots = document.querySelector('meta[name="robots"]')?.getAttribute("content") || "";
      const og = {
        title: document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "",
        description: document.querySelector('meta[property="og:description"]')?.getAttribute("content") || "",
        image: document.querySelector('meta[property="og:image"]')?.getAttribute("content") || "",
      };

      const navigationEntry = performance.getEntriesByType("navigation")[0];
      const loadTimeMs = navigationEntry ? Math.round(navigationEntry.loadEventEnd || navigationEntry.duration || 0) : 0;

      return {
        title,
        description,
        h1Text,
        headings,
        internalLinks,
        externalLinks,
        images,
        imagesWithoutAlt,
        wordCount,
        structuredData,
        hasViewport: !!viewport,
        robots,
        og,
        loadTimeMs,
      };
    });

    const statusCode = response?.status() ?? 0;
    const endAt = Date.now();

    return {
      url,
      status: statusCode === 200 ? "ok" : `error-${statusCode}`,
      statusCode,
      loadTimeMs: endAt - startAt,
      ...audit,
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      audit: {
        issues: buildIssues(audit, statusCode),
      },
    };
  } catch (error) {
    return {
      url,
      status: "failed",
      statusCode: 0,
      loadTimeMs: Date.now() - startAt,
      error: error.message,
      audit: {
        issues: [{ severity: "critical", type: "load-error", message: error.message }],
      },
    };
  }
}

function buildIssues(audit, statusCode) {
  const issues = [];

  if (statusCode >= 400) {
    issues.push({
      severity: "critical",
      type: "http-error",
      message: `Page returned HTTP ${statusCode}`,
    });
  }

  if (!audit.title || audit.title.length < 30) {
    issues.push({
      severity: "high",
      type: "title",
      message: `Title is missing or too short (${audit.title?.length || 0} chars). Target 50-60 chars.`,
    });
  }

  if (!audit.description || audit.description.length < 50) {
    issues.push({
      severity: "high",
      type: "meta-description",
      message: `Meta description is missing or too short (${audit.description?.length || 0} chars). Target 150-160 chars.`,
    });
  }

  if (!audit.h1Text) {
    issues.push({
      severity: "high",
      type: "h1",
      message: "Page missing H1 tag. Every page needs exactly one H1.",
    });
  } else if (audit.h1Text.length > 200) {
    issues.push({
      severity: "medium",
      type: "h1",
      message: `H1 is too long (${audit.h1Text.length} chars). Keep under 100 chars.`,
    });
  }

  if (audit.headings.h1 > 1) {
    issues.push({
      severity: "medium",
      type: "h1",
      message: `Multiple H1 tags detected (${audit.headings.h1}). Use only one H1 per page.`,
    });
  }

  if (audit.headings.h1 === 0 && audit.headings.h2 > 0) {
    issues.push({
      severity: "medium",
      type: "heading-structure",
      message: "Page has H2+ but no H1. Fix heading hierarchy.",
    });
  }

  if (audit.imagesWithoutAlt > 0) {
    issues.push({
      severity: "medium",
      type: "accessibility",
      message: `${audit.imagesWithoutAlt} images missing alt text. Add descriptive alt attributes.`,
    });
  }

  if (audit.wordCount < 100 && !audit.url.includes("/tools/")) {
    issues.push({
      severity: "medium",
      type: "content-thin",
      message: `Page has only ${audit.wordCount} words. Add more context for better SEO.`,
    });
  }

  if (audit.structuredData === 0 && audit.url.includes("/blog/")) {
    issues.push({
      severity: "medium",
      type: "structured-data",
      message: "Blog page missing schema.org structured data.",
    });
  }

  if (audit.robots.includes("noindex")) {
    issues.push({
      severity: "critical",
      type: "robots",
      message: "Page is explicitly noindex. Remove unless intentional.",
    });
  }

  if (audit.loadTimeMs > 3000) {
    issues.push({
      severity: "medium",
      type: "performance",
      message: `Page load time is ${audit.loadTimeMs}ms. Target under 2500ms.`,
    });
  }

  if (!audit.og.title || !audit.og.description) {
    issues.push({
      severity: "low",
      type: "social-meta",
      message: "Missing or incomplete Open Graph tags for social sharing.",
    });
  }

  if (audit.internalLinks === 0 && audit.url !== "/" && !audit.url.includes("/tools/")) {
    issues.push({
      severity: "low",
      type: "internal-linking",
      message: "Page has no internal links. Add links to related pages.",
    });
  }

  return issues;
}

function scoreAudit(audit) {
  let score = 100;
  audit.audit.issues.forEach((issue) => {
    if (issue.severity === "critical") score -= 25;
    else if (issue.severity === "high") score -= 10;
    else if (issue.severity === "medium") score -= 5;
    else if (issue.severity === "low") score -= 2;
  });
  return Math.max(0, score);
}

function summarizeResults(results) {
  const byStatus = {};
  const byIssueType = {};
  let totalScore = 0;
  let pageCount = results.length;

  results.forEach((result) => {
    const status = result.status;
    byStatus[status] = (byStatus[status] || 0) + 1;

    if (result.audit?.issues) {
      result.audit.issues.forEach((issue) => {
        byIssueType[issue.type] = (byIssueType[issue.type] || 0) + 1;
      });
    }

    totalScore += scoreAudit(result);
  });

  const avgScore = Math.round(totalScore / pageCount);
  const criticalIssues = results.filter((r) => r.audit?.issues?.some((i) => i.severity === "critical")).length;
  const highIssues = results.filter((r) => r.audit?.issues?.some((i) => i.severity === "high")).length;

  return {
    pageCount,
    avgScore,
    byStatus,
    byIssueType,
    criticalIssues,
    highIssues,
    pageScores: results.map((r) => ({ url: r.url, score: scoreAudit(r), issues: r.audit?.issues?.length || 0 })),
  };
}

async function main() {
  console.log("Fetching sitemap...");
  const urls = await fetchSitemap("https://nextgentools.live/sitemap.xml");
  console.log(`Found ${urls.length} pages to audit.\n`);

  const browser = await chromium.launch({ headless: true });
  const results = [];
  let audited = 0;

  for (const url of urls) {
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1080 },
        userAgent: "NextGenTools-SEO-Audit/1.0",
      });
      const page = await context.newPage();
      page.setDefaultTimeout(30000);

      process.stdout.write(`\r[${audited + 1}/${urls.length}] Auditing ${url.substring(0, 50)}...`);

      const result = await auditPage(page, url);
      results.push(result);
      audited += 1;

      await context.close();
    } catch (error) {
      console.error(`\nFailed to audit ${url}:`, error.message);
    }
  }

  await browser.close();

  const summary = summarizeResults(results);
  const report = {
    timestamp: new Date().toISOString(),
    siteName: "NextGenTools",
    summary,
    results: results.sort((a, b) => scoreAudit(a) - scoreAudit(b)),
  };

  await fs.mkdir(resultsDir, { recursive: true });
  await fs.writeFile(reportFile, JSON.stringify(report, null, 2), "utf8");

  console.log(`\n\n✅ SEO audit complete!\n`);
  console.log(`Report saved to: ${reportFile}\n`);
  console.log(`Summary:`);
  console.log(`  Total pages: ${summary.pageCount}`);
  console.log(`  Average score: ${summary.avgScore}/100`);
  console.log(`  Pages by status:`, summary.byStatus);
  console.log(`  Critical issues: ${summary.criticalIssues}`);
  console.log(`  High severity: ${summary.highIssues}`);
  console.log(`\nTop 10 pages needing fixes:`);
  summary.pageScores.slice(0, 10).forEach((p, i) => {
    console.log(`  ${i + 1}. ${p.url} (${p.score}/100) - ${p.issues} issues`);
  });
}

main().catch((error) => {
  console.error("Audit failed:", error);
  process.exit(1);
});
