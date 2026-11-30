import "server-only";

import Anthropic from "@anthropic-ai/sdk";

// Server-only Anthropic client for AI search. ANTHROPIC_API_KEY lives in .env.local and
// Vercel (never NEXT_PUBLIC_). Returns null when it isn't set, so the route falls back.
let client: Anthropic | null = null;

export function getAiSearchClient() {
  if (!process.env.ANTHROPIC_API_KEY) return null;

  // One retry on 429/5xx/connection errors; the route's deadline bounds the total.
  client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 1 });

  return client;
}
