import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getDefaultShop } from "@/lib/shop";
import ExchangeClient from "@/components/ExchangeClient";

async function ExchangeLoader() {
  const shop = await getDefaultShop();
  const supabase = await createClient();

  const [{ data: rates }, { data: transactions }] = await Promise.all([
    supabase
      .from("exchange_rates")
      .select("*")
      .eq("shop_id", shop.id)
      .order("currency_code", { ascending: true }),
    supabase
      .from("exchange_transactions")
      .select("*")
      .eq("shop_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <ExchangeClient
      shopId={shop.id}
      initialRates={rates || []}
      initialTransactions={transactions || []}
    />
  );
}

export default function ExchangePage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading Money Exchange...</div>}>
      <ExchangeLoader />
    </Suspense>
  );
}
