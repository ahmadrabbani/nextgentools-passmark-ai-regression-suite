# Competitor Analysis Runner

This folder contains the isolated public-page competitor analysis module used by the Laravel admin dashboard.

It is intentionally conservative:

- low request volume
- public pages only
- no login bypass
- no private routes
- no sensitive uploads
- no spammy crawling

## What it measures

Each run loads one public page and returns a JSON report with:

- performance heuristics
- on-page SEO signals
- UX clarity
- accessibility basics
- conversion friction
- screenshot path
- findings and recommendations

## Supported tools

- `merge-pdf`
- `split-pdf`
- `compress-pdf`
- `pdf-to-jpg`
- `word-to-pdf`
- `jpg-to-pdf`
- `background-remover`
- `resize-image`
- `json-formatter`
- `character-counter`

Each tool has a small public-page definition in `tests/`.

## Run manually

From the project root:

```bash
node passmark-tests/competitor-analysis/run-competitor-test.js \
  --url https://www.ilovepdf.com/merge_pdf \
  --tool merge-pdf \
  --runId 123
```

## Output

- JSON is printed to stdout
- JSON is also saved to `passmark-tests/competitor-analysis/results/run-<id>.json`
- screenshots are saved to `public/competitor-analysis/`

## Passmark compatibility

The current implementation uses Playwright directly because the scoring and screenshot contract needs to run reliably from Laravel today.

The module is structured so that the page-audit step can later be replaced or augmented with Passmark natural-language flows without changing the Laravel database schema or report UI.
