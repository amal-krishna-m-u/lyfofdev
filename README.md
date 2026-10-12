# myworld.xpar.in

Personal portfolio and writing — built with [Astro](https://astro.build/) and
[Tailwind CSS](https://tailwindcss.com/), deployed on
[Cloudflare Pages](https://pages.cloudflare.com/).

Design is a light, warm, reading-first take on
[robbowen.digital](https://robbowen.digital).

## Stack

- Astro 5 (static output)
- Tailwind CSS + `@tailwindcss/typography`
- Local markdown + `src/data` by default; Contentful when env vars are set
- GitHub + LeetCode fetched live at build time

## Quick start

```bash
npm install
npm run dev          # http://localhost:4321
npm run build        # output to ./dist
npm run preview
```

## Project layout

```
src/
  components/        Nav, Footer
  content/
    config.ts        Schema for the writing collection
    writing/         Markdown posts (one per file)
  data/
    experience.ts    Jobs / roles
    projects.ts      Featured projects + tools
    linkedin.ts      Curated LinkedIn posts + external articles
  layouts/
    BaseLayout.astro
  lib/
    github.ts        GitHub profile + repos
    leetcode.ts      LeetCode stats (unofficial GraphQL)
  pages/
    index.astro      Home
    work.astro       Experience + projects
    projects.astro   Open source + live GitHub/LeetCode
    writing/
      index.astro    Posts + LinkedIn + external
      [slug].astro   Individual post
    about.astro
    rss.xml.ts
    robots.txt.ts
  styles/global.css
  consts.ts          Site-wide constants (name, socials, usernames)
```

## Editing content

Without Contentful credentials, the site still reads git:

| What                    | Where                             |
| ----------------------- | --------------------------------- |
| Site title, email, URLs | `src/consts.ts`                   |
| Jobs & roles            | `src/data/experience.ts`          |
| Featured projects       | `src/data/projects.ts`            |
| LinkedIn posts          | `src/data/linkedin.ts`            |
| Blog posts              | `src/content/writing/*.md`        |
| About copy              | `src/pages/about.astro`           |

With Contentful connected, edit those same records in the space. Site chrome
(nav, about, constants) stays in git.

### Images (one or many)

Blogs and projects share a `mediaBlock`:

- **Placement:** `hero` (under the title), `after-intro`, `gallery` (bottom),
  `inline` (embed in a blog Rich Text body at the cursor)
- **Layout:** `single`, `stack`, `pair`, `trio`, `bento-2x2`, `bento-mosaic`,
  `bento-featured`, `filmstrip`
- **Width:** `content`, `wide`, `full`
- **Items:** 1–N images or videos. Optional `cell` (`normal`, `wide`, `tall`,
  `featured`) for mosaic spans.

List cards use `cardImage`, falling back to the first hero image.

### Writing a post locally

Create `src/content/writing/your-slug.md`:

```md
---
title: "Post title"
description: "One-line summary for lists and SEO."
publishedAt: 2026-10-09
tags: ["engineering"]
coverImage: "/images/blog/covers/example.svg"
coverAlt: "Cover description"
---

Post body in markdown.
```

Local `coverImage` becomes a `hero` / `single` media block at build time.

## Environment variables

See `.env.example`. All are optional during local dev.

| Variable                       | Why                                              |
| ------------------------------ | ------------------------------------------------ |
| `GITHUB_TOKEN`                 | Raises GitHub API rate limit at build time.      |
| `CONTENTFUL_SPACE_ID`          | Contentful space.                                |
| `CONTENTFUL_ENVIRONMENT`       | Defaults to `master`.                            |
| `CONTENTFUL_DELIVERY_TOKEN`    | Published content at build time.                 |
| `CONTENTFUL_PREVIEW_TOKEN`     | Drafts during `astro dev`.                       |
| `CONTENTFUL_MANAGEMENT_TOKEN`  | Setup/seed scripts only. Do not set on Pages.    |
| `CONTENTFUL_REQUIRED`          | Set `true` on production to fail without CMS.    |

## Switching to Contentful

1. Create a Contentful space (Community plan is enough).
2. Create a Content Management token with write access.
3. Copy `.env.example` to `.env` and fill `CONTENTFUL_SPACE_ID`,
   `CONTENTFUL_MANAGEMENT_TOKEN`, then the Delivery and Preview API keys.
4. Create the model and seed existing posts/projects:

   ```bash
   npm run contentful:setup
   npm run contentful:seed
   ```

5. Set `CONTENTFUL_SPACE_ID`, `CONTENTFUL_DELIVERY_TOKEN`, and
   `CONTENTFUL_REQUIRED=true` in Cloudflare Pages → Settings → Environment
   variables.
6. Add a Contentful webhook on `Entry.publish`, `Entry.unpublish`, and
   `Asset.publish` pointing at a Cloudflare Pages deploy hook so publishes
   rebuild the static site.

## Deploy to Cloudflare Pages

1. Push this repo to GitHub.
2. Cloudflare → Pages → Create → Connect to Git → pick the repo.
3. Framework preset: **Astro**. Build command: `npm run build`. Build output:
   `dist`.
4. Add env vars (e.g. `GITHUB_TOKEN`) under Settings → Environment variables.
5. Custom domain: Settings → Custom domains → `myworld.xpar.in`.
6. DNS: add a `CNAME` record for `myworld.xpar.in` pointing to the Pages
   project's `.pages.dev` hostname (Cloudflare prompts you with the exact
   value).

## License

Content: all rights reserved. Code: MIT.
