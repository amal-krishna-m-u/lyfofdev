export interface Role {
  company: string;
  title: string;
  period: string;
  location?: string;
  summary: string;
  highlights?: string[];
  url?: string;
  logo?: string;
  stack?: string[];
}

export const experience: Role[] = [
  {
    company: "xpar.in",
    title: "Independent Full-Stack & Cloud Consultant",
    period: "Feb 2026 — Present",
    location: "Bengaluru, India",
    summary:
      "Building products and consulting on backend systems, real-time infrastructure, and multi-tenant SaaS. Shipped a live trading platform, a flight booking platform, and custom developer tooling.",
    highlights: [
      "Engineered FTL (Football Trading League) end-to-end — atomic AMM in Redis Lua, WebSocket fan-out, crash-safe write-behind layer, and offline-replay margin engine — on a $200/month Azure budget. Sustained 300+ concurrent players during live FIFA World Cup 2026 matches.",
      "Built VistaHolidays, a multi-tenant flight booking platform using React, Node.js (Azure Function Apps), and Azure SQL with tenant isolation and GitHub Actions CI/CD.",
      "Developed custom MCP (Model Context Protocol) servers to accelerate local development workflows.",
      "Wrote the four FTL subsystems (atomic AMM, WebSocket fan-out, write-behind, margin replay) as public engineering posts. The production codebase is proprietary; public skeletons of two components, redismm and ws-fanout, are on GitHub.",
    ],
    url: "https://xpar.in",
    logo: "/images/logos/xpar.svg",
    stack: [
      "Go",
      "Python",
      "TypeScript",
      "Node.js",
      "Redis",
      "PostgreSQL",
      "Azure",
      "React",
      "Docker",
    ],
  },
  {
    company: "EY GDS",
    title: "Associate Software Engineer 2 (Python & AI)",
    period: "Aug 2025 — Feb 2026",
    location: "Kochi, India",
    summary:
      'Promoted from Associate 1. Deployed production Agentic AI solutions and RAG pipelines, engineered LLM-as-a-judge evaluation frameworks, and maintained CI/CD for Azure serverless and Databricks. Awarded "Captain Extraordinaire" for driving technical execution.',
    highlights: [
      "Deployed production classify → retrieve → generate RAG pipelines using Python, LangChain, and Azure AI Search for enterprise document processing.",
      "Engineered LLM-as-a-judge evaluation frameworks to benchmark RAG outputs, agent reasoning, and contextual relevance.",
      "Maintained CI/CD pipeline health using Azure DevOps, automating deployments for serverless Azure Functions and Databricks ETL pipelines.",
    ],
    url: "https://www.ey.com",
    logo: "/images/logos/ey.svg",
    stack: [
      "Python",
      "LangChain",
      "LangGraph",
      "Azure AI Search",
      "Azure Functions",
      "Databricks",
    ],
  },
  {
    company: "EY GDS",
    title: "Associate Software Engineer 1",
    period: "Jul 2024 — Aug 2025",
    location: "Kochi, India",
    summary:
      "Developed backend microservices for EY My Documents, a global multi-tenant enterprise portal, and led automated security scan remediations across the SDLC.",
    highlights: [
      "Built backend control-plane microservices and optimized SQL stored procedures for a multi-tenant portal using .NET Core and React.",
      "Led automated security scan remediations, ensuring zero-defect, secure-by-default production releases.",
    ],
    url: "https://www.ey.com",
    logo: "/images/logos/ey.svg",
    stack: [".NET Core", "React", "Azure SQL", "MS SQL Server", "Azure DevOps"],
  },
  {
    company: "xmigrate.cloud",
    title: "Systems Intern",
    period: "Jun 2024",
    location: "Remote",
    summary:
      "Authored low-level Linux disk tracepoint scripts to trigger automated cross-cloud backups.",
    stack: ["Linux", "Shell"],
  },
  {
    company: "Techgenstia",
    title: "Flutter Developer Intern",
    period: "May 2023",
    location: "Remote",
    summary:
      "Built mobile apps for spaced-repetition learning and inventory tracking.",
    stack: ["Flutter", "Dart"],
  },
];
