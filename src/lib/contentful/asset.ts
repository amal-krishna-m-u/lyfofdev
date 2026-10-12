type AssetLike = {
  fields?: {
    title?: string;
    description?: string;
    file?: {
      url?: string;
      contentType?: string;
      details?: { image?: { width?: number; height?: number } };
    };
  };
};

export function assetUrl(
  asset: unknown,
  opts: { width?: number; format?: "webp" | "jpg" | "png" } = {}
): string {
  const raw =
    typeof asset === "string" ? asset : asAsset(asset)?.fields?.file?.url;
  if (!raw) return "";
  const url = raw.startsWith("//") ? `https:${raw}` : raw;
  const isContentful =
    url.includes("ctfassets.net") || url.includes("contentful.com");
  const isSvg = url.split("?")[0].toLowerCase().endsWith(".svg");
  if (!isContentful || isSvg) return url;

  const params = new URLSearchParams();
  if (opts.width) params.set("w", String(opts.width));
  if (opts.format) params.set("fm", opts.format);
  if (opts.format === "webp" || opts.format === "jpg") params.set("q", "80");
  const qs = params.toString();
  return qs ? `${url}${url.includes("?") ? "&" : "?"}${qs}` : url;
}

export function asAsset(value: unknown): AssetLike | undefined {
  if (value && typeof value === "object" && "fields" in value) {
    return value as AssetLike;
  }
  return undefined;
}

export function assetAlt(asset: unknown, fallback = ""): string {
  const resolved = asAsset(asset);
  return resolved?.fields?.description || resolved?.fields?.title || fallback;
}
