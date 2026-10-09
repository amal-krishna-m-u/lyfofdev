import { defineCollection, z } from "astro:content";

const writing = defineCollection({
  type: "content",
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishedAt: z.coerce.date(),
    updatedAt: z.coerce.date().optional(),
    draft: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    coverImage: z.string().optional(),
    coverAlt: z.string().optional(),
    canonicalUrl: z.string().url().optional(),
    crossposted: z
      .array(
        z.object({
          platform: z.enum(["LinkedIn", "Medium", "Dev.to", "Hashnode", "Substack", "Other"]),
          url: z.string().url(),
        })
      )
      .default([]),
  }),
});

export const collections = { writing };
