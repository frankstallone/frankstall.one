---
isDraft: true
title: 'Why I built Tonal Foundry'
publishDate: 2026-12-04
description: 'How Tonal Foundry builds on Prism Color to give color weights a shared meaning while letting each team choose its own palettes and scale names.'
image: /media/blog/tonal-foundry-swatch-strips.jpg
imageAlt: 'Three paper swatch strips step from light to dark in blue, brown, and ochre.'
---

Where would you put `#FFC107` on a color scale? It’s the amber in Tonal Foundry’s starter palette. You could call it `500` because it’s the color you started with. But if a designer swaps a blue `500` for that amber, can they still read the white label on the button?

<img src="/media/blog/tonal-foundry-swatch-strips.jpg" width="1200" height="630" style="height: auto" alt="Three paper swatch strips step from light to dark in blue, brown, and ochre." />

In [*The universal color palette*](https://uxdesign.cc/the-universal-color-palette-9826deb94f7), Kevin Muldoon proposed tying each weight to a measurable lightness. His tool, [Prism Color](https://github.com/caoimghgin/prismcolor.io), put that idea to work. I built [Tonal Foundry](https://tonal.frankstall.one/) on that foundation. Where my view differs is how much of the palette should be universal. I want `500` to mean something across projects. I also want each team to build its own palettes and name its scales in words it already uses.

## Where the amber lands

CIELAB gives us a measure called L\*, which describes how light a color appears relative to a reference white. Black is 0. White is 100. The weights run in the other direction, so darker colors get heavier numbers. Weight `250` aims for L\* 75, `500` for L\* 50, and `750` for L\* 25.

Tonal Foundry measures our amber at about L\* 81.5 using D65, a standard daylight reference. The nearest target is 80, so the amber lands at `200`. You keep the exact brand color. To fill in the ramp, Tonal Foundry blends between your key colors in OKLCH by default, then picks the swatch closest to each lightness target.

And the button? White text on that amber has a WCAG contrast ratio of 1.63 to 1. Black text comes in at 12.88 to 1. The weight gives me a clue that I’ll want dark text. Measuring the pair gives me the answer.

## What the Universal preset does

Kevin’s original *Univers* scale had 22 weights, from highlights through shadows. Prism Color and Tonal Foundry use 23, with `075` as an extra step near the light end. Select **Universal** and you’ll see all 23, from `000` to `999`.

Switch the preview to Material Design 3 and our `200` amber is labeled `80`. In Adobe Spectrum, it’s `400`. In all three previews, the color is `#FFC107`. Each preset shows which weights that system uses and what it calls them. I can start with the whole ramp, try two adjacent highlights on the surfaces I’m designing, and decide whether I need both.

## Who gets to name the scales?

Kevin’s proposal already gave designers room to choose their brand colors and which weights to use. It also proposed ten scale names based on intent, including `primary`, `positive`, and `highlight`. I’d leave that choice with the team, too.

Say you’re building a transit app and riders know a service as the Amber Line. I’d call the scale `amber-line`. It’s a cool name, and it’s what people call the route. When the designer working on the map and the engineer building the route picker see `amber-line-200`, they both know where that color belongs. Another team might use the same hex to highlight a search match. For them, `highlight` makes sense.

Tonal Foundry opens with a palette named Prism. Use it, edit it, or make your own. Your team gets to decide what `amber-line` means. The `200` still tells you where the color lands.
