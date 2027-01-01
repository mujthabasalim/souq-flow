import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getDefaultShop } from "@/lib/shop";
import CreditsClient from "@/components/CreditsClient";

async function CreditsLoader() {
  const shop = await getDefaultShop();
  const supabase = await createClient();

  const [{ data: invoices }, { data: payments }] = await Promise.all([
    supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("shop_id", shop.id)
      .or("payment_mode.eq.Credit,credit_status.in.(UNPAID,PARTIAL)")
      .neq("status", "VOIDED")
      .order("created_at", { ascending: false }),
    supabase
      .from("credit_payments")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  return (
    <CreditsClient
      shopId={shop.id}
      shopName={shop.name}
      initialInvoices={invoices || []}
      initialPayments={payments || []}
    />
  );
}

export default function CreditsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-sm text-[#5d6560] dark:text-[#98a09b]">
          Loading credits...
        </div>
      }
    >
      <CreditsLoader />
    </Suspense>
  );
}
