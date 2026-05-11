import fs from "node:fs/promises";
import path from "node:path";

const projectRoot = path.resolve(new URL("..", import.meta.url).pathname);
const resultsDir = path.resolve(projectRoot, "results");
const inputFile = path.resolve(resultsDir, "nextgentools-results.json");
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
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function renderEntry(entry) {
  const evaluation = entry.evaluation || {};
  const recommendations = (evaluation.recommendations || []).map(
    (item) => `<li>${escapeHtml(item)}</li>`,
  ).join("\n") || "<li>None</li>";

  return `
    <tr>
      <td>${escapeHtml(entry.toolName)}</td>
      <td><a href="${escapeHtml(entry.url)}" target="_blank">${escapeHtml(entry.url)}</a></td>
      <td>${escapeHtml(entry.status)}</td>
      <td>${escapeHtml(formatDuration(entry.durationMs))}</td>
      <td>${escapeHtml(String(evaluation.score ?? "N/A"))}</td>
      <td>${escapeHtml(String(evaluation.pageLoadMs ?? "N/A"))}</td>
      <td>${escapeHtml(String(evaluation.toolWorkflowMs ?? "N/A"))}</td>
      <td>${escapeHtml(String(evaluation.fatalErrorCount ?? 0))}</td>
      <td>${escapeHtml(String(evaluation.outputReady ?? false))}</td>
      <td>${escapeHtml(String(evaluation.downloadReady ?? false))}</td>
      <td><ul>${recommendations}</ul></td>
    </tr>`;
}

async function main() {
  try {
    const raw = await fs.readFile(inputFile, "utf8");
    const entries = JSON.parse(raw);
    if (!Array.isArray(entries)) {
      throw new Error("Expected nextgentools-results.json to contain an array.");
    }

    const summary = {
      total: entries.length,
      passed: entries.filter((entry) => entry.status === "passed").length,
      failed: entries.filter((entry) => entry.status === "failed").length,
      averageScore: entries
        .map((entry) => entry.evaluation?.score)
        .filter((score) => typeof score === "number")
        .reduce((sum, score) => sum + score, 0),
    };

    const averageScore = summary.averageScore
      ? (summary.averageScore / entries.filter((entry) => typeof entry.evaluation?.score === "number").length).toFixed(1)
      : "N/A";

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NextGenTools Passmark Dashboard</title>
  <style>
    body { font-family: Inter, ui-sans-serif, system-ui, sans-serif; margin: 0; padding: 32px; background: #f8fafc; color: #0f172a; }
    h1 { margin-bottom: 8px; }
    .summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 24px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 16px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.04); }
    .card strong { display: block; font-size: 28px; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e2e8f0; }
    th, td { padding: 12px 14px; text-align: left; border-bottom: 1px solid #e2e8f0; }
    th { background: #f1f5f9; font-weight: 700; position: sticky; top: 0; }
    tbody tr:hover { background: #f8fafc; }
    td ul { margin: 0; padding-left: 18px; }
    .small { font-size: 0.95rem; color: #475569; }
  </style>
</head>
<body>
  <h1>NextGenTools Passmark Dashboard</h1>
  <p class="small">Generated from <code>results/nextgentools-results.json</code>.</p>
  <div class="summary">
    <div class="card"><strong>${summary.total}</strong>Total runs</div>
    <div class="card"><strong>${summary.passed}</strong>Passed</div>
    <div class="card"><strong>${summary.failed}</strong>Failed</div>
    <div class="card"><strong>${averageScore}</strong>Average score</div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Tool</th>
        <th>URL</th>
        <th>Status</th>
        <th>Duration</th>
        <th>Score</th>
        <th>Page load</th>
        <th>Workflow</th>
        <th>Fatal errors</th>
        <th>Output</th>
        <th>Download</th>
        <th>Recommendations</th>
      </tr>
    </thead>
    <tbody>
      ${entries.map(renderEntry).join("\n")}
    </tbody>
  </table>
</body>
</html>`;

    await fs.mkdir(resultsDir, { recursive: true });
    await fs.writeFile(outputFile, html, "utf8");
    console.log(`Dashboard generated: ${outputFile}`);
  } catch (error) {
    console.error("Error generating dashboard:", error);
    process.exit(1);
  }
}

main();
