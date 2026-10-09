import rss from "@astrojs/rss";
import { getCollection } from "astro:content";
import { SITE } from "@/consts";
import type { APIContext } from "astro";

export async function GET(context: APIContext) {
  const posts = (await getCollection("writing", (p) => !p.data.draft)).sort(
    (a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf()
  );

  return rss({
    title: `${SITE.author} — Writing`,
    description: SITE.description,
    site: context.site ?? SITE.url,
    items: posts.map((p) => ({
      title: p.data.title,
      description: p.data.description,
      pubDate: p.data.publishedAt,
      link: `/writing/${p.slug}/`,
      categories: p.data.tags,
    })),
    customData: `<language>en</language>`,
  });
}
