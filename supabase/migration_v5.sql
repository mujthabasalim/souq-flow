-- Muscat Bazar — Migration V5 (Credit / Pay-Later Management)
-- Run this in your Supabase SQL Editor.

-- 1. Allow 'Credit' in invoices.payment_mode
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_payment_mode_check;
ALTER TABLE invoices
  ADD CONSTRAINT invoices_payment_mode_check
  CHECK (payment_mode IN ('Cash', 'UPI', 'Card', 'Mixed', 'Credit'));

-- 2. Add credit_status and paid_amount to invoices
ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS credit_status TEXT NOT NULL DEFAULT 'PAID'
  CHECK (credit_status IN ('PAID', 'PARTIAL', 'UNPAID'));

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0;

-- Backfill existing non-credit invoices as fully paid
UPDATE invoices
SET paid_amount = total, credit_status = 'PAID'
WHERE paid_amount = 0 AND total > 0 AND payment_mode <> 'Credit';

-- 3. Create credit_payments table
CREATE TABLE IF NOT EXISTS credit_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount NUMERIC(12,2) NOT NULL,
  payment_mode TEXT NOT NULL DEFAULT 'Cash' CHECK (payment_mode IN ('Cash', 'UPI', 'Card')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_payments_shop_created
  ON credit_payments(shop_id, created_at DESC);

ALTER TABLE credit_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated full access credit_payments" ON credit_payments;
CREATE POLICY "Authenticated full access credit_payments"
  ON credit_payments FOR ALL TO authenticated USING (true) WITH CHECK (true);
