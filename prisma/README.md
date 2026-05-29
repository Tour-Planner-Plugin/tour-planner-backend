# prisma/

Single source of truth for the Postgres schema. Owned by Prisma — all DB structure changes flow through here.

## Owner

Module 1 (Common + Users) is the steward of `schema.prisma`, but every module touches its own slice. Schema PRs need the owning module's reviewer **plus** Module 1.

## Files

| File | Role |
|------|------|
| [schema.prisma](schema.prisma) | The data model. Every table, enum, index, relation. |
| [seed.ts](seed.ts) | Test user + ~20 destinations + ~5 predefined plan templates. Run with `npx prisma db seed`. |
| `migrations/` | **Generated** by `prisma migrate dev`. One folder per migration, each with a `migration.sql` + a `migration_lock.toml`. **Always committed**, never hand-edited. |

For per-table notes and the ERD, see [docs/database.md](../docs/database.md).

## How migrations work in development

Prisma migrations have two halves: the declarative `schema.prisma` (what the DB should look like) and the imperative `migrations/` folder (the SQL that gets it there). The workflow:

```
1. Edit prisma/schema.prisma
2. npx prisma migrate dev --name add_some_thing
   ├─ Prisma diffs schema vs the DB
   ├─ Generates migrations/<timestamp>_add_some_thing/migration.sql
   ├─ Applies it to your local Supabase
   └─ Regenerates the Prisma client in node_modules/.prisma
3. git add prisma/schema.prisma prisma/migrations/<timestamp>_add_some_thing
4. Commit + push
5. Teammates pull → run `npx prisma migrate dev` → their DB catches up
```

**Two connection URLs, both required:**

- `DATABASE_URL` — Supabase **session pooler** (port 6543). Used by the running app. Cannot run migrations because the pooler hides advisory locks Prisma needs.
- `DIRECT_URL` — Supabase **direct connection** (port 5432). Used by `prisma migrate dev` only. Without this, migrations hang.

Both live in `.env` (see [.env.example](../.env.example)).

### The four commands you'll use

| Command | When |
|---------|------|
| `npx prisma migrate dev --name <slug>` | You edited `schema.prisma` and want to create + apply a migration |
| `npx prisma migrate dev` (no `--name`) | Teammate's migration just landed and you want to catch up locally |
| `npx prisma db seed` | After a fresh migration or `migrate reset`, repopulate the catalog + test user |
| `npx prisma studio` | GUI to inspect/edit rows directly |

### When things go sideways

| Symptom | Fix |
|---------|-----|
| `prisma migrate dev` hangs forever | You set `DATABASE_URL` to the pooler URL but forgot `DIRECT_URL`. Add it. |
| "Drift detected: Your database schema is not in sync with your migration history" | Someone changed Supabase out-of-band, or you switched branches. `npx prisma migrate reset` drops everything and replays — **dev only**, never on shared DBs. |
| "Migration `X` failed to apply cleanly to the shadow database" | Usually a destructive change (column type narrow, dropping a non-empty column). Read Prisma's hint; sometimes you need a `migrate dev --create-only` and hand-edit the SQL. |
| "Cannot read properties of undefined" in the Prisma client at runtime | Forgot `npx prisma generate` after a pull. `migrate dev` does this for you; bare `git pull` does not. |

### The team rule for `schema.prisma`

`schema.prisma` is the most contentious file in the repo. To avoid two people generating conflicting migrations:

1. Announce in chat before you start editing.
2. Pull `main` first.
3. Edit, migrate (`migrate dev --name <slug>`), test, commit, push, open PR — same day if possible.
4. **Never** hand-edit a migration that's already in `main`. Write a follow-up migration.
5. After merge, every other teammate runs `git pull && npx prisma migrate dev` before resuming.

## Seed workflow

The seed is **idempotent** — re-running it should not crash or duplicate rows. It uses `upsert` for the test user and `createMany({ skipDuplicates: true })` (or equivalent) for catalog entries.

Order matters:

```
1. Test user            (Module 1 owns)
2. Destinations         (Module 2 owns)
3. Predefined plans     (Module 2 owns — depends on destinations)
```

Re-seed any time with `npx prisma db seed`. To start from a clean slate: `npx prisma migrate reset` (drops the DB, replays all migrations, runs the seed).

## Production migrations (post-PoC)

Not in PoC scope, but for reference: production uses `npx prisma migrate deploy` (not `migrate dev`). It applies pending migrations without prompting and without trying to generate new ones — safe for CI/CD.
