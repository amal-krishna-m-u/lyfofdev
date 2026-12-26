import { getCollection, type CollectionEntry } from "astro:content";
import { SITE } from "@/consts";
import { absolute } from "@/lib/seo";

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const publishedPosts = async () =>
  (await getCollection("writing", (p) => !p.data.draft)).sort(
    (a, b) => b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf()
  );

/** A post as standalone markdown, with links that work away from the site. */
export function postMarkdown(post: CollectionEntry<"writing">): string {
  const url = absolute(`/writing/${post.id}/`);
  const body = (post.body ?? "")
    .replace(/\]\(\/(?!\/)/g, `](${SITE.url}/`)
    .replace(/\]\(#/g, `](${url}#`)
    .replace(/(src|href)="\/(?!\/)/g, `$1="${SITE.url}/`);
  return [
    `# ${post.data.title}`,
    `> ${post.data.description}`,
    `Author: ${SITE.author}\nPublished: ${isoDate(post.data.publishedAt)}\nURL: ${url}\nTopics: ${post.data.tags.join(", ")}`,
    body.trim(),
  ].join("\n\n") + "\n";
}

export async function siteSummary(): Promise<string> {
  const posts = await publishedPosts();
  const projects = (await getCollection("projects")).sort((a, b) => a.data.order - b.data.order);
  const link = (name: string, path: string, note: string) => `- [${name}](${absolute(path)}): ${note}`;
  return [
    `# ${SITE.author}`,
    `> ${SITE.description}`,
    `Based in ${SITE.location}. Open to full-time backend, AI infrastructure and distributed systems roles, and to relocation. Contact: ${SITE.email}`,
    `## Writing\n\n${posts.map((p) => link(p.data.title, `/writing/${p.id}.md`, p.data.description)).join("\n")}`,
    `## Projects\n\n${projects.map((p) => link(p.data.name, `/projects/${p.id}/`, p.data.tagline)).join("\n")}`,
    `## Profile\n\n${[
      link("Work", "/work/", "roles, dates and responsibilities"),
      link("About", "/about/", "background and skills"),
      link("Résumé", SITE.resume, "PDF"),
      `- [GitHub](${SITE.socials.github}): public code`,
      `- [LinkedIn](${SITE.socials.linkedin}): professional profile`,
    ].join("\n")}`,
    `## Tools\n\n- [Marketplace](${SITE.marketplace}): skills and plugins for Claude Code, Codex and Grok`,
    `## Optional\n\n${link("Full text", "/llms-full.txt", "this page plus the complete text of every post")}`,
  ].join("\n\n") + "\n";
}

export const markdownResponse = (text: string, type = "text/markdown") =>
  new Response(text, { headers: { "Content-Type": `${type}; charset=utf-8` } });
