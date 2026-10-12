import { getContentfulClient } from "./client";
import {
  mapArticle,
  mapBlogPost,
  mapLinkedinPost,
  mapProject,
  mapRole,
  mapTool,
} from "./map";
import type { Article, LinkedinPost, Project, Role, Tool, WritingPost } from "@/lib/cms/types";

const INCLUDE = 4 as const;

async function getAll<T>(
  contentType: string,
  map: (entry: Parameters<typeof mapBlogPost>[0]) => T | undefined,
  order?: string
): Promise<T[]> {
  const client = getContentfulClient();
  const res = await client.getEntries({
    content_type: contentType,
    include: INCLUDE,
    limit: 1000,
    ...(order ? { order: [order] } : {}),
  });
  return res.items
    .map((item) => map(item))
    .filter((item): item is T => Boolean(item));
}

export function fetchBlogPosts(): Promise<WritingPost[]> {
  return getAll("blogPost", mapBlogPost, "-fields.publishedAt");
}

export function fetchProjects(): Promise<Project[]> {
  return getAll("project", mapProject, "fields.order");
}

export function fetchRoles(): Promise<Role[]> {
  return getAll("role", mapRole, "fields.order");
}

export function fetchLinkedinPosts(): Promise<LinkedinPost[]> {
  return getAll("linkedinPost", mapLinkedinPost, "-fields.publishedAt");
}

export function fetchArticles(): Promise<Article[]> {
  return getAll("article", mapArticle, "-fields.publishedAt");
}

export function fetchTools(): Promise<Tool[]> {
  return getAll("tool", mapTool, "fields.name");
}
