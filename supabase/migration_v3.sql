-- Muscat Bazar — Migration V3 (Multi-Image Support + Cash Register & Expenses)
-- Run this in your Supabase SQL Editor.

-- 1. Products: Add image_urls array for multiple angles
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS image_urls TEXT[] DEFAULT '{}';

-- Backfill existing single image_url into image_urls if empty
UPDATE products
SET image_urls = ARRAY[image_url]
WHERE image_url IS NOT NULL
  AND (image_urls IS NULL OR array_length(image_urls, 1) IS NULL);

-- 2. Cash Movements (Stock Purchases, Shop Expenses, Withdrawals, Deposits)
CREATE TABLE IF NOT EXISTS cash_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('STOCK_PURCHASE', 'EXPENSE', 'WITHDRAWAL', 'DEPOSIT')),
  payment_mode TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_mode IN ('Cash', 'UPI', 'Bank')),
  amount NUMERIC(12,2) NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_movements_shop_created
  ON cash_movements(shop_id, created_at DESC);

-- 3. Daily Registers (Opening & Closing Cash Carry-Forward)
CREATE TABLE IF NOT EXISTS daily_registers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  register_date DATE NOT NULL,
  opening_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  closing_balance NUMERIC(12,2),
  notes TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(shop_id, register_date)
);

-- 4. RLS Policies
ALTER TABLE cash_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_registers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated full access cash_movements" ON cash_movements;
CREATE POLICY "Authenticated full access cash_movements"
  ON cash_movements FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated full access daily_registers" ON daily_registers;
CREATE POLICY "Authenticated full access daily_registers"
  ON daily_registers FOR ALL TO authenticated USING (true) WITH CHECK (true);
