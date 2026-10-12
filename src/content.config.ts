import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { hasContentful, requireContentful } from "@/lib/contentful/client";
import {
  fetchArticles,
  fetchBlogPosts,
  fetchLinkedinPosts,
  fetchProjects,
  fetchRoles,
  fetchTools,
} from "@/lib/contentful/fetch";
import {
  articleSchema,
  linkedinPostSchema,
  projectSchema,
  roleSchema,
  toolSchema,
  writingSchema,
} from "@/lib/cms/schema";
import {
  localArticleEntries,
  localLinkedinEntries,
  localProjectEntries,
  localRoleEntries,
  localToolEntries,
} from "@/lib/cms/local";

requireContentful();

const writing = defineCollection({
  loader: hasContentful()
    ? async () => {
        const posts = await fetchBlogPosts();
        return posts.map(({ slug, ...data }) => ({
          id: slug,
          ...data,
        }));
      }
    : glob({ pattern: "**/*.md", base: "./src/content/writing" }),
  schema: writingSchema,
});

const projects = defineCollection({
  loader: async () => {
    if (hasContentful()) {
      const items = await fetchProjects();
      return items.map(({ slug, ...data }) => ({ id: slug, ...data }));
    }
    return localProjectEntries();
  },
  schema: projectSchema,
});

const roles = defineCollection({
  loader: async () => (hasContentful() ? fetchRoles() : localRoleEntries()),
  schema: roleSchema,
});

const linkedinPosts = defineCollection({
  loader: async () =>
    hasContentful() ? fetchLinkedinPosts() : localLinkedinEntries(),
  schema: linkedinPostSchema,
});

const articles = defineCollection({
  loader: async () => (hasContentful() ? fetchArticles() : localArticleEntries()),
  schema: articleSchema,
});

const tools = defineCollection({
  loader: async () => (hasContentful() ? fetchTools() : localToolEntries()),
  schema: toolSchema,
});

export const collections = {
  writing,
  projects,
  roles,
  linkedinPosts,
  articles,
  tools,
};
