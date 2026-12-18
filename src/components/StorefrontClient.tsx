"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import {
  Search,
  Store,
  MessageCircle,
  ShoppingBag,
  ArrowLeftRight,
  Plus,
  Minus,
  X,
  Lock,
} from "lucide-react";

type PublicProduct = {
  id: string;
  sku: string;
  category: string;
  sub_category: string | null;
  brand: string | null;
  name: string;
  variant: string | null;
  condition: "New" | "Used";
  qty: number;
  unit: string;
  unit_price: number;
  low_stock_threshold: number;
};

type PublicRate = {
  id: string;
  currency_code: string;
  currency_name: string;
  buy_rate: number;
  sell_rate: number;
};

type ShopInfo = {
  name: string;
  address: string | null;
  whatsapp_number: string | null;
  currency_symbol: string;
};

type CartItem = {
  product: PublicProduct;
  qty: number;
};

export default function StorefrontClient({
  shop,
  products,
  rates,
}: {
  shop: ShopInfo;
  products: PublicProduct[];
  rates: PublicRate[];
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [condition, setCondition] = useState<"ALL" | "New" | "Used">("ALL");
  const [sortBy, setSortBy] = useState<"default" | "price-asc" | "price-desc">("default");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const whatsappDigits = (shop.whatsapp_number || "").replace(/[^0-9]/g, "");

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort();
  }, [products]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchesCat = category === "ALL" || p.category === category;
      const matchesCond = condition === "ALL" || p.condition === condition;
      return matchesSearch && matchesCat && matchesCond;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => Number(a.unit_price) - Number(b.unit_price));
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => Number(b.unit_price) - Number(a.unit_price));
    }
    return list;
  }, [products, search, category, condition, sortBy]);

  function addToCart(product: PublicProduct) {
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, qty: c.qty + 1 } : c
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) =>
          c.product.id === productId ? { ...c, qty: Math.max(0, c.qty + delta) } : c
        )
        .filter((c) => c.qty > 0)
    );
  }

  const cartCount = cart.reduce((sum, c) => sum + c.qty, 0);
  const cartTotal = cart.reduce(
    (sum, c) => sum + c.qty * Number(c.product.unit_price),
    0
  );

  function buildWhatsAppUrl(message: string) {
    const encoded = encodeURIComponent(message);
    return whatsappDigits
      ? `https://wa.me/${whatsappDigits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }

  function handleSingleWhatsApp(p: PublicProduct) {
    const msg = `Hi ${shop.name}, I'm interested in:\n• ${p.name} (${p.sku}) - ${shop.currency_symbol}${Number(p.unit_price).toLocaleString("en-IN")}\nIs it available?`;
    window.open(buildWhatsAppUrl(msg), "_blank");
  }

  function handleCartWhatsApp() {
    if (cart.length === 0) return;
    const lines = cart.map(
      (c, i) =>
        `${i + 1}. ${c.product.name} (${c.product.sku}) × ${c.qty} = ${shop.currency_symbol}${(
          c.qty * Number(c.product.unit_price)
        ).toLocaleString("en-IN")}`
    );
    const msg = `Hi ${shop.name}, I would like to order/inquire about:\n\n${lines.join(
      "\n"
    )}\n\nEstimated Total: ${shop.currency_symbol}${cartTotal.toLocaleString("en-IN")}`;
    window.open(buildWhatsAppUrl(msg), "_blank");
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-lg leading-tight text-slate-900">
                {shop.name}
              </h1>
              <p className="text-xs text-slate-500">
                Duty-Paid Imported Goods • New & Used • Money Exchange
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCartOpen(true)}
              className="relative flex items-center gap-2 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Inquiry Cart</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-white text-teal-700 rounded-full">
                  {cartCount}
                </span>
              )}
            </button>
            <Link
              href="/login"
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 transition"
              title="Staff Login"
            >
              <Lock className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        {/* Money Exchange Public Banner */}
        {rates.length > 0 && (
          <section className="bg-gradient-to-r from-teal-700 to-emerald-700 text-white rounded-2xl p-5 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-teal-100 text-xs font-semibold uppercase tracking-wider">
                  <ArrowLeftRight className="w-4 h-4" />
                  Today&apos;s Money Exchange Rates
                </div>
                <p className="text-sm text-teal-50 mt-1">
                  Fast & reliable currency exchange available in-store.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {rates.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-3.5 py-2 text-xs"
                  >
                    <p className="font-bold text-sm">{r.currency_code}</p>
                    <p className="text-teal-50">
                      Buy: ₹{r.buy_rate} • Sell: ₹{r.sell_rate}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Search & Filters */}
        <section className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search imported snacks, watches, tools, electronics..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <select
              value={condition}
              onChange={(e) =>
                setCondition(e.target.value as "ALL" | "New" | "Used")
              }
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="ALL">All Conditions</option>
              <option value="New">Brand New</option>
              <option value="Used">Pre-Owned / Used</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(
                  e.target.value as "default" | "price-asc" | "price-desc"
                )
              }
              className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
            >
              <option value="default">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={() => setCategory("ALL")}
              className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                category === "ALL"
                  ? "bg-teal-600 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition ${
                  category === cat
                    ? "bg-teal-600 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 py-16 text-center text-slate-500">
            <p className="font-medium">No matching products available right now.</p>
            <p className="text-xs mt-1">Try clearing your search or category filter.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {filtered.map((p) => {
              const isLow = Number(p.qty) <= Number(p.low_stock_threshold || 3);
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between hover:shadow-md transition"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 truncate">{p.category}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-medium shrink-0 ${
                          p.condition === "Used"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {p.condition}
                      </span>
                    </div>

                    <h3 className="font-semibold text-slate-900 mt-2 line-clamp-2">
                      {p.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {[p.brand, p.variant].filter(Boolean).join(" • ")}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-3">
                    <div className="flex items-baseline justify-between">
                      <span className="text-lg font-bold text-slate-900">
                        {shop.currency_symbol}
                        {Number(p.unit_price).toLocaleString("en-IN")}
                      </span>
                      <span
                        className={`text-[11px] font-medium ${
                          isLow ? "text-amber-600" : "text-emerald-600"
                        }`}
                      >
                        {isLow ? `Only ${p.qty} left` : "In Stock"}
                      </span>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => addToCart(p)}
                        className="flex-1 py-2 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
                      >
                        + Add to Cart
                      </button>
                      <button
                        onClick={() => handleSingleWhatsApp(p)}
                        className="py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium flex items-center gap-1 transition"
                        title="Order via WhatsApp"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-5 text-center text-xs text-slate-500">
        <p className="font-medium text-slate-700">{shop.name}</p>
        {shop.address && <p className="mt-0.5">{shop.address}</p>}
      </footer>

      {/* WhatsApp Inquiry Cart Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end">
          <div className="bg-white w-full max-w-md h-full flex flex-col justify-between p-6">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <h2 className="font-bold text-lg flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-teal-600" />
                  Your Inquiry Cart
                </h2>
                <button
                  onClick={() => setIsCartOpen(false)}
                  className="p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="divide-y divide-slate-100 max-h-[65vh] overflow-y-auto my-4">
                {cart.length === 0 ? (
                  <p className="py-12 text-center text-sm text-slate-500">
                    Your cart is empty. Add items to inquire or order via WhatsApp.
                  </p>
                ) : (
                  cart.map((c) => (
                    <div
                      key={c.product.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm text-slate-900 truncate">
                          {c.product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {shop.currency_symbol}
                          {Number(c.product.unit_price).toLocaleString("en-IN")} ×{" "}
                          {c.qty}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(c.product.id, -1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium">
                          {c.qty}
                        </span>
                        <button
                          onClick={() => updateQty(c.product.id, 1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex justify-between font-bold text-base">
                <span>Estimated Total</span>
                <span>
                  {shop.currency_symbol}
                  {cartTotal.toLocaleString("en-IN")}
                </span>
              </div>
              <button
                onClick={handleCartWhatsApp}
                disabled={cart.length === 0}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition disabled:opacity-50"
              >
                <MessageCircle className="w-4 h-4" />
                Send Order on WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
