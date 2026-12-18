import { Suspense } from "react";
import { createClient } from "@supabase/supabase-js";
import StorefrontClient from "@/components/StorefrontClient";

async function StorefrontLoader() {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data: shop } = await supabase
    .from("shops")
    .select("id, name, address, whatsapp_number, currency_symbol")
    .eq("slug", "muscat-bazar")
    .single();

  if (!shop) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        Storefront is being configured.
      </div>
    );
  }

  const [{ data: products }, { data: rates }] = await Promise.all([
    supabase
      .from("products")
      .select(
        "id, sku, category, sub_category, brand, name, variant, condition, qty, unit, unit_price, low_stock_threshold"
      )
      .eq("shop_id", shop.id)
      .eq("is_public", true)
      .eq("needs_audit", false)
      .gt("qty", 0)
      .not("unit_price", "is", null)
      .order("category", { ascending: true }),
    supabase
      .from("exchange_rates")
      .select("id, currency_code, currency_name, buy_rate, sell_rate")
      .eq("shop_id", shop.id)
      .eq("is_public", true)
      .order("currency_code", { ascending: true }),
  ]);

  return (
    <StorefrontClient
      shop={shop}
      products={products || []}
      rates={rates || []}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 text-sm">
          Loading Muscat Bazar catalog...
        </div>
      }
    >
      <StorefrontLoader />
    </Suspense>
  );
}
