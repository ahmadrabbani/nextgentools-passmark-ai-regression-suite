import { test } from "@playwright/test";
import { runToolSmokeTest, runUploadFlowTest } from "../helpers/workflows";

test("NextGenTools PDF compressor user flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/compress-pdf", titleRegex: /compress pdf/i });
  await runUploadFlowTest({ page, testInfo, route: "/tools/compress-pdf", fixtureName: "sample.pdf" });
});
