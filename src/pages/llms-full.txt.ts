import type { APIRoute } from "astro";
import { markdownResponse, postMarkdown, publishedPosts, siteSummary } from "@/lib/agents";

export const GET: APIRoute = async () => {
  const posts = await publishedPosts();
  return markdownResponse([await siteSummary(), ...posts.map(postMarkdown)].join("\n---\n\n"), "text/plain");
};
