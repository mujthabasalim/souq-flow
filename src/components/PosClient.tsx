"use client";

import { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import Pagination from "@/components/Pagination";
import { getISTDateString } from "@/lib/date";
import { formatProductTitle } from "@/lib/format";
import type { Product } from "./InventoryClient";
import {
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  Receipt,
  X,
  RotateCcw,
} from "lucide-react";

type Shop = {
  id: string;
  name: string;
  currency_symbol: string;
  vat_enabled: boolean;
  vat_rate: number;
  address?: string | null;
  whatsapp_number?: string | null;
};

type CartItem = {
  product: Product;
  qty: number; // number of singles or packs
  mode: "single" | "pack";
  unitPrice: number;
  unitsPerQty: number;
};

type InvoiceItemRow = {
  id: string;
  product_id: string | null;
  sku: string;
  product_name: string;
  qty: number;
  unit: string;
  unit_price: number;
  cost_price?: number | null;
  total_price: number;
};

type PaymentDetails = {
  cash?: number;
  upi?: number;
  card?: number;
  credit?: number;
};

type InvoiceRow = {
  id: string;
  invoice_number: string;
  customer_name: string | null;
  customer_phone: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  payment_mode: string;
  payment_details?: PaymentDetails | null;
  credit_status?: "PAID" | "PARTIAL" | "UNPAID";
  paid_amount?: number;
  status?: "COMPLETED" | "VOIDED";
  notes: string | null;
  created_at: string;
  invoice_items?: InvoiceItemRow[];
};

const POS_PAGE_SIZE = 12;
const INV_PAGE_SIZE = 15;

export default function PosClient({
  shop,
  initialProducts,
  initialInvoices,
}: {
  shop: Shop;
  initialProducts: Product[];
  initialInvoices: InvoiceRow[];
}) {
  const supabase = createClient();
  const router = useRouter();
  const { toast, confirm } = useFeedback();

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(initialInvoices);

  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  useEffect(() => {
    setInvoices(initialInvoices);
  }, [initialInvoices]);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [posPage, setPosPage] = useState(1);
  const [invPage, setInvPage] = useState(1);

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMode, setPaymentMode] = useState<
    "Cash" | "UPI" | "Card" | "Mixed" | "Credit"
  >("Cash");
  const [mixedCash, setMixedCash] = useState("");
  const [mixedUpi, setMixedUpi] = useState("");
  const [mixedCard, setMixedCard] = useState("");
  const [mixedCredit, setMixedCredit] = useState("");
  const [processing, setProcessing] = useState(false);

  // Invoice preview / print modal
  const [activeInvoice, setActiveInvoice] = useState<InvoiceRow | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === "ALL" || p.category === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [products, search, categoryFilter]);

  useEffect(() => {
    setPosPage(1);
  }, [search, categoryFilter]);

  const posTotalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / POS_PAGE_SIZE)
  );
  const paginatedProducts = useMemo(() => {
    const start = (posPage - 1) * POS_PAGE_SIZE;
    return filteredProducts.slice(start, start + POS_PAGE_SIZE);
  }, [filteredProducts, posPage]);

  const invTotalPages = Math.max(
    1,
    Math.ceil(invoices.length / INV_PAGE_SIZE)
  );
  const paginatedInvoices = useMemo(() => {
    const start = (invPage - 1) * INV_PAGE_SIZE;
    return invoices.slice(start, start + INV_PAGE_SIZE);
  }, [invoices, invPage]);

  function getCartUnitsUsed(productId: string, excludeMode?: "single" | "pack") {
    return cart
      .filter((c) => c.product.id === productId && c.mode !== excludeMode)
      .reduce((sum, c) => sum + c.qty * c.unitsPerQty, 0);
  }

  function addToCart(product: Product) {
    const availableStock = Number(product.qty || 0);
    if (availableStock <= 0) {
      toast(
        `"${product.name}" is Out of Stock and cannot be billed.`,
        "warning"
      );
      return;
    }
    if (product.unit_price === null) {
      toast(
        `"${product.name}" has no selling price set (Needs Audit).`,
        "warning"
      );
      return;
    }

    const effectiveSinglePrice =
      product.offer_price !== null && product.offer_price !== undefined
        ? Number(product.offer_price)
        : Number(product.unit_price);

    const existing = cart.find(
      (item) => item.product.id === product.id && item.mode === "single"
    );
    const totalUsed = getCartUnitsUsed(product.id) + 1;
    if (totalUsed > availableStock) {
      toast(
        `Only ${availableStock} ${product.unit} available in stock!`,
        "warning"
      );
      return;
    }

    if (existing) {
      setCart((prev) =>
        prev.map((item) =>
          item.product.id === product.id && item.mode === "single"
            ? { ...item, qty: item.qty + 1 }
            : item
        )
      );
    } else {
      setCart((prev) => [
        ...prev,
        {
          product,
          qty: 1,
          mode: "single",
          unitPrice: effectiveSinglePrice,
          unitsPerQty: 1,
        },
      ]);
    }
  }

  function updateCartQty(
    productId: string,
    mode: "single" | "pack",
    delta: number
  ) {
    const target = cart.find(
      (c) => c.product.id === productId && c.mode === mode
    );
    if (!target) return;

    const nextQty = target.qty + delta;
    if (nextQty <= 0) {
      setCart((prev) =>
        prev.filter((c) => !(c.product.id === productId && c.mode === mode))
      );
      return;
    }

    const available = Number(target.product.qty || 0);
    const otherUnits = getCartUnitsUsed(productId, mode);
    if (otherUnits + nextQty * target.unitsPerQty > available) {
      toast(
        `Cannot exceed available stock (${available} ${target.product.unit}).`,
        "warning"
      );
      return;
    }

    setCart((prev) =>
      prev.map((c) =>
        c.product.id === productId && c.mode === mode
          ? { ...c, qty: nextQty }
          : c
      )
    );
  }

  function toggleItemMode(productId: string, currentMode: "single" | "pack") {
    const item = cart.find(
      (c) => c.product.id === productId && c.mode === currentMode
    );
    if (!item) return;

    const p = item.product;
    if (!p.pack_price || !p.pack_size) return;

    const nextMode = currentMode === "single" ? "pack" : "single";
    const nextUnitsPerQty = nextMode === "pack" ? Number(p.pack_size) : 1;
    const nextUnitPrice =
      nextMode === "pack"
        ? Number(p.pack_price)
        : p.offer_price !== null && p.offer_price !== undefined
          ? Number(p.offer_price)
          : Number(p.unit_price);

    const available = Number(p.qty || 0);
    const otherUnits = getCartUnitsUsed(productId, currentMode);
    if (otherUnits + item.qty * nextUnitsPerQty > available) {
      toast(
        `Not enough stock for ${item.qty} pack(s). Available: ${available} ${p.unit}.`,
        "warning"
      );
      return;
    }

    setCart((prev) =>
      prev.map((c) =>
        c.product.id === productId && c.mode === currentMode
          ? {
              ...c,
              mode: nextMode,
              unitPrice: nextUnitPrice,
              unitsPerQty: nextUnitsPerQty,
            }
          : c
      )
    );
  }

  async function handleClearCart() {
    const ok = await confirm({
      title: "Clear Current Bill",
      message: "Remove all items from the current bill?",
      confirmText: "Clear",
      variant: "warning",
    });
    if (ok) setCart([]);
  }

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );

  const discountVal = Math.max(0, Number(discount || 0));
  const taxable = Math.max(0, subtotal - discountVal);
  const taxAmount = shop.vat_enabled
    ? (taxable * Number(shop.vat_rate || 0)) / 100
    : 0;
  const grandTotal = taxable + taxAmount;

  async function handleCheckout() {
    if (cart.length === 0) return;

    let paymentDetails: PaymentDetails | null = null;
    let paidAmount = grandTotal;
    let creditStatus: "PAID" | "PARTIAL" | "UNPAID" = "PAID";

    if (paymentMode === "Credit") {
      if (!customerName.trim() || !customerPhone.trim()) {
        toast("Customer Name and Phone are required for Credit bills.", "error");
        return;
      }
      paidAmount = 0;
      creditStatus = "UNPAID";
    } else if (paymentMode === "Mixed") {
      const c = Number(mixedCash || 0);
      const u = Number(mixedUpi || 0);
      const k = Number(mixedCard || 0);
      const cr = Number(mixedCredit || 0);
      const sum = c + u + k + cr;
      if (Math.abs(sum - grandTotal) > 0.01) {
        toast(
          `Mixed payment split (₹${sum.toLocaleString("en-IN")}) must equal Grand Total (₹${grandTotal.toLocaleString("en-IN")}).`,
          "error"
        );
        return;
      }
      if (cr > 0 && (!customerName.trim() || !customerPhone.trim())) {
        toast("Customer Name and Phone are required when Credit is included.", "error");
        return;
      }
      paymentDetails = { cash: c, upi: u, card: k, credit: cr };
      paidAmount = c + u + k;
      creditStatus = cr <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "UNPAID";
    }

    setProcessing(true);

    const datePart = getISTDateString().replace(/-/g, "");
    const randPart = String(Math.floor(1000 + Math.random() * 9000));
    const invoiceNumber = `MB-${datePart}-${randPart}`;

    const { data: invoice, error: invErr } = await supabase
      .from("invoices")
      .insert({
        shop_id: shop.id,
        invoice_number: invoiceNumber,
        customer_name: customerName.trim() || null,
        customer_phone: customerPhone.trim() || null,
        subtotal,
        discount: discountVal,
        tax_amount: taxAmount,
        total: grandTotal,
        payment_mode: paymentMode,
        payment_details: paymentDetails,
        paid_amount: paidAmount,
        credit_status: creditStatus,
      })
      .select()
      .single();

    if (invErr || !invoice) {
      toast(invErr?.message || "Failed to create invoice", "error");
      setProcessing(false);
      return;
    }

    const itemsPayload = cart.map((item) => ({
      invoice_id: invoice.id,
      product_id: item.product.id,
      sku: item.product.sku,
      product_name:
        item.mode === "pack"
          ? `${formatProductTitle(item.product.name, item.product.brand)} (${item.product.pack_unit || "Pack"} of ${item.unitsPerQty})`
          : formatProductTitle(item.product.name, item.product.brand),
      qty: item.qty,
      unit:
        item.mode === "pack"
          ? item.product.pack_unit || "pack"
          : item.product.unit,
      unit_price: item.unitPrice,
      cost_price:
        item.product.cost_price !== null &&
        item.product.cost_price !== undefined
          ? Number(item.product.cost_price) * item.unitsPerQty
          : null,
      total_price: item.qty * item.unitPrice,
    }));

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("invoice_items")
      .insert(itemsPayload)
      .select();

    if (itemsErr) {
      toast(
        `Invoice created, but failed to save items: ${itemsErr.message}`,
        "warning"
      );
    }

    const deductedByProduct: Record<string, number> = {};
    for (const item of cart) {
      deductedByProduct[item.product.id] =
        (deductedByProduct[item.product.id] || 0) + item.qty * item.unitsPerQty;
    }

    for (const [productId, deducted] of Object.entries(deductedByProduct)) {
      const prod = products.find((p) => p.id === productId);
      const currentQty = Number(prod?.qty || 0);
      const newQty = Math.max(0, currentQty - deducted);
      await supabase
        .from("products")
        .update({ qty: newQty, updated_at: new Date().toISOString() })
        .eq("id", productId);
    }

    setProducts((prev) =>
      prev.map((p) => {
        const deducted = deductedByProduct[p.id];
        if (!deducted) return p;
        return { ...p, qty: Math.max(0, Number(p.qty || 0) - deducted) };
      })
    );

    const fullInvoice: InvoiceRow = {
      ...invoice,
      invoice_items:
        insertedItems ||
        itemsPayload.map((i, idx) => ({ ...i, id: String(idx) })),
    };

    setInvoices((prev) => [fullInvoice, ...prev]);
    setActiveInvoice(fullInvoice);
    setCart([]);
    setDiscount("");
    setCustomerName("");
    setCustomerPhone("");
    setMixedCash("");
    setMixedUpi("");
    setMixedCard("");
    setMixedCredit("");
    setProcessing(false);
    toast(`Invoice ${invoiceNumber} completed!`, "success");
    router.refresh();
  }

  async function handleVoidInvoice(inv: InvoiceRow) {
    if (inv.status === "VOIDED") return;
    const ok = await confirm({
      title: "Return / Void Invoice",
      message: `Void invoice ${inv.invoice_number} (₹${Number(inv.total).toLocaleString("en-IN")}) and restore all sold items back to inventory?`,
      confirmText: "Void & Restore Stock",
      variant: "danger",
    });
    if (!ok) return;

    const { error } = await supabase
      .from("invoices")
      .update({ status: "VOIDED" })
      .eq("id", inv.id);

    if (error) {
      toast(error.message, "error");
      return;
    }

    const restoredMap: Record<string, number> = {};
    for (const item of inv.invoice_items || []) {
      if (!item.product_id) continue;
      const prod = products.find((p) => p.id === item.product_id);
      const isPack =
        prod && prod.pack_size && item.unit === (prod.pack_unit || "pack");
      const units = isPack
        ? Number(item.qty) * Number(prod!.pack_size)
        : Number(item.qty);
      restoredMap[item.product_id] =
        (restoredMap[item.product_id] || 0) + units;
    }

    for (const [productId, addQty] of Object.entries(restoredMap)) {
      const prod = products.find((p) => p.id === productId);
      const currentQty = Number(prod?.qty || 0);
      await supabase
        .from("products")
        .update({
          qty: currentQty + addQty,
          updated_at: new Date().toISOString(),
        })
        .eq("id", productId);
    }

    setProducts((prev) =>
      prev.map((p) =>
        restoredMap[p.id]
          ? { ...p, qty: Number(p.qty || 0) + restoredMap[p.id] }
          : p
      )
    );
    setInvoices((prev) =>
      prev.map((row) =>
        row.id === inv.id ? { ...row, status: "VOIDED" } : row
      )
    );
    toast(`Invoice ${inv.invoice_number} voided and stock restored.`, "success");
    router.refresh();
  }

  return (
    <div
      className={
        showHistory
          ? "space-y-6"
          : "space-y-5 lg:space-y-4 lg:h-[calc(100dvh-4rem)] lg:flex lg:flex-col lg:overflow-hidden print:h-auto print:overflow-visible"
      }
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            POS / Billing
          </h1>
          <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
            Fast checkout with stock protection, pack pricing &amp; printable
            receipts.
          </p>
        </div>
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18] text-sm font-medium hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors shrink-0"
        >
          <Receipt className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
          {showHistory
            ? "Back to POS"
            : `Recent Invoices (${invoices.length})`}
        </button>
      </div>

      {showHistory ? (
        <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden print:hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total (₹)</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
                {paginatedInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className={`hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors ${
                      inv.status === "VOIDED"
                        ? "opacity-60 bg-red-50/40 dark:bg-red-950/20"
                        : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-mono font-medium">
                      <span>{inv.invoice_number}</span>
                      {inv.status === "VOIDED" && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 text-[10px] font-sans font-semibold">
                          VOIDED
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                      {new Date(inv.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3">
                      {inv.customer_name || "Walk-in"}
                    </td>
                    <td className="px-4 py-3">
                      <span>{inv.payment_mode}</span>
                      {inv.payment_mode === "Mixed" && inv.payment_details && (
                        <div className="text-[11px] text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                          Cash: ₹{inv.payment_details.cash || 0} • UPI: ₹
                          {inv.payment_details.upi || 0}
                          {inv.payment_details.card
                            ? ` • Card: ₹${inv.payment_details.card}`
                            : ""}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      ₹{Number(inv.total).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <button
                          onClick={() => setActiveInvoice(inv)}
                          className="inline-flex items-center gap-1 text-[#0f5c4d] dark:text-[#2ca58d] hover:underline font-medium"
                        >
                          <Printer className="w-4 h-4" />
                          View / Print
                        </button>
                        {inv.status !== "VOIDED" && (
                          <button
                            onClick={() => handleVoidInvoice(inv)}
                            className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline font-medium"
                            title="Void / Return Invoice"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Void
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-[#5d6560] dark:text-[#98a09b]"
                    >
                      No invoices yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <Pagination
            page={invPage}
            totalPages={invTotalPages}
            totalItems={invoices.length}
            pageSize={INV_PAGE_SIZE}
            onPageChange={setInvPage}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:flex-1 lg:min-h-0 print:hidden">
          {/* Left: Product Picker (Scrolls independently on desktop) */}
          <div className="lg:col-span-7 flex flex-col lg:min-h-0 gap-3.5">
            <div className="bg-white dark:bg-[#161a18] p-3 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] flex flex-col sm:flex-row gap-2.5 shrink-0">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b] absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by SKU, name, or brand..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-[#f7f5f0]/60 dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {paginatedProducts.map((p) => {
                  const hasPrice = p.unit_price !== null;
                  const stock = Number(p.qty || 0);
                  const outOfStock = stock <= 0;
                  const displayPrice =
                    p.offer_price !== null && p.offer_price !== undefined
                      ? Number(p.offer_price)
                      : Number(p.unit_price || 0);

                  return (
                    <button
                      key={p.id}
                      onClick={() => addToCart(p)}
                      className={`text-left p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                        outOfStock
                          ? "bg-[#efece4]/50 dark:bg-[#1e2320]/40 border-[#e3dfd5] dark:border-[#2a302c] opacity-55 cursor-not-allowed"
                          : "bg-white dark:bg-[#161a18] border-[#e3dfd5] dark:border-[#2a302c] hover:border-[#0f5c4d] dark:hover:border-[#2ca58d] hover:shadow-sm"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] text-[#5d6560] dark:text-[#98a09b]">
                            {p.sku}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                              p.condition === "Used"
                                ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
                                : "bg-[#efece4] text-[#5d6560] dark:bg-[#1e2320] dark:text-[#98a09b]"
                            }`}
                          >
                            {p.condition}
                          </span>
                        </div>
                        <p className="font-semibold text-sm mt-1.5 line-clamp-2 leading-snug">
                          {p.name}
                        </p>
                        <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-0.5 truncate">
                          {p.brand || "Unbranded"}{" "}
                          {p.variant ? `• ${p.variant}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-[#e3dfd5]/70 dark:border-[#2a302c]/70">
                        <span className="font-bold text-[#0f5c4d] dark:text-[#2ca58d] text-sm tabular-nums">
                          {hasPrice
                            ? `₹${displayPrice.toLocaleString("en-IN")}`
                            : "No Price"}
                        </span>
                        <span
                          className={`text-xs tabular-nums ${
                            outOfStock
                              ? "text-red-600 dark:text-red-400 font-semibold"
                              : "text-[#5d6560] dark:text-[#98a09b]"
                          }`}
                        >
                          {outOfStock
                            ? "Out of Stock"
                            : `Stock: ${stock} ${p.unit}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden shrink-0">
              <Pagination
                page={posPage}
                totalPages={posTotalPages}
                totalItems={filteredProducts.length}
                pageSize={POS_PAGE_SIZE}
                onPageChange={setPosPage}
              />
            </div>
          </div>

          {/* Right: Pinned Cart & Subtotal Panel (does not scroll with products) */}
          <div className="lg:col-span-5 bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] p-5 flex flex-col lg:min-h-0 lg:h-full">
            <div className="flex items-center justify-between pb-3 border-b border-[#e3dfd5] dark:border-[#2a302c] shrink-0">
              <h2 className="font-semibold flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#0f5c4d] dark:text-[#2ca58d]" />
                Current Bill
              </h2>
              {cart.length > 0 && (
                <button
                  onClick={handleClearCart}
                  className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Cart Items (scrollable inside pinned bill panel) */}
            <div className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c] flex-1 min-h-0 overflow-y-auto my-2 pr-1">
              {cart.length === 0 ? (
                <p className="py-12 text-center text-sm text-[#5d6560] dark:text-[#98a09b]">
                  Click available items on the left to add them to the bill.
                </p>
              ) : (
                cart.map((item) => {
                  const hasPack = Boolean(
                    item.product.pack_price && item.product.pack_size
                  );
                  return (
                    <div
                      key={`${item.product.id}-${item.mode}`}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate">
                          {formatProductTitle(item.product.name, item.product.brand)}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums">
                            ₹{item.unitPrice.toLocaleString("en-IN")} ×{" "}
                            {item.qty}{" "}
                            {item.mode === "pack"
                              ? item.product.pack_unit || "pack"
                              : item.product.unit}
                          </span>
                          {hasPack && (
                            <button
                              type="button"
                              onClick={() =>
                                toggleItemMode(item.product.id, item.mode)
                              }
                              className="px-1.5 py-0.5 rounded bg-[#0f5c4d]/10 dark:bg-[#2ca58d]/15 text-[#0f5c4d] dark:text-[#2ca58d] text-[10px] font-semibold hover:opacity-80"
                            >
                              {item.mode === "pack"
                                ? `Pack (${item.unitsPerQty})`
                                : "Switch to Pack"}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() =>
                            updateCartQty(item.product.id, item.mode, -1)
                          }
                          aria-label="Decrease quantity"
                          className="p-1 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium tabular-nums">
                          {item.qty}
                        </span>
                        <button
                          onClick={() =>
                            updateCartQty(item.product.id, item.mode, 1)
                          }
                          aria-label="Increase quantity"
                          className="p-1 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() =>
                            updateCartQty(
                              item.product.id,
                              item.mode,
                              -item.qty
                            )
                          }
                          aria-label="Remove item"
                          className="p-1 text-[#5d6560] dark:text-[#98a09b] hover:text-red-600 dark:hover:text-red-400 ml-0.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pinned Customer, Payment & Subtotal Footer */}
            <div className="space-y-3 pt-3 border-t border-[#e3dfd5] dark:border-[#2a302c] text-sm shrink-0">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Customer Name (optional)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-xs bg-white dark:bg-[#0e1110]"
                />
                <input
                  type="text"
                  placeholder="Phone (optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-xs bg-white dark:bg-[#0e1110]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(
                        e.target.value as "Cash" | "UPI" | "Card" | "Mixed" | "Credit"
                      )
                    }
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Mixed">Mixed (Split)</option>
                    <option value="Credit">Credit (Pay Later)</option>
                  </select>
                </div>
              </div>

              {paymentMode === "Credit" && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl text-xs text-rose-800 dark:text-rose-200">
                  Customer Name and Phone are required for Credit bills.
                </div>
              )}

              {paymentMode === "Mixed" && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl space-y-2">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                    Mixed Split (Must equal ₹
                    {grandTotal.toLocaleString("en-IN")})
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[11px] text-[#5d6560] dark:text-[#98a09b] mb-0.5">
                        Cash (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={mixedCash}
                        onChange={(e) => setMixedCash(e.target.value)}
                        className="w-full px-2 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-lg bg-white dark:bg-[#0e1110] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#5d6560] dark:text-[#98a09b] mb-0.5">
                        UPI (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={mixedUpi}
                        onChange={(e) => setMixedUpi(e.target.value)}
                        className="w-full px-2 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-lg bg-white dark:bg-[#0e1110] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#5d6560] dark:text-[#98a09b] mb-0.5">
                        Card (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={mixedCard}
                        onChange={(e) => setMixedCard(e.target.value)}
                        className="w-full px-2 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-lg bg-white dark:bg-[#0e1110] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#5d6560] dark:text-[#98a09b] mb-0.5">
                        Credit (₹)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0"
                        value={mixedCredit}
                        onChange={(e) => setMixedCredit(e.target.value)}
                        className="w-full px-2 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-lg bg-white dark:bg-[#0e1110] text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c] p-3.5 rounded-xl space-y-1.5 tabular-nums">
                <div className="flex justify-between text-xs text-[#5d6560] dark:text-[#98a09b]">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toLocaleString("en-IN")}</span>
                </div>
                {discountVal > 0 && (
                  <div className="flex justify-between text-xs text-emerald-700 dark:text-emerald-400">
                    <span>Discount</span>
                    <span>-₹{discountVal.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {shop.vat_enabled && (
                  <div className="flex justify-between text-xs text-[#5d6560] dark:text-[#98a09b]">
                    <span>Tax ({shop.vat_rate}%)</span>
                    <span>₹{taxAmount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold pt-1.5 border-t border-[#e3dfd5] dark:border-[#2a302c]">
                  <span>Total</span>
                  <span>₹{grandTotal.toLocaleString("en-IN")}</span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                disabled={cart.length === 0 || processing}
                className="w-full flex items-center justify-center gap-2 bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-40"
              >
                <CheckCircle2 className="w-4 h-4" />
                {processing ? "Completing Sale..." : "Complete Sale & Print"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal (always crisp paper-white for thermal/A4 print) */}
      {activeInvoice && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 print:static print:bg-white print:p-0"
          onClick={() => setActiveInvoice(null)}
        >
          <div
            className="bg-white text-slate-900 rounded-2xl w-full max-w-md p-6 shadow-2xl print:shadow-none print:rounded-none print:max-w-none print:p-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4 print:hidden">
              <h3 className="font-semibold text-slate-900">Invoice Preview</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0f5c4d] text-white text-xs font-semibold hover:bg-[#0b473b]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  onClick={() => setActiveInvoice(null)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Receipt Content */}
            <div className="border border-slate-200 rounded-xl p-5 text-sm space-y-4 print:border-0 print:p-2">
              <div className="text-center border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">
                  {shop.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Imported Goods &amp; Retail • Invoice
                </p>
              </div>

              <div className="flex justify-between text-xs text-slate-600">
                <div>
                  <p>
                    <span className="font-medium">Invoice:</span>{" "}
                    {activeInvoice.invoice_number}
                  </p>
                  <p>
                    <span className="font-medium">Customer:</span>{" "}
                    {activeInvoice.customer_name || "Walk-in"}
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p>
                    {new Date(activeInvoice.created_at).toLocaleDateString(
                      "en-IN"
                    )}
                  </p>
                  <p>Mode: {activeInvoice.payment_mode}</p>
                </div>
              </div>

              <table className="w-full text-xs">
                <thead className="border-y border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-1.5 text-left">Item</th>
                    <th className="py-1.5 text-right">Qty</th>
                    <th className="py-1.5 text-right">Price</th>
                    <th className="py-1.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {(activeInvoice.invoice_items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="py-1.5 pr-2">{item.product_name}</td>
                      <td className="py-1.5 text-right">
                        {item.qty} {item.unit}
                      </td>
                      <td className="py-1.5 text-right">
                        ₹{Number(item.unit_price).toLocaleString("en-IN")}
                      </td>
                      <td className="py-1.5 text-right font-medium">
                        ₹{Number(item.total_price).toLocaleString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-slate-200 pt-2 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>
                    ₹{Number(activeInvoice.subtotal).toLocaleString("en-IN")}
                  </span>
                </div>
                {Number(activeInvoice.discount) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>
                      -₹{Number(activeInvoice.discount).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                {Number(activeInvoice.tax_amount) > 0 && (
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span>
                      ₹
                      {Number(activeInvoice.tax_amount).toLocaleString("en-IN")}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>
                    ₹{Number(activeInvoice.total).toLocaleString("en-IN")}
                  </span>
                </div>
                {activeInvoice.payment_mode === "Mixed" &&
                  activeInvoice.payment_details && (
                    <div className="text-[11px] text-slate-500 pt-1">
                      Paid — Cash: ₹{activeInvoice.payment_details.cash || 0},
                      UPI: ₹{activeInvoice.payment_details.upi || 0}
                      {activeInvoice.payment_details.card
                        ? `, Card: ₹${activeInvoice.payment_details.card}`
                        : ""}
                    </div>
                  )}
              </div>

              <p className="text-center text-[11px] text-slate-400 pt-2">
                Thank you for shopping at {shop.name}!
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
