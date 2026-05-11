# NextGenTools Passmark Judge Suite

Passmark + Playwright benchmark and regression suite proving [NextGenTools.live](https://nextgentools.live) reliability, speed-readiness, and user-flow clarity.

## Hackathon Context
Built for the Breaking Apps Hackathon (Bug0/Passmark) with focus on:
- test coverage
- assertion quality
- article quality
- social reach

## Why this exists
[NextGenTools.live](https://nextgentools.live) is a free browser tools platform. This suite validates that core utilities stay accessible, understandable, and usable without forced login flows.

## Passmark role
Passmark powers plain-English user journey steps (`runSteps`) so tests reflect intent, not just brittle selectors.

## Test matrix

| Group | Coverage |
|---|---|
| NextGenTools core | compress/merge/split PDF, image compression, resize-to-kb, JSON formatter, word counter, homepage links |
| Regression | mobile layout, no-login-required promise, privacy/free messaging visibility |
| Competitors | SmallPDF compress, iLovePDF compress with fair friction logging |

## Setup
1. `cd passmark-tests`
2. `npm install`
3. `cp .env.example .env`
4. Add `OPENROUTER_API_KEY` to `.env`

## Commands
- `npm run test` - full suite
- `npm run test:nextgen` - NextGenTools coverage only
- `npm run test:competitors` - competitor friction tests
- `npm run test:mobile` - mobile regression subset
- `npm run report` - generate markdown evidence reports
- `npm run judge` - run top 5 showcase tests + generate report package

## View reports
- HTML: `playwright-report/index.html`
- Markdown: `reports/benchmark-summary.md`, `reports/bugs-found.md`, `reports/judge-summary.md`, `reports/competitor-comparison.md`

## Competitor benchmark angle
Competitor tests never bypass consent walls, bot checks, or paid restrictions. Any block is logged as observed friction, not counted as hidden failure.

## Results summary
Populate this section after running `npm run judge`.

## Product backlink
- Main site: [https://nextgentools.live](https://nextgentools.live)
- Tools index: [https://nextgentools.live/tools](https://nextgentools.live/tools)

## Article
Hashnode draft placeholder: `article/hashnode-draft.md`

## Social
- LinkedIn draft: `article/linkedin-post.md`
- X draft: `article/x-post.md`
