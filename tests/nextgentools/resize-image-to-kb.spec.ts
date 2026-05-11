import { test } from "@playwright/test";
import { runToolSmokeTest, runUploadFlowTest } from "../helpers/workflows";

test("NextGenTools resize image to KB flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/resize-image-to-kb", titleRegex: /resize image to kb|resize image/i });
  await runUploadFlowTest({ page, testInfo, route: "/tools/resize-image-to-kb", fixtureName: "sample-image.jpg" });
});
