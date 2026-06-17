# Prisma v6 → v7 Migration Guide

Reference this document when migrating Prisma ORM from v6 to v7.

## Quick Checklist

- [ ] Upgrade `prisma` and `@prisma/client` to latest
- [ ] Install database adapter (`@prisma/adapter-pg` for PostgreSQL)
- [ ] Schema: change `provider = "prisma-client-js"` → `"prisma-client"`
- [ ] Schema: remove `url` and `directUrl` from `datasource db` block
- [ ] Schema: remove `previewFeatures = ["driverAdapters"]` if present
- [ ] Create/update `prisma.config.ts` with `defineConfig` and `datasource.url`
- [ ] Runtime: use `PrismaClient({ adapter })` with Direct TCP adapter
- [ ] Runtime: skip `dotenv` if using Bun
- [ ] Seed script: update to use adapter pattern
- [ ] Remove `prisma.seed` from package.json (use `prisma.config.ts` instead)
- [ ] Update any CLI scripts using removed flags (`--schema`, `--url`, `--from-url`, etc.)
- [ ] Check for mapped enums (`@map` on enum values) — values changed in v7
- [ ] Run `prisma generate` and verify
- [ ] Run `prisma db push` or `prisma migrate dev` and verify

## Key Changes

### Schema (before → after)

```prisma
// BEFORE (v6)
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["driverAdapters"]
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

// AFTER (v7)
generator client {
  provider     = "prisma-client"
  output       = "../generated"
  moduleFormat = "esm"
  runtime      = "bun"
}

datasource db {
  provider = "postgresql"
}
```

### prisma.config.ts

```ts
import dotenv from "dotenv";
import { defineConfig, env } from "prisma/config";

dotenv.config({ path: "../../apps/backend/.env" });

export default defineConfig({
  schema: "prisma/schema",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: env("DIRECT_URL") || env("DATABASE_URL"),
  },
});
```

- `DIRECT_URL` (session-mode, port 5432) for migrations
- `DATABASE_URL` (transaction-mode pooler, port 6543) for runtime queries

### Runtime Client

```ts
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../prisma/generated/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });
```

### CLI Flag Changes

| Removed | Replacement |
|---------|-------------|
| `prisma db execute --schema` | Configure in `prisma.config.ts` |
| `prisma db execute --url` | Configure in `prisma.config.ts` |
| `--from-url` | `--from-config-datasource` |
| `--to-url` | `--to-config-datasource` |
| `--shadow-database-url` | Configure in `prisma.config.ts` |

### Mapped Enum Breaking Change (v7.2.0 bug)

Enums with `@map` now use mapped values in TypeScript. Known bug: runtime expects schema names but types expect mapped values. Workaround: remove `@map` from enums or cast with `as any`.

## Accelerate Notes

- If using Accelerate **with caching** → keep it
- If using Accelerate **without caching** → consider switching to Direct TCP + adapter
- If not using Accelerate → Direct TCP is the default
