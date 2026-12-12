---
name: blog-newspaper
description: Draft or prepare a frankstall.one blog post for the homepage newspaper. Use when creating an article, choosing Recent writing pullouts, or previewing how a draft will change the lead story.
---

# Blog and newspaper

## Start with the story

Read the article or the author's notes. Find the detail worth putting on the
front page. Write a title and one concrete sentence for `description` that
work together in both the lead and the narrow column. The homepage and blog
index share that copy. For a homepage-only request, keep the article intact.

Create drafts in `src/content/blog/_my-post.md` or use `.mdx` for embedded
components. Follow [the collection schema](../../../src/content.config.ts).
Include `isDraft: true`, `title`, `description`, and an ISO `publishDate`
(`YYYY-MM-DD`). Pair a social image with `imageAlt`.

**The underscore keeps a draft out of the site.** A future date or
`isDraft: true` alone still lets the homepage and blog routes include it.
When publication is requested, remove the underscore, set `isDraft: false`
for `llms.txt`, and check the intended date.

## Choose the pullouts

[The homepage](../../../src/pages/index.astro) takes the two newest posts by
`publishDate`. Only the first gets pullouts. The next story keeps its date,
headline, and description. Leave the sort order and previous entries intact.

Pick two facts that tell a small part of the story together. Check each
against the article or its data. If the story has no useful pair, omit its
entry in `storyFigures`. The headline and description stand on their own.

- The photo archive pairs the size of the job (3 TB) with the result
  (310 event folders).
- Tonal Foundry pairs 23 weights with 5 tonal groups. Both counts and the
  amber strips come from the same Prism data as the article.

Key the `storyFigures` entry by the published `post.id` (`my-post`). Give each
figure a short `label` and a `value` that fits on one line, including units.
Use optional `swatches` only when color helps explain the facts. The shared
`archive-figures` markup keeps the text accessible and hides decorative ink.
Keep interactive demonstrations in the article.

## Preview both states

1. Check `/#main` in the normal build. A new draft should leave the current
   lead, its figures, and the second story unchanged.
2. From the site root with dependencies installed, run the
   [preview helper](scripts/preview-draft.sh) with the actual draft path.

   ```sh
   .agents/skills/blog-newspaper/scripts/preview-draft.sh src/content/blog/_my-post.mdx
   ```

   It builds a temporary copy with that draft included. Open the printed
   local URL at `/#main`. Rerun after edits. Ctrl+C removes the copy.

3. Check the actual date order. If the post leads, confirm its figures appear
   once and the former lead loses its figures. Follow the headline to the
   article and check `/blog/`. Inspect a phone, both sides of the 760px
   column change, and a desktop for awkward wrapping, clipping, or overflow.
   [The newspaper styles](../../../src/css/blocks/skyway-home.css) control
   the grid. Share the local preview and state which post leads.
