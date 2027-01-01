import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getDefaultShop } from "@/lib/shop";
import ReportsClient from "@/components/ReportsClient";

async function ReportsLoader() {
  const shop = await getDefaultShop();
  const supabase = await createClient();

  const [
    { data: invoices },
    { data: exchangeTxs },
    { data: products },
    { data: cashMovements },
    { data: registers },
    { data: creditPayments },
  ] = await Promise.all([
    supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("exchange_transactions")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select("id, sku, name, qty, low_stock_threshold, needs_audit")
      .eq("shop_id", shop.id),
    supabase
      .from("cash_movements")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("daily_registers")
      .select("*")
      .eq("shop_id", shop.id)
      .order("register_date", { ascending: false })
      .limit(30),
    supabase
      .from("credit_payments")
      .select("id, amount, payment_mode, created_at")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  return (
    <ReportsClient
      shop={shop}
      invoices={invoices || []}
      exchangeTxs={exchangeTxs || []}
      products={products || []}
      initialMovements={cashMovements || []}
      initialRegisters={registers || []}
      creditPayments={creditPayments || []}
    />
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-slate-500">Loading reports...</div>
      }
    >
      <ReportsLoader />
    </Suspense>
  );
}
