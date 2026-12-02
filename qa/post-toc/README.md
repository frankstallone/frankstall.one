# Blog contents rail scorecard

December 2, 2026. The target for future changes to this rail is 10/10 for each item. The benchmark is the section navigator in [Hairline’s docs](https://hairline.lucasmarkes.com/docs#options). The blog uses its own typefaces, indigo and gray scales, responsive layout, and article headings.

## Scores

Two reviewers independently scored the browser captures. The table uses the lower score per item. Scores express visual judgment. Timing and pixel measurements support them.

| Item | Before A / B | First revision A / B | Final A / B | What changed |
| --- | --- | --- | --- | --- |
| Stroke | 8 / 7.5 | 10 / 10 | 10 / 10 | One indigo runs from the spine through the elbow to the dot. One pale gray carries the inactive branches. |
| Geometry | 8.5 / 9 | 9.5 / 10 | 10 / 10 | Shorter branches bring the dot close to its label. The last adjustment centers it on the stroke. |
| Motion | 10 / 10 | 10 / 10 | 10 / 10 | The initial transition sequence already met the benchmark. |

All three items reached the target. In the first revision one reviewer measured a half-CSS-pixel offset. The final 2× image places the arm on pixel rows 170–171 and the dot on 167–174. Both bounding boxes center on row 170.5.

## Rubric

Each item has five criteria worth two points apiece. Zero means the feature is missing or broken. One means a visible flaw. Two means the work meets the benchmark. Reviewers could award half points. An item earns 10 only when every criterion earns two.

| Item | Criteria in scoring order |
| --- | --- |
| Stroke | Active weight balance, continuous active color, neutral weight balance, quiet contrast, clean edges |
| Geometry | Continuous join, smooth tangent into the turn, compact reach, centered dot, alignment with the row |
| Motion | Prompt response, spine travel, branch reveal, dot arrival, settled and reduced-motion states |

| Item | Before A | Before B |
| --- | --- | --- |
| Stroke | 2, 1, 2, 1, 2 | 1.5, 1, 2, 1, 2 |
| Geometry | 2, 2, 1, 1.5, 2 | 2, 2, 1, 2, 2 |
| Motion | 2, 2, 2, 2, 2 | 2, 2, 2, 2, 2 |

In the first revision, reviewer A awarded 1.5 for the dot center. Both reviewers awarded full points on every final criterion.

## Rendered evidence

Chrome, 1440 × 900 CSS pixels, at 1× and 2×. Each capture follows a click from the first to the third link, “Options” in the docs and “Sixty percent was enough” on the blog. Each motion strip samples the browser’s own transitions at 0, 100, 240, 375 and 650 ms after selection. The strips show transition progress. Click latency was measured separately.

| Capture | 1× | 2× | Motion |
| --- | --- | --- | --- |
| Hairline docs | [Actual size](reference-1x.png) | [Detail](reference-2x.png) | [Five frames](reference-motion.png) |
| Blog before | [Actual size](before-1x.png) | [Detail](before-2x.png) | [Five frames](before-motion.png) |
| First revision | [Actual size](candidate-1x.png) | [Detail](candidate-2x.png) | [Five frames](candidate-motion.png) |
| Blog final | [Actual size](final-1x.png) | [Detail](final-2x.png) | [Five frames](final-motion.png) |

Both sites gave the spine 300 ms, started the 220 ms elbow reveal at 160 ms, and started the 260 ms dot transition at 320 ms. The final blog clicks updated the active link in 15–20 ms across the two captures. The reference clicks took 1–3 ms in the saved runs. With reduced motion enabled, both switched sections without geometric transitions.

The scores cover the captured desktop rail and transition. The mobile panel, keyboard dismissal, nested heading navigation, no-JavaScript fallback, and posts without headings were checked separately.

## Regression check

With the site running, use [check.cjs](check.cjs) to measure a fresh browser render. It checks the ink color, relative stroke thickness, four-pixel dot, dot center and reduced-motion behavior at both pixel densities. It requires Playwright, Google Chrome and the repository’s installed dependencies. If Playwright is installed outside the repository, set `NODE_PATH` to its containing `node_modules` directory.

```sh
node qa/post-toc/check.cjs
```

Set `TOC_PREVIEW_URL` when the local server uses a different origin from `http://127.0.0.1:4395`. The dot center tolerance is a quarter of a CSS pixel. The final live check measured offsets of 0.02 CSS px at 1× and 0.03 CSS px at 2×.
