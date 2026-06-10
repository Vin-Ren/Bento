# ToolBento — Engineering Addendum & Reconciliation

| | |
|---|---|
| **Version** | 1.0 |
| **Date** | 2026-06-10 |
| **Pairs with** | `HANDOFF.md` (design/UX/state spec — authoritative for everything it covers) |
| **Supersedes** | My earlier guessed "merged handoff" draft (written before the complete design doc existed) |
| **Status** | Resolve §E before scaffolding |

**How to read this.** `HANDOFF.md` is the source of truth for the design system, screen behavior, the Bench, state, the catalog, and the locked UI decisions. It describes the *prototype*, which mocked every operation and predates the deploy-topology decision. This addendum adds the architecture layer (topology + stack) and reconciles the three places where that layer collides with the prototype's assumptions. Section references like "§9.1" point into `HANDOFF.md`.

---

## A. Reconciliations — read first

### A1. Video editor: in-app (design) vs. external SPLICE (architecture) — ⚠️ blocking

The design doc treats the video editor as an in-app flagship:
- §9.1 locks in "no external-app concept; every tool in-app, including Video Editor."
- The catalog carries `vid-editor`; §4.1 gives it a full-width flagship cell with a bespoke NLE; §5's chain rule routes `vid` outputs into it.

The architecture decision from planning is the opposite: **SPLICE is a separate Svelte 5 project on its own origin, deployed separately**, and ToolBento holds only the *mini*, stateless tools.

These contradict. The prototype mocked the editor, so it never confronted that a real one (WebCodecs + WebGL compositor + Web Audio sync) wants the whole viewport, its own project/session state, and likely cross-origin isolation — none of which fits the 720px work-column tool model.

**Resolution (assumed, per your stated intent — confirm):** video editor = an **external destination link to SPLICE**, not an in-app flagship. This reverses §9.1 and changes:

- **§4.1 launcher** — the Video Editor flagship cell becomes an external-destination tile: honest `↗ external` (mono, not an icon), navigates / opens SPLICE in a new tab. It is *not* a tool route and must not fake an inline expansion before navigating.
- **§2 routes** — drop `vid-editor` from `/t/[toolId]`; prerender entries exclude it.
- **§5 chain-target rule** — `vid` outputs can no longer chain into an in-app editor. Passing a file into a *separate origin* is non-trivial (no shared storage; needs an explicit cross-origin handoff). **Recommendation: `vid` outputs do not chain in v1**; revisit a deliberate cross-origin handoff to SPLICE later.

If you instead want the editor in-app, then "SPLICE external" is off and §B/§C below change materially — but that contradicts the planning decision, so this doc assumes external.

### A2. In-app video processing vs. trivial build / no isolation — ⚠️

The catalog also has `vid-compress` as an in-app tool. By the inline rule (§B) it technically qualifies (stateless file→file). But real in-browser video (ffmpeg.wasm) is tens of MB and typically needs `SharedArrayBuffer`, which forces the page to be cross-origin isolated (`COOP: same-origin` + `COEP: require-corp`). That isolation is **page-level** and leaks onto every other asset the origin loads (fonts, lazy chunks, images).

ToolBento's PDF + image tools need **no** isolation. Admitting `vid-compress` would impose COOP/COEP on the entire aggregator and complicate all other loads.

**Recommendation: drop in-app video entirely for v1** — no `vid-compress`, no `vid-editor`. All video lives in SPLICE, external. This keeps the ToolBento origin isolation-free and the build/deploy trivial. Reconsider per-tool only if you later accept the isolation cost.

### A3. "Server-render the work column" vs. static output — clarification, not a conflict

§2 and §10 say direct-linking must work and to "server-render the work column." With `adapter-static` there is no runtime server — but you **prerender** every `/t/[toolId]` at build from the static, known catalog (`export const prerender = true` + route `entries()` enumerating tool IDs). That yields a real HTML document per tool for direct links and refresh, satisfying the requirement with zero server. Read "server-render" as "prerendered / direct-linkable," not runtime SSR. (Prerender entries = the catalog **minus** any external tiles per A1.)

---

## B. Project topology (not in the design doc)

ToolBento and SPLICE are two independent projects — separate repos, separate deploys, separate origins. No monorepo, no shared package.

```
toolbento/   → Cloudflare Pages   (SvelteKit + adapter-static)   — this project
splice/      → Cloudflare Pages   (separate, own origin)         — out of scope here
```

**The inclusion rule** (decides where any future tool lives):

> Stateless **file(s) → file(s)** with no persistent project state → **inline** in ToolBento.
> Needs a **project/session model** (timeline, document, undo, compositor) → **external**, own origin.

Inline: the PDF and image tools. External: SPLICE, and any future heavy editor.

**Cohesion without coupling.** Both sites read as one product by *copying* the token layer (HANDOFF §3.1) into each, plus a thin `← tools` bar on SPLICE pointing home. CSS variables and a markup partial are framework-agnostic; React/Svelte components are not the integration surface. Extract a shared package later only if duplication actually hurts.

---

## C. Stack & rationale (not in the design doc)

**SvelteKit + `adapter-static` + TypeScript → Cloudflare Pages.** Fully static output; no SSR (tools run in the browser; nothing is uploaded — a privacy point worth stating on the landing page). The catalog and the `ToolSpec` shape (HANDOFF §8) are the typed source of truth.

**Why SvelteKit** (the deciding factor is *not* render speed):
- **Consistency with SPLICE**, which is already Svelte 5 — one toolchain, one set of idioms, trivially portable tokens/header/`FileDropZone`. For a solo build this consolidation outweighs everything else.
- **Lean baseline JS** helps the launcher's LCP (Svelte 5 does ship a runtime now; the baseline is still below React + ReactDOM's ~40 KB gz floor).
- **Zero switching cost** — the React/Babel build was always a throwaway prototype.
- A ~20-tile grid of stateless tools has no render-bound hot path, so framework VDOM cost is immaterial. The real levers are architectural (below).

**Why not** Next (only wins for a server-later or intercepting routes — neither needed, and intercepting + parallel routes under `output: export` have version-dependent rough edges; SvelteKit shallow routing gives the same panel-that's-a-URL behavior) or Vite + React (loses the SPLICE consistency that is the whole point).

**Non-negotiable perf lever: code-split per tool.** Each tool is a lazily-imported module; `pdf-lib`, canvas ops, etc. must not enter the landing bundle. This is also exactly why the React + in-browser-Babel prototype cannot ship (it loads everything eagerly in script order) — consistent with HANDOFF §10's "do not port the runtime."

**Cross-origin isolation: none.** Once A2 is resolved (no in-app video), nothing on this origin touches `SharedArrayBuffer`, so no COOP/COEP. That burden stays on the SPLICE origin where its worker/compositor needs it.

---

## D. Corrections to my earlier draft

My first "merged handoff" guessed at details before I had the complete design doc. Where they differ, `HANDOFF.md` wins:

- **State model** is Route + Bench + Tweaks as the global stores, with Pending-chain transient and Feedback view-local (HANDOFF §6) — not the "Bench / Feedback / Preferences" split I wrote.
- **Locked decisions** are HANDOFF §9's ten items (authoritative). Note §9.1 is the one in tension with A1 above.
- **Catalog scope is `pdf | img | vid` only.** The math/color/convert categories from my first mockup were illustrative; if added later they simply follow the §B inline rule.
- **Tokens:** `--muted` is `#6f6c65` and must not be lightened (AA at 10–11px mono); state colors are oklch and used **only** in Feedback (HANDOFF §3.1).
- **Routes** (`/`, `/t/[toolId]`, `/feedback`) and the width-shift navigation move were correct and are unchanged.

---

## E. Build-gating decisions — resolve before scaffolding

1. **A1 — confirm video editor is external** (recommended). Reverses HANDOFF §9.1; edits §4.1 (flagship → external tile), §2 (drop `vid-editor` route), §5 (`vid` outputs don't chain in v1).
2. **A2 — confirm dropping in-app video for v1** (recommended). Keeps the origin isolation-free and the build trivial.
3. **HANDOFF §11 open questions** still stand: feedback type×status split (recommended yes), catalog index numbers (stable IDs or drop), Bench persistence boundary (per-tab vs session vs account), which tools get bespoke UIs, and the **processing target**. On the last: recommend client-side WASM/canvas for PDF + image — it preserves the no-server / nothing-uploaded promise and keeps the deploy static. With video gone from this origin (A2), the heavy-WASM-plus-isolation version of that question disappears here entirely.
