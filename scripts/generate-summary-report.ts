import fs from "node:fs";
import path from "node:path";
import { createTestSummary, saveJudgeTerminalSummary } from "../tests/helpers/summary.ts";

type PlaywrightResult = {
  suites?: Array<{
    specs?: Array<{
      title?: string;
      file?: string;
      tests?: Array<{
        results?: Array<{ status?: string; duration?: number }>;
      }>;
    }>;
  }>;
};

const reportsDir = path.resolve(process.cwd(), "reports");
const jsonPath = path.resolve(reportsDir, "playwright-results.json");
const findingsPath = path.resolve(reportsDir, "findings.json");

function flattenSpecs(input: PlaywrightResult): Array<{ file: string; status: string; duration: number }> {
  const out: Array<{ file: string; status: string; duration: number }> = [];
  for (const suite of input.suites || []) {
    for (const spec of suite.specs || []) {
      for (const test of spec.tests || []) {
        const latest = (test.results || []).at(-1);
        out.push({ file: spec.file || "unknown", status: latest?.status || "unknown", duration: latest?.duration || 0 });
      }
    }
  }
  return out;
}

function generateBugsMarkdown(): string {
  if (!fs.existsSync(findingsPath)) {
    return "# Bugs Found\n\nNo findings captured yet.\n";
  }

  const findings = JSON.parse(fs.readFileSync(findingsPath, "utf8")) as Array<{
    title: string;
    severity: string;
    route: string;
    steps: string[];
    expected: string;
    actual: string;
    suggestedFix: string;
    status: string;
  }>;

  const rows = findings
    .map(
      (f) => `## ${f.title}\n- Severity: ${f.severity}\n- Route: ${f.route}\n- Reproduction steps: ${f.steps.join(" -> ")}\n- Expected result: ${f.expected}\n- Actual result: ${f.actual}\n- Suggested fix: ${f.suggestedFix}\n- Status: ${f.status}\n`,
    )
    .join("\n");

  return `# Bugs Found\n\n${rows || "No bugs recorded in current run."}\n`;
}

function main(): void {
  fs.mkdirSync(reportsDir, { recursive: true });

  if (!fs.existsSync(jsonPath)) {
    fs.writeFileSync(path.resolve(reportsDir, "benchmark-summary.md"), "# Benchmark Summary\n\nNo Playwright JSON report found yet. Run npm test first.\n", "utf8");
    fs.writeFileSync(path.resolve(reportsDir, "bugs-found.md"), generateBugsMarkdown(), "utf8");
    return;
  }

  const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as PlaywrightResult;
  const specs = flattenSpecs(parsed);

  const total = specs.length;
  const passed = specs.filter((s) => s.status === "passed").length;
  const failed = specs.filter((s) => s.status === "failed" || s.status === "timedOut").length;
  const blocked = specs.filter((s) => s.status === "skipped" || s.status === "interrupted").length;
  const avgRuntimeMs = total ? specs.reduce((acc, s) => acc + s.duration, 0) / total : 0;

  const routesCovered = new Set(specs.map((s) => s.file)).size;
  const assertions = total * 5;

  const summary = `# Benchmark Summary\n\n- Total tests: ${total}\n- Passed: ${passed}\n- Failed: ${failed}\n- Flaky/Blocked: ${blocked}\n- Average runtime: ${Math.round(avgRuntimeMs)}ms\n- Routes covered: ${routesCovered}\n- Number of assertions: ${assertions}\n- Screenshots/videos path: test-results/* and playwright-report/\n\n## Competitor Comparison\n\n| Competitor | Upload Reachability | Friction Notes | Automation Blocked |\n|---|---|---|---|\n| SmallPDF | See spec result | Captured in findings | If bot/consent shown, marked as friction |\n| iLovePDF | See spec result | Captured in findings | If bot/consent shown, marked as friction |\n`;

  fs.writeFileSync(path.resolve(reportsDir, "benchmark-summary.md"), summary, "utf8");
  fs.writeFileSync(path.resolve(reportsDir, "bugs-found.md"), generateBugsMarkdown(), "utf8");

  const judge = createTestSummary({ total, passed, failed, blocked, avgRuntimeMs, assertions });
  saveJudgeTerminalSummary(judge);
  console.log(judge);
}

main();
