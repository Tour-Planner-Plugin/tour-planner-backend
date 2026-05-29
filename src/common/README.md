# common/

Cross-cutting building blocks consumed by every feature module. Nothing user-facing lives here.

## Owner

Module 1 (Common + Users). See [docs/module-ownership.md](../../docs/module-ownership.md).

## Files

| File | Role |
|------|------|
| [prisma/prisma.module.ts](prisma/prisma.module.ts) | Global module that provides `PrismaService` |
| [prisma/prisma.service.ts](prisma/prisma.service.ts) | Extends `PrismaClient`, hooks `onModuleInit` / `onModuleDestroy` |
| [config/config.module.ts](config/config.module.ts) | Wraps `@nestjs/config` with our Joi schema, registered globally |
| [config/env.validation.ts](config/env.validation.ts) | Joi schema for `.env` — boot fails if a required var is missing |
| [filters/http-exception.filter.ts](filters/http-exception.filter.ts) | Global filter; formats errors per [docs/api-contract.md#error-shape](../../docs/api-contract.md#error-shape) |
| [dto/pagination.dto.ts](dto/pagination.dto.ts) | Shared `?page=&pageSize=` query DTO |
| [dto/lat-lng.dto.ts](dto/lat-lng.dto.ts) | Shared coordinate DTO with `class-validator` rules |

## Public surface

- `PrismaService` — injected by every feature module's services.
- `ConfigModule` — imported once from `AppModule`; everywhere else inject `ConfigService` directly.
- `HttpExceptionFilter` — registered globally in [main.ts](../main.ts).
- `PaginationDto`, `LatLngDto` — extended by feature DTOs.

## Conventions

- Anything that's reused across **two or more** feature modules belongs here. Module-specific helpers go in the feature folder.
- This module never imports a feature module — feature modules import from here.
- Adding a new shared DTO: drop the file in `dto/`, export it, and document it in the table above.

## Hand-offs

Every other module depends on this one. Breaking changes here (e.g., new required env var, new error-shape field) need a review from each module owner.
