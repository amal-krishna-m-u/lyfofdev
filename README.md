# myworld.xpar.in

Personal portfolio and writing — built with [Astro](https://astro.build/) and
[Tailwind CSS](https://tailwindcss.com/), deployed on
[Cloudflare Pages](https://pages.cloudflare.com/).

Design is a light, warm, reading-first take on
[robbowen.digital](https://robbowen.digital).

## Stack

- Astro 5 (static output)
- Tailwind CSS + `@tailwindcss/typography`
- Local markdown for blog posts via Astro content collections
  (swappable for Contentful before publish)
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

| What                     | Where                             |
| ------------------------ | --------------------------------- |
| Site title, email, URLs  | `src/consts.ts`                   |
| Jobs & roles             | `src/data/experience.ts`          |
| Featured projects, tools | `src/data/projects.ts`            |
| LinkedIn posts, articles | `src/data/linkedin.ts`            |
| Blog posts (for now)     | `src/content/writing/*.md`        |
| About copy               | `src/pages/about.astro`           |

### Writing a post

Create `src/content/writing/your-slug.md`:

```md
---
title: "Post title"
description: "One-line summary for lists and SEO."
publishedAt: 2026-10-09
tags: ["engineering"]
crossposted:
  - { platform: LinkedIn, url: "https://linkedin.com/posts/..." }
  - { platform: Medium, url: "https://medium.com/..." }
---

Post body in markdown.
```

## Environment variables

See `.env.example`. All are optional during local dev.

| Variable          | Why                                                   |
| ----------------- | ----------------------------------------------------- |
| `GITHUB_TOKEN`    | Raises GitHub API rate limit at build time.           |

Contentful variables are commented out in `.env.example` — they'll be
enabled when we move the blog source to Contentful before publish.

## Switching to Contentful (later)

Before going live:

1. Create a Contentful space with a `blogPost` content type:
   - `title` (Short text)
   - `slug` (Short text, unique)
   - `description` (Short text)
   - `publishedAt` (Date & time)
   - `tags` (Short text, list)
   - `coverImage` (Media, optional)
   - `body` (Rich text)
   - `canonicalUrl` (Short text, optional)
2. Install the client: `npm i contentful @contentful/rich-text-html-renderer`
3. Add a `src/lib/contentful.ts` that mirrors the collection shape used by
   `writing/index.astro` and `writing/[slug].astro`, then swap the
   `getCollection("writing")` calls for Contentful fetchers.
4. Set `CONTENTFUL_SPACE_ID` and `CONTENTFUL_DELIVERY_TOKEN` in Cloudflare
   Pages → Settings → Environment variables.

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
