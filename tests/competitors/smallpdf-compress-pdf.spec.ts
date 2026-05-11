import { test, expect } from "@playwright/test";
import { runCompetitorFrictionTest } from "../helpers/workflows";
import { saveFinding } from "../helpers/evidence";

test("Competitor friction check: SmallPDF compress", async ({ page }) => {
  const result = await runCompetitorFrictionTest(page, "https://smallpdf.com/compress-pdf");

  expect(result.stepsToUpload).toBeGreaterThan(0);
  expect(result.frictionNotes.length).toBeGreaterThan(0);

  saveFinding({
    title: "Competitor benchmark: SmallPDF upload friction",
    severity: "Low",
    route: "https://smallpdf.com/compress-pdf",
    steps: ["Open page", "Try to reach upload", "Observe blockers/popups"],
    expected: "User reaches upload in minimal steps with no gating.",
    actual: result.frictionNotes.join("; "),
    suggestedFix: "N/A for competitor; keep as market benchmark context.",
    status: "pending",
  });
});
