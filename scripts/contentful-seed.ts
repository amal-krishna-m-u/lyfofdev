/**
 * Uploads local images and seeds Contentful from src/content + src/data.
 * Run after contentful:setup.
 *
 * CONTENTFUL_SPACE_ID=... CONTENTFUL_MANAGEMENT_TOKEN=... npm run contentful:seed
 */
import contentfulManagement, { type Environment } from "contentful-management";

const { createClient } = contentfulManagement;
import { richTextFromMarkdown } from "@contentful/rich-text-from-markdown";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { projects } from "../src/data/projects";
import { experience } from "../src/data/experience";
import { articles, linkedinPosts } from "../src/data/linkedin";

function loadEnv() {
  const path = resolve(process.cwd(), ".env");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, "");
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv();

const SPACE_ID = process.env.CONTENTFUL_SPACE_ID;
const TOKEN = process.env.CONTENTFUL_MANAGEMENT_TOKEN;
const ENVIRONMENT = process.env.CONTENTFUL_ENVIRONMENT || "master";
const LOCALE = "en-US";

if (!SPACE_ID || !TOKEN) {
  console.error("Set CONTENTFUL_SPACE_ID and CONTENTFUL_MANAGEMENT_TOKEN.");
  process.exit(1);
}

function L<T>(value: T) {
  return { [LOCALE]: value };
}

function linkEntry(id: string) {
  return { sys: { type: "Link", linkType: "Entry", id } };
}

function linkAsset(id: string) {
  return { sys: { type: "Link", linkType: "Asset", id } };
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

function omitUndefined<T extends Record<string, unknown>>(fields: T): T {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  ) as T;
}

async function upsertEntry(
  env: Environment,
  id: string,
  contentType: string,
  fields: Record<string, { [locale: string]: unknown }>
) {
  fields = omitUndefined(fields);
  let entry;
  try {
    entry = await env.getEntry(id);
    entry.fields = fields;
    entry = await entry.update();
    console.log(`updated entry ${id}`);
  } catch {
    entry = await env.createEntryWithId(contentType, id, { fields });
    console.log(`created entry ${id}`);
  }
  if (!entry.isPublished() || entry.isUpdated()) {
    try {
      entry = await entry.publish();
    } catch (err) {
      console.error(`publish failed for ${id} (left as draft):`, (err as Error).message);
    }
  }
  return entry;
}

async function waitProcessed(env: Environment, id: string) {
  for (let i = 0; i < 20; i++) {
    const asset = await env.getAsset(id);
    const url = asset.fields.file?.[LOCALE]?.url;
    if (url) return asset;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Asset ${id} did not process in time`);
}

async function upsertAsset(env: Environment, id: string, filePath: string, title: string, description: string) {
  const fileName = basename(filePath);
  const ext = extname(filePath).toLowerCase();
  const contentType =
    ext === ".svg" ? "image/svg+xml" : ext === ".png" ? "image/png" : ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : "application/octet-stream";
  const upload = await env.createUpload({ file: readFileSync(filePath) });

  let asset;
  try {
    asset = await env.getAsset(id);
    asset.fields = {
      title: L(title),
      description: L(description),
      file: L({
        contentType,
        fileName,
        uploadFrom: { sys: { type: "Link", linkType: "Upload", id: upload.sys.id } },
      }),
    };
    asset = await asset.update();
  } catch {
    asset = await env.createAssetWithId(id, {
      fields: {
        title: L(title),
        description: L(description),
        file: L({
          contentType,
          fileName,
          uploadFrom: { sys: { type: "Link", linkType: "Upload", id: upload.sys.id } },
        }),
      },
    });
  }

  asset = await asset.processForLocale(LOCALE);
  asset = await waitProcessed(env, id);
  if (!asset.isPublished() || asset.isUpdated()) {
    asset = await asset.publish();
  }
  console.log(`asset ${id}`);
  return asset;
}

function parseFrontmatter(raw: string) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { data: {} as Record<string, string>, body: raw };
  const data: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    data[key] = value;
  }
  return { data, body: match[2] };
}

function parseTags(value: string | undefined) {
  if (!value) return [];
  const inner = value.replace(/^\[/, "").replace(/\]$/, "");
  return inner
    .split(",")
    .map((t) => t.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

type CodeFence = { id: string; language: string; code: string };
type ImageRef = { src: string; alt: string; caption?: string };

function extractBodyParts(slug: string, markdown: string) {
  const codes: CodeFence[] = [];
  const images: ImageRef[] = [];
  let i = 0;
  let body = markdown.replace(/```(\w+)?\n([\s\S]*?)```/g, (_m, lang, code) => {
    const id = `${slug}-code-${i++}`;
    codes.push({ id, language: lang || "text", code: code.replace(/\n$/, "") });
    return `\n\nCODEBLOCK:${id}\n\n`;
  });

  body = body.replace(
    /<figure>\s*<img src="([^"]+)" alt="([^"]*)" \/>\s*(?:<figcaption>([\s\S]*?)<\/figcaption>)?\s*<\/figure>/g,
    (_m, src, alt, caption) => {
      images.push({ src, alt, caption: caption?.trim() });
      const id = `${slug}-img-${images.length - 1}`;
      return `\n\nIMAGEBLOCK:${id}\n\n`;
    }
  );

  return { body, codes, images };
}

function embedNode(id: string) {
  return {
    nodeType: "embedded-entry-block",
    content: [],
    data: {
      target: {
        sys: { type: "Link" as const, linkType: "Entry" as const, id },
      },
    },
  };
}

const ALLOWED_MARKS = new Set(["bold", "italic", "underline", "code", "strikethrough"]);

function sanitizeRichText(node: { marks?: { type: string }[]; content?: unknown[] }) {
  if (Array.isArray(node.marks)) {
    node.marks = node.marks.filter((mark) => ALLOWED_MARKS.has(mark.type));
  }
  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      if (child && typeof child === "object") sanitizeRichText(child as { marks?: { type: string }[]; content?: unknown[] });
    }
  }
}

function replacePlaceholders(
  document: { content?: unknown[] },
  embeds: Record<string, { type: "Entry"; id: string }>
) {
  const content = document.content;
  if (!Array.isArray(content)) return document;
  document.content = content.flatMap((node) => {
    if (!node || typeof node !== "object") return [node];
    const n = node as { nodeType?: string; content?: { value?: string; nodeType?: string }[] };
    if (n.nodeType === "paragraph" && n.content?.length === 1 && n.content[0]?.nodeType === "text") {
      const value = (n.content[0].value ?? "").trim();
      const match = value.match(/^(CODEBLOCK|IMAGEBLOCK):(.+)$/);
      if (match) {
        const embed = embeds[match[2]] ?? embeds[value];
        if (embed) return [embedNode(embed.id)];
      }
    }
    return [node];
  });
  return document;
}

async function markdownToDocument(
  markdown: string,
  embeds: Record<string, { type: "Entry"; id: string }>
) {
  const document = await richTextFromMarkdown(markdown);
  const withEmbeds = replacePlaceholders(document as { content?: unknown[] }, embeds);
  sanitizeRichText(withEmbeds as { marks?: { type: string }[]; content?: unknown[] });
  return withEmbeds;
}

async function collectImages(dir: string, acc: string[] = []) {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, name.name);
    if (name.isDirectory()) collectImages(full, acc);
    else if (/\.(svg|png|jpe?g|webp)$/i.test(name.name)) acc.push(full);
  }
  return acc;
}

async function main() {
  const client = createClient({ accessToken: TOKEN });
  const space = await client.getSpace(SPACE_ID);
  const env = await space.getEnvironment(ENVIRONMENT);

  const imageRoot = resolve("public/images/blog");
  const files = await collectImages(imageRoot);
  const assetIds = new Map<string, string>();

  for (const filePath of files) {
    const rel = filePath.slice(imageRoot.length + 1).replaceAll("\\", "/");
    const id = `img-${slugify(rel.replace(extname(rel), ""))}`;
    await upsertAsset(env, id, filePath, basename(filePath), rel);
    assetIds.set(`/images/blog/${rel}`, id);
    assetIds.set(rel, id);
  }

  const writingDir = resolve("src/content/writing");
  for (const name of readdirSync(writingDir).filter((n) => n.endsWith(".md"))) {
    const slug = name.replace(/\.md$/, "");
    const raw = readFileSync(join(writingDir, name), "utf8");
    const { data, body: md } = parseFrontmatter(raw);
    const { body, codes, images } = extractBodyParts(slug, md);
    const embeds: Record<string, { type: "Entry"; id: string }> = {};

    for (const fence of codes) {
      await upsertEntry(env, fence.id, "codeBlock", {
        language: L(fence.language),
        code: L(fence.code),
      });
      embeds[`CODEBLOCK:${fence.id}`] = { type: "Entry", id: fence.id };
      embeds[fence.id] = { type: "Entry", id: fence.id };
    }

    const mediaLinks = [];
    const coverPath = (data.coverImage || "").replace(/^"|"$/g, "");
    const coverAsset = coverPath ? assetIds.get(coverPath) : undefined;
    if (coverAsset) {
      const itemId = `${slug}-hero-item`;
      const blockId = `${slug}-hero`;
      await upsertEntry(env, itemId, "mediaItem", {
        kind: L("image"),
        image: L(linkAsset(coverAsset)),
        alt: L(data.coverAlt || data.title || slug),
        cell: L("normal"),
      });
      await upsertEntry(env, blockId, "mediaBlock", {
        internalName: L(`${slug} hero`),
        placement: L("hero"),
        layout: L("single"),
        width: L("content"),
        items: L([linkEntry(itemId)]),
      });
      mediaLinks.push(linkEntry(blockId));
    }

    for (const [index, image] of images.entries()) {
      const assetId = assetIds.get(image.src);
      if (!assetId) {
        console.warn(`Missing asset for ${image.src}`);
        continue;
      }
      const itemId = `${slug}-inline-item-${index}`;
      const blockId = `${slug}-inline-${index}`;
      await upsertEntry(env, itemId, "mediaItem", {
        kind: L("image"),
        image: L(linkAsset(assetId)),
        alt: L(image.alt),
        caption: image.caption ? L(image.caption) : undefined,
        cell: L("normal"),
      });
      await upsertEntry(env, blockId, "mediaBlock", {
        internalName: L(`${slug} inline ${index + 1}`),
        placement: L("inline"),
        layout: L("single"),
        width: L("content"),
        items: L([linkEntry(itemId)]),
      });
      embeds[`IMAGEBLOCK:${slug}-img-${index}`] = { type: "Entry", id: blockId };
      embeds[`${slug}-img-${index}`] = { type: "Entry", id: blockId };
    }

    const document = await markdownToDocument(body, embeds);
    const tags = parseTags(data.tags);

    await upsertEntry(env, slug, "blogPost", {
      title: L(data.title || slug),
      slug: L(slug),
      description: L(data.description || ""),
      publishedAt: L(data.publishedAt || new Date().toISOString()),
      tags: L(tags),
      cardImage: coverAsset ? L(linkAsset(coverAsset)) : undefined,
      media: L(mediaLinks),
      body: L(document),
    });
  }

  for (const [index, project] of projects.entries()) {
    const id = project.slug;
    await upsertEntry(env, id, "project", {
      slug: L(project.slug),
      name: L(project.name),
      tagline: L(project.tagline),
      summary: L(project.summary),
      status: L(project.status),
      statusNote: project.statusNote ? L(project.statusNote) : undefined,
      url: project.url ? L(project.url) : undefined,
      repo: project.repo ? L(project.repo) : undefined,
      tags: L(project.tags),
      featured: L(Boolean(project.featured)),
      details: L(project.details ?? []),
      media: L([]),
      order: L(index),
    });
  }

  for (const [index, role] of experience.entries()) {
    const id = `role-${slugify(`${role.company}-${role.title}`)}-${index}`;
    await upsertEntry(env, id, "role", {
      company: L(role.company),
      title: L(role.title),
      period: L(role.period),
      location: role.location ? L(role.location) : undefined,
      summary: L(role.summary),
      highlights: L(role.highlights ?? []),
      url: role.url ? L(role.url) : undefined,
      stack: L(role.stack ?? []),
      order: L(index),
    });
  }

  for (const [index, post] of linkedinPosts.entries()) {
    const id = `li-${index}`;
    await upsertEntry(env, id, "linkedinPost", {
      title: L(post.title),
      excerpt: L(post.excerpt),
      url: L(post.url),
      publishedAt: L(post.publishedAt),
      tags: L(post.tags ?? []),
    });
  }

  for (const [index, article] of articles.entries()) {
    const id = `article-${index}`;
    await upsertEntry(env, id, "article", {
      title: L(article.title),
      publication: L(article.publication),
      url: L(article.url),
      publishedAt: L(article.publishedAt),
      excerpt: article.excerpt ? L(article.excerpt) : undefined,
    });
  }

  console.log("Seed complete.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
