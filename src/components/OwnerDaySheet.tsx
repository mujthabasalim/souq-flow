"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { Download, Printer, X } from "lucide-react";

type InvoiceItem = {
  sku: string;
  product_name: string;
  qty: number;
  unit?: string;
  total_price: number;
};

type Invoice = {
  id: string;
  invoice_number: string;
  subtotal: number;
  discount: number;
  total: number;
  payment_mode: string;
  payment_details?: { cash?: number; upi?: number; card?: number } | null;
  created_at: string;
  invoice_items?: InvoiceItem[];
};

type CashMovement = {
  id: string;
  movement_type: "STOCK_PURCHASE" | "EXPENSE" | "WITHDRAWAL" | "DEPOSIT";
  payment_mode: "Cash" | "UPI" | "Bank";
  amount: number;
  description: string;
  created_at: string;
};

const MOVEMENT_LABELS: Record<CashMovement["movement_type"], string> = {
  STOCK_PURCHASE: "Stock Purchase",
  EXPENSE: "Shop Expense",
  WITHDRAWAL: "Owner Withdrawal",
  DEPOSIT: "Cash Deposit",
};

export default function OwnerDaySheet({
  shopName,
  periodLabel,
  fileDateLabel,
  invoices,
  movements,
  totalSales,
  totalDiscount,
  cashTotal,
  upiTotal,
  cardTotal,
  creditTotal = 0,
  creditCashCollected = 0,
  exchangeCount,
  exchangeVolume,
  exchangeProfit,
  openingBalance,
  exchCashIn,
  exchCashOut,
  cashOutflows,
  expectedClosingCash,
  onClose,
  onToast,
}: {
  shopName: string;
  periodLabel: string;
  fileDateLabel: string;
  invoices: Invoice[];
  movements: CashMovement[];
  totalSales: number;
  totalDiscount: number;
  cashTotal: number;
  upiTotal: number;
  cardTotal: number;
  creditTotal?: number;
  creditCashCollected?: number;
  exchangeCount: number;
  exchangeVolume: number;
  exchangeProfit: number;
  openingBalance: number;
  exchCashIn: number;
  exchCashOut: number;
  cashOutflows: number;
  expectedClosingCash: number;
  onClose: () => void;
  onToast: (msg: string, type?: "success" | "error" | "warning" | "info") => void;
}) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [exporting, setExporting] = useState(false);

  async function handleDownloadPng() {
    if (!sheetRef.current) return;
    setExporting(true);
    try {
      const dataUrl = await toPng(sheetRef.current, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
      });
      const link = document.createElement("a");
      link.download = `muscat-bazar-owner-sheet-${fileDateLabel}.png`;
      link.href = dataUrl;
      link.click();
      onToast("High-res PNG downloaded! Ready to attach in WhatsApp.", "success");
    } catch (err) {
      onToast(`Failed to generate PNG: ${String(err)}`, "error");
    }
    setExporting(false);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-slate-100 rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden print:bg-white print:max-h-none print:rounded-none print:max-w-none">
        {/* Modal Toolbar */}
        <div className="bg-white px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 print:hidden">
          <h3 className="font-bold text-slate-900 text-sm">
            Owner Day Sheet Preview
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadPng}
              disabled={exporting}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {exporting ? "Generating..." : "Download 2x PNG"}
            </button>
            <button
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet */}
        <div className="overflow-y-auto p-4 sm:p-6 print:p-0 print:overflow-visible">
          <div
            ref={sheetRef}
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden text-slate-900 print:border-0 print:shadow-none"
          >
            {/* Header */}
            <div className="bg-teal-700 text-white px-6 py-5 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold tracking-tight">{shopName}</h2>
                <p className="text-xs text-teal-100 mt-0.5">
                  Owner Daily Sales & Cash Ledger
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-semibold">{periodLabel}</p>
                <p className="text-[11px] text-teal-100">
                  {invoices.length} {invoices.length === 1 ? "Invoice" : "Invoices"}
                </p>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* 1. Invoices (with sub-listed items & discounts) */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  1. Invoices & Items Sold
                </h4>
                {invoices.length === 0 ? (
                  <p className="text-sm text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-lg">
                    No completed invoices in this period.
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                    {invoices.map((inv) => {
                      const hasDiscount = Number(inv.discount || 0) > 0;
                      const itemsSummary = (inv.invoice_items || [])
                        .map(
                          (it) =>
                            `${it.product_name}${Number(it.qty) > 1 ? ` ×${it.qty}` : ""} (₹${Number(
                              it.total_price
                            ).toLocaleString("en-IN")})`
                        )
                        .join(", ");

                      return (
                        <div key={inv.id} className="p-3 text-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-slate-800">
                                  {inv.invoice_number}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {new Date(inv.created_at).toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                              {itemsSummary && (
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                                  {itemsSummary}
                                </p>
                              )}
                              {hasDiscount && (
                                <p className="text-[11px] text-emerald-700 font-medium mt-0.5">
                                  Subtotal: ₹{Number(inv.subtotal).toLocaleString("en-IN")} −
                                  Discount: ₹{Number(inv.discount).toLocaleString("en-IN")}
                                </p>
                              )}
                            </div>

                            <div className="text-right shrink-0">
                              <p className="font-bold text-slate-900">
                                ₹{Number(inv.total).toLocaleString("en-IN")}
                              </p>
                              <span className="inline-block mt-0.5 px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                                {inv.payment_mode}
                              </span>
                              {inv.payment_mode === "Mixed" && inv.payment_details && (
                                <p className="text-[10px] text-slate-500 mt-0.5">
                                  Cash ₹{inv.payment_details.cash || 0} • UPI ₹
                                  {inv.payment_details.upi || 0}
                                  {inv.payment_details.card
                                    ? ` • Card ₹${inv.payment_details.card}`
                                    : ""}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Day Sales Total (Before OB) */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  2. Day Sales Total (Before OB)
                </h4>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-slate-700">
                    Total Day Sales
                  </span>
                  <span className="text-xl font-bold text-slate-900">
                    ₹{totalSales.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 pt-1 border-t border-slate-200">
                  <span>
                    Cash: <strong>₹{cashTotal.toLocaleString("en-IN")}</strong>
                  </span>
                  <span>
                    UPI: <strong>₹{upiTotal.toLocaleString("en-IN")}</strong>
                  </span>
                  <span>
                    Card: <strong>₹{cardTotal.toLocaleString("en-IN")}</strong>
                  </span>
                  {creditTotal > 0 && (
                    <span className="text-rose-700">
                      Credit: <strong>₹{creditTotal.toLocaleString("en-IN")}</strong>
                    </span>
                  )}
                  {totalDiscount > 0 && (
                    <span className="text-emerald-700">
                      Discounts Given:{" "}
                      <strong>₹{totalDiscount.toLocaleString("en-IN")}</strong>
                    </span>
                  )}
                </div>
              </div>

              {/* 3. Purchases, Expenses & Money Exchange (if any) */}
              {(movements.length > 0 || exchangeCount > 0) && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    3. Purchases, Expenses & Money Exchange
                  </h4>
                  <div className="border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5">
                    {movements.map((m) => (
                      <div key={m.id} className="flex justify-between gap-2">
                        <span className="text-slate-700">
                          [{MOVEMENT_LABELS[m.movement_type]} • {m.payment_mode}]{" "}
                          {m.description}
                        </span>
                        <span className="font-semibold text-slate-900 shrink-0">
                          ₹{Number(m.amount).toLocaleString("en-IN")}
                        </span>
                      </div>
                    ))}
                    {exchangeCount > 0 && (
                      <div className="flex justify-between gap-2 pt-1.5 border-t border-slate-100 text-teal-800">
                        <span>
                          Money Exchange ({exchangeCount} tx • Vol: ₹
                          {exchangeVolume.toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}
                          )
                        </span>
                        <span className="font-semibold">
                          Profit: ₹
                          {exchangeProfit.toLocaleString("en-IN", {
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* 4. Cash Drawer Reconciliation (OB -> Closing) */}
              <div className="border-2 border-teal-700 rounded-xl p-4 space-y-2 text-sm bg-teal-50/40">
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800">
                  Cash Drawer Summary
                </h4>
                <div className="flex justify-between text-slate-700">
                  <span>OB (Opening Balance)</span>
                  <span className="font-semibold">
                    ₹{openingBalance.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>+ Cash Sales</span>
                  <span className="font-semibold">
                    +₹{cashTotal.toLocaleString("en-IN")}
                  </span>
                </div>
                {creditCashCollected > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>+ Credit Cash Collected</span>
                    <span className="font-semibold">
                      +₹{creditCashCollected.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {exchCashIn > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>+ Exchange Cash In</span>
                    <span className="font-semibold">
                      +₹{exchCashIn.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {exchCashOut > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>− Exchange Cash Out</span>
                    <span className="font-semibold">
                      −₹{exchCashOut.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {cashOutflows > 0 && (
                  <div className="flex justify-between text-rose-700">
                    <span>− Cash Purchases / Expenses</span>
                    <span className="font-semibold">
                      −₹{cashOutflows.toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-teal-200">
                  <span className="font-bold text-teal-950">
                    Closing Cash Balance in Hand
                  </span>
                  <span className="text-xl font-extrabold text-teal-800">
                    ₹{expectedClosingCash.toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 text-center">
                Generated on {new Date().toLocaleString("en-IN")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
