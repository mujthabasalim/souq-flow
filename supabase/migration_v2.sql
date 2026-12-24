-- Muscat Bazar — Migration V2 (Enhancements & RLS Fixes)
-- Run this in your Supabase SQL Editor.

-- 1. Shops: Add promo banner & report recipient numbers
ALTER TABLE shops
  ADD COLUMN IF NOT EXISTS promo_banner_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS promo_banner_text TEXT,
  ADD COLUMN IF NOT EXISTS report_whatsapp_numbers TEXT;

-- 2. Products: Add pack pricing, description, and offer fields
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS description TEXT,
  ADD COLUMN IF NOT EXISTS pack_size NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS pack_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS pack_unit TEXT DEFAULT 'pack',
  ADD COLUMN IF NOT EXISTS offer_price NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS offer_label TEXT;

-- 3. Invoices: Add payment_details JSONB for Mixed payment breakdown
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS payment_details JSONB;

-- 4. Ensure RLS policies allow authenticated admins to read/write and public to read public data
ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchange_transactions ENABLE ROW LEVEL SECURITY;

-- Public read policies (for Storefront)
DROP POLICY IF EXISTS "Public can read shops" ON shops;
CREATE POLICY "Public can read shops" ON shops FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public can read public products" ON products;
CREATE POLICY "Public can read public products" ON products FOR SELECT USING (is_public = true);

DROP POLICY IF EXISTS "Public can read public exchange rates" ON exchange_rates;
CREATE POLICY "Public can read public exchange rates" ON exchange_rates FOR SELECT USING (is_public = true);

-- Authenticated Admin full access policies
DROP POLICY IF EXISTS "Authenticated full access shops" ON shops;
CREATE POLICY "Authenticated full access shops" ON shops FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access products" ON products;
CREATE POLICY "Authenticated full access products" ON products FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access invoices" ON invoices;
CREATE POLICY "Authenticated full access invoices" ON invoices FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access invoice_items" ON invoice_items;
CREATE POLICY "Authenticated full access invoice_items" ON invoice_items FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access exchange_rates" ON exchange_rates;
CREATE POLICY "Authenticated full access exchange_rates" ON exchange_rates FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access exchange_transactions" ON exchange_transactions;
CREATE POLICY "Authenticated full access exchange_transactions" ON exchange_transactions FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. Create public storage bucket for product images (optional, if uploading images)
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Public read product images" ON storage.objects;
CREATE POLICY "Public read product images" ON storage.objects FOR SELECT USING (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Authenticated upload product images" ON storage.objects;
CREATE POLICY "Authenticated upload product images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-images');

DROP POLICY IF EXISTS "Authenticated delete product images" ON storage.objects;
CREATE POLICY "Authenticated delete product images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'product-images');
