import { Suspense } from "react";
import { getDefaultShop } from "@/lib/shop";
import SettingsClient from "@/components/SettingsClient";

async function SettingsLoader() {
  const shop = await getDefaultShop();
  return <SettingsClient shop={shop} />;
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-slate-500">Loading settings...</div>}>
      <SettingsLoader />
    </Suspense>
  );
}
