export interface LinkedinPost {
  title: string;
  excerpt: string;
  url: string;
  publishedAt: string;
  tags?: string[];
}

// Real LinkedIn permalinks only. Do not add drafts or "#".
export const linkedinPosts: LinkedinPost[] = [];

export interface Article {
  title: string;
  publication: string;
  url: string;
  publishedAt: string;
  excerpt?: string;
}

export const articles: Article[] = [];
