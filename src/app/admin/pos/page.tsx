import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getDefaultShop } from "@/lib/shop";
import PosClient from "@/components/PosClient";

async function PosLoader() {
  const shop = await getDefaultShop();
  const supabase = await createClient();

  const [{ data: products }, { data: recentInvoices }] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("shop_id", shop.id)
      .order("name", { ascending: true }),
    supabase
      .from("invoices")
      .select("*, invoice_items(*)")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <PosClient
      shop={shop}
      initialProducts={products || []}
      initialInvoices={recentInvoices || []}
    />
  );
}

export default function PosPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading POS...</div>}>
      <PosLoader />
    </Suspense>
  );
}
