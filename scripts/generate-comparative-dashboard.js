import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const projectRoot = path.resolve(path.dirname(__filename), "..");
const resultsDir = path.resolve(projectRoot, "results");
const competitorResultsDir = path.resolve(projectRoot, "competitor-analysis", "results");
const outputFile = path.resolve(resultsDir, "dashboard.html");

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDuration(ms) {
  if (ms === undefined || ms === null) return "N/A";
  if (typeof ms !== "number") return String(ms);
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function sourceLabelFromPath(filePath) {
  if (filePath.endsWith("nextgentools-results.json")) {
    return "NextGenTools";
  }
  if (filePath.startsWith(competitorResultsDir)) {
    return "Competitor";
  }
  return path.basename(filePath, ".json");
}

function hostnameFromUrl(url) {
  try {
    return new URL(url, "https://example.com").hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function loadJson(filePath) {
  return fs.readFile(filePath, "utf8").then((content) => JSON.parse(content));
}

async function collectBaselineEntries() {
  const filePath = path.resolve(resultsDir, "nextgentools-results.json");
  try {
    const raw = await loadJson(filePath);
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.map((entry) => ({
      source: "NextGenTools",
      tool: entry.toolName || entry.tool || "Unknown tool",
      url: entry.url || "",
      status: entry.status || "unknown",
      durationMs: entry.durationMs ?? null,
      score: entry.evaluation?.score ?? null,
      pageLoadMs: entry.evaluation?.pageLoadMs ?? null,
      toolWorkflowMs: entry.evaluation?.toolWorkflowMs ?? null,
      fatalErrorCount: entry.evaluation?.fatalErrorCount ?? 0,
      outputReady: entry.evaluation?.outputReady ?? false,
      downloadReady: entry.evaluation?.downloadReady ?? false,
      recommendations: entry.evaluation?.recommendations ?? [],
    }));
  } catch {
    return [];
  }
}

async function collectCompetitorEntries() {
  try {
    const files = await fs.readdir(competitorResultsDir);
    const entries = [];

    for (const file of files) {
      if (!file.endsWith(".json")) continue;
      const filePath = path.resolve(competitorResultsDir, file);
      const raw = await loadJson(filePath);
      if (Array.isArray(raw)) {
        for (const item of raw) {
          entries.push(parseCompetitorJson(item, filePath));
        }
      } else {
        entries.push(parseCompetitorJson(raw, filePath));
      }
    }
    return entries;
  } catch {
    return [];
  }
}

function parseCompetitorJson(raw, filePath) {
  const site = hostnameFromUrl(raw.url || raw.target_url || "unknown");
  const tool = raw.tool || raw.toolName || raw.summary?.match(/\b(.*?)\b/)?.[1] || "Unknown tool";
  const scores = raw.scores || {};
  const metrics = raw.metrics || {};

  return {
    source: site,
    tool,
    url: raw.url || raw.target_url || "",
    status: raw.status || "unknown",
    durationMs: metrics.durationMs ?? null,
    score: scores.overall ?? null,
    performance: scores.performance ?? null,
    seo: scores.seo ?? null,
    ux: scores.ux ?? null,
    accessibility: scores.accessibility ?? null,
    conversion: scores.conversion ?? null,
    pageLoadMs: metrics.loadTimeMs ?? null,
    fatalErrorCount: metrics.consoleErrorCount ?? 0,
    outputReady: null,
    downloadReady: null,
    recommendations: Array.isArray(raw.findings)
      ? raw.findings.filter((finding) => finding.recommendation).map((finding) => finding.recommendation)
      : [],
  };
}

function buildToolComparison(baselineEntries, competitorEntries) {
  const tools = new Set();
  baselineEntries.forEach((entry) => tools.add(entry.tool));
  competitorEntries.forEach((entry) => tools.add(entry.tool));
  const sites = Array.from(new Set(competitorEntries.map((entry) => entry.source))).sort();

  const rows = Array.from(tools).sort().map((tool) => {
    const baseline = baselineEntries.find((entry) => entry.tool === tool);
    const siteScores = sites.reduce((acc, site) => {
      const matches = competitorEntries.filter((entry) => entry.tool === tool && entry.source === site);
      const latest = matches.sort((a, b) => (b.durationMs || 0) - (a.durationMs || 0))[0] || null;
      acc[site] = latest;
      return acc;
    }, {});
    return { tool, baseline, siteScores };
  });

  return { sites, rows };
}

function renderSummary(baselineEntries, competitorEntries) {
  const average = (values) => {
    const valid = values.filter((num) => typeof num === "number");
    if (valid.length === 0) return "N/A";
    return `${(valid.reduce((sum, num) => sum + num, 0) / valid.length).toFixed(1)}`;
  };

  return `
    <div class="summary">
      <div class="card"><strong>${baselineEntries.length}</strong> baseline runs</div>
      <div class="card"><strong>${competitorEntries.length}</strong> competitor runs</div>
      <div class="card"><strong>${Array.from(new Set(competitorEntries.map((entry) => entry.source))).length}</strong> competitor sites</div>
      <div class="card"><strong>${average(baselineEntries.map((entry) => entry.score))}</strong> baseline avg score</div>
      <div class="card"><strong>${average(competitorEntries.map((entry) => entry.score))}</strong> competitor avg score</div>
    </div>`;
}

function renderBaselineTable(entries) {
  const rows = entries
    .map((entry) => `
      <tr>
        <td>${escapeHtml(entry.tool)}</td>
        <td>${escapeHtml(entry.url)}</td>
        <td>${escapeHtml(entry.status)}</td>
        <td>${escapeHtml(formatDuration(entry.durationMs))}</td>
        <td>${escapeHtml(String(entry.score ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.pageLoadMs ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.toolWorkflowMs ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.fatalErrorCount ?? 0))}</td>
        <td>${escapeHtml(String(entry.outputReady ?? false))}</td>
        <td>${escapeHtml(String(entry.downloadReady ?? false))}</td>
      </tr>
    `)
    .join("\n");

  return `
    <section class="card">
      <h2>Baseline benchmark runs</h2>
      <table>
        <thead>
          <tr><th>Tool</th><th>URL</th><th>Status</th><th>Duration</th><th>Score</th><th>Load</th><th>Workflow</th><th>Errors</th><th>Output</th><th>Download</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
}

function renderCompetitorTable(entries) {
  if (entries.length === 0) {
    return `
      <section class="card">
        <h2>Competitor runs</h2>
        <p>No competitor run results were found in <code>competitor-analysis/results</code>.</p>
      </section>`;
  }

  const rows = entries
    .map((entry) => `
      <tr>
        <td>${escapeHtml(entry.source)}</td>
        <td>${escapeHtml(entry.tool)}</td>
        <td>${escapeHtml(entry.url)}</td>
        <td>${escapeHtml(entry.status)}</td>
        <td>${escapeHtml(formatDuration(entry.durationMs))}</td>
        <td>${escapeHtml(String(entry.score ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.performance ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.seo ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.ux ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.accessibility ?? "N/A"))}</td>
        <td>${escapeHtml(String(entry.conversion ?? "N/A"))}</td>
      </tr>
    `)
    .join("\n");

  return `
    <section class="card">
      <h2>Competitor runs</h2>
      <table>
        <thead>
          <tr><th>Website</th><th>Tool</th><th>URL</th><th>Status</th><th>Duration</th><th>Overall</th><th>Performance</th><th>SEO</th><th>UX</th><th>Accessibility</th><th>Conversion</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
}

function renderComparisonTable(comparison) {
  const rows = comparison.rows
    .map((row) => {
      const diffCells = comparison.sites
        .map((site) => {
          const competitor = row.siteScores[site];
          const score = competitor?.score ?? null;
          const formatted = score === null ? "N/A" : String(score);
          const baselineScore = row.baseline?.score ?? null;
          const diff = baselineScore !== null && score !== null ? ` (${score - baselineScore >= 0 ? "+" : ""}${score - baselineScore})` : "";
          return `<td>${escapeHtml(formatted)}${escapeHtml(diff)}</td>`;
        })
        .join("");

      return `
        <tr>
          <td>${escapeHtml(row.tool)}</td>
          <td>${escapeHtml(String(row.baseline?.score ?? "N/A"))}</td>
          ${diffCells}
        </tr>`;
    })
    .join("\n");

  const siteHeaders = comparison.sites.map((site) => `<th>${escapeHtml(site)}</th>`).join("");
  return `
    <section class="card">
      <h2>Tool score comparison</h2>
      <table>
        <thead>
          <tr><th>Tool</th><th>NextGenTools</th>${siteHeaders}</tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="note">Scores in parentheses are the difference from the NextGenTools baseline.</p>
    </section>`;
}

async function main() {
  const baselineEntries = await collectBaselineEntries();
  const competitorEntries = await collectCompetitorEntries();
  const comparison = buildToolComparison(baselineEntries, competitorEntries);

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NextGenTools Comparative Dashboard</title>
  <style>
    body { font-family: Inter, ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #0f172a; }
    h1 { margin-bottom: 8px; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px; box-shadow: 0 18px 50px rgba(15, 23, 42, 0.05); margin-bottom: 24px; }
    .card h2 { margin-top: 0; }
    .card table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { padding: 12px 14px; border-bottom: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; position: sticky; top: 0; }
    tbody tr:hover { background: #f8fafc; }
    .note { margin-top: 12px; color: #475569; font-size: 0.95rem; }
    code { background: #e2e8f0; padding: 2px 4px; border-radius: 4px; }
  </style>
</head>
<body>
  <h1>NextGenTools Comparative Dashboard</h1>
  <p class="note">This report combines baseline NextGenTools benchmark data with any available competitor audit results from <code>competitor-analysis/results</code>.</p>
  ${renderSummary(baselineEntries, competitorEntries)}
  ${renderBaselineTable(baselineEntries)}
  ${renderCompetitorTable(competitorEntries)}
  ${renderComparisonTable(comparison)}
</body>
</html>`;

  await fs.mkdir(resultsDir, { recursive: true });
  await fs.writeFile(outputFile, html, "utf8");
  console.log(`Comparative dashboard generated: ${outputFile}`);
}

main().catch((error) => {
  console.error("Failed to generate comparative dashboard:", error);
  process.exit(1);
});
