export const MEDIA_PLACEMENTS = ["hero", "after-intro", "gallery", "inline"] as const;
export type MediaPlacement = (typeof MEDIA_PLACEMENTS)[number];

export const MEDIA_LAYOUTS = [
  "single",
  "stack",
  "pair",
  "trio",
  "bento-2x2",
  "bento-mosaic",
  "bento-featured",
  "filmstrip",
] as const;
export type MediaLayout = (typeof MEDIA_LAYOUTS)[number];

export const MEDIA_WIDTHS = ["content", "wide", "full"] as const;
export type MediaWidth = (typeof MEDIA_WIDTHS)[number];

export const MEDIA_CELLS = ["normal", "wide", "tall", "featured"] as const;
export type MediaCell = (typeof MEDIA_CELLS)[number];

export const PROJECT_STATUSES = ["live", "in-progress", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const CROSSPOST_PLATFORMS = [
  "LinkedIn",
  "Medium",
  "Dev.to",
  "Hashnode",
  "Substack",
  "Other",
] as const;
export type CrosspostPlatform = (typeof CROSSPOST_PLATFORMS)[number];

export interface MediaItem {
  id: string;
  kind: "image" | "video";
  src: string;
  alt: string;
  caption?: string;
  cell: MediaCell;
}

export interface MediaBlock {
  id: string;
  internalName: string;
  placement: MediaPlacement;
  layout: MediaLayout;
  width: MediaWidth;
  items: MediaItem[];
  caption?: string;
}

export interface CrossPost {
  platform: CrosspostPlatform;
  url: string;
}

export interface CardImage {
  src: string;
  alt: string;
}

export type BodyKind =
  | { kind: "richtext"; document: unknown }
  | { kind: "markdown" };

export interface WritingPost {
  slug: string;
  title: string;
  description: string;
  publishedAt: Date;
  updatedAt?: Date;
  tags: string[];
  series?: string;
  seriesOrder?: number;
  cardImage?: CardImage;
  canonicalUrl?: string;
  crossposted: CrossPost[];
  media: MediaBlock[];
  body: BodyKind;
  draft: boolean;
}

export interface Project {
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  status: ProjectStatus;
  statusNote?: string;
  cardImage?: CardImage;
  url?: string;
  repo?: string;
  sourceNote?: string;
  tags: string[];
  featured: boolean;
  details: string[];
  media: MediaBlock[];
  order: number;
}

export interface Role {
  id: string;
  company: string;
  title: string;
  period: string;
  location?: string;
  summary: string;
  highlights: string[];
  url?: string;
  logo?: string;
  stack: string[];
  order: number;
}

export interface LinkedinPost {
  id: string;
  title: string;
  excerpt: string;
  url: string;
  publishedAt: string;
  tags: string[];
}

export interface Article {
  id: string;
  title: string;
  publication: string;
  url: string;
  publishedAt: string;
  excerpt?: string;
}

export interface Tool {
  id: string;
  name: string;
  description: string;
  url?: string;
}
