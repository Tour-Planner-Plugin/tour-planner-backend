# Development Flow

How the 5-member team works in this repo from a clean clone to a green PR.

## 1. One-Time Local Setup

### Prerequisites

- **Node.js** ≥ 20 (`node -v`)
- **npm** ≥ 10
- A **Supabase account** (free tier) — one shared project for the team, OR a personal sandbox per member during early dev
- A **Google Maps API key** with Distance Matrix, Geocoding, and Places enabled — one shared dev key for the team

### Bootstrap

```bash
git clone <repo-url>
cd tour-planner-backend
npm install
cp .env.example .env
# fill in DATABASE_URL, DIRECT_URL, GOOGLE_MAPS_API_KEY (ask the team lead)
npx prisma migrate dev          # applies schema to your Supabase
npx prisma db seed              # populates test user + catalog
npm run start:dev
# Swagger UI: http://localhost:3000/docs/api
```

### Supabase Project Setup (lead does this once)

1. Create a new project at [supabase.com](https://supabase.com).
2. Settings → Database → **Connection string → Session pooler** → this is `DATABASE_URL`.
3. Settings → Database → **Connection string → Direct connection** (port 5432) → this is `DIRECT_URL` (Prisma migrations need a direct, non-pooled connection).
4. Share both via your team's secrets vault — **never commit .env**.

### Environment Variables

| Var | Example | Source |
|-----|---------|--------|
| `DATABASE_URL` | `postgresql://...pooler.supabase.com:6543/postgres?pgbouncer=true` | Supabase → Connection pooler |
| `DIRECT_URL` | `postgresql://...supabase.co:5432/postgres` | Supabase → Direct connection |
| `GOOGLE_MAPS_API_KEY` | `AIza...` | Google Cloud Console |
| `PORT` | `3000` | local |
| `PICKME_RIDES_HANDOFF_URL` | `http://localhost:3000/mock/pickme-handoff` | local stub |

## 2. Branching Model

`main` is always demo-able. Nobody pushes to `main` directly.

```
feature/<module>-<short-desc>     e.g. feature/scheduling-cascade-validation
fix/<short-desc>                  e.g. fix/cluster-reorder-off-by-one
chore/<short-desc>                e.g. chore/bump-prisma
docs/<short-desc>                 e.g. docs/erd-update
```

Branch lifetime ≤ 3 days. Long-lived branches lead to nasty conflicts on `prisma/schema.prisma`.

## 3. Commit Style

Conventional Commits, scoped by module:

```
feat(scheduling): cascade pickup times on spent-time change
fix(catalog): preserve order when importing predefined day templates
chore(prisma): add Cluster discount index
docs(api): document warning codes
```

Body is optional but encouraged for *why*. Reference the issue/task ID if you use one.

## 4. PR Workflow

Each PR must:

1. **Pass the CI checks** — typecheck, lint, build, unit tests.
2. **Include a one-line "why"** in the description (the *what* is in the diff).
3. **Be reviewed by the module owner** for any module it touches. Schema PRs need two reviewers (the touching module's owner + the owner of any related module).
4. **Update docs** if the change alters the public API contract or DB shape.

PR template:

```markdown
## What
<bullet what changed>

## Why
<the motivation — link the user story or issue>

## Verification
- [ ] `npm run test:unit` passes
- [ ] Manual: <flow you exercised via Swagger / curl>
- [ ] Updated docs/ if needed
```

## 5. Touching the Schema

`prisma/schema.prisma` is the most contentious file. Rules:

1. **One person edits at a time**, and they post in chat before starting.
2. Generate a migration named after the change: `npx prisma migrate dev --name add_cluster_discount_index`.
3. Commit the migration file *together with* the schema edit and any code that depends on the new shape.
4. **Never** edit a migration that's already in `main` — write a follow-up migration instead.
5. After merge, every other team member runs `git pull && npx prisma migrate dev` before resuming work.

## 6. Day-to-Day Commands

| Command | Use |
|---------|-----|
| `npm run start:dev` | Watch mode, reloads on save |
| `npm run lint` | ESLint pass |
| `npm run lint -- --fix` | Auto-fix what's safe |
| `npm run test:unit` | Jest unit suite |
| `npm run test:e2e` | Supertest against a test DB |
| `npm run build` | Compile to `dist/` |
| `npx prisma studio` | GUI to inspect your local DB |
| `npx prisma migrate dev --name <slug>` | Apply schema change + create migration |
| `npx prisma db seed` | Re-run the seed |
| `npx prisma migrate reset` | Drop everything and reseed (dev only) |

## 7. Testing Strategy

- **Unit tests** live next to the file: `rides.service.spec.ts` beside `rides.service.ts`. Mock Prisma for these.
- **E2E tests** go in `test/e2e/`. They hit a separate **test** Supabase project (or a local Postgres) — never the dev DB. The CI provisions a throwaway DB per run.
- The scheduler and pricer are the **most fragile** code in the repo — they need dense unit tests covering: empty plans, single-cluster plans, multi-cluster plans, edits that violate deadlines, edits that don't, day boundaries.

Per team convention, **test info lives in this doc and the README**, not in a separate `test/README.md`.

## 8. Demo Workflow (for the final assessment)

1. `npx prisma migrate reset && npx prisma db seed` — clean slate.
2. Start backend: `npm run start:dev`.
3. Walk through, via Swagger UI:
   - `GET /predefined-plans?totalDays=5&baseHotelCity=Kandy` — show filtering.
   - `POST /predefined-plans/{id}/import` — import a template.
   - `PATCH /rides/{id}` — bump a spent time; show downstream pickup times shifting; show price recompute; show a warning if a deadline is at risk.
   - `POST /plans/{id}/schedule` — handoff to PickMe stub.
   - `GET /plans/{id}` — final state with `status: SCHEDULED`.
4. Open Supabase Studio → show data in the tables.
5. Open `docs/architecture.md` and `docs/database.md` — walk through the diagrams.

## 9. Troubleshooting

| Symptom | Likely Cause |
|---------|--------------|
| `prisma migrate` hangs | Using `DATABASE_URL` (pooled) instead of `DIRECT_URL` for migrations — Prisma needs a direct connection |
| `Too many connections` in dev | Pooler URL works for runtime, but local hot-reload spawning multiple clients hits limits — restart `start:dev` |
| Google Maps 403 | API key restrictions exclude your IP, or the relevant API isn't enabled in Google Cloud Console |
| Scheduler returns stale prices | Forgot to call `PricingService.recompute(planId)` after a ride mutation — controllers must go through `SchedulerService`, never write `pickupDateTime` directly |
| Mermaid diagrams not rendering on GitHub | Re-check for stray characters in node labels; preview locally with VSCode "Markdown Preview Mermaid Support" |
