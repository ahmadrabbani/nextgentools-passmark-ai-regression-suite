import { test, expect, type APIRequestContext, type ConsoleMessage, type Page } from "@playwright/test";
import { toolCatalog } from "./tool-catalog.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..");
const jsonReportPath = path.resolve(projectRoot, "results", "seo-audit-report.json");
const markdownReportPath = path.resolve(projectRoot, "results", "seo-audit-report.md");

type PageAudit = {
  label: string;
  path: string;
  status: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  canonical: string;
  canonicalHttps: boolean;
  selfCanonical: boolean;
  robots: string;
  noindex: boolean;
  h1Count: number;
  h1Text: string[];
  lang: string;
  viewportMeta: boolean;
  mainLandmark: boolean;
  ogComplete: boolean;
  twitterComplete: boolean;
  jsonLdCount: number;
  imageCount: number;
  imagesMissingAlt: number;
  internalLinkCount: number;
  externalLinkCount: number;
  wordCount: number;
  consoleErrors: string[];
  pageErrors: string[];
  timings: {
    domContentLoadedMs: number | null;
    loadMs: number | null;
    responseEndMs: number | null;
  };
  score: number;
  issues: string[];
};

type SeoAuditReport = {
  generatedAt: string;
  baseUrl: string;
  auditedPageCount: number;
  summary: {
    averageScore: number;
    pagesBelow80: number;
    pagesWithNoMetaDescription: number;
    pagesWithShortMetaDescription: number;
    pagesMissingCanonical: number;
    pagesMissingOgTags: number;
    pagesMissingTwitterTags: number;
    pagesWithImagesMissingAlt: number;
    pagesWithConsoleErrors: number;
    pagesWithNoJsonLd: number;
  };
  technical: {
    robotsTxt: {
      status: number;
      present: boolean;
      hasSitemapDirective: boolean;
      preview: string;
    };
    sitemapXml: {
      status: number;
      present: boolean;
      urlCount: number;
      sampleUrls: string[];
    };
  };
  offpageReadiness: {
    note: string;
    ogCoveragePercent: number;
    twitterCoveragePercent: number;
    canonicalHttpsCoveragePercent: number;
    structuredDataCoveragePercent: number;
    sitemapBackedDiscovery: boolean;
    backlinksMeasurableFromPassmarkOnly: false;
  };
  topIssues: Array<{ issue: string; count: number }>;
  pages: PageAudit[];
};

const baseUrl = process.env.NEXTGENTOOLS_BASE_URL || "https://nextgentools.live";

const corePages = [
  { label: "Home", path: "/" },
  { label: "Tools Directory", path: "/tools" },
  { label: "Blog Index", path: "/blog" },
  { label: "About", path: "/about" },
  { label: "Contact", path: "/contact" },
  { label: "FAQ", path: "/faq" },
  { label: "Release Notes", path: "/release-notes" },
];

const categoryPages = [...new Set(toolCatalog.map((tool) => tool.path.split("/")[0]))].map((category) => ({
  label: `Category: ${category}`,
  path: `/tools/${category}`,
}));

const toolPages = toolCatalog.map((tool) => ({
  label: tool.name,
  path: `/tools/${tool.slug}`,
}));

const pagesToAudit = [...corePages, ...categoryPages, ...toolPages];

function normalizeUrl(url: string): string {
  try {
    const parsed = new URL(url, baseUrl);
    parsed.hash = "";
    if (parsed.pathname !== "/" && parsed.pathname.endsWith("/")) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return url;
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function pct(part: number, total: number): number {
  return total === 0 ? 0 : round((part / total) * 100);
}

async function fetchTechnicalFiles(request: APIRequestContext) {
  const robotsResponse = await request.get(`${baseUrl}/robots.txt`);
  const robotsText = robotsResponse.ok() ? await robotsResponse.text() : "";

  const sitemapResponse = await request.get(`${baseUrl}/sitemap.xml`);
  const sitemapText = sitemapResponse.ok() ? await sitemapResponse.text() : "";
  const sitemapUrls = [...sitemapText.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);

  return {
    robotsTxt: {
      status: robotsResponse.status(),
      present: robotsResponse.ok(),
      hasSitemapDirective: /sitemap:/i.test(robotsText),
      preview: robotsText.split("\n").slice(0, 8).join("\n"),
    },
    sitemapXml: {
      status: sitemapResponse.status(),
      present: sitemapResponse.ok(),
      urlCount: sitemapUrls.length,
      sampleUrls: sitemapUrls.slice(0, 10),
    },
  };
}

async function auditPage(page: Page, label: string, targetPath: string): Promise<PageAudit> {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  };
  const onPageError = (error: Error) => {
    pageErrors.push(error.message);
  };

  page.on("console", onConsole);
  page.on("pageerror", onPageError);

  const response = await page.goto(targetPath, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(500);

  const extracted = await page.evaluate(() => {
    const meta = (name: string, attr: "name" | "property" = "name") =>
      document.querySelector(`meta[${attr}="${name}"]`)?.getAttribute("content")?.trim() || "";

    const links = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
    const images = [...document.querySelectorAll<HTMLImageElement>("img")];
    const jsonLdScripts = [...document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')];
    const text = document.body?.innerText || "";
    const words = text.trim().split(/\s+/).filter(Boolean);
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href")?.trim() || "";
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;

    return {
      title: document.title.trim(),
      metaDescription: meta("description"),
      robots: meta("robots"),
      canonical,
      h1Text: [...document.querySelectorAll("h1")].map((node) => node.textContent?.trim() || "").filter(Boolean),
      lang: document.documentElement.lang || "",
      viewportMeta: Boolean(document.querySelector('meta[name="viewport"]')),
      mainLandmark: Boolean(document.querySelector("main")),
      og: {
        title: meta("og:title", "property"),
        description: meta("og:description", "property"),
        url: meta("og:url", "property"),
        image: meta("og:image", "property"),
      },
      twitter: {
        card: meta("twitter:card"),
        title: meta("twitter:title"),
        description: meta("twitter:description"),
        image: meta("twitter:image"),
      },
      jsonLdCount: jsonLdScripts.length,
      imageCount: images.length,
      imagesMissingAlt: images.filter((img) => !img.hasAttribute("alt") || !img.getAttribute("alt")?.trim()).length,
      internalLinkCount: links.filter((link) => {
        try {
          return new URL(link.href, location.origin).origin === location.origin;
        } catch {
          return false;
        }
      }).length,
      externalLinkCount: links.filter((link) => {
        try {
          return new URL(link.href, location.origin).origin !== location.origin;
        } catch {
          return false;
        }
      }).length,
      wordCount: words.length,
      timings: nav
        ? {
            domContentLoadedMs: nav.domContentLoadedEventEnd > 0 ? Math.round(nav.domContentLoadedEventEnd) : null,
            loadMs: nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null,
            responseEndMs: nav.responseEnd > 0 ? Math.round(nav.responseEnd) : null,
          }
        : {
            domContentLoadedMs: null,
            loadMs: null,
            responseEndMs: null,
          },
    };
  });

  page.off("console", onConsole);
  page.off("pageerror", onPageError);

  const normalizedCurrent = normalizeUrl(page.url());
  const normalizedCanonical = extracted.canonical ? normalizeUrl(extracted.canonical) : "";

  const issues: string[] = [];
  let score = 100;

  if (!extracted.title) {
    issues.push("Missing title tag");
    score -= 20;
  } else if (extracted.title.length < 20) {
    issues.push("Title tag is short");
    score -= 6;
  } else if (extracted.title.length > 65) {
    issues.push("Title tag is long");
    score -= 4;
  }

  if (!extracted.metaDescription) {
    issues.push("Missing meta description");
    score -= 18;
  } else if (extracted.metaDescription.length < 70) {
    issues.push("Meta description is short");
    score -= 8;
  } else if (extracted.metaDescription.length > 170) {
    issues.push("Meta description is long");
    score -= 4;
  }

  if (!normalizedCanonical) {
    issues.push("Missing canonical");
    score -= 12;
  } else {
    if (!normalizedCanonical.startsWith("https://")) {
      issues.push("Canonical is not HTTPS");
      score -= 8;
    }
    if (normalizedCanonical !== normalizedCurrent) {
      issues.push("Canonical does not self-reference current URL");
      score -= 5;
    }
  }

  if (extracted.h1Text.length === 0) {
    issues.push("Missing H1");
    score -= 12;
  } else if (extracted.h1Text.length > 1) {
    issues.push("Multiple H1 tags");
    score -= 4;
  }

  if (!extracted.viewportMeta) {
    issues.push("Missing viewport meta");
    score -= 8;
  }

  if (!extracted.mainLandmark) {
    issues.push("Missing main landmark");
    score -= 4;
  }

  if (!(extracted.og.title && extracted.og.description && extracted.og.url && extracted.og.image)) {
    issues.push("Incomplete Open Graph tags");
    score -= 8;
  }

  if (!(extracted.twitter.card && extracted.twitter.title && extracted.twitter.description && extracted.twitter.image)) {
    issues.push("Incomplete Twitter card tags");
    score -= 6;
  }

  if (extracted.jsonLdCount === 0) {
    issues.push("Missing structured data");
    score -= 6;
  }

  if (extracted.imagesMissingAlt > 0) {
    issues.push(`Images missing alt text: ${extracted.imagesMissingAlt}`);
    score -= Math.min(10, extracted.imagesMissingAlt);
  }

  if (consoleErrors.length > 0) {
    issues.push(`Console errors: ${consoleErrors.length}`);
    score -= Math.min(12, consoleErrors.length * 2);
  }

  if (pageErrors.length > 0) {
    issues.push(`Page errors: ${pageErrors.length}`);
    score -= Math.min(12, pageErrors.length * 2);
  }

  if (/noindex/i.test(extracted.robots)) {
    issues.push("Page marked noindex");
    score -= 10;
  }

  if (response && response.status() >= 400) {
    issues.push(`HTTP status ${response.status()}`);
    score -= 20;
  }

  score = Math.max(0, score);

  return {
    label,
    path: targetPath,
    status: response?.status() ?? 0,
    title: extracted.title,
    titleLength: extracted.title.length,
    metaDescription: extracted.metaDescription,
    metaDescriptionLength: extracted.metaDescription.length,
    canonical: extracted.canonical,
    canonicalHttps: normalizedCanonical.startsWith("https://"),
    selfCanonical: Boolean(normalizedCanonical) && normalizedCanonical === normalizedCurrent,
    robots: extracted.robots,
    noindex: /noindex/i.test(extracted.robots),
    h1Count: extracted.h1Text.length,
    h1Text: extracted.h1Text,
    lang: extracted.lang,
    viewportMeta: extracted.viewportMeta,
    mainLandmark: extracted.mainLandmark,
    ogComplete: Boolean(extracted.og.title && extracted.og.description && extracted.og.url && extracted.og.image),
    twitterComplete: Boolean(
      extracted.twitter.card &&
        extracted.twitter.title &&
        extracted.twitter.description &&
        extracted.twitter.image,
    ),
    jsonLdCount: extracted.jsonLdCount,
    imageCount: extracted.imageCount,
    imagesMissingAlt: extracted.imagesMissingAlt,
    internalLinkCount: extracted.internalLinkCount,
    externalLinkCount: extracted.externalLinkCount,
    wordCount: extracted.wordCount,
    consoleErrors,
    pageErrors,
    timings: extracted.timings,
    score,
    issues,
  };
}

function buildTopIssues(pages: PageAudit[]): Array<{ issue: string; count: number }> {
  const counts = new Map<string, number>();
  for (const page of pages) {
    for (const issue of page.issues) {
      const normalized = issue.replace(/: \d+$/, "");
      counts.set(normalized, (counts.get(normalized) || 0) + 1);
    }
  }

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([issue, count]) => ({ issue, count }));
}

function toMarkdown(report: SeoAuditReport): string {
  const topIssues = report.topIssues
    .map((item) => `- ${item.issue}: ${item.count}`)
    .join("\n");

  const rows = report.pages
    .map((page) => {
      const issues = page.issues.length ? page.issues.join("; ") : "None";
      return `| ${page.label.replace(/\|/g, "\\|")} | ${page.path} | ${page.status} | ${page.score} | ${page.titleLength} | ${page.metaDescriptionLength} | ${page.h1Count} | ${page.jsonLdCount} | ${page.imagesMissingAlt} | ${issues.replace(/\|/g, "\\|")} |`;
    })
    .join("\n");

  return `# NextGenTools SEO Audit Report

Generated: ${report.generatedAt}
Base URL: ${report.baseUrl}
Audited pages: ${report.auditedPageCount}

## Summary

- Average score: ${report.summary.averageScore}
- Pages below 80: ${report.summary.pagesBelow80}
- Pages with no meta description: ${report.summary.pagesWithNoMetaDescription}
- Pages with short meta descriptions: ${report.summary.pagesWithShortMetaDescription}
- Pages missing canonical: ${report.summary.pagesMissingCanonical}
- Pages missing Open Graph coverage: ${report.summary.pagesMissingOgTags}
- Pages missing Twitter card coverage: ${report.summary.pagesMissingTwitterTags}
- Pages with images missing alt text: ${report.summary.pagesWithImagesMissingAlt}
- Pages with console errors: ${report.summary.pagesWithConsoleErrors}
- Pages with no JSON-LD: ${report.summary.pagesWithNoJsonLd}

## Technical SEO

- robots.txt present: ${report.technical.robotsTxt.present}
- robots.txt status: ${report.technical.robotsTxt.status}
- robots.txt has sitemap directive: ${report.technical.robotsTxt.hasSitemapDirective}
- sitemap.xml present: ${report.technical.sitemapXml.present}
- sitemap.xml status: ${report.technical.sitemapXml.status}
- sitemap.xml URL count: ${report.technical.sitemapXml.urlCount}

## Off-Page Readiness

- Open Graph coverage: ${report.offpageReadiness.ogCoveragePercent}%
- Twitter card coverage: ${report.offpageReadiness.twitterCoveragePercent}%
- HTTPS canonical coverage: ${report.offpageReadiness.canonicalHttpsCoveragePercent}%
- Structured data coverage: ${report.offpageReadiness.structuredDataCoveragePercent}%
- Sitemap-backed discovery: ${report.offpageReadiness.sitemapBackedDiscovery}

Note: ${report.offpageReadiness.note}

## Top Issues

${topIssues || "- None"}

## Page Matrix

| Page | Path | Status | Score | Title Len | Meta Len | H1s | JSON-LD | Missing Alt | Issues |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
${rows}
`;
}

test.describe("SEO audit matrix", () => {
  test.describe.configure({ mode: "serial" });

  test("Generate on-page and off-page readiness SEO report", async ({ page, request }) => {
    test.setTimeout(30 * 60 * 1000);

    const technical = await fetchTechnicalFiles(request);
    const audits: PageAudit[] = [];

    for (const target of pagesToAudit) {
      audits.push(await auditPage(page, target.label, target.path));
    }

    const summary = {
      averageScore: round(audits.reduce((sum, item) => sum + item.score, 0) / audits.length),
      pagesBelow80: audits.filter((item) => item.score < 80).length,
      pagesWithNoMetaDescription: audits.filter((item) => item.metaDescriptionLength === 0).length,
      pagesWithShortMetaDescription: audits.filter(
        (item) => item.metaDescriptionLength > 0 && item.metaDescriptionLength < 70,
      ).length,
      pagesMissingCanonical: audits.filter((item) => !item.canonical).length,
      pagesMissingOgTags: audits.filter((item) => !item.ogComplete).length,
      pagesMissingTwitterTags: audits.filter((item) => !item.twitterComplete).length,
      pagesWithImagesMissingAlt: audits.filter((item) => item.imagesMissingAlt > 0).length,
      pagesWithConsoleErrors: audits.filter((item) => item.consoleErrors.length > 0 || item.pageErrors.length > 0).length,
      pagesWithNoJsonLd: audits.filter((item) => item.jsonLdCount === 0).length,
    };

    const report: SeoAuditReport = {
      generatedAt: new Date().toISOString(),
      baseUrl,
      auditedPageCount: audits.length,
      summary,
      technical,
      offpageReadiness: {
        note:
          "This report can validate public SEO readiness signals such as sitemap discoverability, canonical coverage, structured data, and social-preview metadata. True backlink health, referring domains, search-console visibility, and keyword rankings require external sources such as Google Search Console, Ahrefs, Semrush, or Majestic.",
        ogCoveragePercent: pct(audits.filter((item) => item.ogComplete).length, audits.length),
        twitterCoveragePercent: pct(audits.filter((item) => item.twitterComplete).length, audits.length),
        canonicalHttpsCoveragePercent: pct(audits.filter((item) => item.canonicalHttps).length, audits.length),
        structuredDataCoveragePercent: pct(audits.filter((item) => item.jsonLdCount > 0).length, audits.length),
        sitemapBackedDiscovery: technical.robotsTxt.hasSitemapDirective && technical.sitemapXml.present,
        backlinksMeasurableFromPassmarkOnly: false,
      },
      topIssues: buildTopIssues(audits),
      pages: audits,
    };

    await fs.mkdir(path.dirname(jsonReportPath), { recursive: true });
    await fs.writeFile(jsonReportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
    await fs.writeFile(markdownReportPath, `${toMarkdown(report)}\n`, "utf8");

    expect(report.auditedPageCount).toBeGreaterThan(50);
    expect(report.technical.robotsTxt.present).toBe(true);
    expect(report.technical.sitemapXml.present).toBe(true);
  });
});
