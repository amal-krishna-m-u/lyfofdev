/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly GITHUB_TOKEN?: string;
  readonly CONTENTFUL_SPACE_ID?: string;
  readonly CONTENTFUL_ENVIRONMENT?: string;
  readonly CONTENTFUL_DELIVERY_TOKEN?: string;
  readonly CONTENTFUL_PREVIEW_TOKEN?: string;
  readonly CONTENTFUL_REQUIRED?: string;
  readonly CONTENTFUL_ENABLED?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
