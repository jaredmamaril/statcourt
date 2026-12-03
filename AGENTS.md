# StatCourt Agent Guide

## Project

StatCourt is a full-stack NBA analytics platform built with:

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS
- Supabase
- PostgreSQL
- Upstash Redis
- Vercel

## Commands

```bash
npm run dev
npx tsc --noEmit
npm run lint
npm run build
```

On Windows, run `npm test` from `C:\Users\...` with a capital drive letter. If the working directory is `c:\...`, Vitest can load two copies of itself and every test file fails with `TypeError: Cannot read properties of undefined (reading 'config')` before any test runs. That error comes from the path, not the code.

## UI Conventions

- Use mobile-first styling.
- Default Tailwind classes target mobile.
- Use `lg:` for desktop-specific sizing and layout.
- Preserve the existing StatCourt dark basketball analytics design.
- Do not use `backdrop-blur-*`.
- Do not redesign unrelated UI during focused changes.
- Respect the existing reduced-motion system.

## Security

Do not weaken existing security controls.

Existing protections include:

- Supabase Row Level Security
- authenticated ownership checks
- IDOR protection
- shared input validation
- request Origin validation on mutation routes
- Redis-backed rate limiting
- CSP and browser security headers
- persistent security-event logging
- server-only service-role access

Never:

- expose `SUPABASE_SERVICE_ROLE_KEY`
- expose Redis tokens
- expose `SECURITY_EVENT_SALT`
- expose access or refresh tokens
- return raw Supabase/database/provider errors to users
- trust client-supplied `user_id` or ownership fields
- use service-role writes without explicit authorization and ownership checks

## Supabase

- Public basketball data is read-only.
- User-owned records must be scoped to the authenticated user.
- `public_profiles` is the public-safe profile surface.
- `user_profiles` is private and owner-only.
- `security_events` is server-only.
- Avatar writes must remain restricted to the authenticated user's storage folder.
- Do not assume live database constraints from application code alone.
- Inspect existing SQL or the live Supabase schema before proposing migrations.

## API Conventions

- Reuse existing authentication/request-context helpers.
- Use the shared input-validation utilities for user input.
- Preserve rate limiting.
- Preserve Origin validation on mutation routes.
- Return safe generic server errors.
- Do not spread arbitrary client objects into database writes.
- Service-role routes must explicitly enforce ownership.

## Accessibility

Preserve the existing accessibility work, including:

- accessible dialogs and focus trapping
- real form labels and error associations
- ARIA tabs and segmented controls
- keyboard-accessible lineup drag-and-drop
- accessible tooltips and popovers
- visible `focus-visible` states
- live status announcements
- reduced-motion support
- accessible touch targets and contrast

## Basketball Logic

Do not change established basketball/scouting logic unless explicitly requested.

Preserve:

- Career / Peak / Current stat-profile behavior
- position-fit logic
- natural / flex / reach / mismatch behavior
- lineup scoring
- scout-report calculations
- official StatCourt archetype names

## Development Rules

- Make focused changes.
- Do not change unrelated business logic.
- Reuse existing helpers/components before creating duplicates.
- Preserve public/private profile behavior.
- Avoid broad refactors unless requested.
- Do not invent database fields, routes, or configuration that are not present in the repo.
- When a change alters a cached value's data format or the formula behind it, bump that cache key in the same PR.
- Never merge PRs. Open the PR, make sure CI and the Vercel preview pass, and stop. The user merges.

## AI Search

`POST /api/ai-search` (`app/lib/ai-search/`) lets Claude pick players with read-only tools over the public player data; results are slugs plus a short reason, and the UI shows stats from our data only.

- Two paths: when the model's first call is one `search_players` or `get_rankings` call marked `final: true`, the server returns that tool's top results directly with reasons built from our data (`app/lib/ai-search/fast-path.ts`; numbers allowed). Queries with terms the arguments can't express ("like", "similar", "compare", "vs", "can shoot", "who can") always take the model path. Model-written reasons keep the figure rule (`app/lib/ai-search/figures.ts`).
- The model is pinned once, in `AI_SEARCH_MODEL` (`app/lib/ai-search/search.ts`). Never change the model, the system prompt or the tools without re-running the eval, red-team queries included: `npx jiti scripts/eval-ai-search.ts` (calls the real API, not run in CI). Bump `AI_SEARCH_PROMPT_VERSION` with any such change: it's part of the answer cache key. Bump `AI_SEARCH_DATA_VERSION` (`app/lib/ai-search/cache.ts`) when a rating the tools rank by changes, so cached answers don't outlive it.
- Tools read only public player data through `app/lib/ai-search/data.ts`. Never give them user tables, SQL, or a regex built from model input.
- Render model text and the echoed query as plain React text only: no `dangerouslySetInnerHTML`, no markdown.
- `ANTHROPIC_API_KEY` is server-only. Logs carry outcome, rounds, tokens and latency, never the query, the key, headers or SDK error bodies.
- Kill switch, no deploy needed: in the Upstash console (or `redis-cli`) run `SET ai-search:enabled false` to turn AI search off and `DEL ai-search:enabled` to turn it back on. From a shell with the Upstash REST variables set: `curl -X POST "$UPSTASH_REDIS_REST_URL/set/ai-search:enabled/false" -H "Authorization: Bearer $UPSTASH_REDIS_REST_TOKEN"` (and `.../del/ai-search:enabled` to undo). If Redis is configured but unreachable, AI search is off.
- Limits: 10 searches a minute and 50 a day per IP, 1,000 model calls a day site-wide.

## After Changes

Always run:

```bash
npx tsc --noEmit
npm run lint
```

Run:

```bash
npm run build
```

for deployment-related, dependency, configuration, or larger architectural changes.

When finished, report:

- files changed
- what changed
- important implementation decisions
- checks passed
