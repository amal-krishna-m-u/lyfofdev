import { defineConfig } from "astro/config";
import tailwind from "@astrojs/tailwind";
import sitemap from "@astrojs/sitemap";
import { readFileSync, readdirSync } from "node:fs";

// Real edit dates for posts, so search engines know what changed.
const postDir = new URL("./src/content/writing/", import.meta.url);
const postDates = new Map(
  readdirSync(postDir)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const text = readFileSync(new URL(file, postDir), "utf8");
      const date = text.match(/^updatedAt:\s*(\S+)/m)?.[1] ?? text.match(/^publishedAt:\s*(\S+)/m)?.[1];
      return [`/writing/${file.replace(/\.md$/, "")}/`, date];
    })
);

export default defineConfig({
  site: "https://lyfofdev.com",
  integrations: [tailwind({ applyBaseStyles: false }), sitemap({
      serialize(item) {
        const date = postDates.get(new URL(item.url).pathname);
        return date ? { ...item, lastmod: new Date(date).toISOString() } : item;
      },
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: "github-light",
      wrap: true,
    },
  },
});
