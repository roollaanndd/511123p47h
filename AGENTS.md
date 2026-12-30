# SurePath Engineering Instructions (ECC-adapted)

SurePath is a production insurance platform. These project instructions adapt the open-source Everything Claude Code (ECC) engineering workflow to this repository; they do not claim that every upstream ECC agent, hook, or skill is installed.

## Required workflow

For every non-trivial change:

1. **Research first:** inspect the existing implementation, tests, migrations, deployment configuration, and current behavior before proposing a change.
2. **Plan:** identify scope, affected files, dependencies, failure modes, rollback strategy, and acceptance criteria.
3. **Test first:** add or update a regression test before fixing a defect where practical. Never weaken a test merely to make it pass.
4. **Implement narrowly:** preserve existing architecture and API contracts; avoid unrelated refactors and unnecessary dependencies.
5. **Review independently:** inspect the diff for correctness, authorization gaps, data exposure, race conditions, and unintended side effects.
6. **Verify:** run the relevant tests and checks; report exact commands and outcomes. Do not claim a check passed unless it ran successfully.
7. **Document:** update operator or developer documentation when behavior, configuration, security posture, or deployment changes.
8. **Remember:** record durable project conventions in these instructions or focused docs rather than relying on chat history.

## SurePath architecture guardrails

- Frontend: React, TypeScript, Vite.
- Backend/data: Supabase Auth, Edge Functions, PostgreSQL, and Row Level Security (RLS).
- Deployment: Vercel; do not claim production is healthy based only on a successful GitHub change or a deployment being queued.
- Mobile: Capacitor/Android exists; changes to shared frontend dependencies must consider native compatibility.
- Preserve SurePath branding, product behavior, insurer/agent/customer roles, and commission/wallet business rules unless the task explicitly changes them.

## Security rules (non-negotiable)

- The owner's standing rule set is `docs/SECURITY_POLICY.md` §0: ownership check on every id from the client, response and input field allowlists, rate limiting and lockout, token storage and XSS defence, no debug or raw errors in production, secrets never in code and always covered by `.gitignore`. Apply it to every fix and review.

- Treat all user input, uploaded documents, OCR output, model output, webhooks, and third-party responses as untrusted.
- Enforce authorization server-side. Never rely on UI hiding or client-supplied role/owner IDs. Check Supabase RLS policies and Edge Function authorization for sensitive operations.
- Never commit secrets, service-role keys, tokens, production data, or private customer/insurance documents. Use environment variables and approved secret storage.
- Validate inputs at trust boundaries; use least privilege, safe error messages, rate limiting where appropriate, and audit logging without sensitive payloads.
- Do not disable security controls or loosen RLS to make a test or feature work.
- Treat dependency audit findings as release blockers until triaged. Document any accepted exception with scope, owner, rationale, and expiry.
- Security tests must cover unauthenticated, unauthorized, cross-tenant, and malformed-input paths for sensitive flows.
- Never run destructive database migrations or production actions without an explicit rollback/recovery plan.

## Quality gates

Use the repository's existing scripts as the source of truth:

- `npm run lint` — design-polish guard (`docs/DESIGN_SYSTEM.md` §12), edge-function checks, TypeScript, ESLint, and Vitest.
- `npm run test` — unit tests and Playwright end-to-end tests.
- `npm run build` — production build and distribution cleanliness check.
- `npm run check:android` — Android version consistency when relevant.

Run focused checks during iteration, then the broadest feasible suite before merge. If a command cannot run, state why; never substitute an assumption for evidence.

## UI and design

- `docs/DESIGN_SYSTEM.md` (v4, Bahasa Indonesia) is the single source for every visual surface: partner app, B2B, insurer and admin dashboards, operator, logins, website, emails, e-cards, PDFs and decks. Read §0 to §11, then the chapter of the surface you touch. Owner decisions are logged in §11 and win over any tip or skill.
- The short version: layered paper is the house material (§3); clean white or neutral-grey canvas with no green tint; green only for actions and active states; gold only for money that is still waiting; no blue; paper icons for menus and tiles, Kristal line icons, `lucide-react` for plain controls only, no emoji; bright blurred backdrop behind sheets; one solid green button per screen; every async screen has loading, error, empty and success states (§8.1).
- Standing craft rules (§16): softer diffused shadows, nested corners (`inner = outer - padding`), formatted numbers, ease-out `[0.22,1,0.36,1]` (never `linear`), staggered lists (`25-45ms`), tactile press (`scale(0.97)`), `200-300ms` durations, 4-step type scale (`14/16/20/28`), two weights (`400`/`700`), 3-step spacing scale (`8/16/24`), `48px` buttons with `8px` gap, and responsive layout driven by content width. The 22 polish rules are in §12; photo, illustration and licence rules in §13; the voice of the copy in §26.
- **Every release that changes the look updates `docs/DESIGN_SYSTEM.md` in the same PR (§27).** Label anything the owner has not approved as *Usulan*; never describe it as shipped. Dated design docs listed in §28 are archives.
- `design.md` is the one-page summary, the theme policy (§4) and the design-debt register (§15). Never introduce blue, emoji in UI, text under 11px, raw `100vh`, or new hex values in components.
- **Installed design skills (`docs/DESIGN_SKILLS.md`):** automatically load and apply `impeccable` (audit/polish), `emil-design-eng` + `review-animations` (motion craft & pre-ship review), `design-taste-frontend` (Taste Skill for marketing/landing pages), `figma-design-to-code` + `figma-use` (Figma MCP workflows), and `frontend-design` (distinctive UI) whenever working on frontend surfaces.
- Visual assets must be original (generated by `scripts/art/*.mjs`) or carry a recorded free licence in `public/art/LICENSE.md`. No look-alike insurer logos.

## Git and release discipline

- Work on a focused feature/fix branch; do not commit directly to `main` for non-trivial work.
- Keep diffs reviewable and avoid unrelated changes.
- Require review and passing applicable CI before merging.
- Never merge a failing or unverified security change just to satisfy a deadline.
- After merge, verify the exact commit and Vercel deployment status. A green build is not proof that production routes or user flows work.
- Report blockers explicitly, including dependency vulnerabilities and unavailable deployment checks.

## ECC workflow mapping

Follow the ECC pattern: **plan → test → implement → review → verify → document**. For security-sensitive work, perform a dedicated security review and use the project's approved security scanning tools. The upstream ECC repository remains the source for its full, evolving agent/skill catalog; this file is the SurePath-specific policy layer, not a vendored copy of the entire upstream project.
