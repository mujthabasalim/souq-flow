"use client";

import { useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ArrowLeftRight,
  Plus,
  Edit2,
  Trash2,
  X,
  TrendingUp,
  Wallet,
} from "lucide-react";

export type ExchangeRate = {
  id: string;
  shop_id: string;
  currency_code: string;
  currency_name: string;
  buy_rate: number;
  sell_rate: number;
  is_public: boolean;
  updated_at: string;
};

export type ExchangeTx = {
  id: string;
  shop_id: string;
  transaction_type: "BUY" | "SELL";
  currency_code: string;
  foreign_amount: number;
  rate_applied: number;
  inr_amount: number;
  profit_inr: number | null;
  customer_name: string | null;
  customer_id_ref: string | null;
  payment_mode: "Cash" | "UPI" | "Bank";
  notes: string | null;
  created_at: string;
};

export default function ExchangeClient({
  shopId,
  initialRates,
  initialTransactions,
}: {
  shopId: string;
  initialRates: ExchangeRate[];
  initialTransactions: ExchangeTx[];
}) {
  const supabase = createClient();
  const [rates, setRates] = useState<ExchangeRate[]>(initialRates);
  const [transactions, setTransactions] = useState<ExchangeTx[]>(initialTransactions);

  // Rate modal state
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<ExchangeRate | null>(null);
  const [rateForm, setRateForm] = useState({
    currency_code: "",
    currency_name: "",
    buy_rate: "",
    sell_rate: "",
    is_public: true,
  });
  const [savingRate, setSavingRate] = useState(false);

  // Transaction form state
  const [txType, setTxType] = useState<"BUY" | "SELL">("BUY");
  const [txCurrency, setTxCurrency] = useState(initialRates[0]?.currency_code || "OMR");
  const [foreignAmount, setForeignAmount] = useState("");
  const [customRate, setCustomRate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerIdRef, setCustomerIdRef] = useState("");
  const [paymentMode, setPaymentMode] = useState<"Cash" | "UPI" | "Bank">("Cash");
  const [notes, setNotes] = useState("");
  const [savingTx, setSavingTx] = useState(false);

  const selectedRateObj = useMemo(
    () => rates.find((r) => r.currency_code === txCurrency),
    [rates, txCurrency]
  );

  const effectiveRate = useMemo(() => {
    if (customRate.trim() !== "") return Number(customRate);
    if (!selectedRateObj) return 0;
    return txType === "BUY"
      ? Number(selectedRateObj.buy_rate)
      : Number(selectedRateObj.sell_rate);
  }, [customRate, selectedRateObj, txType]);

  const computedInr = useMemo(() => {
    const amt = Number(foreignAmount || 0);
    return amt * effectiveRate;
  }, [foreignAmount, effectiveRate]);

  // Estimate spread profit vs mid-rate
  const estimatedProfit = useMemo(() => {
    if (!selectedRateObj || !foreignAmount) return 0;
    const mid = (Number(selectedRateObj.buy_rate) + Number(selectedRateObj.sell_rate)) / 2;
    const amt = Number(foreignAmount || 0);
    if (txType === "BUY") {
      return Math.max(0, (mid - effectiveRate) * amt);
    }
    return Math.max(0, (effectiveRate - mid) * amt);
  }, [selectedRateObj, foreignAmount, effectiveRate, txType]);

  // Summary KPIs & Currency Drawer
  const summary = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    let todayVolume = 0;
    let todayProfit = 0;
    const drawer: Record<string, number> = {};

    for (const tx of transactions) {
      const amt = Number(tx.foreign_amount || 0);
      const inr = Number(tx.inr_amount || 0);
      if (tx.created_at.slice(0, 10) === today) {
        todayVolume += inr;
        todayProfit += Number(tx.profit_inr || 0);
      }
      drawer[tx.currency_code] =
        (drawer[tx.currency_code] || 0) + (tx.transaction_type === "BUY" ? amt : -amt);
    }

    return { todayVolume, todayProfit, drawer };
  }, [transactions]);

  function openAddRate() {
    setEditingRate(null);
    setRateForm({
      currency_code: "",
      currency_name: "",
      buy_rate: "",
      sell_rate: "",
      is_public: true,
    });
    setIsRateModalOpen(true);
  }

  function openEditRate(r: ExchangeRate) {
    setEditingRate(r);
    setRateForm({
      currency_code: r.currency_code,
      currency_name: r.currency_name,
      buy_rate: String(r.buy_rate),
      sell_rate: String(r.sell_rate),
      is_public: r.is_public,
    });
    setIsRateModalOpen(true);
  }

  async function handleSaveRate(e: React.FormEvent) {
    e.preventDefault();
    setSavingRate(true);

    const payload = {
      shop_id: shopId,
      currency_code: rateForm.currency_code.trim().toUpperCase(),
      currency_name: rateForm.currency_name.trim(),
      buy_rate: Number(rateForm.buy_rate),
      sell_rate: Number(rateForm.sell_rate),
      is_public: rateForm.is_public,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("exchange_rates")
      .upsert(payload, { onConflict: "shop_id,currency_code" })
      .select()
      .single();

    if (error) {
      alert(error.message);
    } else if (data) {
      setRates((prev) => {
        const exists = prev.some((r) => r.currency_code === data.currency_code);
        if (exists) {
          return prev.map((r) => (r.currency_code === data.currency_code ? data : r));
        }
        return [...prev, data].sort((a, b) =>
          a.currency_code.localeCompare(b.currency_code)
        );
      });
      if (!txCurrency) setTxCurrency(data.currency_code);
      setIsRateModalOpen(false);
    }
    setSavingRate(false);
  }

  async function handleRecordTx(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(foreignAmount);
    if (!amt || amt <= 0 || effectiveRate <= 0) {
      alert("Please enter a valid amount and rate.");
      return;
    }

    setSavingTx(true);
    const { data, error } = await supabase
      .from("exchange_transactions")
      .insert({
        shop_id: shopId,
        transaction_type: txType,
        currency_code: txCurrency,
        foreign_amount: amt,
        rate_applied: effectiveRate,
        inr_amount: computedInr,
        profit_inr: estimatedProfit,
        customer_name: customerName.trim() || null,
        customer_id_ref: customerIdRef.trim() || null,
        payment_mode: paymentMode,
        notes: notes.trim() || null,
      })
      .select()
      .single();

    if (error) {
      alert(error.message);
    } else if (data) {
      setTransactions((prev) => [data, ...prev]);
      setForeignAmount("");
      setCustomRate("");
      setCustomerName("");
      setCustomerIdRef("");
      setNotes("");
    }
    setSavingTx(false);
  }

  async function handleDeleteTx(id: string) {
    if (!confirm("Delete this exchange transaction?")) return;
    const { error } = await supabase
      .from("exchange_transactions")
      .delete()
      .eq("id", id);
    if (!error) {
      setTransactions((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Money Exchange</h1>
          <p className="text-sm text-slate-500">
            Manage daily buy/sell rates, record exchanges, and track currency balances.
          </p>
        </div>
        <button
          onClick={openAddRate}
          className="flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition"
        >
          <Plus className="w-4 h-4" />
          Add / Update Currency
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase">
            Today&apos;s Volume (INR)
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            ₹{summary.todayVolume.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
            Today&apos;s Est. Spread Profit
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">
            ₹{summary.todayProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5 text-teal-600" />
            Foreign Currency Drawer
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            {Object.keys(summary.drawer).length === 0 ? (
              <span className="text-sm text-slate-400">No balances yet</span>
            ) : (
              Object.entries(summary.drawer).map(([code, bal]) => (
                <span
                  key={code}
                  className="px-2 py-0.5 rounded bg-slate-100 text-xs font-semibold text-slate-800"
                >
                  {code}: {bal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Exchange Rate Board */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4 h-fit">
          <h2 className="font-bold text-slate-900">Today&apos;s Exchange Rates</h2>
          {rates.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No currencies configured yet. Click &ldquo;Add / Update Currency&rdquo; to add OMR, AED, USD, etc.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {rates.map((r) => (
                <div
                  key={r.id}
                  className="py-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{r.currency_code}</span>
                      <span className="text-xs text-slate-500">{r.currency_name}</span>
                      {r.is_public && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-50 text-teal-700">
                          Public
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Buy: <strong className="text-slate-800">₹{r.buy_rate}</strong> • Sell:{" "}
                      <strong className="text-slate-800">₹{r.sell_rate}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => openEditRate(r)}
                    className="p-1.5 text-slate-400 hover:text-teal-600 rounded"
                    title="Edit Rate"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Quick Exchange Logger */}
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
            <ArrowLeftRight className="w-4 h-4 text-teal-600" />
            Record Exchange Transaction
          </h2>

          <form onSubmit={handleRecordTx} className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTxType("BUY")}
                className={`py-2.5 rounded-lg font-semibold border transition ${
                  txType === "BUY"
                    ? "bg-teal-600 text-white border-teal-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                BUY Foreign Currency
              </button>
              <button
                type="button"
                onClick={() => setTxType("SELL")}
                className={`py-2.5 rounded-lg font-semibold border transition ${
                  txType === "SELL"
                    ? "bg-amber-600 text-white border-amber-600"
                    : "bg-white text-slate-700 border-slate-300"
                }`}
              >
                SELL Foreign Currency
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Currency
                </label>
                <select
                  value={txCurrency}
                  onChange={(e) => setTxCurrency(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {rates.map((r) => (
                    <option key={r.id} value={r.currency_code}>
                      {r.currency_code} ({r.currency_name})
                    </option>
                  ))}
                  {rates.length === 0 && <option value="OMR">OMR</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Foreign Amount *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="100"
                  value={foreignAmount}
                  onChange={(e) => setForeignAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Rate (₹) {selectedRateObj ? `(Board: ₹${txType === "BUY" ? selectedRateObj.buy_rate : selectedRateObj.sell_rate})` : ""}
                </label>
                <input
                  type="number"
                  step="0.0001"
                  placeholder={effectiveRate ? String(effectiveRate) : "Rate"}
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Customer Name (optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="ID / Passport Ref (optional)"
                value={customerIdRef}
                onChange={(e) => setCustomerIdRef(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as "Cash" | "UPI" | "Bank")
                }
                className="px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank Transfer</option>
              </select>
            </div>

            <div className="bg-slate-50 p-3.5 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs text-slate-500">INR Payable / Receivable</span>
                <p className="text-xl font-bold text-slate-900">
                  ₹{computedInr.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500">Est. Spread Profit</span>
                <p className="text-sm font-semibold text-emerald-700">
                  ₹{estimatedProfit.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingTx}
              className="w-full py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-semibold transition disabled:opacity-50"
            >
              {savingTx ? "Saving..." : `Record ${txType} Transaction`}
            </button>
          </form>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
          Recent Exchange Transactions
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Currency</th>
                <th className="px-4 py-3 text-right">Foreign Amt</th>
                <th className="px-4 py-3 text-right">Rate</th>
                <th className="px-4 py-3 text-right">INR Total</th>
                <th className="px-4 py-3">Customer / Mode</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {new Date(tx.created_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-xs font-semibold ${
                        tx.transaction_type === "BUY"
                          ? "bg-teal-50 text-teal-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {tx.transaction_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium">{tx.currency_code}</td>
                  <td className="px-4 py-3 text-right font-medium">
                    {Number(tx.foreign_amount).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    ₹{Number(tx.rate_applied)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    ₹{Number(tx.inr_amount).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {tx.customer_name || "Walk-in"} • {tx.payment_mode}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDeleteTx(tx.id)}
                      className="p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No exchange transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Rate Modal */}
      {isRateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">
                {editingRate ? `Edit ${editingRate.currency_code}` : "Add Currency Rate"}
              </h2>
              <button
                onClick={() => setIsRateModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRate} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Code (e.g. OMR) *
                  </label>
                  <input
                    required
                    disabled={Boolean(editingRate)}
                    value={rateForm.currency_code}
                    onChange={(e) =>
                      setRateForm({ ...rateForm, currency_code: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Name *
                  </label>
                  <input
                    required
                    placeholder="Omani Rial"
                    value={rateForm.currency_name}
                    onChange={(e) =>
                      setRateForm({ ...rateForm, currency_name: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Buy Rate (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={rateForm.buy_rate}
                    onChange={(e) =>
                      setRateForm({ ...rateForm, buy_rate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Sell Rate (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={rateForm.sell_rate}
                    onChange={(e) =>
                      setRateForm({ ...rateForm, sell_rate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="rate_public"
                  checked={rateForm.is_public}
                  onChange={(e) =>
                    setRateForm({ ...rateForm, is_public: e.target.checked })
                  }
                />
                <label htmlFor="rate_public" className="text-slate-700">
                  Show on public storefront
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsRateModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRate}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 disabled:opacity-50"
                >
                  {savingRate ? "Saving..." : "Save Rate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
