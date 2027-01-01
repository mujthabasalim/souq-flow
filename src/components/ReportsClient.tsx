"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import Pagination from "@/components/Pagination";
import OwnerDaySheet from "@/components/OwnerDaySheet";
import { getISTDateString } from "@/lib/date";
import {
  MessageCircle,
  Calendar,
  TrendingUp,
  Package,
  Receipt,
  Wallet,
  Plus,
  Trash2,
  Lock,
  Download,
  Printer,
  History,
  Search,
  LayoutDashboard,
  ShoppingBag,
  ArrowDownCircle,
} from "lucide-react";

type Shop = {
  id: string;
  name: string;
  report_whatsapp_numbers?: string | null;
};

type InvoiceItem = {
  id?: string;
  sku: string;
  product_name: string;
  qty: number;
  unit?: string;
  unit_price?: number;
  cost_price?: number | null;
  total_price: number;
};

type Invoice = {
  id: string;
  invoice_number: string;
  subtotal: number;
  discount: number;
  total: number;
  payment_mode: string;
  payment_details?: { cash?: number; upi?: number; card?: number; credit?: number } | null;
  status?: "COMPLETED" | "VOIDED";
  created_at: string;
  invoice_items?: InvoiceItem[];
};

type ExchangeTx = {
  id: string;
  transaction_type: "BUY" | "SELL";
  currency_code: string;
  foreign_amount: number;
  inr_amount: number;
  profit_inr: number | null;
  payment_mode: "Cash" | "UPI" | "Bank";
  created_at: string;
};

type ProductSummary = {
  id: string;
  sku: string;
  name: string;
  qty: number | null;
  low_stock_threshold: number;
  needs_audit: boolean;
};

type CashMovement = {
  id: string;
  shop_id: string;
  movement_type: "STOCK_PURCHASE" | "EXPENSE" | "WITHDRAWAL" | "DEPOSIT";
  payment_mode: "Cash" | "UPI" | "Bank";
  amount: number;
  description: string;
  created_at: string;
};

type DailyRegister = {
  id: string;
  shop_id: string;
  register_date: string;
  opening_balance: number;
  closing_balance: number | null;
  closed_at: string | null;
};

type RangePreset = "daily" | "weekly" | "monthly" | "yearly" | "custom";
type ReportTab = "overview" | "sales" | "expenses" | "closing";

const MOVEMENT_LABELS: Record<CashMovement["movement_type"], string> = {
  STOCK_PURCHASE: "Stock Purchase",
  EXPENSE: "Shop Expense",
  WITHDRAWAL: "Owner Withdrawal",
  DEPOSIT: "Cash Deposit",
};

const SALES_PAGE_SIZE = 25;

export default function ReportsClient({
  shop,
  invoices,
  exchangeTxs,
  products,
  initialMovements,
  initialRegisters,
  creditPayments = [],
}: {
  shop: Shop;
  invoices: Invoice[];
  exchangeTxs: ExchangeTx[];
  products: ProductSummary[];
  initialMovements: CashMovement[];
  initialRegisters: DailyRegister[];
  creditPayments?: Array<{ id: string; amount: number; payment_mode: string; created_at: string }>;
}) {
  const supabase = createClient();
  const router = useRouter();
  const { toast, confirm } = useFeedback();

  const todayStr = getISTDateString();
  const [activeTab, setActiveTab] = useState<ReportTab>("overview");
  const [preset, setPreset] = useState<RangePreset>("daily");
  const [customFrom, setCustomFrom] = useState(todayStr);
  const [customTo, setCustomTo] = useState(todayStr);

  // Sales tab filters & pagination
  const [salesSearch, setSalesSearch] = useState("");
  const [salesPaymentFilter, setSalesPaymentFilter] = useState("ALL");
  const [salesPage, setSalesPage] = useState(1);
  const [showOwnerSheet, setShowOwnerSheet] = useState(false);

  const [movements, setMovements] = useState<CashMovement[]>(initialMovements);
  const [registers, setRegisters] = useState<DailyRegister[]>(initialRegisters);

  useEffect(() => setMovements(initialMovements), [initialMovements]);
  useEffect(() => setRegisters(initialRegisters), [initialRegisters]);

  // Today's register state
  const todayRegister = useMemo(
    () => registers.find((r) => r.register_date === todayStr),
    [registers, todayStr]
  );
  const previousRegister = useMemo(
    () => registers.find((r) => r.register_date < todayStr && r.closing_balance !== null),
    [registers, todayStr]
  );

  const [openingInput, setOpeningInput] = useState<string>(() => {
    if (todayRegister) return String(todayRegister.opening_balance);
    if (previousRegister && previousRegister.closing_balance !== null) {
      return String(previousRegister.closing_balance);
    }
    return "0";
  });
  const [closingDay, setClosingDay] = useState(false);

  // New movement form
  const [movType, setMovType] = useState<CashMovement["movement_type"]>("STOCK_PURCHASE");
  const [movMode, setMovMode] = useState<CashMovement["payment_mode"]>("Cash");
  const [movAmount, setMovAmount] = useState("");
  const [movDesc, setMovDesc] = useState("");
  const [savingMov, setSavingMov] = useState(false);

  const dateBounds = useMemo(() => {
    const now = new Date();
    let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (preset === "weekly") {
      const day = now.getDay();
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day, 0, 0, 0);
    } else if (preset === "monthly") {
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0);
    } else if (preset === "yearly") {
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0);
    } else if (preset === "custom") {
      start = new Date(`${customFrom}T00:00:00`);
      end = new Date(`${customTo}T23:59:59`);
    }

    return { start, end };
  }, [preset, customFrom, customTo]);

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((inv) => {
        if (inv.status === "VOIDED") return false;
        const d = new Date(inv.created_at);
        return d >= dateBounds.start && d <= dateBounds.end;
      }),
    [invoices, dateBounds]
  );

  const filteredExchange = useMemo(
    () =>
      exchangeTxs.filter((tx) => {
        const d = new Date(tx.created_at);
        return d >= dateBounds.start && d <= dateBounds.end;
      }),
    [exchangeTxs, dateBounds]
  );

  const filteredMovements = useMemo(
    () =>
      movements.filter((m) => {
        const d = new Date(m.created_at);
        return d >= dateBounds.start && d <= dateBounds.end;
      }),
    [movements, dateBounds]
  );

  // Itemized sales rows for Sales Report tab
  const itemizedSales = useMemo(() => {
    const q = salesSearch.toLowerCase();
    const rows: Array<{
      key: string;
      createdAt: string;
      invoiceNumber: string;
      sku: string;
      productName: string;
      qty: number;
      unit: string;
      totalPrice: number;
      paymentMode: string;
      paymentDetails?: { cash?: number; upi?: number; card?: number } | null;
    }> = [];

    for (const inv of filteredInvoices) {
      if (salesPaymentFilter !== "ALL" && inv.payment_mode !== salesPaymentFilter) {
        continue;
      }
      for (let i = 0; i < (inv.invoice_items || []).length; i++) {
        const item = inv.invoice_items![i];
        if (
          q &&
          !item.product_name.toLowerCase().includes(q) &&
          !item.sku.toLowerCase().includes(q) &&
          !inv.invoice_number.toLowerCase().includes(q)
        ) {
          continue;
        }
        rows.push({
          key: `${inv.id}-${item.id || i}`,
          createdAt: inv.created_at,
          invoiceNumber: inv.invoice_number,
          sku: item.sku,
          productName: item.product_name,
          qty: Number(item.qty || 0),
          unit: item.unit || "nos",
          totalPrice: Number(item.total_price || 0),
          paymentMode: inv.payment_mode,
          paymentDetails: inv.payment_details,
        });
      }
    }
    return rows;
  }, [filteredInvoices, salesSearch, salesPaymentFilter]);

  useEffect(() => {
    setSalesPage(1);
  }, [salesSearch, salesPaymentFilter, preset, customFrom, customTo]);

  const salesTotalPages = Math.max(1, Math.ceil(itemizedSales.length / SALES_PAGE_SIZE));
  const paginatedSales = useMemo(() => {
    const start = (salesPage - 1) * SALES_PAGE_SIZE;
    return itemizedSales.slice(start, start + SALES_PAGE_SIZE);
  }, [itemizedSales, salesPage]);

  // Today's exact cash drawer calculation
  const todayDrawer = useMemo(() => {
    const opening = Number(openingInput || 0);
    let cashSales = 0;
    for (const inv of invoices) {
      if (inv.status === "VOIDED") continue;
      if (getISTDateString(inv.created_at) !== todayStr) continue;
      if (inv.payment_mode === "Cash") cashSales += Number(inv.total || 0);
      else if (inv.payment_mode === "Mixed" && inv.payment_details) {
        cashSales += Number(inv.payment_details.cash || 0);
      }
    }

    let exchCashIn = 0;
    let exchCashOut = 0;
    for (const tx of exchangeTxs) {
      if (getISTDateString(tx.created_at) !== todayStr) continue;
      if (tx.payment_mode !== "Cash") continue;
      if (tx.transaction_type === "SELL") exchCashIn += Number(tx.inr_amount || 0);
      else exchCashOut += Number(tx.inr_amount || 0);
    }

    let cashOutflows = 0;
    let cashDeposits = 0;
    for (const m of movements) {
      if (getISTDateString(m.created_at) !== todayStr) continue;
      if (m.payment_mode !== "Cash") continue;
      if (m.movement_type === "DEPOSIT") cashDeposits += Number(m.amount || 0);
      else cashOutflows += Number(m.amount || 0);
    }

    let creditCashCollected = 0;
    for (const cp of creditPayments) {
      if (getISTDateString(cp.created_at) !== todayStr) continue;
      if (cp.payment_mode === "Cash") creditCashCollected += Number(cp.amount || 0);
    }

    const expectedClosing =
      opening +
      cashSales +
      creditCashCollected +
      exchCashIn +
      cashDeposits -
      exchCashOut -
      cashOutflows;

    return {
      opening,
      cashSales,
      creditCashCollected,
      exchCashIn,
      exchCashOut,
      cashDeposits,
      cashOutflows,
      expectedClosing,
    };
  }, [openingInput, invoices, exchangeTxs, movements, creditPayments, todayStr]);

  const report = useMemo(() => {
    let totalSales = 0;
    let totalDiscount = 0;
    let totalCost = 0;
    let hasCostData = false;
    let cashTotal = 0;
    let upiTotal = 0;
    let cardTotal = 0;
    let creditTotal = 0;

    const itemMap: Record<string, { name: string; qty: number; revenue: number }> = {};

    for (const inv of filteredInvoices) {
      const total = Number(inv.total || 0);
      totalSales += total;
      totalDiscount += Number(inv.discount || 0);

      if (inv.payment_mode === "Cash") cashTotal += total;
      else if (inv.payment_mode === "UPI") upiTotal += total;
      else if (inv.payment_mode === "Card") cardTotal += total;
      else if (inv.payment_mode === "Credit") creditTotal += total;
      else if (inv.payment_mode === "Mixed" && inv.payment_details) {
        cashTotal += Number(inv.payment_details.cash || 0);
        upiTotal += Number(inv.payment_details.upi || 0);
        cardTotal += Number(inv.payment_details.card || 0);
        creditTotal += Number(inv.payment_details.credit || 0);
      }

      for (const item of inv.invoice_items || []) {
        if (!itemMap[item.sku]) {
          itemMap[item.sku] = { name: item.product_name, qty: 0, revenue: 0 };
        }
        itemMap[item.sku].qty += Number(item.qty || 0);
        itemMap[item.sku].revenue += Number(item.total_price || 0);
        if (item.cost_price !== null && item.cost_price !== undefined) {
          hasCostData = true;
          totalCost += Number(item.cost_price) * Number(item.qty || 0);
        }
      }
    }

    const grossProfit = hasCostData ? totalSales - totalCost : null;

    const topProducts = Object.entries(itemMap)
      .map(([sku, val]) => ({ sku, ...val }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    let exchangeVolume = 0;
    let exchangeProfit = 0;
    for (const tx of filteredExchange) {
      exchangeVolume += Number(tx.inr_amount || 0);
      exchangeProfit += Number(tx.profit_inr || 0);
    }

    let totalPurchasesAndExpenses = 0;
    for (const m of filteredMovements) {
      if (m.movement_type === "STOCK_PURCHASE" || m.movement_type === "EXPENSE") {
        totalPurchasesAndExpenses += Number(m.amount || 0);
      }
    }

    const lowStockCount = products.filter(
      (p) => p.qty !== null && p.qty > 0 && p.qty <= p.low_stock_threshold
    ).length;
    const outOfStockCount = products.filter((p) => p.qty !== null && p.qty <= 0).length;
    const needsAuditCount = products.filter((p) => p.needs_audit).length;

    return {
      totalSales,
      totalDiscount,
      grossProfit,
      billCount: filteredInvoices.length,
      cashTotal,
      upiTotal,
      cardTotal,
      creditTotal,
      topProducts,
      exchangeVolume,
      exchangeProfit,
      exchangeCount: filteredExchange.length,
      totalPurchasesAndExpenses,
      lowStockCount,
      outOfStockCount,
      needsAuditCount,
    };
  }, [filteredInvoices, filteredExchange, filteredMovements, products]);

  async function handleAddMovement(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(movAmount);
    if (!amt || amt <= 0) {
      toast("Enter a valid amount.", "warning");
      return;
    }

    setSavingMov(true);
    const { data, error } = await supabase
      .from("cash_movements")
      .insert({
        shop_id: shop.id,
        movement_type: movType,
        payment_mode: movMode,
        amount: amt,
        description: movDesc.trim(),
      })
      .select()
      .single();

    setSavingMov(false);
    if (error) {
      toast(error.message, "error");
    } else if (data) {
      setMovements((prev) => [data, ...prev]);
      setMovAmount("");
      setMovDesc("");
      toast(`${MOVEMENT_LABELS[movType]} recorded!`, "success");
      router.refresh();
    }
  }

  async function handleDeleteMovement(m: CashMovement) {
    const ok = await confirm({
      title: "Delete Entry",
      message: `Delete "${m.description}" (₹${Number(m.amount).toLocaleString("en-IN")})?`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    const { error } = await supabase.from("cash_movements").delete().eq("id", m.id);
    if (!error) {
      setMovements((prev) => prev.filter((item) => item.id !== m.id));
      toast("Entry deleted.", "success");
      router.refresh();
    } else {
      toast(error.message, "error");
    }
  }

  async function handleCloseDay() {
    const ok = await confirm({
      title: "Close Today's Cash Register",
      message: `Save today's closing cash balance as ₹${todayDrawer.expectedClosing.toLocaleString("en-IN")}? Tomorrow's opening balance will carry this forward.`,
      confirmText: "Close Day",
    });
    if (!ok) return;

    setClosingDay(true);
    const { data, error } = await supabase
      .from("daily_registers")
      .upsert(
        {
          shop_id: shop.id,
          register_date: todayStr,
          opening_balance: todayDrawer.opening,
          closing_balance: todayDrawer.expectedClosing,
          closed_at: new Date().toISOString(),
        },
        { onConflict: "shop_id,register_date" }
      )
      .select()
      .single();

    setClosingDay(false);
    if (error) {
      toast(error.message, "error");
    } else if (data) {
      setRegisters((prev) => {
        const exists = prev.some((r) => r.register_date === todayStr);
        if (exists) {
          return prev.map((r) => (r.register_date === todayStr ? data : r));
        }
        return [data, ...prev];
      });
      toast("Day closed and closing balance saved!", "success");
      router.refresh();
    }
  }

  const recipients = useMemo(() => {
    return (shop.report_whatsapp_numbers || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }, [shop.report_whatsapp_numbers]);

  function buildReportMessage() {
    const labelMap: Record<RangePreset, string> = {
      daily: `Daily Ledger — ${todayStr}`,
      weekly: "Weekly Ledger",
      monthly: "Monthly Ledger",
      yearly: "Yearly Ledger",
      custom: `Ledger (${customFrom} to ${customTo})`,
    };

    const invLines = filteredInvoices.slice(0, 30).map((inv) => {
      const itemsText = (inv.invoice_items || [])
        .map((it) => `${it.product_name}${Number(it.qty) > 1 ? ` ×${it.qty}` : ""}`)
        .join(", ");
      const discText =
        Number(inv.discount || 0) > 0
          ? ` [Disc -₹${Number(inv.discount).toLocaleString("en-IN")}]`
          : "";
      return `• ${inv.invoice_number}: ${itemsText || "Items"} — ₹${Number(
        inv.total
      ).toLocaleString("en-IN")} (${inv.payment_mode})${discText}`;
    });
    if (filteredInvoices.length > 30) {
      invLines.push(`...and ${filteredInvoices.length - 30} more invoices`);
    }

    return (
      `*${shop.name} — ${labelMap[preset]}*\n\n` +
      (invLines.length > 0 ? `${invLines.join("\n")}\n\n` : "No invoices.\n\n") +
      `*Day Sales Total (Before OB): ₹${report.totalSales.toLocaleString("en-IN")}*\n` +
      `(Cash: ₹${report.cashTotal.toLocaleString("en-IN")} | UPI: ₹${report.upiTotal.toLocaleString("en-IN")} | Card: ₹${report.cardTotal.toLocaleString("en-IN")}${
        report.creditTotal > 0 ? ` | Credit: ₹${report.creditTotal.toLocaleString("en-IN")}` : ""
      })\n\n` +
      `OB (Opening Balance): ₹${todayDrawer.opening.toLocaleString("en-IN")}\n` +
      (todayDrawer.creditCashCollected > 0
        ? `Credit Cash Collected: +₹${todayDrawer.creditCashCollected.toLocaleString("en-IN")}\n`
        : "") +
      (todayDrawer.cashOutflows > 0
        ? `Cash Outflows: -₹${todayDrawer.cashOutflows.toLocaleString("en-IN")}\n`
        : "") +
      `*Closing Cash in Hand: ₹${todayDrawer.expectedClosing.toLocaleString("en-IN")}*`
    );
  }

  function sendWhatsAppReport(phone?: string) {
    const msg = encodeURIComponent(buildReportMessage());
    const digits = (phone || "").replace(/[^0-9]/g, "");
    const url = digits
      ? `https://wa.me/${digits}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, "_blank");
  }

  function viewClosedDay(dateStr: string) {
    setPreset("custom");
    setCustomFrom(dateStr);
    setCustomTo(dateStr);
    setActiveTab("sales");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const tabs: Array<{ id: ReportTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Overview & Cash Register", icon: LayoutDashboard },
    { id: "sales", label: "Sales Report (Itemized)", icon: ShoppingBag },
    { id: "expenses", label: "Purchases & Expenses", icon: ArrowDownCircle },
    { id: "closing", label: "Daily Closing History", icon: History },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Range Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Reports &amp; Cash Book
          </h1>
          <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
            Sales breakdown, cash register carry-forward, and daily closing
            history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 print:hidden">
          {(
            ["daily", "weekly", "monthly", "yearly", "custom"] as RangePreset[]
          ).map((p) => (
            <button
              key={p}
              onClick={() => setPreset(p)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors ${
                preset === p
                  ? "bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110]"
                  : "bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {preset === "custom" && (
        <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] flex flex-wrap items-center gap-3 text-sm print:hidden">
          <Calendar className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b]" />
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
          />
          <span className="text-[#5d6560] dark:text-[#98a09b]">to</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
          />
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="border-b border-[#e3dfd5] dark:border-[#2a302c] flex overflow-x-auto gap-1 print:hidden">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
                active
                  ? "border-[#0f5c4d] dark:border-[#2ca58d] text-[#0f5c4d] dark:text-[#2ca58d]"
                  : "border-transparent text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW & CASH REGISTER */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          {/* Export & Share Bar */}
          <div className="bg-[#efece4]/80 dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
            <div>
              <p className="font-semibold text-sm">Export &amp; Share Report</p>
              <p className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                Download a crisp PNG card to attach on WhatsApp, save as PDF, or
                send a quick text summary.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setShowOwnerSheet(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#161917] dark:bg-[#f2efe9] hover:opacity-90 text-white dark:text-[#0e1110] text-xs font-semibold transition-opacity"
              >
                <Download className="w-3.5 h-3.5" />
                Owner Day Sheet (2x PNG / PDF)
              </button>
              {recipients.length > 0 ? (
                recipients.map((num) => (
                  <button
                    key={num}
                    onClick={() => sendWhatsAppReport(num)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-xs font-semibold transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp ({num})
                  </button>
                ))
              ) : (
                <button
                  onClick={() => sendWhatsAppReport()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp Text
                </button>
              )}
            </div>
          </div>

          {/* Today's Cash Register */}
          <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-semibold flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
                  Today&apos;s Cash Register ({todayStr})
                </h2>
                <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-0.5">
                  {previousRegister
                    ? `Carried forward from ${previousRegister.register_date}: ₹${Number(
                        previousRegister.closing_balance
                      ).toLocaleString("en-IN")}`
                    : "Enter today's starting cash in drawer."}
                </p>
              </div>
              <button
                onClick={handleCloseDay}
                disabled={closingDay}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#161917] dark:bg-[#f2efe9] hover:opacity-90 text-white dark:text-[#0e1110] text-xs font-semibold transition-opacity disabled:opacity-50 print:hidden"
              >
                <Lock className="w-3.5 h-3.5" />
                {todayRegister?.closed_at
                  ? "Update Closed Day"
                  : "Close Day & Save Balance"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-sm tabular-nums">
              <div className="p-3.5 rounded-xl bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c]">
                <label className="block text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                  Opening Cash (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={openingInput}
                  onChange={(e) => setOpeningInput(e.target.value)}
                  className="w-full px-2.5 py-1 border border-[#e3dfd5] dark:border-[#2a302c] rounded-lg bg-white dark:bg-[#161a18] font-bold"
                />
              </div>
              <div className="p-3.5 rounded-xl bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c]">
                <p className="text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b]">
                  + Shop Cash Sales
                </p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">
                  ₹{todayDrawer.cashSales.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c]">
                <p className="text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b]">
                  + Exch. Cash In
                </p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-1.5">
                  ₹{todayDrawer.exchCashIn.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c]">
                <p className="text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b]">
                  − Exch. Cash Out
                </p>
                <p className="text-base font-bold text-rose-700 dark:text-rose-400 mt-1.5">
                  ₹{todayDrawer.exchCashOut.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c]">
                <p className="text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b]">
                  − Cash Outflows
                </p>
                <p className="text-base font-bold text-rose-700 dark:text-rose-400 mt-1.5">
                  ₹{todayDrawer.cashOutflows.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#0f5c4d]/10 dark:bg-[#2ca58d]/15 border border-[#0f5c4d]/30 dark:border-[#2ca58d]/30">
                <p className="text-[11px] font-semibold text-[#0f5c4d] dark:text-[#2ca58d]">
                  Expected Cash
                </p>
                <p className="text-lg font-bold text-[#0f5c4d] dark:text-[#2ca58d] mt-1">
                  ₹{todayDrawer.expectedClosing.toLocaleString("en-IN")}
                </p>
              </div>
            </div>
          </div>

          {/* Period KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
              <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#0f5c4d] dark:text-[#2ca58d]" />
                Total Sales ({report.billCount} bills)
              </p>
              <p className="text-2xl font-bold mt-1.5 tabular-nums">
                ₹{report.totalSales.toLocaleString("en-IN")}
              </p>
              {report.grossProfit !== null && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1 tabular-nums">
                  Est. Gross Profit: ₹
                  {report.grossProfit.toLocaleString("en-IN")}
                </p>
              )}
            </div>
            <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
              <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider">
                Payment Split
              </p>
              <div className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-2.5 space-y-1 tabular-nums">
                <p className="flex justify-between">
                  <span>Cash</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    ₹{report.cashTotal.toLocaleString("en-IN")}
                  </strong>
                </p>
                <p className="flex justify-between">
                  <span>UPI</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    ₹{report.upiTotal.toLocaleString("en-IN")}
                  </strong>
                </p>
                <p className="flex justify-between">
                  <span>Card</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    ₹{report.cardTotal.toLocaleString("en-IN")}
                  </strong>
                </p>
              </div>
            </div>
            <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
              <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Exchange ({report.exchangeCount} tx)
              </p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
                Profit: ₹
                {report.exchangeProfit.toLocaleString("en-IN", {
                  maximumFractionDigits: 2,
                })}
              </p>
              <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-0.5 tabular-nums">
                Vol: ₹
                {report.exchangeVolume.toLocaleString("en-IN", {
                  maximumFractionDigits: 2,
                })}
              </p>
            </div>
            <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
              <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#b87a1e] dark:text-[#d99b38]" />
                Inventory Health
              </p>
              <div className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-2.5 space-y-1 tabular-nums">
                <p className="flex justify-between">
                  <span>Low Stock</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    {report.lowStockCount}
                  </strong>
                </p>
                <p className="flex justify-between">
                  <span>Out of Stock</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    {report.outOfStockCount}
                  </strong>
                </p>
                <p className="flex justify-between">
                  <span>Needs Audit</span>
                  <strong className="text-[#161917] dark:text-[#f2efe9]">
                    {report.needsAuditCount}
                  </strong>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ITEMIZED SALES REPORT */}
      {activeTab === "sales" && (
        <div className="space-y-6">
          {/* Filters */}
          <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] flex flex-col sm:flex-row gap-3 items-stretch sm:items-center print:hidden">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search sold item, SKU, or invoice #..."
                value={salesSearch}
                onChange={(e) => setSalesSearch(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-[#f7f5f0]/60 dark:bg-[#0e1110] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
              />
            </div>
            <select
              value={salesPaymentFilter}
              onChange={(e) => setSalesPaymentFilter(e.target.value)}
              className="px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
            >
              <option value="ALL">All Payment Modes</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
              <option value="Mixed">Mixed</option>
            </select>
          </div>

          {/* Itemized Table */}
          <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#e3dfd5] dark:border-[#2a302c] flex items-center justify-between">
              <span className="font-semibold text-sm">
                Items Sold ({itemizedSales.length})
              </span>
              <span className="text-xs font-semibold text-[#0f5c4d] dark:text-[#2ca58d] tabular-nums">
                Period Total: ₹{report.totalSales.toLocaleString("en-IN")}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
                  <tr>
                    <th className="px-4 py-3">Date / Time</th>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Item Sold</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Amount (₹)</th>
                    <th className="px-4 py-3">Payment Method</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
                  {paginatedSales.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-10 text-center text-[#5d6560] dark:text-[#98a09b]"
                      >
                        No items sold in this period.
                      </td>
                    </tr>
                  ) : (
                    paginatedSales.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                          {new Date(row.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs">
                          {row.invoiceNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{row.productName}</div>
                          <div className="text-[11px] font-mono text-[#5d6560] dark:text-[#98a09b]">
                            {row.sku}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {row.qty} {row.unit}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          ₹{row.totalPrice.toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className="px-2 py-0.5 rounded-md bg-[#efece4] dark:bg-[#1e2320] text-xs font-medium">
                            {row.paymentMode}
                          </span>
                          {row.paymentMode === "Mixed" &&
                            row.paymentDetails && (
                              <div className="text-[10px] text-[#5d6560] dark:text-[#98a09b] mt-0.5 tabular-nums">
                                Cash: ₹{row.paymentDetails.cash || 0} • UPI: ₹
                                {row.paymentDetails.upi || 0}
                                {row.paymentDetails.card
                                  ? ` • Card: ₹${row.paymentDetails.card}`
                                  : ""}
                              </div>
                            )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pagination
              page={salesPage}
              totalPages={salesTotalPages}
              totalItems={itemizedSales.length}
              pageSize={SALES_PAGE_SIZE}
              onPageChange={setSalesPage}
            />
          </div>

          {/* Top Selling Products */}
          <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#e3dfd5] dark:border-[#2a302c] font-semibold text-sm">
              Top Selling Products (Selected Period)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Qty Sold</th>
                    <th className="px-4 py-3 text-right">Revenue (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
                  {report.topProducts.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-4 py-8 text-center text-[#5d6560] dark:text-[#98a09b]"
                      >
                        No sales recorded in this period.
                      </td>
                    </tr>
                  ) : (
                    report.topProducts.map((item) => (
                      <tr
                        key={item.sku}
                        className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 font-mono text-xs text-[#5d6560] dark:text-[#98a09b]">
                          {item.sku}
                        </td>
                        <td className="px-4 py-2.5 font-medium">{item.name}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {item.qty}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          ₹{item.revenue.toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PURCHASES & EXPENSES */}
      {activeTab === "expenses" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-5 h-fit">
            <h2 className="font-semibold mb-3 flex items-center gap-2 text-sm">
              <Plus className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
              Log Stock Purchase / Expense
            </h2>
            <form onSubmit={handleAddMovement} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={movType}
                  onChange={(e) =>
                    setMovType(e.target.value as CashMovement["movement_type"])
                  }
                  className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] text-xs font-medium"
                >
                  <option value="STOCK_PURCHASE">Stock Purchase</option>
                  <option value="EXPENSE">Shop Expense</option>
                  <option value="WITHDRAWAL">Owner Withdrawal</option>
                  <option value="DEPOSIT">Cash Deposit</option>
                </select>
                <select
                  value={movMode}
                  onChange={(e) =>
                    setMovMode(e.target.value as CashMovement["payment_mode"])
                  }
                  className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] text-xs font-medium"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank">Bank</option>
                </select>
              </div>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount (₹)"
                value={movAmount}
                onChange={(e) => setMovAmount(e.target.value)}
                className="w-full px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] tabular-nums"
              />
              <input
                type="text"
                required
                placeholder="Description (e.g. Imported snacks lot, Electricity bill)"
                value={movDesc}
                onChange={(e) => setMovDesc(e.target.value)}
                className="w-full px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
              />
              <button
                type="submit"
                disabled={savingMov}
                className="w-full py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold text-sm transition-colors disabled:opacity-50"
              >
                {savingMov ? "Saving..." : "Record Entry"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#e3dfd5] dark:border-[#2a302c] font-semibold text-sm">
              Purchases &amp; Expenses (Selected Period)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3 text-right">Amount (₹)</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-[#5d6560] dark:text-[#98a09b]"
                      >
                        No purchases or expenses in this period.
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((m) => (
                      <tr
                        key={m.id}
                        className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                      >
                        <td className="px-4 py-2.5 text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                          {new Date(m.created_at).toLocaleDateString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium">
                          {MOVEMENT_LABELS[m.movement_type]} ({m.payment_mode})
                        </td>
                        <td className="px-4 py-2.5">{m.description}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          ₹{Number(m.amount).toLocaleString("en-IN")}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            onClick={() => handleDeleteMovement(m)}
                            className="p-1.5 text-[#5d6560] dark:text-[#98a09b] hover:text-red-600 dark:hover:text-red-400 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DAILY CLOSING HISTORY */}
      {activeTab === "closing" && (
        <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#e3dfd5] dark:border-[#2a302c] font-semibold text-sm flex items-center gap-2">
            <History className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
            Daily Closing History
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Opening Cash (₹)</th>
                  <th className="px-4 py-3 text-right">Closing Cash (₹)</th>
                  <th className="px-4 py-3">Closed At</th>
                  <th className="px-4 py-3 text-right print:hidden">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
                {registers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-[#5d6560] dark:text-[#98a09b]"
                    >
                      No closed days recorded yet. Click &ldquo;Close Day &amp;
                      Save Balance&rdquo; on the Overview tab at shop closing.
                    </td>
                  </tr>
                ) : (
                  registers.map((reg) => (
                    <tr
                      key={reg.id}
                      className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-medium tabular-nums">
                        {reg.register_date}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums">
                        ₹{Number(reg.opening_balance).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold text-[#0f5c4d] dark:text-[#2ca58d] tabular-nums">
                        {reg.closing_balance !== null
                          ? `₹${Number(reg.closing_balance).toLocaleString("en-IN")}`
                          : "Open"}
                      </td>
                      <td className="px-4 py-2.5 text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                        {reg.closed_at
                          ? new Date(reg.closed_at).toLocaleString("en-IN")
                          : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right print:hidden">
                        <button
                          onClick={() => viewClosedDay(reg.register_date)}
                          className="text-xs font-semibold text-[#0f5c4d] dark:text-[#2ca58d] hover:underline"
                        >
                          View Sales
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {/* Owner Day Sheet Modal (2x PNG / PDF) */}
      {showOwnerSheet && (
        <OwnerDaySheet
          shopName={shop.name}
          periodLabel={
            preset === "custom"
              ? `${customFrom} to ${customTo}`
              : preset === "daily"
              ? todayStr
              : `${preset.toUpperCase()} REPORT`
          }
          fileDateLabel={
            preset === "custom" && customFrom === customTo ? customFrom : todayStr
          }
          invoices={filteredInvoices}
          movements={filteredMovements}
          totalSales={report.totalSales}
          totalDiscount={report.totalDiscount}
          cashTotal={report.cashTotal}
          upiTotal={report.upiTotal}
          cardTotal={report.cardTotal}
          creditTotal={report.creditTotal}
          creditCashCollected={todayDrawer.creditCashCollected}
          exchangeCount={report.exchangeCount}
          exchangeVolume={report.exchangeVolume}
          exchangeProfit={report.exchangeProfit}
          openingBalance={todayDrawer.opening}
          exchCashIn={todayDrawer.exchCashIn}
          exchCashOut={todayDrawer.exchCashOut}
          cashOutflows={todayDrawer.cashOutflows}
          expectedClosingCash={todayDrawer.expectedClosing}
          onClose={() => setShowOwnerSheet(false)}
          onToast={toast}
        />
      )}
    </div>
  );
}
