import { BLOCKS, INLINES, MARKS, type Document, type Node } from "@contentful/rich-text-types";
import { documentToHtmlString, type Options } from "@contentful/rich-text-html-renderer";
import { mapMediaBlock } from "./map";
import { assetAlt, assetUrl } from "./asset";
import type { MediaBlock } from "@/lib/cms/types";
import { heroFromCover } from "@/lib/cms/media";
import { expandMarkdownImages } from "@/lib/cms/markdown";

export type RichSegment =
  | { type: "html"; html: string }
  | { type: "media"; block: MediaBlock }
  | { type: "code"; language: string; code: string };

function contentTypeId(node: Node): string | undefined {
  const target = (node.data as { target?: { sys?: { contentType?: { sys?: { id?: string } } } } })
    ?.target;
  return target?.sys?.contentType?.sys?.id;
}

function entryOf(node: Node) {
  return (node.data as { target?: Parameters<typeof mapMediaBlock>[0] }).target;
}

const htmlOptions: Options = {
  renderMark: {
    [MARKS.CODE]: (text) => `<code>${text}</code>`,
  },
  renderNode: {
    [INLINES.HYPERLINK]: (node, next) => {
      const href = String((node.data as { uri?: string }).uri ?? "");
      return `<a href="${href}">${next(node.content)}</a>`;
    },
    [BLOCKS.EMBEDDED_ASSET]: () => "",
    [BLOCKS.EMBEDDED_ENTRY]: () => "",
  },
};

function paragraphMarkdownImage(node: Node): { src: string; alt: string } | undefined {
  const content = (node as { content?: { nodeType?: string; value?: string }[] }).content;
  if (!content || content.length !== 1 || content[0]?.nodeType !== "text") return undefined;
  const value = content[0].value?.trim() ?? "";
  const match = value.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
  if (!match) return undefined;
  const src = match[2].startsWith("//") ? `https:${match[2]}` : match[2];
  return { alt: match[1], src };
}

function flushHtml(buffer: Node[]): RichSegment | undefined {
  if (buffer.length === 0) return undefined;
  const html = documentToHtmlString(
    { nodeType: BLOCKS.DOCUMENT, data: {}, content: buffer } as Document,
    htmlOptions
  );
  const withImages = expandMarkdownImages(html).replace(
    /!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g,
    (_m, alt, src) =>
      `<img src="${src}" alt="${alt}" loading="lazy" decoding="async" />`
  );
  return withImages.trim() ? { type: "html", html: withImages } : undefined;
}

export function segmentRichText(document: unknown): RichSegment[] {
  if (!document || typeof document !== "object" || !("content" in document)) return [];
  const doc = document as Document;
  const segments: RichSegment[] = [];
  let buffer: Node[] = [];

  const flush = () => {
    const html = flushHtml(buffer);
    if (html) segments.push(html);
    buffer = [];
  };

  for (const node of doc.content ?? []) {
    const mdImage = node.nodeType === BLOCKS.PARAGRAPH ? paragraphMarkdownImage(node) : undefined;
    if (mdImage) {
      flush();
      segments.push({
        type: "media",
        block: heroFromCover(mdImage.src, mdImage.alt, "markdown-image"),
      });
      continue;
    }

    if (node.nodeType === BLOCKS.EMBEDDED_ENTRY) {
      const id = contentTypeId(node);
      const entry = entryOf(node);
      if (id === "mediaBlock") {
        flush();
        const block = mapMediaBlock(entry);
        if (block) segments.push({ type: "media", block });
        continue;
      }
      if (id === "codeBlock") {
        flush();
        const fields = (entry?.fields ?? {}) as { language?: string; code?: string };
        segments.push({
          type: "code",
          language: fields.language || "text",
          code: fields.code || "",
        });
        continue;
      }
    }

    if (node.nodeType === BLOCKS.EMBEDDED_ASSET) {
      flush();
      const asset = (node.data as { target?: unknown }).target;
      const src = assetUrl(asset, { width: 1600, format: "webp" });
      if (src) {
        segments.push({
          type: "media",
          block: heroFromCover(src, assetAlt(asset, ""), "embedded-asset"),
        });
      }
      continue;
    }

    buffer.push(node);
  }

  flush();
  return segments;
}
