-- Muscat Bazar — Migration V4 (Void/Return Invoices + Cost Price Profit Tracking)
-- Run this in your Supabase SQL Editor.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'COMPLETED'
  CHECK (status IN ('COMPLETED', 'VOIDED'));

ALTER TABLE invoice_items
  ADD COLUMN IF NOT EXISTS cost_price NUMERIC(12,2);
