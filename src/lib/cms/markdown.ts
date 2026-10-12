import { marked } from "marked";

function absoluteUrl(href: string): string {
  if (!href) return "";
  if (href.startsWith("//")) return `https:${href}`;
  return href;
}

const renderer = new marked.Renderer();
renderer.image = ({ href, text }) => {
  const src = absoluteUrl(href ?? "");
  const alt = text ?? "";
  return `<img src="${src}" alt="${alt}" loading="lazy" decoding="async" />`;
};
renderer.link = ({ href, text }) => {
  const url = absoluteUrl(href ?? "");
  return `<a href="${url}">${text}</a>`;
};

marked.setOptions({
  gfm: true,
  breaks: true,
  renderer,
});

/** Contentful Long Text + Markdown editor stores inserted media as `![alt](url)`. */
export function renderMarkdown(markdown: string): string {
  if (!markdown?.trim()) return "";
  return marked.parse(expandMarkdownImages(markdown), { async: false }) as string;
}

export function expandMarkdownImages(input: string): string {
  return input.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (_m, alt, url) => {
    const src = absoluteUrl(String(url));
    return `![${alt}](${src})`;
  });
}

export function markdownToPlainText(markdown: string): string {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#*_`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
