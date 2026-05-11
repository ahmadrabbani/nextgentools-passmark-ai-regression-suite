import { test } from "@playwright/test";
import { runToolSmokeTest, runUploadFlowTest } from "../helpers/workflows";

test("NextGenTools split PDF flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/split-pdf", titleRegex: /split pdf/i });
  await runUploadFlowTest({ page, testInfo, route: "/tools/split-pdf", fixtureName: "sample.pdf" });
});
