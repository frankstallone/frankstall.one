# Lyon Estates visual scorecard

The standing target for this footer is **10/10 in each row**. The benchmark is the [approved composition](../signature-footer.png), the [unlettered blue-hour scenery](../lyon-estates-1.png) and the [film frame](../film-reference.jpg). The requested interaction adds a full-viewport shot with gentle, depth-dependent mouse parallax.

Both independent reviewers awarded **10/10 in every row in the sixth build**, scoring each of the 20 criteria at 2/2. One observed that the fence lines converge slightly more steeply than in the photograph. Both judged the result at its normal viewing size.

## Rubric

Each row has five equally weighted criteria. A criterion earns 0 if absent, 1 if functional with a visible defect, or 2 if it meets the benchmark in use. Partial credit is retained. A 5 is mixed, a 7 has an obvious flaw, a 9 has a small remaining defect, and a 10 meets all five criteria.

| Item | Criteria, in scoring order |
| --- | --- |
| Landscape | Procedural spatial construction, blue-hour sky and afterglow, mountain depth, dark fields and dirt road, natural fine detail |
| Gates | Matching proportions and silhouettes, reclining lion anatomy, stone weathering, barely legible recessed lettering, procedural construction and ground contact |
| Parallax | Real pointer response, greater foreground displacement, subtle and reversible motion, stable registration at extremes, reduced motion and stable controls |
| Composition | Scene at least 80% of viewport height, both monuments fully framed, signature and ridge registration, legible working navigation, intentional desktop and phone layout |

## Evidence and method

Reviewed December 2, 2026. An independent visual reviewer who did not implement the scene graded the original and each revision. A second reviewer assessed the original and fourth builds without seeing the first reviewer’s scores. Both reviewed the subsequent refinements. The final result uses the lower independent grade for each row. Visual grades are judgments. Coverage, displacement, registration and reduced-motion behavior were checked in the running homepage. The original camera used image projection. The revised camera samples generated geometry and materials.

- [Original desktop](before-desktop.webp) and [phone](before-mobile.webp)
- [First procedural desktop](round-1-desktop-neutral.webp) and [phone](round-1-mobile-neutral.webp). A browser element-screenshot artifact clipped the bottom strip in these two captures. Later rounds use ordinary viewport screenshots.
- [Second procedural desktop at the reference aspect](round-2-desktop.webp) and [phone](round-2-mobile.webp)
- [Third procedural desktop at the reference aspect](round-3-reference-neutral.webp) and [phone](round-3-mobile-neutral.webp)
- [Fourth procedural desktop at the reference aspect](round-4-reference.webp) and [phone](round-4-mobile.webp)
- [Fifth procedural desktop at the reference aspect](round-5-reference.webp) and [phone](round-5-mobile.webp)
- [Sixth build at 1560 × 664](final-reference.webp), [full-height desktop](final-desktop.webp), [phone](final-mobile.webp) and [recording of the pointer moving across the scene](parallax.webm)

## Review history

| Item | Original | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 | Round 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Landscape | 8 | 7.5 | 8.75 | 9.25 | 9.75 | 10 | 10 |
| Gates | 7 | 6.75 | 8.5 | 9.5 | 10 | 10 | 10 |
| Parallax | 2 | 9.5 | 10 | 10 | 10 | 10 | 10 |
| Composition | 7 | 8.25 | 9.5 | 10 | 10 | 10 | 10 |

The first full procedural pass replaced the projected plates and imported geometry. That exposed weaknesses in the lion silhouettes, engraving, and field margins. The second pass added relief to the stone, shaped the wheel ruts, varied the roadside vegetation and separated the mountain ranges. The third pass fitted the lion profiles against the reference, broke up the join between the ridge and fields, and moved the mobile controls closer to the gates. The fourth pass extended the muzzle, deepened the incisions, and picked out the dark fence posts against a strip of harvested ground.

The fifth pass broke the low clouds into feathered strands, seated individual gravel stones in the road surface, and interrupted the wheel tracks. A small cut between mane and shoulder and deeper channels between the wrists made the reclining lions easier to distinguish at their normal viewing size.

The sixth pass softened the distant wheel impressions and gave each a different bend, width and pattern of wear. Clumps of grass and scrub at different heights interrupted the fence lines.

## Second independent review

| Item | Original | Round 4 | Round 5 | Round 6 |
| --- | ---: | ---: | ---: | ---: |
| Landscape | 8 | 9.25 | 9.75 | 10 |
| Gates | 8.5 | 9.75 | 10 | 10 |
| Parallax | 3 | 10 | 10 | 10 |
| Composition | 7 | 10 | 10 | 10 |

This reviewer credited the original static view for steady controls and edge registration. In the fourth build, both reviewers agreed on the camera and composition. Their remaining findings concerned the horizon cloud shapes, the texture of the near road and the anatomy of the carvings.

In the fifth build, this reviewer gave the landscape full marks for its construction, sky, mountain depth and dirt road, and 1.75/2 for natural fine detail. They found the middle-distance wheel tracks too symmetrical and the plants along the fence too regular. Both reviewers gave full marks to the gates.

## Measured checks

- The original desktop and phone scenes occupied 663 of 900 px and 166 of 844 px. The revised scene fills 900 of 900 px and 844 of 844 px. At the approved reference size it fills 664 of 664 px.
- In the sixth build, independent pixel matching from the centered camera to each pointer extreme measured 34 px on near gravel, 14 px on the left finial, 2 px on the distant ridge and zero on the navigation.
- A production browser check on Apple M5 with Metal recorded 40 camera updates over 647 ms after a pointer step, followed by zero updates during a stationary 400 ms sample. Pointer leave returned to the neutral view. Touch input and reduced motion held the camera still. This timing describes the tested device.
- Regression tests exercise the camera at three viewport shapes and three refresh rates. Geometry tests check the lion's silhouette, carving budget, and the road under both wheel tracks. The landscape builds without external texture or model requests.
- With JavaScript disabled, the generated poster, signature and all 11 links fit at six viewport sizes from 320 × 568 to 1920 × 1080. At the smallest size, the footer extends to 672 px to fit the links. A separate check verified the live canvas recovers after WebGL context loss.
