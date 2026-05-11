import fs from "node:fs";
import path from "node:path";

export function createTestSummary(summary: {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  avgRuntimeMs: number;
  assertions: number;
}): string {
  return [
    "# Judge Mode Summary",
    "",
    `- Total tests: ${summary.total}`,
    `- Passed: ${summary.passed}`,
    `- Failed: ${summary.failed}`,
    `- Blocked/Flaky: ${summary.blocked}`,
    `- Average runtime: ${Math.round(summary.avgRuntimeMs)}ms`,
    `- Assertions counted: ${summary.assertions}`,
  ].join("\n");
}

export function saveJudgeTerminalSummary(text: string): void {
  const out = path.resolve(process.cwd(), "reports", "judge-terminal-summary.txt");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${text}\n`, "utf8");
}
