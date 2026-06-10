# Bento Feedback — Standalone Service Plan

A separate, independently-deployed service that owns all bug-reports / feature-requests for the whole
ToolBento family. **Every app (ToolBento, SPLICE, the standalone tools) is a thin client** that talks
to it over HTTPS+CORS. Sibling to `IMPLEMENTATION-PLAN.md` (Bento) and `FULLY-FUNCTIONAL-PLAN.md`.

## Why a separate service (the decision)
- **Multi-consumer already.** Feedback was designed to be shared across origins (namespaced by `app`).
  A shared consumer wants a shared owner — not feedback wedged inside one app's deploy where others
  depend on it.
- **Keeps every client static.** Extracting the only dynamic surface lets **Bento revert to pure
  `adapter-static`** (no `+server.ts`, no DB, trivial deploy) — and SPLICE/tools likewise just embed a
  client. The "no server on the app origin" mandate is fully restored.
- **One inbox, one schema, one set of abuse controls**, evolvable (status workflow, moderation, spam
  rules) without redeploying any tool. Reusable for future projects too.
- **Cost (accepted):** one more small deploy + a public write endpoint to secure. Justified *only*
  because it's family-wide (would be premature for a single form — §R9).

## Stack
- **API: Hono on the edge** (Cloudflare Workers or Vercel Edge) — tiny, purpose-built for a JSON API;
  lighter than a full SvelteKit app for a pure backend. *Alt:* SvelteKit API-only (`+server.ts`) if you
  prefer one toolchain across everything.
- **DB: libSQL / Turso** (SQLite over HTTP, env-driven) so the **service** stays deploy-portable
  (Cloudflare *or* Vercel) behind a thin `db.ts`. (This is where the §R1 portability concern now lives;
  the client apps no longer have a DB at all.)
- TypeScript strict; Zod (or similar) for request validation; Vitest against a local libSQL.

## Origin & contract
- Own origin, e.g. `feedback.<domain>` (its own Pages/Vercel project, own repo, own secrets).
- Versioned base path **`/v1`** so the published contract can evolve without breaking N clients.

## Schema (SQLite; no denormalized counter — sum on read, per §R2)
```sql
CREATE TABLE feedback (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  app         TEXT NOT NULL DEFAULT 'toolbento', -- 'toolbento' | 'splice' | standalone tool slug
  type        TEXT NOT NULL CHECK (type IN ('bug','feature')),
  target      TEXT NOT NULL,                 -- tool id or 'general'
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open','planned','progress','shipped')),
  author_name TEXT NOT NULL DEFAULT 'anonymous',
  contact     TEXT,                          -- optional email; never returned publicly
  created_at  INTEGER NOT NULL
);
CREATE TABLE votes (
  feedback_id INTEGER NOT NULL REFERENCES feedback(id) ON DELETE CASCADE,
  voter_id    TEXT NOT NULL,
  value       INTEGER NOT NULL CHECK (value IN (-1, 1)),
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (feedback_id, voter_id)
);
CREATE INDEX idx_votes_fk ON votes(feedback_id);
```

## API (`/v1`)
- `GET /v1/feedback?app=&filter=` → ranked list; score summed via `LEFT JOIN votes`. Public-safe
  fields only (no `contact`). `Cache-Control: public, max-age=30, s-maxage=60`.
- `POST /v1/feedback` → `{app,type,target,title,description,name,contact,turnstileToken}`; validate +
  length-cap + sanitize; `status` from type; bound statements only. Returns the created item.
- `POST /v1/feedback/:id/vote` → `{voterId,value:1|-1|0}`; idempotent `ON CONFLICT … DO UPDATE`
  (0 = `DELETE`); returns the new summed score.
- **(admin) `PATCH /v1/feedback/:id`** → owner-only status changes (`planned`/`progress`/`shipped`),
  guarded by an admin token/secret. Public can submit + vote; only the owner moderates.

## Security / abuse (public front door — these are now mandatory)
- **CORS allowlist** (env list of family origins); echo `Origin` only when allowed; `OPTIONS`
  preflight; `GET/POST/PATCH/OPTIONS` + `Content-Type`; no credentials. Reject unknown origins.
- **Turnstile** on submit (verify via `siteverify` HTTP — host-agnostic). **Rate limit** per IP/origin
  (CF rules or Upstash on Vercel, behind a helper).
- Bound/prepared statements (no SQL injection). Clients escape on render (no `{@html}`).
- Honest limit: anonymous `voter_id` is client-side and spoofable → vote integrity is best-effort.

## Shared client (how apps connect)
- A tiny `feedbackClient` (fetch wrappers) + shared TS types, **copied** into each app for now
  (addendum §B copy-not-couple). Each consumer sets its own `app` value and points at the service URL
  (env/config). One call to submit, list, vote.
- **Extract to a small npm/workspace package** at the §R9 tipping point (≥3–4 consumers, or the first
  schema change that breaks a copy).

## Deploy matrix (now scoped to THIS service, not the apps)
| Concern | Cloudflare | Vercel | Portable default |
|---|---|---|---|
| Runtime | Workers (Hono) | Edge/Node (Hono) | Hono (host-agnostic) |
| DB | D1 or Turso | Neon / Turso | **libSQL/Turso (env)** |
| Rate limit | WAF rules | Upstash | helper-wrapped |
| Secrets | `wrangler` vars | Vercel env | `.env` + host vars |

## Effect on the apps
- **Bento → pure `adapter-static`.** Delete `+server.ts`/DB/wrangler-DB from Bento; the feedback view
  becomes a client of this service. (Update `IMPLEMENTATION-PLAN.md` accordingly — done.)
- **SPLICE / standalone tools** embed the same client, set their `app`, and report into the one inbox.

## Open items
- Service stack: **Hono (recommended)** vs SvelteKit-API.
- Admin/moderation surface: minimal protected page vs raw SQL for now.
- Service origin/domain name; per-app `app` slugs.
- Whether to ship Turnstile + rate-limit from day one (recommended, since public) or fast-follow.
