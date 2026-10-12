#!/usr/bin/env node
/**
 * Creates the Contentful content model for this site.
 * Usage: CONTENTFUL_SPACE_ID=... CONTENTFUL_MANAGEMENT_TOKEN=... npm run contentful:setup
 */
import contentfulManagement from "contentful-management";

const { createClient } = contentfulManagement;
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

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

if (!SPACE_ID || !TOKEN) {
  console.error("Set CONTENTFUL_SPACE_ID and CONTENTFUL_MANAGEMENT_TOKEN.");
  process.exit(1);
}

const link = (linkType, validations) => ({
  type: "Link",
  linkType,
  validations: validations ?? [],
});

const itemsLink = (linkType, contentTypes) => ({
  type: "Array",
  items: link("Entry", contentTypes ? [{ linkContentType: contentTypes }] : []),
});

async function upsertType(env, id, name, displayField, fields) {
  let type;
  try {
    type = await env.getContentType(id);
    type.fields = fields;
    type.displayField = displayField;
    type.name = name;
    type = await type.update();
    console.log(`updated ${id}`);
  } catch {
    type = await env.createContentTypeWithId(id, { name, displayField, fields });
    console.log(`created ${id}`);
  }
  type = await env.getContentType(id);
  if (!type.sys.publishedVersion || type.sys.version > type.sys.publishedVersion + 1) {
    await type.publish();
    console.log(`published ${id}`);
  }
  return type;
}

const richTextBody = {
  id: "body",
  name: "Body",
  type: "RichText",
  required: true,
  localized: false,
  validations: [
    {
      enabledMarks: ["bold", "italic", "underline", "code", "strikethrough"],
      message: undefined,
    },
    {
      enabledNodeTypes: [
        "heading-1",
        "heading-2",
        "heading-3",
        "heading-4",
        "heading-5",
        "heading-6",
        "ordered-list",
        "unordered-list",
        "list-item",
        "hr",
        "blockquote",
        "embedded-entry-block",
        "embedded-asset-block",
        "hyperlink",
        "entry-hyperlink",
        "asset-hyperlink",
        "table",
        "table-row",
        "table-cell",
        "table-header-cell",
      ],
    },
    {
      nodes: {
        "embedded-entry-block": [{ linkContentType: ["codeBlock", "mediaBlock"] }],
      },
    },
  ],
};

async function main() {
  const client = createClient({ accessToken: TOKEN });
  const space = await client.getSpace(SPACE_ID);
  const env = await space.getEnvironment(ENVIRONMENT);

  await upsertType(env, "codeBlock", "Code block", "language", [
    { id: "language", name: "Language", type: "Symbol", required: true, localized: false },
    { id: "code", name: "Code", type: "Text", required: true, localized: false },
  ]);

  await upsertType(env, "mediaItem", "Media item", "alt", [
    {
      id: "kind",
      name: "Kind",
      type: "Symbol",
      required: true,
      localized: false,
      validations: [{ in: ["image", "video"] }],
    },
    { id: "image", name: "Image", type: "Link", linkType: "Asset", required: false, localized: false, validations: [] },
    { id: "videoUrl", name: "Video URL", type: "Symbol", required: false, localized: false },
    { id: "alt", name: "Alt text", type: "Symbol", required: true, localized: false },
    { id: "caption", name: "Caption", type: "Symbol", required: false, localized: false },
    {
      id: "cell",
      name: "Bento cell",
      type: "Symbol",
      required: false,
      localized: false,
      validations: [{ in: ["normal", "wide", "tall", "featured"] }],
    },
  ]);

  await upsertType(env, "mediaBlock", "Media block", "internalName", [
    { id: "internalName", name: "Internal name", type: "Symbol", required: true, localized: false },
    {
      id: "placement",
      name: "Placement",
      type: "Symbol",
      required: true,
      localized: false,
      validations: [{ in: ["hero", "after-intro", "gallery", "inline"] }],
    },
    {
      id: "layout",
      name: "Layout",
      type: "Symbol",
      required: true,
      localized: false,
      validations: [
        {
          in: [
            "single",
            "stack",
            "pair",
            "trio",
            "bento-2x2",
            "bento-mosaic",
            "bento-featured",
            "filmstrip",
          ],
        },
      ],
    },
    {
      id: "width",
      name: "Width",
      type: "Symbol",
      required: false,
      localized: false,
      validations: [{ in: ["content", "wide", "full"] }],
    },
    {
      id: "items",
      name: "Items",
      type: "Array",
      required: true,
      localized: false,
      items: link("Entry", [{ linkContentType: ["mediaItem"] }]),
    },
    { id: "caption", name: "Caption", type: "Symbol", required: false, localized: false },
  ]);

  await upsertType(env, "crossPost", "Cross post", "platform", [
    {
      id: "platform",
      name: "Platform",
      type: "Symbol",
      required: true,
      localized: false,
      validations: [{ in: ["LinkedIn", "Medium", "Dev.to", "Hashnode", "Substack", "Other"] }],
    },
    { id: "url", name: "URL", type: "Symbol", required: true, localized: false, validations: [{ regexp: { pattern: "^https?://" } }] },
  ]);

  await upsertType(env, "blogPost", "Blog post", "title", [
    { id: "title", name: "Title", type: "Symbol", required: true, localized: false },
    { id: "slug", name: "Slug", type: "Symbol", required: true, localized: false, validations: [{ unique: true }] },
    { id: "description", name: "Description", type: "Text", required: true, localized: false },
    { id: "publishedAt", name: "Published at", type: "Date", required: true, localized: false },
    { id: "updatedAt", name: "Updated at", type: "Date", required: false, localized: false },
    { id: "tags", name: "Tags", type: "Array", required: false, localized: false, items: { type: "Symbol" } },
    { id: "cardImage", name: "Card image", type: "Link", linkType: "Asset", required: false, localized: false, validations: [] },
    { id: "canonicalUrl", name: "Canonical URL", type: "Symbol", required: false, localized: false },
    {
      id: "crossposted",
      name: "Crossposted",
      type: "Array",
      required: false,
      localized: false,
      items: link("Entry", [{ linkContentType: ["crossPost"] }]),
    },
    {
      id: "media",
      name: "Media",
      type: "Array",
      required: false,
      localized: false,
      items: link("Entry", [{ linkContentType: ["mediaBlock"] }]),
    },
    richTextBody,
  ]);

  await upsertType(env, "project", "Project", "name", [
    { id: "slug", name: "Slug", type: "Symbol", required: true, localized: false, validations: [{ unique: true }] },
    { id: "name", name: "Name", type: "Symbol", required: true, localized: false },
    { id: "tagline", name: "Tagline", type: "Symbol", required: true, localized: false },
    { id: "summary", name: "Summary", type: "Text", required: true, localized: false },
    {
      id: "status",
      name: "Status",
      type: "Symbol",
      required: true,
      localized: false,
      validations: [{ in: ["live", "in-progress", "archived"] }],
    },
    { id: "statusNote", name: "Status note", type: "Symbol", required: false, localized: false },
    { id: "cardImage", name: "Card image", type: "Link", linkType: "Asset", required: false, localized: false, validations: [] },
    { id: "url", name: "URL", type: "Symbol", required: false, localized: false },
    { id: "repo", name: "Repo", type: "Symbol", required: false, localized: false },
    { id: "tags", name: "Tags", type: "Array", required: false, localized: false, items: { type: "Symbol" } },
    { id: "featured", name: "Featured", type: "Boolean", required: false, localized: false },
    { id: "details", name: "Details", type: "Array", required: false, localized: false, items: { type: "Text" } },
    {
      id: "media",
      name: "Media",
      type: "Array",
      required: false,
      localized: false,
      items: link("Entry", [{ linkContentType: ["mediaBlock"] }]),
    },
    { id: "order", name: "Order", type: "Integer", required: false, localized: false },
  ]);

  await upsertType(env, "role", "Role", "title", [
    { id: "company", name: "Company", type: "Symbol", required: true, localized: false },
    { id: "title", name: "Title", type: "Symbol", required: true, localized: false },
    { id: "period", name: "Period", type: "Symbol", required: true, localized: false },
    { id: "location", name: "Location", type: "Symbol", required: false, localized: false },
    { id: "summary", name: "Summary", type: "Text", required: true, localized: false },
    { id: "highlights", name: "Highlights", type: "Array", required: false, localized: false, items: { type: "Text" } },
    { id: "url", name: "URL", type: "Symbol", required: false, localized: false },
    { id: "stack", name: "Stack", type: "Array", required: false, localized: false, items: { type: "Symbol" } },
    { id: "order", name: "Order", type: "Integer", required: false, localized: false },
  ]);

  await upsertType(env, "linkedinPost", "LinkedIn post", "title", [
    { id: "title", name: "Title", type: "Symbol", required: true, localized: false },
    { id: "excerpt", name: "Excerpt", type: "Text", required: true, localized: false },
    { id: "url", name: "URL", type: "Symbol", required: true, localized: false },
    { id: "publishedAt", name: "Published at", type: "Date", required: true, localized: false },
    { id: "tags", name: "Tags", type: "Array", required: false, localized: false, items: { type: "Symbol" } },
  ]);

  await upsertType(env, "article", "Article", "title", [
    { id: "title", name: "Title", type: "Symbol", required: true, localized: false },
    { id: "publication", name: "Publication", type: "Symbol", required: true, localized: false },
    { id: "url", name: "URL", type: "Symbol", required: true, localized: false },
    { id: "publishedAt", name: "Published at", type: "Date", required: true, localized: false },
    { id: "excerpt", name: "Excerpt", type: "Text", required: false, localized: false },
  ]);

  await upsertType(env, "tool", "Tool", "name", [
    { id: "name", name: "Name", type: "Symbol", required: true, localized: false },
    { id: "description", name: "Description", type: "Text", required: true, localized: false },
    { id: "url", name: "URL", type: "Symbol", required: false, localized: false },
  ]);

  console.log("Content model is ready.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
