import { createClient, type ContentfulClientApi } from "contentful";

export function hasContentful(): boolean {
  if (import.meta.env.CONTENTFUL_ENABLED !== "true") return false;
  return Boolean(
    import.meta.env.CONTENTFUL_SPACE_ID &&
      (import.meta.env.DEV
        ? import.meta.env.CONTENTFUL_PREVIEW_TOKEN ||
          import.meta.env.CONTENTFUL_DELIVERY_TOKEN
        : import.meta.env.CONTENTFUL_DELIVERY_TOKEN)
  );
}

export function requireContentful(): void {
  if (import.meta.env.CONTENTFUL_REQUIRED === "true" && !hasContentful()) {
    throw new Error(
      "Contentful is required (CONTENTFUL_REQUIRED=true) but CONTENTFUL_SPACE_ID / tokens are missing."
    );
  }
}

let cached: ContentfulClientApi<undefined> | undefined;

export function getContentfulClient(): ContentfulClientApi<undefined> {
  if (cached) return cached;
  const space = import.meta.env.CONTENTFUL_SPACE_ID;
  if (!space) {
    throw new Error("CONTENTFUL_SPACE_ID is not set.");
  }

  const usePreview =
    import.meta.env.DEV && Boolean(import.meta.env.CONTENTFUL_PREVIEW_TOKEN);
  const accessToken = usePreview
    ? import.meta.env.CONTENTFUL_PREVIEW_TOKEN
    : import.meta.env.CONTENTFUL_DELIVERY_TOKEN;

  if (!accessToken) {
    throw new Error(
      usePreview
        ? "CONTENTFUL_PREVIEW_TOKEN is not set."
        : "CONTENTFUL_DELIVERY_TOKEN is not set."
    );
  }

  cached = createClient({
    space,
    environment: import.meta.env.CONTENTFUL_ENVIRONMENT || "master",
    accessToken,
    host: usePreview ? "preview.contentful.com" : "cdn.contentful.com",
  });
  return cached;
}
