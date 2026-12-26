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
  sourceNote?: string;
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
    statusNote: "Shipped for a client. Live during FIFA World Cup 2026. Offline now.",
    cover: "/images/projects/ftl.jpg",
    coverAlt: "A soccer ball on a desk beside a live price tape",
    sourceNote:
      "The production codebase is proprietary client work, so the exact source is not public. Public skeletons of two subsystems, redismm and ws-fanout, are on GitHub. The technical write-ups are on the Writing page.",
    tags: ["Go", "Redis", "PostgreSQL", "WebSockets", "Azure"],
    details: [
      "The hard problems were in the trade path: keeping balances, positions, prices and the leaderboard consistent under concurrent trades, pushing prices to tens of thousands of clients cheaply, and persisting state without losing writes.",
      "Those four subsystems are written up in the Writing section. Public skeletons of the trade engine (redismm) and the price fan-out (ws-fanout) are on GitHub.",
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
    statusNote: "Shipped for a client.",
    cover: "/images/projects/vistaholidays.jpg",
    coverAlt: "Boarding passes and travel wallets on a shared booking desk",
    sourceNote:
      "Proprietary client work. The exact source is not public.",
    tags: ["React", "Node.js", "Azure", "Multi-Tenant"],
    details: [
      "Tenant isolation at the data layer keeps each client's data segregated without a separate database per tenant.",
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
