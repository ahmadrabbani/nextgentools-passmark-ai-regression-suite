import fs from "node:fs";
import path from "node:path";

export type Finding = {
  title: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  route: string;
  steps: string[];
  expected: string;
  actual: string;
  suggestedFix: string;
  status: "pending" | "fixed";
};

const findingsPath = path.resolve(process.cwd(), "reports", "findings.json");

export function saveFinding(finding: Finding): void {
  const all = fs.existsSync(findingsPath)
    ? (JSON.parse(fs.readFileSync(findingsPath, "utf8")) as Finding[])
    : [];

  all.push(finding);
  fs.mkdirSync(path.dirname(findingsPath), { recursive: true });
  fs.writeFileSync(findingsPath, `${JSON.stringify(all, null, 2)}\n`, "utf8");
}

export function countAssertion(assertionsCounter: { total: number }, increment = 1): void {
  assertionsCounter.total += increment;
}
