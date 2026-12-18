# Muscat Bazar — Inventory, POS, Money Exchange & Storefront Plan

## Tech Stack
- **Framework**: Next.js (App Router) + TypeScript
- **Styling**: Tailwind CSS + shadcn/ui
- **Database & Auth**: Supabase (PostgreSQL + Auth)
- **ORM**: Prisma (or Drizzle)
- **Hosting**: Vercel (Free Tier)

## Architecture Note (SaaS / Multi-Tenant Ready)
- All core tables (`products`, `invoices`, `exchange_rates`, `exchange_transactions`) include a `shop_id` foreign key referencing `shops`.
- For now, the app operates as a single shop (Muscat Bazar), but the schema is ready to scale into a multi-tenant SaaS product later without a painful database rewrite.

---

## Phased Implementation Plan

### Phase 1: Foundation & Database
- [ ] Scaffold Next.js + TypeScript + Tailwind CSS project
- [ ] Configure Supabase / PostgreSQL connection & Prisma schema (`shops`, `users`, `products`, `invoices`, `invoice_items`, `exchange_rates`, `exchange_transactions`)
- [ ] Set up Admin Authentication (Login / Protected `/admin` routes)

### Phase 2: Inventory Management & Excel Import
- [ ] Admin Inventory Dashboard (search, filter by Category, Condition `New`/`Used`, Stock Status `In Stock`/`Low Stock`/`Out of Stock`/`Needs Audit`)
- [ ] Add / Edit / Delete Product modal/page (flexible units: `nos`, `pack`, `kg`, `box`, etc.)
- [ ] Bulk CSV/Excel Importer to load and audit the 213+ item catalog

### Phase 3: Browser-Based POS & Billing
- [ ] Fast POS Checkout screen (search by SKU/name, cart, item/bill discounts, payment mode: Cash/UPI/Card)
- [ ] Automatic stock deduction on checkout
- [ ] Printable A4 / Receipt Invoice view (INR `₹`, No VAT by default, with configurable tax toggle for future)

### Phase 4: Money Exchange Module
- [ ] Daily Exchange Rate Board (Buy/Sell rates for OMR, AED, USD, SAR ↔ INR)
- [ ] Exchange Transaction Logger (Customer info optional, Currency In/Out, Rate applied, Spread/Profit, Payment mode)
- [ ] Currency Cash Drawer & Daily Summary

### Phase 5: Public Storefront & Deployment
- [ ] Public Product Catalog synced live with inventory (filtering by Category, Condition, Price)
- [ ] "Order / Inquire on WhatsApp" integration with pre-filled product/cart message
- [ ] Optional public "Today's Exchange Rates" section
- [ ] Deploy to Vercel & connect production Supabase database
