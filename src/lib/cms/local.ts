import { articles as localArticles, linkedinPosts as localLinkedin } from "@/data/linkedin";
import { experience as localRoles } from "@/data/experience";
import { projects as localProjects, tools as localTools } from "@/data/projects";
import { galleryFromItems, heroFromCover } from "./media";
import type { Article, LinkedinPost, MediaBlock, MediaItem, Project, Role, Tool } from "./types";

export function localProjectEntries() {
  return localProjects.map((project, index) => {
    const media: MediaBlock[] = [];
    if (project.cover) {
      media.push(heroFromCover(project.cover, project.coverAlt ?? project.name, `${project.slug}-hero`));
    }
    const galleryItems: MediaItem[] = (project.media ?? []).map((item, i) => ({
      id: `${project.slug}-media-${i}`,
      kind: item.type,
      src: item.src,
      alt: item.alt,
      caption: item.caption,
      cell: "normal" as const,
    }));
    const gallery = galleryFromItems(galleryItems, `${project.slug}-gallery`);
    if (gallery) media.push(gallery);

    return {
      id: project.slug,
      name: project.name,
      tagline: project.tagline,
      summary: project.summary,
      status: project.status,
      statusNote: project.statusNote,
      cardImage: project.cover
        ? { src: project.cover, alt: project.coverAlt ?? project.name }
        : undefined,
      url: project.url,
      repo: project.repo,
      sourceNote: project.sourceNote,
      tags: project.tags,
      featured: Boolean(project.featured),
      details: project.details ?? [],
      media,
      order: index,
    } satisfies Omit<Project, "slug"> & { id: string };
  });
}

export function localRoleEntries() {
  return localRoles.map((role, index) => ({
    id: `${role.company}-${role.title}-${index}`.toLowerCase().replace(/\s+/g, "-"),
    company: role.company,
    title: role.title,
    period: role.period,
    location: role.location,
    summary: role.summary,
    highlights: role.highlights ?? [],
    url: role.url,
    logo: role.logo,
    stack: role.stack ?? [],
    order: index,
  })) satisfies (Omit<Role, "id"> & { id: string })[];
}

export function localLinkedinEntries() {
  return localLinkedin
    .filter((post) => /^https?:\/\//.test(post.url))
    .map((post, index) => ({
    id: `linkedin-${index}`,
    title: post.title,
    excerpt: post.excerpt,
    url: post.url,
    publishedAt: post.publishedAt,
    tags: post.tags ?? [],
  })) satisfies (Omit<LinkedinPost, "id"> & { id: string })[];
}

export function localArticleEntries() {
  return localArticles.map((article, index) => ({
    id: `article-${index}`,
    title: article.title,
    publication: article.publication,
    url: article.url,
    publishedAt: article.publishedAt,
    excerpt: article.excerpt,
  })) satisfies (Omit<Article, "id"> & { id: string })[];
}

export function localToolEntries() {
  return localTools.map((tool, index) => ({
    id: `tool-${index}`,
    name: tool.name,
    description: tool.description,
    url: tool.url,
  })) satisfies (Omit<Tool, "id"> & { id: string })[];
}
