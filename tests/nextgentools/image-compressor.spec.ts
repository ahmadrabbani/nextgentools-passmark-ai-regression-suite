import { test } from "@playwright/test";
import { runToolSmokeTest, runUploadFlowTest } from "../helpers/workflows";

test("NextGenTools compress image flow", async ({ page }, testInfo) => {
  await runToolSmokeTest({ page, testInfo, route: "/tools/compress-images", titleRegex: /compress image/i });
  await runUploadFlowTest({
    page,
    testInfo,
    route: "/tools/compress-images",
    fixtureName: "sample-image.jpg",
    primaryActionTextHints: ["compress", "start", "process"],
  });
});
