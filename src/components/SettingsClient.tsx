"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Save, CheckCircle2 } from "lucide-react";

type Shop = {
  id: string;
  name: string;
  currency: string;
  currency_symbol: string;
  vat_enabled: boolean;
  vat_rate: number;
  whatsapp_number: string | null;
  address: string | null;
};

export default function SettingsClient({ shop }: { shop: Shop }) {
  const supabase = createClient();
  const [name, setName] = useState(shop.name);
  const [whatsappNumber, setWhatsappNumber] = useState(shop.whatsapp_number || "");
  const [address, setAddress] = useState(shop.address || "");
  const [vatEnabled, setVatEnabled] = useState(shop.vat_enabled);
  const [vatRate, setVatRate] = useState(String(shop.vat_rate ?? 0));
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(false);

    const { error } = await supabase
      .from("shops")
      .update({
        name: name.trim(),
        whatsapp_number: whatsappNumber.trim() || null,
        address: address.trim() || null,
        vat_enabled: vatEnabled,
        vat_rate: Number(vatRate || 0),
      })
      .eq("id", shop.id);

    setSaving(false);
    if (error) {
      alert(error.message);
    } else {
      setSavedMsg(true);
    }
  }

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Shop Settings</h1>
        <p className="text-sm text-slate-500">
          Configure your WhatsApp order number, address, and future tax/VAT settings.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-sm"
      >
        <div>
          <label className="block font-medium text-slate-700 mb-1">Shop Name</label>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            WhatsApp Number (with country code, e.g. 919876543210)
          </label>
          <input
            value={whatsappNumber}
            onChange={(e) => setWhatsappNumber(e.target.value)}
            placeholder="919876543210"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
          <p className="text-xs text-slate-400 mt-1">
            Used by the public storefront&apos;s &ldquo;Order on WhatsApp&rdquo; buttons.
          </p>
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1">Shop Address</label>
          <textarea
            rows={2}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street, City, State"
            className="w-full px-3 py-2 border border-slate-300 rounded-lg"
          />
        </div>

        <div className="pt-2 border-t border-slate-100 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="vat_enabled"
              checked={vatEnabled}
              onChange={(e) => setVatEnabled(e.target.checked)}
            />
            <label htmlFor="vat_enabled" className="font-medium text-slate-700">
              Enable Tax / VAT on POS Invoices
            </label>
          </div>

          {vatEnabled && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Tax / VAT Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                className="w-32 px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-medium transition disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? "Saving..." : "Save Settings"}
          </button>
          {savedMsg && (
            <span className="flex items-center gap-1 text-emerald-700 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4" />
              Saved!
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
