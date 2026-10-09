export type ProjectStatus = "live" | "in-progress" | "archived";

export interface MediaItem {
  type: "image" | "video";
  src: string;
  alt: string;
  caption?: string;
}

export interface Project {
  slug: string;
  name: string;
  tagline: string;
  summary: string;
  status: ProjectStatus;
  statusNote?: string;
  cover?: string;
  coverAlt?: string;
  url?: string;
  repo?: string;
  tags: string[];
  featured?: boolean;
  details?: string[];
  media?: MediaItem[];
}

export const projects: Project[] = [
  {
    slug: "ftl",
    name: "FTL — Football Trading League",
    tagline: "A live trading platform where prices move with real football matches.",
    summary:
      "Players traded virtual shares of World Cup 2026 footballers, with prices driven by real match events. Go microservices, an atomic AMM inside Redis Lua, and a margin engine with offline-replay liquidation, all on a $200/month Azure budget.",
    status: "archived",
    statusNote: "Live during FIFA World Cup 2026. Offline now.",
    coverAlt: "Architecture overview of the FTL trading platform",
    tags: ["Go", "Redis", "PostgreSQL", "WebSockets", "Azure"],
    featured: true,
    details: [
      "The hard problems were all in the trade path: keeping balances, positions, prices and the leaderboard consistent under concurrent trades, pushing prices to tens of thousands of clients cheaply, and persisting state without losing writes.",
      "The four systems behind it are written up in the Writing section and extracted as open-source libraries: redismm, ws-fanout, write-behind and marginlite.",
    ],
    media: [],
  },
  {
    slug: "redismm",
    name: "redismm",
    tagline: "An AMM that lives entirely inside a Redis Lua script.",
    summary:
      "Atomic trade engine extracted from FTL: bonding-curve pricing, idempotency-with-replay for safe retries, and a delta-based leaderboard invariant. No locks in the hot path.",
    status: "live",
    repo: "https://github.com/amal-krishna-m-u/redismm",
    tags: ["Go", "Redis", "Lua", "AMM"],
    featured: true,
    details: [
      "Every trade runs as one Redis Lua script, so validation, pricing, debit, position and leaderboard update happen atomically with no distributed lock.",
    ],
    media: [],
  },
  {
    slug: "ws-fanout",
    name: "ws-fanout",
    tagline: "WebSocket fan-out for 50K users on a $200/month budget.",
    summary:
      "A byte-budgeted real-time broadcast layer: about 95-byte wire payloads, a wire-size regression test, and a stable-routing worker pool with no write mutexes.",
    status: "live",
    repo: "https://github.com/amal-krishna-m-u/ws-fanout",
    tags: ["Go", "WebSockets", "msgpack"],
    featured: true,
    details: [
      "Each connection is pinned to one worker when it is added, so a socket is never written from two goroutines.",
    ],
    media: [],
  },
  {
    slug: "write-behind",
    name: "write-behind",
    tagline: "A crash-safe Redis → Postgres write-behind layer.",
    summary:
      "Fast writes to Redis, async persistence to Postgres, an atomic RENAME-based flush cycle, orphan-snapshot recovery, and a documented failure-mode table.",
    status: "live",
    repo: "https://github.com/amal-krishna-m-u/write-behind",
    tags: ["Go", "Redis", "PostgreSQL"],
    details: [
      "Every failure mode is listed with its behaviour and whether data can be lost. The table is the deliverable.",
    ],
    media: [],
  },
  {
    slug: "marginlite",
    name: "marginlite",
    tagline: "Fair liquidation for leveraged positions, even while you're offline.",
    summary:
      "A margin evaluator with a deterministic worst-first washout cascade, plus an offline-window tick-replay engine that liquidates at the breach-tick price.",
    status: "live",
    repo: "https://github.com/amal-krishna-m-u/marginlite",
    tags: ["Go", "Fintech", "Risk Engines"],
    details: [
      "The decision core is a pure function, so live evaluation and historical replay produce identical decisions.",
    ],
    media: [],
  },
  {
    slug: "vistaholidays",
    name: "VistaHolidays",
    tagline: "Multi-tenant flight booking platform with tenant isolation.",
    summary:
      "A flight booking SaaS built with React, Node.js (Azure Function Apps), and Azure SQL. Each tenant gets isolated data on shared infrastructure, with automated CI/CD via GitHub Actions.",
    status: "live",
    tags: ["React", "Node.js", "Azure", "Multi-Tenant"],
    details: [
      "Built-in tenant isolation at the data layer ensures each client's data is segregated without separate databases.",
    ],
    media: [],
  },
  {
    slug: "civic-agent",
    name: "Civic Issue Multi-Agent Orchestrator",
    tagline: "Multi-agent system for automated civic complaint routing.",
    summary:
      "A Supervisor/Worker orchestration system using OpenAI Agents SDK and LangGraph that dynamically routes civic complaints to specialized department agents for automated location and data extraction.",
    status: "live",
    tags: ["Python", "OpenAI Agents SDK", "LangGraph", "AI"],
    details: [
      "Automated test suites validate deterministic tool calls and agent routing logic using PyTest.",
    ],
    media: [],
  },
];

export interface Tool {
  name: string;
  description: string;
  url?: string;
}

export const tools: Tool[] = [];
