import type { CollectionEntry } from "astro:content";
import { heroFromCover } from "./media";
import type { MediaBlock, WritingPost } from "./types";

export function writingMedia(data: CollectionEntry<"writing">["data"]): MediaBlock[] {
  if (data.media?.length) return data.media;
  if (data.coverImage) {
    return [heroFromCover(data.coverImage, data.coverAlt ?? data.title, "cover")];
  }
  return [];
}

export function writingCardImage(data: CollectionEntry<"writing">["data"]) {
  if (data.cardImage) return data.cardImage;
  if (data.coverImage) return { src: data.coverImage, alt: data.coverAlt ?? data.title };
  const hero = writingMedia(data).find((b) => b.placement === "hero");
  const image = hero?.items.find((i) => i.kind === "image");
  return image ? { src: image.src, alt: image.alt } : undefined;
}

export function toWritingPost(entry: CollectionEntry<"writing">): WritingPost {
  const media = writingMedia(entry.data);
  return {
    slug: entry.id,
    title: entry.data.title,
    description: entry.data.description,
    publishedAt: entry.data.publishedAt,
    updatedAt: entry.data.updatedAt,
    tags: entry.data.tags,
    cardImage: writingCardImage(entry.data),
    canonicalUrl: entry.data.canonicalUrl,
    crossposted: entry.data.crossposted,
    media,
    body: entry.data.body?.kind === "richtext"
      ? { kind: "richtext", document: entry.data.body.document }
      : { kind: "markdown" },
    draft: entry.data.draft,
  };
}
