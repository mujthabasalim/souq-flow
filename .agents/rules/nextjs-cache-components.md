---
trigger: always_on
---

# Next.js Cache Components Rule

Never use `export const dynamic` (such as `export const dynamic = "force-dynamic"`) in Next.js routes when `cacheComponents` is enabled in `next.config.ts`.
