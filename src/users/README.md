# users/

Single seeded test user for the PoC. **No authentication** — every request acts as this user.

## Owner

Module 1 (Common + Users). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [users.module.ts](users.module.ts) | Module registration |
| [users.controller.ts](users.controller.ts) | HTTP layer — `GET /users/me` |
| [users.service.ts](users.service.ts) | Loads the seeded user from Postgres via Prisma |
| [dto/user-response.dto.ts](dto/user-response.dto.ts) | Response shape for the user object |

## Endpoints

| Method | Path | Returns |
|--------|------|---------|
| `GET` | `/users/me` | The seeded test user |

See [docs/api-contract.md#module-1--users](../../docs/api-contract.md#module-1--users).

## Seed

The user is created by [prisma/seed.ts](../../prisma/seed.ts) on first run of `npx prisma db seed`:

```
email: test@tourplanner.local
name:  Test User
```

## When auth lands (post-PoC)

- Replace the hardcoded id resolution in `PlansController` and `PredefinedPlansController` with a JWT-derived user.
- Add `POST /users` and `POST /auth/login` (or wire Supabase Auth and verify the JWT here).
- Add a `Role` field if admin actions are needed.

## Hand-offs

- Every controller that needs a user id reads `users.service` (today: returns the seeded id).
- Module 3 (Plans) and Module 2 (Catalog import) are the heaviest consumers.
