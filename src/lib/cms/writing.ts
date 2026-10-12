import type { CollectionEntry } from "astro:content";
import { heroFromCover } from "./media";
import type { MediaBlock, WritingPost } from "./types";

export const SERIES_COPY: Record<string, { title: string; blurb: string }> = {
  FTL: {
    title: "Engineering FTL",
    blurb:
      "A live football trading game for the 2026 World Cup. Virtual shares of footballers, prices from real matches. Four posts on how the engine actually ran.",
  },
};

const WORDS_PER_MINUTE = 200;

export function readingMinutes(source: string, wpm = WORDS_PER_MINUTE): number {
  const withoutFm = source.startsWith("---")
    ? source.replace(/^---[\s\S]*?---\n/, "")
    : source;
  const words = withoutFm.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / wpm));
}

export function formatReadTime(minutes: number): string {
  return `${minutes} min read`;
}

export function groupBySeries(posts: CollectionEntry<"writing">[]) {
  const map = new Map<string, CollectionEntry<"writing">[]>();
  for (const p of posts) {
    const key = p.data.series;
    if (!key) continue;
    const list = map.get(key) ?? [];
    list.push(p);
    map.set(key, list);
  }
  return [...map.entries()].map(([id, items]) => ({
    id,
    title: SERIES_COPY[id]?.title ?? id,
    blurb: SERIES_COPY[id]?.blurb ?? "",
    posts: items.sort(
      (a, b) => (a.data.seriesOrder ?? 0) - (b.data.seriesOrder ?? 0)
    ),
  }));
}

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
    series: entry.data.series,
    seriesOrder: entry.data.seriesOrder,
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
