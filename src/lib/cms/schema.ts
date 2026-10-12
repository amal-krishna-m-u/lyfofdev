import { z } from "astro:content";
import {
  CROSSPOST_PLATFORMS,
  MEDIA_CELLS,
  MEDIA_LAYOUTS,
  MEDIA_PLACEMENTS,
  MEDIA_WIDTHS,
  PROJECT_STATUSES,
} from "./types";

export const mediaItemSchema = z.object({
  id: z.string(),
  kind: z.enum(["image", "video"]),
  src: z.string(),
  alt: z.string(),
  caption: z.string().optional(),
  cell: z.enum(MEDIA_CELLS),
});

export const mediaBlockSchema = z.object({
  id: z.string(),
  internalName: z.string(),
  placement: z.enum(MEDIA_PLACEMENTS),
  layout: z.enum(MEDIA_LAYOUTS),
  width: z.enum(MEDIA_WIDTHS),
  items: z.array(mediaItemSchema),
  caption: z.string().optional(),
});

export const cardImageSchema = z.object({
  src: z.string(),
  alt: z.string(),
});

export const writingSchema = z.object({
  title: z.string(),
  description: z.string(),
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
  draft: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  series: z.string().optional(),
  seriesOrder: z.number().int().positive().optional(),
  coverImage: z.string().optional(),
  coverAlt: z.string().optional(),
  cardImage: cardImageSchema.optional(),
  canonicalUrl: z.string().url().optional(),
  crossposted: z
    .array(
      z.object({
        platform: z.enum(CROSSPOST_PLATFORMS),
        url: z.string().url(),
      })
    )
    .default([]),
  media: z.array(mediaBlockSchema).default([]),
  body: z
    .object({
      kind: z.enum(["richtext", "markdown"]),
      document: z.unknown().optional(),
    })
    .optional(),
});

export const projectSchema = z.object({
  name: z.string(),
  tagline: z.string(),
  summary: z.string(),
  status: z.enum(PROJECT_STATUSES),
  statusNote: z.string().optional(),
  cardImage: cardImageSchema.optional(),
  url: z.string().url().optional(),
  repo: z.string().url().optional(),
  sourceNote: z.string().optional(),
  tags: z.array(z.string()).default([]),
  featured: z.boolean().default(false),
  details: z.array(z.string()).default([]),
  media: z.array(mediaBlockSchema).default([]),
  order: z.number().default(0),
});

export const roleSchema = z.object({
  company: z.string(),
  title: z.string(),
  period: z.string(),
  location: z.string().optional(),
  summary: z.string(),
  highlights: z.array(z.string()).default([]),
  url: z.string().url().optional(),
  logo: z.string().optional(),
  stack: z.array(z.string()).default([]),
  order: z.number().default(0),
});

export const linkedinPostSchema = z.object({
  title: z.string(),
  excerpt: z.string(),
  url: z.string(),
  publishedAt: z.string(),
  tags: z.array(z.string()).default([]),
});

export const articleSchema = z.object({
  title: z.string(),
  publication: z.string(),
  url: z.string().url(),
  publishedAt: z.string(),
  excerpt: z.string().optional(),
});

export const toolSchema = z.object({
  name: z.string(),
  description: z.string(),
  url: z.string().url().optional(),
});
