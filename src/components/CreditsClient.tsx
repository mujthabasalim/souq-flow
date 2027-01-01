"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import Pagination from "@/components/Pagination";
import { getISTDateString } from "@/lib/date";
import {
  CreditCard,
  Search,
  MessageCircle,
  CheckCircle2,
  X,
  IndianRupee,
} from "lucide-react";

type CreditInvoice = {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  total: number;
  paid_amount: number;
  credit_status: "PAID" | "PARTIAL" | "UNPAID";
  created_at: string;
  invoice_items?: Array<{ product_name: string; qty: number }>;
};

type CreditPayment = {
  id: string;
  shop_id: string;
  invoice_id: string;
  amount: number;
  payment_mode: "Cash" | "UPI" | "Card";
  notes: string | null;
  created_at: string;
};

const PAGE_SIZE = 20;

export default function CreditsClient({
  shopId,
  shopName,
  initialInvoices,
  initialPayments,
}: {
  shopId: string;
  shopName: string;
  initialInvoices: CreditInvoice[];
  initialPayments: CreditPayment[];
}) {
  const supabase = createClient();
  const router = useRouter();
  const { toast } = useFeedback();

  const [invoices, setInvoices] = useState<CreditInvoice[]>(initialInvoices);
  const [payments, setPayments] = useState<CreditPayment[]>(initialPayments);

  useEffect(() => setInvoices(initialInvoices), [initialInvoices]);
  useEffect(() => setPayments(initialPayments), [initialPayments]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"OPEN" | "PAID" | "ALL">("OPEN");
  const [page, setPage] = useState(1);

  // Record Payment modal
  const [payingInvoice, setPayingInvoice] = useState<CreditInvoice | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"Cash" | "UPI" | "Card">("Cash");
  const [payNotes, setPayNotes] = useState("");
  const [savingPay, setSavingPay] = useState(false);

  const todayStr = getISTDateString();

  const kpis = useMemo(() => {
    let totalDue = 0;
    let openCount = 0;
    for (const inv of invoices) {
      const due = Math.max(0, Number(inv.total) - Number(inv.paid_amount || 0));
      if (due > 0.01) {
        totalDue += due;
        openCount++;
      }
    }
    let collectedToday = 0;
    for (const p of payments) {
      if (getISTDateString(p.created_at) === todayStr) {
        collectedToday += Number(p.amount || 0);
      }
    }
    return { totalDue, openCount, collectedToday };
  }, [invoices, payments, todayStr]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return invoices.filter((inv) => {
      const due = Math.max(0, Number(inv.total) - Number(inv.paid_amount || 0));
      if (statusFilter === "OPEN" && due <= 0.01) return false;
      if (statusFilter === "PAID" && due > 0.01) return false;

      if (!q) return true;
      return (
        inv.invoice_number.toLowerCase().includes(q) ||
        (inv.customer_name || "").toLowerCase().includes(q) ||
        (inv.customer_phone || "").toLowerCase().includes(q)
      );
    });
  }, [invoices, search, statusFilter]);

  useEffect(() => setPage(1), [search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  function openPayModal(inv: CreditInvoice) {
    const due = Math.max(0, Number(inv.total) - Number(inv.paid_amount || 0));
    setPayingInvoice(inv);
    setPayAmount(String(due));
    setPayMode("Cash");
    setPayNotes("");
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payingInvoice) return;

    const due = Math.max(
      0,
      Number(payingInvoice.total) - Number(payingInvoice.paid_amount || 0)
    );
    const amt = Number(payAmount);
    if (!amt || amt <= 0 || amt > due + 0.01) {
      toast(`Enter an amount between ₹1 and ₹${due.toLocaleString("en-IN")}.`, "warning");
      return;
    }

    setSavingPay(true);

    const { data: payRow, error: payErr } = await supabase
      .from("credit_payments")
      .insert({
        shop_id: shopId,
        invoice_id: payingInvoice.id,
        amount: amt,
        payment_mode: payMode,
        notes: payNotes.trim() || null,
      })
      .select()
      .single();

    if (payErr || !payRow) {
      toast(payErr?.message || "Failed to record payment", "error");
      setSavingPay(false);
      return;
    }

    const newPaid = Number(payingInvoice.paid_amount || 0) + amt;
    const newRemaining = Math.max(0, Number(payingInvoice.total) - newPaid);
    const newStatus: "PAID" | "PARTIAL" | "UNPAID" =
      newRemaining <= 0.01 ? "PAID" : newPaid > 0 ? "PARTIAL" : "UNPAID";

    const { error: invErr } = await supabase
      .from("invoices")
      .update({ paid_amount: newPaid, credit_status: newStatus })
      .eq("id", payingInvoice.id);

    setSavingPay(false);
    if (invErr) {
      toast(invErr.message, "error");
      return;
    }

    setPayments((prev) => [payRow, ...prev]);
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === payingInvoice.id
          ? { ...inv, paid_amount: newPaid, credit_status: newStatus }
          : inv
      )
    );
    setPayingInvoice(null);
    toast(`Recorded ₹${amt.toLocaleString("en-IN")} (${payMode})!`, "success");
    router.refresh();
  }

  function sendReminder(inv: CreditInvoice) {
    const due = Math.max(0, Number(inv.total) - Number(inv.paid_amount || 0));
    const digits = (inv.customer_phone || "").replace(/[^0-9]/g, "");
    const msg = encodeURIComponent(
      `Hi ${inv.customer_name || "Customer"}, friendly reminder from ${shopName}.\n\nInvoice: ${inv.invoice_number}\nBalance Due: ₹${due.toLocaleString("en-IN")}\n\nThank you!`
    );
    const url = digits
      ? `https://wa.me/${digits}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, "_blank");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Credit Management</h1>
        <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
          Track unpaid / partial credit bills, record repayments, and send WhatsApp reminders.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-medium text-[#5d6560] dark:text-[#98a09b] uppercase">
            Total Outstanding Due
          </p>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            ₹{kpis.totalDue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-medium text-[#5d6560] dark:text-[#98a09b] uppercase">
            Open Credit Bills
          </p>
          <p className="text-2xl font-bold mt-1 tabular-nums">{kpis.openCount}</p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-medium text-[#5d6560] dark:text-[#98a09b] uppercase">
            Collected Today
          </p>
          <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
            ₹{kpis.collectedToday.toLocaleString("en-IN")}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b] absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search customer name, phone, or invoice #..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "OPEN" | "PAID" | "ALL")}
          className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
        >
          <option value="OPEN">Unpaid &amp; Partial</option>
          <option value="PAID">Settled (Paid)</option>
          <option value="ALL">All Credit Bills</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#f7f5f0] dark:bg-[#0e1110] border-b border-[#e3dfd5] dark:border-[#2a302c] text-[#5d6560] dark:text-[#98a09b] font-medium">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3 text-right">Bill Total</th>
                <th className="px-4 py-3 text-right">Paid</th>
                <th className="px-4 py-3 text-right">Balance Due</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#5d6560] dark:text-[#98a09b]">
                    <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    No credit bills found.
                  </td>
                </tr>
              ) : (
                paginated.map((inv) => {
                  const due = Math.max(0, Number(inv.total) - Number(inv.paid_amount || 0));
                  return (
                    <tr key={inv.id} className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#0e1110]/50">
                      <td className="px-4 py-3 text-xs text-[#5d6560] dark:text-[#98a09b]">
                        {new Date(inv.created_at).toLocaleDateString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium">{inv.customer_name || "Customer"}</div>
                        {inv.customer_phone && (
                          <div className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                            {inv.customer_phone}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{inv.invoice_number}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        ₹{Number(inv.total).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                        ₹{Number(inv.paid_amount || 0).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-rose-600 dark:text-rose-400">
                        ₹{due.toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                            inv.credit_status === "PAID"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : inv.credit_status === "PARTIAL"
                              ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                          }`}
                        >
                          {inv.credit_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {due > 0.01 && (
                            <>
                              <button
                                onClick={() => openPayModal(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:text-[#0e1110] text-white text-xs font-semibold"
                              >
                                <IndianRupee className="w-3 h-3" />
                                Collect
                              </button>
                              <button
                                onClick={() => sendReminder(inv)}
                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg"
                                title="Send WhatsApp Reminder"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Record Payment Modal */}
      {payingInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#161a18] rounded-2xl w-full max-w-sm p-6 space-y-4 border border-[#e3dfd5] dark:border-[#2a302c]">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Collect Credit Payment</h3>
              <button
                onClick={() => setPayingInvoice(null)}
                className="p-1 text-[#5d6560] hover:text-[#161917]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#5d6560] dark:text-[#98a09b]">
              {payingInvoice.customer_name || "Customer"} • {payingInvoice.invoice_number}
            </p>
            <form onSubmit={handleRecordPayment} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Payment Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as "Cash" | "UPI" | "Card")}
                  className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Card">Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Notes (optional)</label>
                <input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Optional reference..."
                  className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                />
              </div>
              <button
                type="submit"
                disabled={savingPay}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:text-[#0e1110] text-white font-semibold disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {savingPay ? "Saving..." : "Save Payment"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
