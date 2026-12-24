"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import { Save } from "lucide-react";

type Shop = {
  id: string;
  name: string;
  currency: string;
  currency_symbol: string;
  vat_enabled: boolean;
  vat_rate: number;
  whatsapp_number: string | null;
  report_whatsapp_numbers?: string | null;
  promo_banner_enabled?: boolean;
  promo_banner_text?: string | null;
  address: string | null;
};

export default function SettingsClient({ shop }: { shop: Shop }) {
  const supabase = createClient();
  const router = useRouter();
  const { toast } = useFeedback();

  const [name, setName] = useState(shop.name);
  const [whatsappNumber, setWhatsappNumber] = useState(
    shop.whatsapp_number || ""
  );
  const [reportNumbers, setReportNumbers] = useState(
    shop.report_whatsapp_numbers || ""
  );
  const [address, setAddress] = useState(shop.address || "");
  const [promoEnabled, setPromoEnabled] = useState(
    Boolean(shop.promo_banner_enabled)
  );
  const [promoText, setPromoText] = useState(shop.promo_banner_text || "");
  const [vatEnabled, setVatEnabled] = useState(shop.vat_enabled);
  const [vatRate, setVatRate] = useState(String(shop.vat_rate ?? 0));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(shop.name);
    setWhatsappNumber(shop.whatsapp_number || "");
    setReportNumbers(shop.report_whatsapp_numbers || "");
    setAddress(shop.address || "");
    setPromoEnabled(Boolean(shop.promo_banner_enabled));
    setPromoText(shop.promo_banner_text || "");
    setVatEnabled(shop.vat_enabled);
    setVatRate(String(shop.vat_rate ?? 0));
  }, [shop]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const { error } = await supabase
      .from("shops")
      .update({
        name: name.trim(),
        whatsapp_number: whatsappNumber.trim() || null,
        report_whatsapp_numbers: reportNumbers.trim() || null,
        address: address.trim() || null,
        promo_banner_enabled: promoEnabled,
        promo_banner_text: promoText.trim() || null,
        vat_enabled: vatEnabled,
        vat_rate: Number(vatRate || 0),
      })
      .eq("id", shop.id);

    setSaving(false);
    if (error) {
      toast(`Failed to save settings: ${error.message}`, "error");
    } else {
      toast("Settings saved successfully!", "success");
      router.refresh();
    }
  }

  const inputClass =
    "w-full px-3.5 py-2.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]";

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Shop Settings</h1>
        <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
          Configure WhatsApp numbers, public offer banner, address, and tax/VAT.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-6 space-y-5 text-sm"
      >
        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] mb-1.5">
            Shop Name
          </label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] mb-1.5">
            Customer WhatsApp Number (with country code, e.g. 919876543210)
          </label>
          <input
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="919876543210"
            className={`${inputClass} font-mono`}
          />
          <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-1.5">
            Used on the public storefront for customer orders &amp; direct
            inquiries.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] mb-1.5">
            Report Recipient WhatsApp Numbers (comma-separated)
          </label>
          <input
            value={reportNumbers}
            onChange={(e) => setReportNumbers(e.target.value)}
            placeholder="919876543210, 919123456789"
            className={`${inputClass} font-mono`}
          />
          <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-1.5">
            Owner / manager numbers for sending Daily/Weekly/Monthly reports.
          </p>
        </div>

        <div>
          <label className="block text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] mb-1.5">
            Shop Address
          </label>
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, City, State"
            className={inputClass}
          />
        </div>

        {/* Public Offer / Promo Banner */}
        <div className="pt-4 border-t border-[#e3dfd5] dark:border-[#2a302c] space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              id="promo_enabled"
              checked={promoEnabled}
              onChange={(e) => setPromoEnabled(e.target.checked)}
              className="rounded border-[#e3dfd5] dark:border-[#2a302c] accent-[#0f5c4d] dark:accent-[#2ca58d]"
            />
            <span className="font-medium">
              Show Public Offer / Announcement Banner
            </span>
          </label>
          {promoEnabled && (
            <input
              value={promoText}
              onChange={(e) => setPromoText(e.target.value)}
              placeholder="e.g. Special Offers on Imported Watches & Snacks Today!"
              className={inputClass}
            />
          )}
        </div>

        {/* Tax / VAT */}
        <div className="pt-4 border-t border-[#e3dfd5] dark:border-[#2a302c] space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              id="vat_enabled"
              checked={vatEnabled}
              onChange={(e) => setVatEnabled(e.target.checked)}
              className="rounded border-[#e3dfd5] dark:border-[#2a302c] accent-[#0f5c4d] dark:accent-[#2ca58d]"
            />
            <span className="font-medium">
              Enable Tax / VAT on POS Invoices
            </span>
          </label>

          {vatEnabled && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] mb-1.5">
                Tax / VAT Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                className="w-36 px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] tabular-nums"
              />
            </div>
          )}
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
