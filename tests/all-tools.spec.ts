import { test, expect, type Locator, type Page } from "@playwright/test";
import { toolCatalog, type ToolCatalogEntry } from "./tool-catalog.js";

const fatalErrorPattern =
  /fatal error|something went wrong|unexpected error|server error|unable to process|setting up fake worker failed/i;

async function suppressInterferingUI(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.querySelectorAll(".tool-tour, .tool-tour-overlay").forEach((node) => node.remove());

    let style = document.getElementById("passmark-hide-tool-tour");
    if (!style) {
      style = document.createElement("style");
      style.id = "passmark-hide-tool-tour";
      style.textContent = `
        .tool-tour,
        .tool-tour-overlay,
        .tool-tour-target {
          display: none !important;
          pointer-events: none !important;
          opacity: 0 !important;
        }
      `;
      document.head.appendChild(style);
    }
  });
}

function genericInteractiveLocator(page: Page): Locator {
  return page
    .locator(
      ".tool-box input, .tool-box textarea, .tool-box select, .tool-box button, .pdf-workspace input, .pdf-workspace textarea, .pdf-workspace select, .pdf-workspace button",
    )
    .first();
}

async function primarySelectorForTool(page: Page, tool: ToolCatalogEntry): Promise<Locator> {
  const byKind: Record<string, string> = {
    "edit-pdf": "[data-pdf-workspace-input]",
    "add-watermark-pdf": "[data-pdf-watermark-input]",
    "compress-pdf": "[data-pdf-compress-input]",
    "pdf-password-protect": "[data-pdf-password-protect-input]",
    "ocr-pdf": "[data-ocr-input]",
    "fill-pdf": "[data-pdf-workspace-input]",
    "compress-images": "[data-image-input]",
    "background-remover": "[data-bg-remove-input]",
    "logo-generator": "[data-logo-prompt]",
    "enhance-image": "[data-enhance-input]",
    "image-to-text": "[data-image-ocr-input]",
    "jpg-to-webp": "[data-jpg-webp-input]",
    "webp-to-jpg": "[data-webp-jpg-input]",
    "png-to-jpg": "[data-png-jpg-input]",
    "jpg-to-png": "[data-jpg-png-input]",
    "resize-image": "[data-resize-image-input]",
    "merge-pdf": "[data-pdf-merge-input]",
    "resize-image-to-kb": "[data-resize-kb-input]",
    "merge-images": "[data-merge-images-input]",
    "split-pdf": "[data-pdf-split-input]",
    "image-cropper": "[data-cropper-input]",
    "receipt-generator": "[data-receipt-company]",
    "pdf-to-word": "[data-pdf-convert-input]",
    "pdf-to-png": "[data-pdf-convert-input]",
    "pdf-to-epub": "[data-pdf-convert-input]",
    "pdf-to-jpg": "[data-pdf-convert-input]",
    "pdf-to-pptx": "[data-pdf-convert-input]",
    "pdf-to-excel": "[data-pdf-convert-input]",
    "word-to-pdf": "[data-file-to-pdf-input]",
    "udf-to-pdf": "[data-file-to-pdf-input]",
    "png-to-pdf": "[data-file-to-pdf-input]",
    "epub-to-pdf": "[data-file-to-pdf-input]",
    "jpg-to-pdf": "[data-file-to-pdf-input]",
    "pptx-to-pdf": "[data-file-to-pdf-input]",
    "excel-to-pdf": "[data-file-to-pdf-input]",
    "age-calculator": "[data-age-birth-date]",
    "zakat-calculator": "[data-zakat-cash]",
    "percentage-calculator": "[data-percentage-base]",
    "gpa-calculator": "[data-gpa-courses]",
    "loan-emi-calculator": "[data-loan-amount]",
    "bmi-calculator": "[data-bmi-height]",
    "calorie-calculator": "[data-calorie-age]",
    "water-intake-calculator": "[data-water-weight]",
    "diet-plan-generator": "[data-diet-goal]",
    "discount-calculator": "[data-discount-original]",
    "date-difference-calculator": "[data-date-diff-start]",
    "video-compressor": "[data-video-compress-input]",
    "video-downloader": "[data-video-download-url]",
    "qr-code-generator": "[data-qr-text]",
    "random-number-generator": "[data-random-number-min]",
    "random-name-generator": "[data-random-name-count]",
    "password-strength-checker": "[data-password-strength-input]",
    "stopwatch": "[data-stopwatch-start]",
    "api-tester": "[data-api-tester-url]",
    "json-formatter": "[data-json-input]",
    "base64-encoder-decoder": "[data-base64-input]",
    "uuid-generator": "[data-uuid-count]",
    "url-encoder-decoder": "[data-url-input]",
    "color-picker-tool": "[data-color-picker-input]",
    "regex-tester": "[data-regex-pattern]",
    "character-counter": "[data-character-counter-input]",
    "case-converter": "[data-case-converter-input]",
    "remove-line-breaks": "[data-remove-breaks-input]",
    "text-to-slug-converter": "[data-slug-input]",
    "humanify-article": "[data-humanify-input]",
    "hashtag-generator": "[data-hashtag-topic]",
    "caption-generator": "[data-caption-topic]",
    "youtube-title-generator": "[data-youtube-title-topic]",
    "random-text-generator": "[data-random-text-count]",
    "word-counter": "[data-word-counter-input]",
    "password-generator": "[data-password-generator-length]",
  };

  const selector = byKind[tool.appKind];
  if (!selector) {
    return genericInteractiveLocator(page);
  }

  const specific = page.locator(selector).first();
  if ((await specific.count()) > 0) {
    return specific;
  }

  return genericInteractiveLocator(page);
}

async function expectCoreToolPage(page: Page, tool: ToolCatalogEntry): Promise<void> {
  await suppressInterferingUI(page);
  await expect(page).toHaveURL(new RegExp(`/tools/${tool.slug}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(fatalErrorPattern);
  await expect(page.locator(".tool-box, .pdf-workspace").first()).toBeVisible();
  await expect(await primarySelectorForTool(page, tool)).toBeVisible();
}

test.describe("All tools smoke coverage", () => {
  test.describe.configure({ mode: "parallel" });

  for (const tool of toolCatalog) {
    test(`${tool.name} smoke loads its primary UI`, async ({ page }) => {
      test.setTimeout(45_000);

      await page.goto(`/tools/${tool.slug}`);
      await expectCoreToolPage(page, tool);
    });
  }
});
