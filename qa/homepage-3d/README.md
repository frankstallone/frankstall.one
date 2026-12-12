# Homepage scenes · December 11, 2026

**December 12 update.** Compare the previous live site with the revised page on [desktop](desktop.webp) and [phone](phone.webp). The paper starts entering after 6% of a screen of scrolling, down from 46% in the first redesign. It then rises faster over the road. From 25% of a screen onward, its top edge matched live within two CSS pixels at every sampled position on both screens. Its headlines use Inter again. The [browser check](check.cjs) verifies the overlap with the flight, the paper's position, the skip link and the heading fonts.

The opening sky and its markers stay visible behind the paper throughout the descent. The browser check samples the sky as the paper rises and again on the way back. The top navigation has no text shadow. The footer road is empty in the live scene and both fallback images. The wipe uses a stationary landscape and a moving soft edge. Dust and pointer movement pause during scrolling.

## December 11 review

The scores and captures below document the first redesign. The target is **10/10 for each item**. Two reviewers scored the browser captures independently against the same references. Neither wrote the implementation. The table uses the lower complete score for each item, with no rounding. The first newsprint review covered only four criteria, so its baseline uses the one complete review.

| Item | [Before](before.webp) | [1](round1.webp) | [2](round2.webp) | [3](round3.webp) | [4](round4.webp) | [5](round5.webp) | [Final](final.webp) | What changed or still limits the score |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Hero | 7.75 | 9.5 | 9.25 | 9.4 | 9.8 | 9.8 | **9.9** | The sign clears the navigation and headline. Its fine metalwork softens in short landscape crops. |
| Flight | 7.4 | 8.8 | 9.3 | 9.5 | 9.6 | 9.8 | **9.9** | Reflections follow the bank and the headlight glow clears the bumper. A paused 1920px close-up still shows some angular geometry. |
| Descent | 7 | 9.25 | 9 | 9.75 | 9.75 | 10 | **10** | The road comes into view before the masthead. Reversing the scroll retraces the same view. |
| Newsprint | 8.2 | 9.2 | 9.5 | 9.6 | 9.8 | 9.8 | **10** | A second impression shows through the fibers and uneven backing sheets. Text, links and form fields stay in HTML. |
| Footer | 7.7 | 9 | 9.5 | 9.5 | 9.8 | 9.8 | **9.9** | A departing car draws the eye between the gateposts. The lettering remains readable at 320px, where the lions read mainly as silhouettes. |

Both reviewers found no further defect worth changing at normal viewing size. In the final review, the first gave all five criteria in each area 2 points. The second gave 1.9 for hero material, flight silhouette and footer relief, and 2 for everything else. More source detail, a denser model or a larger gate could improve the remaining close-ups at the cost of transfer, rendering work or space for links.

## Visual evidence

[Original page](before.webp) · [First pass](round1.webp) · [Lighting and framing](round2.webp) · [Portrait repair](round3.webp) · [Clouds and clearance](round4.webp) · [Tree and trails](round5.webp) · [Final page](final.webp)

Each pair shows desktop and phone at the same stage. Read left to right, then down. The rows show the resting sky and overhead pass, fire trails and street, then the newspaper and footer. These are scaled browser screenshots. The flight clock was paused at comparable poses, since the two flights have different timing. Separate live runs checked motion and input.

The benchmarks were the [original gateway](../../docs/design/skyway/hero-originals/03-hill-valley-gateway.png), [revised gateway](../../docs/design/skyway/gateway/option-3-revised.png), [overhead pass](../../docs/design/skyway/time-jump/overhead-pass/README.md), [street sequence](../../docs/design/skyway/street-newspaper/index.html) and [signature at Lyon Estates](../../docs/design/skyway/lyon-estates-footer/signature-footer.png).

The [three still studies](studies.webp) used Higgsfield Nano Banana 3 with High reasoning. The first guided the stone lighting and the tail lights. The second corrected an upside-down cornice in the portrait street but left a rectangular patch in the clouds. The third corrected the sky and became the [portrait street and reflection source](../../public/media/skyway/street-portrait.webp). The landscape street still uses the original artwork. Both footer stills come from the procedural scene at its neutral camera position.

## Rubric

Each criterion earns 0 if missing or broken, 1 if functional with a visible
flaw and 2 for reference quality in use. Keep fractional credit. A 5 is
mixed, 7 has an obvious flaw, 8 has minor issues, 9 is nearly flawless and
10 is worth studying. Visual scores are judgments.

| Item | Five criteria in score order |
| --- | --- |
| Hero | Dusk composition, readable headline and navigation, material and glow, gateway and beacon placement, responsive clearance |
| Flight | Approach and bank, acceleration and silhouette, charge and reflected light, wheel fire and burnout, replay and return to quiet sky |
| Descent | Native reversible scrolling, sky to roof registration, visible street and receding lights, timing of the masthead, portrait and wide framing |
| Newsprint | Fibers and transmitted light, edges and shadow, editorial hierarchy, live readable layout, fallback and motion safety |
| Footer | Landscape depth, lions and lettering, signature behind the ridge, parallax and atmosphere, framing and usable links |
| Performance of each stage | Transfer, cadence, entry, idle work, lifecycle |

A full performance score requires all of the following on the test machine.

- Load one 3D engine. Limit compressed scene scripts and imagery to 1.25 MiB
  at opening, 350 KiB more for the street and paper and 130 KiB more for the
  footer.
- Keep the 95th percentile frame interval at or below 18 ms at 60 Hz and
  fewer than 1% of intervals over 25 ms.
- Avoid scene tasks of 50 ms or longer and unexpected layout shifts.
- Avoid redrawing complex scenery for ambient details when the view is at rest.
- Stop offscreen. Support resizing, reduced motion, unavailable WebGL and
  context recovery.

## Performance

I scored performance from Chrome traces, network entries, WebGL draw counts and lifecycle checks. The five columns below line up with the rubric. Each numerical score applies to the local test conditions.

| Stage | Transfer | Cadence | Entry | Idle work | Lifecycle | Before → final |
| --- | --- | --- | --- | --- | --- | --- |
| Opening | 1 → 2 | 1 → 2 | 1 → 2 | 0 → 2 | 1.5 → 2 | 4.5 → **10** |
| Street and paper | 0 → 2 | 2 → 2 | 2 → 2 | 0 → 2 | 1.5 → 2 | 5.5 → **10** |
| Footer | 2 → 2 | 2 → 2 | 1 → 2 | 0 → 2 | 2 → 2 | 7 → **10** |

Transfer, cadence and idle work each earn one point per viewport. Entry earns one for no long tasks and one for no unexpected shifts. Lifecycle earns half a point each for offscreen behavior, resizing, reduced motion and graphics recovery with a usable fallback. I charged the duplicate engine to the paper that loaded it.

| Compressed scene bytes in KiB | Desktop before | Desktop final | Phone before | Phone final |
| --- | ---: | ---: | ---: | ---: |
| Opening, including the shared engine | 1,293.6 | 772.0 | 861.8 | 863.4 |
| Street and paper | 719.4 | 240.6 | 719.4 | 173.7 |
| Footer | 72.9 | 106.8 | 52.1 | 90.5 |
| Total | 2,085.8 | **1,119.4** | 1,633.2 | **1,127.6** |

The total fell 46.3% on desktop and 31.0% at phone dimensions. The new footer stills and the phone opening cost more. One shared copy of Three.js and a smaller, correctly oriented street more than offset the increase. Values group scripts and images by the stage that owns them. The browser may fetch a later stage’s still earlier. They exclude HTML, CSS, fonts, analytics and unrelated scripts. Each total uses the unrounded byte counts.

### Frame intervals

All six runs of the finished scenes passed at both sizes. I ran three before moving the `#hero` target out of the sticky layer and three after. The last three also checked that the link returns to the top before replay. Across [10,635 measured intervals](timings.csv), 24 exceeded 25 ms (0.23%). The worst individual stage had 2 gaps in 218 intervals (0.92%). No task reached 50 ms and no unexpected layout shifts occurred. In the original build, opening tasks lasted 79–108 ms and footer tasks lasted 118–147 ms.

| Stage | Desktop over 25 ms | Phone over 25 ms | Highest p95 |
| --- | ---: | ---: | ---: |
| Opening and flight | 5 / 1,325 | 7 / 1,322 | 16.8 ms |
| Descent and reading | 0 / 1,346 | 0 / 1,344 | 16.8 ms |
| Footer and parallax | 6 / 1,254 | 3 / 1,047 | 16.8 ms |
| Fast reversals | 3 / 1,497 | 0 / 1,500 | 16.8 ms |

The first baseline used a single 1.25 second return. One delayed interval in 97 exceeded the 1% limit. A blank page also missed one interval after the first simulated mouse move. The remaining baseline and final runs used three consecutive legs at the same speed, including that first frame, so the check could resolve a 1% threshold. A separate nine-return trace showed one 33.3 ms interval in 881 samples. I kept these delays in the counts.

### What the browser does

- Previously the hidden street drew about 322,295 primitives per frame behind the sky. The street now starts on descent. Its desktop pass draws 176,957 primitives. The portrait street needs two triangles for the reflection, since its storefronts are in the photograph.
- When the sheet settles, all four canvases stop drawing. The browser keeps the words, form and links interactive. During the descent it compiles the paper shader ahead of the first visible frame. This removed an 87 ms wait observed on a cold first draw.
- With the footer camera at rest, the browser keeps the landscape color and depth. It redraws the car and dust at 20 Hz. The original footer drew 221,921 primitives per frame on desktop and 221,785 on the phone viewport. The new pass draws 305 and 169 respectively. A moving pointer still gets a fresh view of the landscape.
- The frame intervals measure browser animation callbacks. They include the full-rate flight and native scroll. They do not imply that every canvas repaints 60 times a second. The resting sky runs at 20 Hz. Tree movement runs at 30 Hz during scrolling and stops after the last gust.

### Scope and reproduction

The baseline was the static production build at `c642658`. I tested in headless Chrome 159 with GPU acceleration on an Apple M5 at 60 Hz. Desktop used 1440 × 900 at 1×. The phone used 390 × 844 at 2× with touch emulation. A separate load without scrolling recorded Largest Contentful Paint at 64 ms on desktop and 60 ms in the phone viewport. These loopback measurements cannot predict a physical phone’s GPU, battery use or network.

The [browser check](check.cjs) serves the built site over loopback, gzips text, blocks external requests, and never submits the form. It measures the automatic pass, scrolls through both transitions and reverses direction three times. It checks the scene budgets, draw activity after direct jumps, Enter and tap replay, and reduced motion during a replay. It uses an installed copy of Chrome. Playwright can run from a temporary directory outside the project.

```sh
npm run test:run
npm run build
qa_dir=$(mktemp -d)
npm install --prefix "$qa_dir" --no-save --no-package-lock playwright@1.61.1
NODE_PATH="$qa_dir/node_modules" node qa/homepage-3d/check.cjs
```

Pass an optional build directory to check another version. Use the same hardware, refresh rate and load for comparisons. Run browser timing separately from screen capture.

I also checked the live page in Chrome, Firefox and WebKit. All three returned to the same geometry at the same scroll position, replayed the pass and honored reduced motion. The ten Chrome sizes ranged from 320 × 568 through 1920 × 1080, including short landscape screens and a portrait tablet. I checked direct links to the hero, writing, contact and footer sections, portrait rotation, JavaScript disabled, WebGL blocked, and forced context loss and restoration on all four canvases.
