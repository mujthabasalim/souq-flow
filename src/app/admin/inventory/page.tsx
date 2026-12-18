import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { getDefaultShop } from "@/lib/shop";
import InventoryClient from "@/components/InventoryClient";

async function InventoryLoader() {
  const shop = await getDefaultShop();
  const supabase = await createClient();

  const { data: products } = await supabase
    .from("products")
    .select("*")
    .eq("shop_id", shop.id)
    .order("sku", { ascending: true });

  return <InventoryClient shopId={shop.id} initialProducts={products || []} />;
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading inventory...</div>}>
      <InventoryLoader />
    </Suspense>
  );
}
