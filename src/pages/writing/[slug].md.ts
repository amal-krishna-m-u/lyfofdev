import type { APIRoute } from "astro";
import type { CollectionEntry } from "astro:content";
import { markdownResponse, postMarkdown, publishedPosts } from "@/lib/agents";

export const getStaticPaths = async () =>
  (await publishedPosts()).map((post) => ({ params: { slug: post.id }, props: { post } }));

export const GET: APIRoute = ({ props }) =>
  markdownResponse(postMarkdown(props.post as CollectionEntry<"writing">));
