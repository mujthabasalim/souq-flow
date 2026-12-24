"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import Pagination from "@/components/Pagination";
import { getISTDateString } from "@/lib/date";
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

const TX_PAGE_SIZE = 20;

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
  const router = useRouter();
  const { toast, confirm } = useFeedback();

  const [rates, setRates] = useState<ExchangeRate[]>(initialRates);
  const [transactions, setTransactions] =
    useState<ExchangeTx[]>(initialTransactions);

  useEffect(() => {
    setRates(initialRates);
  }, [initialRates]);

  useEffect(() => {
    setTransactions(initialTransactions);
  }, [initialTransactions]);

  const [txPage, setTxPage] = useState(1);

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
  const [txCurrency, setTxCurrency] = useState(
    initialRates[0]?.currency_code || "OMR"
  );
  const [foreignAmount, setForeignAmount] = useState("");
  const [customRate, setCustomRate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerIdRef, setCustomerIdRef] = useState("");
  const [paymentMode, setPaymentMode] = useState<"Cash" | "UPI" | "Bank">(
    "Cash"
  );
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

  const estimatedProfit = useMemo(() => {
    if (!selectedRateObj || !foreignAmount) return 0;
    const mid =
      (Number(selectedRateObj.buy_rate) + Number(selectedRateObj.sell_rate)) /
      2;
    const amt = Number(foreignAmount || 0);
    if (txType === "BUY") {
      return Math.max(0, (mid - effectiveRate) * amt);
    }
    return Math.max(0, (effectiveRate - mid) * amt);
  }, [selectedRateObj, foreignAmount, effectiveRate, txType]);

  const summary = useMemo(() => {
    const today = getISTDateString();
    let todayVolume = 0;
    let todayProfit = 0;
    const drawer: Record<string, number> = {};

    for (const tx of transactions) {
      const amt = Number(tx.foreign_amount || 0);
      const inr = Number(tx.inr_amount || 0);
      if (getISTDateString(tx.created_at) === today) {
        todayVolume += inr;
        todayProfit += Number(tx.profit_inr || 0);
      }
      drawer[tx.currency_code] =
        (drawer[tx.currency_code] || 0) +
        (tx.transaction_type === "BUY" ? amt : -amt);
    }

    return { todayVolume, todayProfit, drawer };
  }, [transactions]);

  const txTotalPages = Math.max(
    1,
    Math.ceil(transactions.length / TX_PAGE_SIZE)
  );
  const paginatedTx = useMemo(() => {
    const start = (txPage - 1) * TX_PAGE_SIZE;
    return transactions.slice(start, start + TX_PAGE_SIZE);
  }, [transactions, txPage]);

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
      toast(error.message, "error");
    } else if (data) {
      setRates((prev) => {
        const exists = prev.some((r) => r.currency_code === data.currency_code);
        if (exists) {
          return prev.map((r) =>
            r.currency_code === data.currency_code ? data : r
          );
        }
        return [...prev, data].sort((a, b) =>
          a.currency_code.localeCompare(b.currency_code)
        );
      });
      if (!txCurrency) setTxCurrency(data.currency_code);
      setIsRateModalOpen(false);
      toast(`Rate for ${data.currency_code} saved!`, "success");
      router.refresh();
    }
    setSavingRate(false);
  }

  async function handleRecordTx(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(foreignAmount);
    if (!amt || amt <= 0 || effectiveRate <= 0) {
      toast("Please enter a valid amount and rate.", "warning");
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
      toast(error.message, "error");
    } else if (data) {
      setTransactions((prev) => [data, ...prev]);
      setForeignAmount("");
      setCustomRate("");
      setCustomerName("");
      setCustomerIdRef("");
      setNotes("");
      toast(`${txType} ${amt} ${txCurrency} recorded!`, "success");
      router.refresh();
    }
    setSavingTx(false);
  }

  async function handleDeleteTx(tx: ExchangeTx) {
    const ok = await confirm({
      title: "Delete Exchange Transaction",
      message: `Delete ${tx.transaction_type} ${tx.foreign_amount} ${tx.currency_code} (₹${Number(tx.inr_amount).toLocaleString("en-IN")})?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    const { error } = await supabase
      .from("exchange_transactions")
      .delete()
      .eq("id", tx.id);
    if (!error) {
      setTransactions((prev) => prev.filter((t) => t.id !== tx.id));
      toast("Transaction deleted.", "success");
      router.refresh();
    } else {
      toast(error.message, "error");
    }
  }

  const inputClass =
    "w-full px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Money Exchange
          </h1>
          <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
            Manage daily buy/sell rates, record exchanges, and track currency
            balances.
          </p>
        </div>
        <button
          onClick={openAddRate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" />
          Add / Update Currency
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider">
            Today&apos;s Volume (INR)
          </p>
          <p className="text-2xl font-bold mt-1.5 tabular-nums">
            ₹
            {summary.todayVolume.toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Today&apos;s Est. Spread Profit
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
            ₹
            {summary.todayProfit.toLocaleString("en-IN", {
              maximumFractionDigits: 2,
            })}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-[#0f5c4d] dark:text-[#2ca58d]" />
            Foreign Currency Drawer
          </p>
          <div className="flex flex-wrap gap-2 mt-2">
            {Object.keys(summary.drawer).length === 0 ? (
              <span className="text-sm text-[#5d6560] dark:text-[#98a09b]">
                No balances yet
              </span>
            ) : (
              Object.entries(summary.drawer).map(([code, bal]) => (
                <span
                  key={code}
                  className="px-2.5 py-1 rounded-lg bg-[#efece4] dark:bg-[#1e2320] text-xs font-semibold tabular-nums"
                >
                  {code}:{" "}
                  {bal.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Exchange Rate Board */}
        <div className="lg:col-span-5 bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-5 space-y-4 h-fit">
          <h2 className="font-semibold">Today&apos;s Exchange Rates</h2>
          {rates.length === 0 ? (
            <p className="text-sm text-[#5d6560] dark:text-[#98a09b] py-6 text-center">
              No currencies configured yet. Click &ldquo;Add / Update
              Currency&rdquo; to add OMR, AED, USD, etc.
            </p>
          ) : (
            <div className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
              {rates.map((r) => (
                <div
                  key={r.id}
                  className="py-3 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">
                        {r.currency_code}
                      </span>
                      <span className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                        {r.currency_name}
                      </span>
                      {r.is_public && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#0f5c4d]/10 dark:bg-[#2ca58d]/15 text-[#0f5c4d] dark:text-[#2ca58d] font-semibold">
                          Public
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-1 tabular-nums">
                      Buy:{" "}
                      <strong className="text-[#161917] dark:text-[#f2efe9]">
                        ₹{r.buy_rate}
                      </strong>{" "}
                      • Sell:{" "}
                      <strong className="text-[#161917] dark:text-[#f2efe9]">
                        ₹{r.sell_rate}
                      </strong>
                    </p>
                  </div>
                  <button
                    onClick={() => openEditRate(r)}
                    className="p-2 text-[#5d6560] dark:text-[#98a09b] hover:text-[#0f5c4d] dark:hover:text-[#2ca58d] rounded-lg hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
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
        <div className="lg:col-span-7 bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-5">
          <h2 className="font-semibold flex items-center gap-2 mb-4">
            <ArrowLeftRight className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
            Record Exchange Transaction
          </h2>

          <form onSubmit={handleRecordTx} className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTxType("BUY")}
                className={`py-2.5 rounded-xl font-semibold border transition-colors ${
                  txType === "BUY"
                    ? "bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110] border-[#0f5c4d] dark:border-[#2ca58d]"
                    : "bg-white dark:bg-[#0e1110] text-[#5d6560] dark:text-[#98a09b] border-[#e3dfd5] dark:border-[#2a302c]"
                }`}
              >
                BUY Foreign Currency
              </button>
              <button
                type="button"
                onClick={() => setTxType("SELL")}
                className={`py-2.5 rounded-xl font-semibold border transition-colors ${
                  txType === "SELL"
                    ? "bg-[#b87a1e] dark:bg-[#d99b38] text-white dark:text-[#0e1110] border-[#b87a1e] dark:border-[#d99b38]"
                    : "bg-white dark:bg-[#0e1110] text-[#5d6560] dark:text-[#98a09b] border-[#e3dfd5] dark:border-[#2a302c]"
                }`}
              >
                SELL Foreign Currency
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                  Currency
                </label>
                <select
                  value={txCurrency}
                  onChange={(e) => setTxCurrency(e.target.value)}
                  className={inputClass}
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
                <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                  Foreign Amount *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="100"
                  value={foreignAmount}
                  onChange={(e) => setForeignAmount(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                  Rate (₹){" "}
                  {selectedRateObj
                    ? `(Board: ₹${txType === "BUY" ? selectedRateObj.buy_rate : selectedRateObj.sell_rate})`
                    : ""}
                </label>
                <input
                  type="number"
                  step="0.0001"
                  placeholder={effectiveRate ? String(effectiveRate) : "Rate"}
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                  className={`${inputClass} tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Customer Name (optional)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className={inputClass}
              />
              <input
                type="text"
                placeholder="ID / Passport Ref (optional)"
                value={customerIdRef}
                onChange={(e) => setCustomerIdRef(e.target.value)}
                className={inputClass}
              />
              <select
                value={paymentMode}
                onChange={(e) =>
                  setPaymentMode(e.target.value as "Cash" | "UPI" | "Bank")
                }
                className={inputClass}
              >
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank">Bank Transfer</option>
              </select>
            </div>

            <div className="bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c] p-4 rounded-xl flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <div>
                <span className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                  INR Payable / Receivable
                </span>
                <p className="text-xl font-bold">
                  ₹
                  {computedInr.toLocaleString("en-IN", {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
              <div className="text-right">
                <span className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                  Est. Spread Profit
                </span>
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  ₹
                  {estimatedProfit.toLocaleString("en-IN", {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingTx}
              className="w-full py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold transition-colors disabled:opacity-50"
            >
              {savingTx ? "Saving..." : `Record ${txType} Transaction`}
            </button>
          </form>
        </div>
      </div>

      {/* Transaction Ledger */}
      <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#e3dfd5] dark:border-[#2a302c] font-semibold text-sm">
          Recent Exchange Transactions
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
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
            <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
              {paginatedTx.map((tx) => (
                <tr
                  key={tx.id}
                  className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                >
                  <td className="px-4 py-3 text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                    {new Date(tx.created_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                        tx.transaction_type === "BUY"
                          ? "bg-[#0f5c4d]/10 dark:bg-[#2ca58d]/15 text-[#0f5c4d] dark:text-[#2ca58d]"
                          : "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                      }`}
                    >
                      {tx.transaction_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono font-medium">
                    {tx.currency_code}
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {Number(tx.foreign_amount).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-right text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                    ₹{Number(tx.rate_applied)}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">
                    ₹
                    {Number(tx.inr_amount).toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#5d6560] dark:text-[#98a09b]">
                    {tx.customer_name || "Walk-in"} • {tx.payment_mode}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleDeleteTx(tx)}
                      className="p-1.5 text-[#5d6560] dark:text-[#98a09b] hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-[#5d6560] dark:text-[#98a09b]"
                  >
                    No exchange transactions recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={txPage}
          totalPages={txTotalPages}
          totalItems={transactions.length}
          pageSize={TX_PAGE_SIZE}
          onPageChange={setTxPage}
        />
      </div>

      {/* Add/Edit Rate Modal */}
      {isRateModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsRateModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-md p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">
                {editingRate
                  ? `Edit ${editingRate.currency_code}`
                  : "Add Currency Rate"}
              </h2>
              <button
                onClick={() => setIsRateModalOpen(false)}
                className="p-1 text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRate} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Code (e.g. OMR) *
                  </label>
                  <input
                    required
                    disabled={Boolean(editingRate)}
                    value={rateForm.currency_code}
                    onChange={(e) =>
                      setRateForm({
                        ...rateForm,
                        currency_code: e.target.value,
                      })
                    }
                    className={`${inputClass} uppercase font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Name *
                  </label>
                  <input
                    required
                    placeholder="Omani Rial"
                    value={rateForm.currency_name}
                    onChange={(e) =>
                      setRateForm({
                        ...rateForm,
                        currency_name: e.target.value,
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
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
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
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
                    className={`${inputClass} tabular-nums`}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  id="rate_public"
                  checked={rateForm.is_public}
                  onChange={(e) =>
                    setRateForm({ ...rateForm, is_public: e.target.checked })
                  }
                  className="accent-[#0f5c4d] dark:accent-[#2ca58d]"
                />
                <span>Show on public storefront</span>
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsRateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRate}
                  className="px-4 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold disabled:opacity-50"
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
