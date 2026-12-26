import type { APIRoute } from "astro";
import { markdownResponse, siteSummary } from "@/lib/agents";

export const GET: APIRoute = async () => markdownResponse(await siteSummary(), "text/plain");
