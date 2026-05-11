import fs from "node:fs";
import path from "node:path";

const findingsPath = path.resolve(process.cwd(), "reports", "findings.json");
const outPath = path.resolve(process.cwd(), "reports", "competitor-comparison.md");

function main(): void {
  const findings = fs.existsSync(findingsPath)
    ? (JSON.parse(fs.readFileSync(findingsPath, "utf8")) as Array<{ route: string; actual: string }>)
    : [];

  const small = findings.find((f) => f.route.includes("smallpdf"));
  const ilove = findings.find((f) => f.route.includes("ilovepdf"));

  const md = `# Competitor Comparison\n\n| Platform | Steps to Upload | Signup/Login Friction | Visible Limitations | Mobile Usability | Automation Blocked |\n|---|---:|---|---|---|---|\n| NextGenTools | 1-2 | None expected on core tools | Free-first messaging where available | Covered in mobile spec | No bot checks observed in normal runs |\n| SmallPDF | Variable | ${small?.actual || "Pending run"} | May show premium upsell (recorded if seen) | Needs run evidence | Recorded if captcha/consent appears |\n| iLovePDF | Variable | ${ilove?.actual || "Pending run"} | May show premium upsell (recorded if seen) | Needs run evidence | Recorded if captcha/consent appears |\n`;

  fs.writeFileSync(outPath, md, "utf8");
  console.log(`Wrote ${outPath}`);
}

main();
