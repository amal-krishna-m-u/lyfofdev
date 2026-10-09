export interface LinkedinPost {
  title: string;
  excerpt: string;
  url: string;
  publishedAt: string;
  tags?: string[];
}

// LinkedIn has no public API for personal posts — curate the ones worth
// pinning here. Keep newest first. URLs are placeholders until each post
// goes live — swap in the real permalink after publishing.
export const linkedinPosts: LinkedinPost[] = [
  {
    title: "Liquidation fairness via offline replay",
    excerpt:
      "A user's phone screen is off for 8 minutes. A goal is scored. Their leveraged position should have been liquidated. At what price do you liquidate it? We replay the offline window and liquidate at the breach-tick price — the moment their margin level actually crossed the threshold.",
    url: "#",
    publishedAt: "2026-10-07",
    tags: ["Golang", "Fintech", "SystemDesign", "TradingSystems"],
  },
  {
    title: "Crash-safe write-behind: Redis for speed, Postgres for truth",
    excerpt:
      "We once silently dropped 4,364 price ticks. No error, no alert, green dashboards. Here's the design where dropping is impossible by construction — an atomic RENAME-based flush cycle with orphan recovery.",
    url: "#",
    publishedAt: "2026-09-30",
    tags: ["Golang", "Redis", "PostgreSQL", "DistributedSystems"],
  },
  {
    title: "50K WebSocket users on a $200/month budget",
    excerpt:
      "Staging was burning ₹1,234/day while every dashboard looked healthy. The fix taught me more about real-time systems than any architecture diagram — a 95-byte wire budget, a wire-size regression test, and a stable-routing worker pool.",
    url: "#",
    publishedAt: "2026-09-23",
    tags: ["Golang", "WebSockets", "SystemDesign", "LowLatency"],
  },
  {
    title: "Atomic trades in Redis Lua",
    excerpt:
      "Every trade on our platform touches a wallet, a position, a price, and a leaderboard. Four places to be half-done. We used zero locks to make that impossible — the entire trade is one atomic Redis Lua script.",
    url: "#",
    publishedAt: "2026-09-16",
    tags: ["Golang", "Redis", "SystemDesign", "Fintech"],
  },
  {
    title: "Series announcement: engineering a live football trading platform",
    excerpt:
      "Last year I engineered a live trading platform where the prices are driven by real football matches. Over 4 weeks I'm publishing the engineering deep-dives behind FTL — four systems, four posts, each with its open-source spin-off.",
    url: "#",
    publishedAt: "2026-09-09",
    tags: ["Golang", "SystemDesign", "Fintech", "BackendEngineering"],
  },
];

export interface Article {
  title: string;
  publication: string;
  url: string;
  publishedAt: string;
  excerpt?: string;
}

export const articles: Article[] = [];
