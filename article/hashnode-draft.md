# I Let AI Test My Free PDF Tools Against SmallPDF and iLovePDF — Here’s What Broke

Indie builders do not lose to bigger companies because of ideas. They lose because quality drifts silently while shipping fast.

I built [NextGenTools.live](https://nextgentools.live) as a free browser-based utilities platform for PDF, image, text, and developer workflows. The challenge was not launching tools. The challenge was proving they stay reliable when real users click through them under normal conditions.

That is why I used Passmark + Playwright for the Breaking Apps Hackathon.

Instead of writing fragile selector-heavy tests only engineers can read, I modeled user intent in plain English and generated reproducible evidence.

#BreakingAppsHackathon

## 1. What I built
I created a TypeScript test suite that combines:
- Product flow tests for core NextGenTools routes
- Regression checks for mobile usability and no-login promises
- Competitor friction tests for SmallPDF and iLovePDF
- Auto-generated markdown reports for benchmark summary, bugs, and judge narrative

## 2. Why I chose NextGenTools
[NextGenTools.live](https://nextgentools.live) is exactly the kind of product where quality automation matters: many utility pages, many input types, and users expecting immediate results without account friction.

## 3. My test strategy
I focused on user-visible trust signals:
- Can users reach the tool quickly?
- Is the primary action obvious?
- Are errors helpful for invalid files?
- Can users recover without page refresh?
- Do mobile layouts stay usable?
- Is there hidden signup friction?

## 4. The Passmark test suite
Each test uses Passmark `runSteps` to describe the journey in human language. That gives readable intent and keeps tests stable across moderate UI changes.

The suite covers:
- `/tools/compress-pdf`
- `/tools/merge-pdf`
- `/tools/split-pdf`
- `/tools/compress-images`
- `/tools/resize-image-to-kb`
- `/tools/json-formatter`
- `/tools/word-counter`
- homepage navigation and SEO/internal links

## 5. Competitor comparison
I tested:
- `https://smallpdf.com/compress-pdf`
- `https://www.ilovepdf.com/compress_pdf`

Rules were strict: no bypassing login walls, consent blocks, or bot checks. If blocked, I recorded it as friction, not product failure.

## 6. Bugs or friction found
The report pipeline captures findings in a structured format:
- severity
- route
- reproduction steps
- expected vs actual
- suggested fix
- status (fixed/pending)

This made failures useful instead of embarrassing.

## 7. What surprised me
The biggest insight was that flow clarity issues are easier to catch than raw exceptions. A tool can “work” technically but still feel broken if the CTA or result state is unclear.

## 8. What I would improve next
- Add scheduled nightly judge-mode run
- Add route-level performance budgets per tool
- Add visual regression snapshots for high-traffic tools

## 9. Final numbers
My reporting scripts output:
- total tests
- pass/fail/blocked split
- average runtime
- assertion counts
- competitor comparison table

I only claim numbers generated from run artifacts.

## 10. Conclusion
Passmark helped me convert QA from manual spot checks into narrative-backed evidence. For indie products, that means faster iteration with fewer blind spots.

If you are shipping utility tools, AI-native testing can be your unfair advantage.

Product links:
- [https://nextgentools.live](https://nextgentools.live)
- [https://nextgentools.live/tools](https://nextgentools.live/tools)
