import type {
  CardImage,
  MediaBlock,
  MediaCell,
  MediaItem,
  MediaLayout,
  MediaPlacement,
  MediaWidth,
} from "./types";
import {
  MEDIA_CELLS,
  MEDIA_LAYOUTS,
  MEDIA_PLACEMENTS,
  MEDIA_WIDTHS,
} from "./types";

export function isMediaPlacement(value: unknown): value is MediaPlacement {
  return typeof value === "string" && (MEDIA_PLACEMENTS as readonly string[]).includes(value);
}

export function isMediaLayout(value: unknown): value is MediaLayout {
  return typeof value === "string" && (MEDIA_LAYOUTS as readonly string[]).includes(value);
}

export function isMediaWidth(value: unknown): value is MediaWidth {
  return typeof value === "string" && (MEDIA_WIDTHS as readonly string[]).includes(value);
}

export function isMediaCell(value: unknown): value is MediaCell {
  return typeof value === "string" && (MEDIA_CELLS as readonly string[]).includes(value);
}

export function mediaByPlacement(
  blocks: MediaBlock[] | undefined,
  placement: MediaPlacement
): MediaBlock[] {
  return (blocks ?? []).filter((block) => block.placement === placement && block.items.length > 0);
}

export function firstImageFromBlocks(blocks: MediaBlock[] | undefined): CardImage | undefined {
  for (const block of blocks ?? []) {
    const image = block.items.find((item) => item.kind === "image" && item.src);
    if (image) return { src: image.src, alt: image.alt };
  }
  return undefined;
}

export function resolveCardImage(opts: {
  cardImage?: CardImage;
  media?: MediaBlock[];
}): CardImage | undefined {
  return opts.cardImage ?? firstImageFromBlocks(mediaByPlacement(opts.media, "hero"));
}

export function heroFromCover(src: string, alt: string, id = "cover"): MediaBlock {
  return {
    id,
    internalName: "cover",
    placement: "hero",
    layout: "single",
    width: "content",
    items: [
      {
        id: `${id}-item`,
        kind: "image",
        src,
        alt,
        cell: "normal",
      },
    ],
  };
}

export function galleryFromItems(
  items: MediaItem[],
  id = "gallery"
): MediaBlock | undefined {
  if (items.length === 0) return undefined;
  return {
    id,
    internalName: "gallery",
    placement: "gallery",
    layout: items.length === 1 ? "single" : "stack",
    width: "content",
    items,
  };
}

export function cellClass(cell: MediaCell | undefined): string {
  switch (cell) {
    case "wide":
      return "bento-2";
    case "tall":
      return "media-cell-tall";
    case "featured":
      return "bento-wide";
    default:
      return "";
  }
}

export function isEmbedUrl(src: string): boolean {
  return /youtube\.com|youtu\.be|vimeo\.com/.test(src);
}

export function toEmbedUrl(src: string): string {
  try {
    const url = new URL(src);
    if (url.hostname.includes("youtu.be")) {
      return `https://www.youtube.com/embed/${url.pathname.replace("/", "")}`;
    }
    if (url.hostname.includes("youtube.com") && url.searchParams.get("v")) {
      return `https://www.youtube.com/embed/${url.searchParams.get("v")}`;
    }
    if (url.hostname.includes("vimeo.com") && !url.pathname.includes("/video/")) {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return `https://player.vimeo.com/video/${id}`;
    }
  } catch {
    return src;
  }
  return src;
}
