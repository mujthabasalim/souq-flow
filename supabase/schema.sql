-- Muscat Bazar — Multi-Tenant Ready PostgreSQL Schema (Supabase)
-- Run this in your Supabase SQL Editor to initialize the database.

-- 1. Shops (Multi-tenant root)
CREATE TABLE IF NOT EXISTS shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  currency_symbol TEXT NOT NULL DEFAULT '₹',
  vat_enabled BOOLEAN NOT NULL DEFAULT false,
  vat_rate NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  whatsapp_number TEXT,
  address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Insert default shop: Muscat Bazar
INSERT INTO shops (name, slug, currency, currency_symbol, vat_enabled, vat_rate)
VALUES ('Muscat Bazar', 'muscat-bazar', 'INR', '₹', false, 0.00)
ON CONFLICT (slug) DO NOTHING;

-- 2. Products (Inventory)
CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  category TEXT NOT NULL,
  sub_category TEXT,
  brand TEXT DEFAULT 'Unbranded',
  name TEXT NOT NULL,
  variant TEXT,
  condition TEXT NOT NULL DEFAULT 'New' CHECK (condition IN ('New', 'Used')),
  qty NUMERIC(10,2) DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'nos',
  cost_price NUMERIC(12,2),
  unit_price NUMERIC(12,2),
  low_stock_threshold NUMERIC(10,2) NOT NULL DEFAULT 3,
  needs_audit BOOLEAN NOT NULL DEFAULT false,
  is_public BOOLEAN NOT NULL DEFAULT true,
  image_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(shop_id, sku)
);

-- 3. Invoices (Browser POS / Billing)
CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  customer_name TEXT,
  customer_phone TEXT,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  total NUMERIC(12,2) NOT NULL DEFAULT 0,
  payment_mode TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_mode IN ('Cash', 'UPI', 'Card', 'Mixed')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(shop_id, invoice_number)
);

-- 4. Invoice Items
CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  sku TEXT NOT NULL,
  product_name TEXT NOT NULL,
  qty NUMERIC(10,2) NOT NULL,
  unit TEXT NOT NULL DEFAULT 'nos',
  unit_price NUMERIC(12,2) NOT NULL,
  total_price NUMERIC(12,2) NOT NULL
);

-- 5. Exchange Rates (Money Exchange Board)
CREATE TABLE IF NOT EXISTS exchange_rates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  currency_code TEXT NOT NULL, -- e.g. OMR, AED, USD, SAR
  currency_name TEXT NOT NULL,
  buy_rate NUMERIC(12,4) NOT NULL,  -- Shop buys foreign currency at this INR rate
  sell_rate NUMERIC(12,4) NOT NULL, -- Shop sells foreign currency at this INR rate
  is_public BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(shop_id, currency_code)
);

-- 6. Exchange Transactions (Money Exchange Ledger)
CREATE TABLE IF NOT EXISTS exchange_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  transaction_type TEXT NOT NULL CHECK (transaction_type IN ('BUY', 'SELL')),
  currency_code TEXT NOT NULL,
  foreign_amount NUMERIC(14,2) NOT NULL,
  rate_applied NUMERIC(12,4) NOT NULL,
  inr_amount NUMERIC(14,2) NOT NULL,
  profit_inr NUMERIC(12,2) DEFAULT 0,
  customer_name TEXT,
  customer_id_ref TEXT,
  payment_mode TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_mode IN ('Cash', 'UPI', 'Bank')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_products_shop_category ON products(shop_id, category);
CREATE INDEX IF NOT EXISTS idx_invoices_shop_created ON invoices(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_tx_shop_created ON exchange_transactions(shop_id, created_at DESC);
