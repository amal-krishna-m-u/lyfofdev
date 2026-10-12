import type { Entry, EntrySkeletonType } from "contentful";
import { asAsset, assetAlt, assetUrl } from "./asset";
import type {
  Article,
  CrossPost,
  CrosspostPlatform,
  LinkedinPost,
  MediaBlock,
  MediaItem,
  Project,
  ProjectStatus,
  Role,
  Tool,
  WritingPost,
} from "@/lib/cms/types";
import { isMediaCell, isMediaLayout, isMediaPlacement, isMediaWidth } from "@/lib/cms/media";
import { CROSSPOST_PLATFORMS, PROJECT_STATUSES } from "@/lib/cms/types";

type AnyEntry = Entry<EntrySkeletonType, undefined, string>;

function fieldsOf(entry: AnyEntry | undefined): Record<string, unknown> {
  return (entry?.fields ?? {}) as Record<string, unknown>;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

function asBool(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" ? value : fallback;
}

function asDate(value: unknown): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value as string);
  return Number.isNaN(date.valueOf()) ? undefined : date;
}

function asEntries(value: unknown): AnyEntry[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is AnyEntry => Boolean(v && typeof v === "object" && "sys" in v && "fields" in v));
}

export function mapMediaItem(entry: AnyEntry | undefined): MediaItem | undefined {
  if (!entry) return undefined;
  const f = fieldsOf(entry);
  const kind = f.kind === "video" ? "video" : "image";
  const image = asAsset(f.image);
  const src = kind === "video" ? asString(f.videoUrl) : assetUrl(image, { width: 1600, format: "webp" });
  if (!src) {
    console.warn(`[contentful] mediaItem ${entry.sys.id} is missing a src`);
    return undefined;
  }
  return {
    id: entry.sys.id,
    kind,
    src,
    alt: asString(f.alt, assetAlt(image, "Media")),
    caption: asString(f.caption) || undefined,
    cell: isMediaCell(f.cell) ? f.cell : "normal",
  };
}

export function mapMediaBlock(entry: AnyEntry | undefined): MediaBlock | undefined {
  if (!entry) return undefined;
  const f = fieldsOf(entry);
  const items = asEntries(f.items)
    .map(mapMediaItem)
    .filter((item): item is MediaItem => Boolean(item));
  if (items.length === 0) {
    console.warn(`[contentful] mediaBlock ${entry.sys.id} has no items`);
    return undefined;
  }
  return {
    id: entry.sys.id,
    internalName: asString(f.internalName, entry.sys.id),
    placement: isMediaPlacement(f.placement) ? f.placement : "gallery",
    layout: isMediaLayout(f.layout) ? f.layout : "single",
    width: isMediaWidth(f.width) ? f.width : "content",
    items,
    caption: asString(f.caption) || undefined,
  };
}

function mapCrossPost(entry: AnyEntry): CrossPost | undefined {
  const f = fieldsOf(entry);
  const platform = asString(f.platform);
  const url = asString(f.url);
  if (!url || !(CROSSPOST_PLATFORMS as readonly string[]).includes(platform)) return undefined;
  return { platform: platform as CrosspostPlatform, url };
}

export function mapBlogPost(entry: AnyEntry): WritingPost | undefined {
  const f = fieldsOf(entry);
  const slug = asString(f.slug);
  const title = asString(f.title);
  const publishedAt = asDate(f.publishedAt);
  if (!slug || !title || !publishedAt) return undefined;

  const media = asEntries(f.media)
    .map(mapMediaBlock)
    .filter((block): block is MediaBlock => Boolean(block));

  const cardAsset = asAsset(f.cardImage);
  const cardSrc = assetUrl(cardAsset, { width: 1200, format: "webp" });

  return {
    slug,
    title,
    description: asString(f.description),
    publishedAt,
    updatedAt: asDate(f.updatedAt),
    tags: asStringList(f.tags),
    cardImage: cardSrc ? { src: cardSrc, alt: assetAlt(cardAsset, title) } : undefined,
    canonicalUrl: asString(f.canonicalUrl) || undefined,
    crossposted: asEntries(f.crossposted)
      .map(mapCrossPost)
      .filter((c): c is CrossPost => Boolean(c)),
    media,
    body: { kind: "richtext", document: f.body },
    draft: false,
  };
}

export function mapProject(entry: AnyEntry): Project | undefined {
  const f = fieldsOf(entry);
  const slug = asString(f.slug);
  const name = asString(f.name);
  if (!slug || !name) return undefined;
  const statusRaw = asString(f.status, "live");
  const status = (PROJECT_STATUSES as readonly string[]).includes(statusRaw)
    ? (statusRaw as ProjectStatus)
    : "live";
  const cardAsset = asAsset(f.cardImage);
  const cardSrc = assetUrl(cardAsset, { width: 1200, format: "webp" });
  return {
    slug,
    name,
    tagline: asString(f.tagline),
    summary: asString(f.summary),
    status,
    statusNote: asString(f.statusNote) || undefined,
    cardImage: cardSrc ? { src: cardSrc, alt: assetAlt(cardAsset, asString(f.coverAlt, name)) } : undefined,
    url: asString(f.url) || undefined,
    repo: asString(f.repo) || undefined,
    tags: asStringList(f.tags),
    featured: asBool(f.featured),
    details: asStringList(f.details),
    media: asEntries(f.media)
      .map(mapMediaBlock)
      .filter((block): block is MediaBlock => Boolean(block)),
    order: asNumber(f.order, 0),
  };
}

export function mapRole(entry: AnyEntry): Role | undefined {
  const f = fieldsOf(entry);
  const company = asString(f.company);
  const title = asString(f.title);
  if (!company || !title) return undefined;
  return {
    id: entry.sys.id,
    company,
    title,
    period: asString(f.period),
    location: asString(f.location) || undefined,
    summary: asString(f.summary),
    highlights: asStringList(f.highlights),
    url: asString(f.url) || undefined,
    stack: asStringList(f.stack),
    order: asNumber(f.order, 0),
  };
}

export function mapLinkedinPost(entry: AnyEntry): LinkedinPost | undefined {
  const f = fieldsOf(entry);
  const title = asString(f.title);
  const url = asString(f.url);
  if (!title || !url) return undefined;
  const published = asDate(f.publishedAt);
  return {
    id: entry.sys.id,
    title,
    excerpt: asString(f.excerpt),
    url,
    publishedAt: published ? published.toISOString().slice(0, 10) : asString(f.publishedAt),
    tags: asStringList(f.tags),
  };
}

export function mapArticle(entry: AnyEntry): Article | undefined {
  const f = fieldsOf(entry);
  const title = asString(f.title);
  const url = asString(f.url);
  if (!title || !url) return undefined;
  const published = asDate(f.publishedAt);
  return {
    id: entry.sys.id,
    title,
    publication: asString(f.publication),
    url,
    publishedAt: published ? published.toISOString().slice(0, 10) : asString(f.publishedAt),
    excerpt: asString(f.excerpt) || undefined,
  };
}

export function mapTool(entry: AnyEntry): Tool | undefined {
  const f = fieldsOf(entry);
  const name = asString(f.name);
  if (!name) return undefined;
  return {
    id: entry.sys.id,
    name,
    description: asString(f.description),
    url: asString(f.url) || undefined,
  };
}


