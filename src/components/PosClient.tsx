"use client";

import { useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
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
  qty: number;
  unitPrice: number;
};

type InvoiceItemRow = {
  id: string;
  product_id: string | null;
  sku: string;
  product_name: string;
  qty: number;
  unit: string;
  unit_price: number;
  total_price: number;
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
  notes: string | null;
  created_at: string;
  invoice_items?: InvoiceItemRow[];
};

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
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [invoices, setInvoices] = useState<InvoiceRow[]>(initialInvoices);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Cart state
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [paymentMode, setPaymentMode] = useState<"Cash" | "UPI" | "Card" | "Mixed">("Cash");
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
      const matchesCat = categoryFilter === "ALL" || p.category === categoryFilter;
      return matchesSearch && matchesCat;
    });
  }, [products, search, categoryFilter]);

  function addToCart(product: Product) {
    if (product.unit_price === null) {
      alert(`"${product.name}" has no selling price set (Needs Audit). Please set a price in Inventory first.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, qty: item.qty + 1 }
            : item
        );
      }
      return [
        ...prev,
        { product, qty: 1, unitPrice: Number(product.unit_price) },
      ];
    });
  }

  function updateCartQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) =>
          item.product.id === productId
            ? { ...item, qty: Math.max(0, item.qty + delta) }
            : item
        )
        .filter((item) => item.qty > 0)
    );
  }

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart]
  );

  const discountVal = Math.max(0, Number(discount || 0));
  const taxable = Math.max(0, subtotal - discountVal);
  const taxAmount = shop.vat_enabled ? (taxable * Number(shop.vat_rate || 0)) / 100 : 0;
  const grandTotal = taxable + taxAmount;

  async function handleCheckout() {
    if (cart.length === 0) return;
    setProcessing(true);

    const now = new Date();
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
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
      })
      .select()
      .single();

    if (invErr || !invoice) {
      alert(invErr?.message || "Failed to create invoice");
      setProcessing(false);
      return;
    }

    const itemsPayload = cart.map((item) => ({
      invoice_id: invoice.id,
      product_id: item.product.id,
      sku: item.product.sku,
      product_name: item.product.name,
      qty: item.qty,
      unit: item.product.unit,
      unit_price: item.unitPrice,
      total_price: item.qty * item.unitPrice,
    }));

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("invoice_items")
      .insert(itemsPayload)
      .select();

    if (itemsErr) {
      alert(`Invoice created, but failed to save items: ${itemsErr.message}`);
    }

    // Deduct stock quantities
    for (const item of cart) {
      const currentQty = Number(item.product.qty || 0);
      const newQty = Math.max(0, currentQty - item.qty);
      await supabase
        .from("products")
        .update({ qty: newQty, updated_at: new Date().toISOString() })
        .eq("id", item.product.id);
    }

    // Update local product stock
    setProducts((prev) =>
      prev.map((p) => {
        const sold = cart.find((c) => c.product.id === p.id);
        if (!sold) return p;
        return { ...p, qty: Math.max(0, Number(p.qty || 0) - sold.qty) };
      })
    );

    const fullInvoice: InvoiceRow = {
      ...invoice,
      invoice_items: insertedItems || itemsPayload.map((i, idx) => ({ ...i, id: String(idx) })),
    };

    setInvoices((prev) => [fullInvoice, ...prev]);
    setActiveInvoice(fullInvoice);
    setCart([]);
    setDiscount("");
    setCustomerName("");
    setCustomerPhone("");
    setProcessing(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">POS / Billing</h1>
          <p className="text-sm text-slate-500">
            Fast checkout with automatic stock deduction & printable receipts.
          </p>
        </div>
        <button
          onClick={() => setShowHistory(!showHistory)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
        >
          <Receipt className="w-4 h-4" />
          {showHistory ? "Back to POS" : `Recent Invoices (${invoices.length})`}
        </button>
      </div>

      {showHistory ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden print:hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3 text-right">Total (₹)</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium">{inv.invoice_number}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {new Date(inv.created_at).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3">{inv.customer_name || "Walk-in"}</td>
                  <td className="px-4 py-3">{inv.payment_mode}</td>
                  <td className="px-4 py-3 text-right font-semibold">
                    ₹{Number(inv.total).toLocaleString("en-IN")}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setActiveInvoice(inv)}
                      className="inline-flex items-center gap-1 text-teal-600 hover:text-teal-700 font-medium"
                    >
                      <Printer className="w-4 h-4" />
                      View / Print
                    </button>
                  </td>
                </tr>
              ))}
              {invoices.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No invoices yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 print:hidden">
          {/* Left: Product Picker */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search by SKU, name, or brand..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="ALL">All Categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[65vh] overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const hasPrice = p.unit_price !== null;
                const stock = Number(p.qty || 0);
                return (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className="text-left bg-white p-3.5 rounded-xl border border-slate-200 hover:border-teal-500 hover:shadow-sm transition flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-slate-500">
                          {p.sku}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            p.condition === "Used"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {p.condition}
                        </span>
                      </div>
                      <p className="font-semibold text-slate-900 text-sm mt-1 line-clamp-2">
                        {p.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {p.brand || "Unbranded"} {p.variant ? `• ${p.variant}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-100">
                      <span className="font-bold text-teal-700 text-sm">
                        {hasPrice
                          ? `₹${Number(p.unit_price).toLocaleString("en-IN")}`
                          : "No Price"}
                      </span>
                      <span
                        className={`text-xs ${
                          stock <= 0 ? "text-red-600 font-medium" : "text-slate-500"
                        }`}
                      >
                        Stock: {p.qty !== null ? `${stock} ${p.unit}` : "—"}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Cart & Checkout */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between h-fit sticky top-6">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-teal-600" />
                  Current Bill
                </h2>
                {cart.length > 0 && (
                  <button
                    onClick={() => setCart([])}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Clear
                  </button>
                )}
              </div>

              {/* Cart Items */}
              <div className="divide-y divide-slate-100 max-h-[36vh] overflow-y-auto my-3">
                {cart.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-400">
                    Click items on the left to add them to the bill.
                  </p>
                ) : (
                  cart.map((item) => (
                    <div
                      key={item.product.id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          ₹{item.unitPrice.toLocaleString("en-IN")} × {item.qty}{" "}
                          {item.product.unit}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateCartQty(item.product.id, -1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium">
                          {item.qty}
                        </span>
                        <button
                          onClick={() => updateCartQty(item.product.id, 1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => updateCartQty(item.product.id, -item.qty)}
                          className="p-1 text-slate-400 hover:text-red-600 ml-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Customer & Totals */}
            <div className="space-y-3 pt-3 border-t border-slate-200 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Customer Name (optional)"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
                <input
                  type="text"
                  placeholder="Phone (optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Discount (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) =>
                      setPaymentMode(
                        e.target.value as "Cash" | "UPI" | "Card" | "Mixed"
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                    <option value="Mixed">Mixed</option>
                  </select>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>₹{subtotal.toLocaleString("en-IN")}</span>
                </div>
                {discountVal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-₹{discountVal.toLocaleString("en-IN")}</span>
                  </div>
                )}
                {shop.vat_enabled && (
                  <div className="flex justify-between text-slate-600">
                    <span>Tax ({shop.vat_rate}%)</span>
                    <span>₹{taxAmount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total</span>
                  <span>₹{grandTotal.toLocaleString("en-IN")}</span>
                </div>
              </div>

              <button
                onClick={handleCheckout}
                disabled={cart.length === 0 || processing}
                className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white font-semibold py-2.5 rounded-lg transition disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                {processing ? "Completing Sale..." : "Complete Sale & Print"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {activeInvoice && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 print:shadow-none print:rounded-none print:max-w-none">
            <div className="flex items-center justify-between mb-4 print:hidden">
              <h3 className="font-bold text-slate-900">Invoice Preview</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-medium hover:bg-teal-700"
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
            <div className="border border-slate-200 rounded-xl p-5 text-sm space-y-4 print:border-0 print:p-0">
              <div className="text-center border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">{shop.name}</h2>
                <p className="text-xs text-slate-500">
                  Imported Goods & Retail • Invoice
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
                <div className="text-right">
                  <p>{new Date(activeInvoice.created_at).toLocaleDateString("en-IN")}</p>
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
                <tbody className="divide-y divide-slate-100">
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

              <div className="border-t border-slate-200 pt-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{Number(activeInvoice.subtotal).toLocaleString("en-IN")}</span>
                </div>
                {Number(activeInvoice.discount) > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span>-₹{Number(activeInvoice.discount).toLocaleString("en-IN")}</span>
                  </div>
                )}
                {Number(activeInvoice.tax_amount) > 0 && (
                  <div className="flex justify-between">
                    <span>Tax</span>
                    <span>₹{Number(activeInvoice.tax_amount).toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold text-slate-900 pt-1 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>₹{Number(activeInvoice.total).toLocaleString("en-IN")}</span>
                </div>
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
