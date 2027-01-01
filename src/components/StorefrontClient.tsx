"use client";

import { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import Pagination from "@/components/Pagination";
import { formatProductTitle } from "@/lib/format";
import { ThemeToggle } from "@/components/ThemeProvider";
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
  Sparkles,
  Image as ImageIcon,
  MapPin,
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
  pack_size?: number | null;
  pack_price?: number | null;
  pack_unit?: string | null;
  offer_price?: number | null;
  offer_label?: string | null;
  description?: string | null;
  image_url?: string | null;
  image_urls?: string[] | null;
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
  promo_banner_enabled?: boolean;
  promo_banner_text?: string | null;
};

type CartItem = {
  product: PublicProduct;
  qty: number;
};

const STORE_PAGE_SIZE = 16;

function getEffectivePrice(p: PublicProduct) {
  return p.offer_price !== null && p.offer_price !== undefined
    ? Number(p.offer_price)
    : Number(p.unit_price);
}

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
  const [sortBy, setSortBy] = useState<"default" | "price-asc" | "price-desc">(
    "default"
  );
  const [page, setPage] = useState(1);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(
    null
  );
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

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
        p.category.toLowerCase().includes(q) ||
        (p.sub_category || "").toLowerCase().includes(q);
      const matchesCat = category === "ALL" || p.category === category;
      const matchesCond = condition === "ALL" || p.condition === condition;
      return matchesSearch && matchesCat && matchesCond;
    });

    if (sortBy === "price-asc") {
      return [...list].sort(
        (a, b) => getEffectivePrice(a) - getEffectivePrice(b)
      );
    }
    if (sortBy === "price-desc") {
      return [...list].sort(
        (a, b) => getEffectivePrice(b) - getEffectivePrice(a)
      );
    }
    return list;
  }, [products, search, category, condition, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, category, condition, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / STORE_PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * STORE_PAGE_SIZE;
    return filtered.slice(start, start + STORE_PAGE_SIZE);
  }, [filtered, page]);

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
          c.product.id === productId
            ? { ...c, qty: Math.max(0, c.qty + delta) }
            : c
        )
        .filter((c) => c.qty > 0)
    );
  }

  const cartCount = cart.reduce((sum, c) => sum + c.qty, 0);
  const cartTotal = cart.reduce(
    (sum, c) => sum + c.qty * getEffectivePrice(c.product),
    0
  );

  function buildWhatsAppUrl(message: string) {
    const encoded = encodeURIComponent(message);
    return whatsappDigits
      ? `https://wa.me/${whatsappDigits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }

  function handleSingleWhatsApp(p: PublicProduct) {
    const price = getEffectivePrice(p);
    const title = formatProductTitle(p.name, p.brand);
    const msg = `Hi ${shop.name}, I'm interested in:\n• ${title} (${p.sku}) - ${shop.currency_symbol}${price.toLocaleString("en-IN")}\nIs it available?`;
    window.open(buildWhatsAppUrl(msg), "_blank");
  }

  function handleCartWhatsApp() {
    if (cart.length === 0) return;
    const lines = cart.map(
      (c, i) =>
        `${i + 1}. ${formatProductTitle(c.product.name, c.product.brand)} (${c.product.sku}) × ${c.qty} = ${shop.currency_symbol}${(
          c.qty * getEffectivePrice(c.product)
        ).toLocaleString("en-IN")}`
    );
    const msg = `Hi ${shop.name}, I would like to order/inquire about:\n\n${lines.join(
      "\n"
    )}\n\nEstimated Total: ${shop.currency_symbol}${cartTotal.toLocaleString("en-IN")}`;
    window.open(buildWhatsAppUrl(msg), "_blank");
  }

  return (
    <div className="min-h-screen bg-[#f7f5f0] dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] flex flex-col">
      {/* Optional Promo / Offer Banner */}
      {shop.promo_banner_enabled && shop.promo_banner_text && (
        <div className="bg-[#b87a1e] dark:bg-[#d99b38] text-white dark:text-[#0e1110] text-xs sm:text-sm font-medium py-2 px-4 text-center flex items-center justify-center gap-2">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>{shop.promo_banner_text}</span>
        </div>
      )}

      {/* Navbar */}
      <header className="bg-white/90 dark:bg-[#161a18]/90 backdrop-blur-md border-b border-[#e3dfd5] dark:border-[#2a302c] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-semibold text-base sm:text-lg leading-tight tracking-tight truncate">
                {shop.name}
              </h1>
              <p className="text-[11px] sm:text-xs text-[#5d6560] dark:text-[#98a09b] truncate">
                Duty-Paid Imports • New &amp; Pre-Owned • Money Exchange
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle />
            {whatsappDigits && (
              <a
                href={buildWhatsAppUrl(`Hi ${shop.name}, I have a question!`)}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            )}
            <button
              onClick={() => setIsCartOpen(true)}
              className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-xs sm:text-sm font-semibold transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Inquiry Cart</span>
              {cartCount > 0 && (
                <span className="px-1.5 py-0.5 text-[11px] font-bold bg-white dark:bg-[#0e1110] text-[#0f5c4d] dark:text-[#2ca58d] rounded-full tabular-nums">
                  {cartCount}
                </span>
              )}
            </button>
            <Link
              href="/login"
              className="p-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
              title="Staff Login"
            >
              <Lock className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 flex-1">
        {/* Mercantile Hero & Live Exchange Rate Board */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div
            className={`${
              rates.length > 0 ? "lg:col-span-6" : "lg:col-span-12"
            } bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl p-6 flex flex-col justify-between gap-4`}
          >
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-[#0f5c4d] dark:text-[#2ca58d]">
                Curated Duty-Paid Catalog
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight leading-snug">
                Imported goods, inspected pre-owned finds &amp; daily FX.
              </h2>
              <p className="text-sm text-[#5d6560] dark:text-[#98a09b] max-w-xl">
                Browse live in-store stock below, build an inquiry cart, or
                message us directly on WhatsApp to reserve an item.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#e3dfd5] dark:border-[#2a302c] text-xs text-[#5d6560] dark:text-[#98a09b]">
              <span className="tabular-nums">
                <strong className="text-[#161917] dark:text-[#f2efe9]">
                  {products.length}
                </strong>{" "}
                items in stock
              </span>
              <span>•</span>
              <span className="tabular-nums">
                <strong className="text-[#161917] dark:text-[#f2efe9]">
                  {categories.length}
                </strong>{" "}
                categories
              </span>
              {shop.address && (
                <>
                  <span className="hidden sm:inline">•</span>
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    {shop.address}
                  </span>
                </>
              )}
            </div>
          </div>

          {rates.length > 0 && (
            <div className="lg:col-span-6 bg-[#161917] dark:bg-[#161a18] text-[#f2efe9] border border-[#2a302c] rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-[#d99b38] text-xs font-semibold uppercase tracking-widest">
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Today&apos;s Exchange Counter
                  </div>
                  <p className="text-xs text-[#98a09b] mt-1">
                    In-store currency exchange rates (per 1 unit)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {rates.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5"
                  >
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="font-mono font-semibold text-sm text-white">
                        {r.currency_code}
                      </span>
                      <span className="text-[10px] text-[#98a09b] truncate">
                        {r.currency_name}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[#98a09b]">
                        Buy{" "}
                        <strong className="text-emerald-400">
                          {shop.currency_symbol}
                          {r.buy_rate}
                        </strong>
                      </span>
                      <span className="text-[#98a09b]">
                        Sell{" "}
                        <strong className="text-amber-300">
                          {shop.currency_symbol}
                          {r.sell_rate}
                        </strong>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Search & Filters */}
        <section className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] space-y-3.5">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search snacks, watches, tools, laptops, SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-3.5 py-2.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-[#f7f5f0]/60 dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] placeholder:text-[#5d6560]/70 dark:placeholder:text-[#98a09b]/60 focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
              />
            </div>
            <div className="grid grid-cols-2 sm:flex gap-2.5">
              <select
                value={condition}
                onChange={(e) =>
                  setCondition(e.target.value as "ALL" | "New" | "Used")
                }
                className="px-3.5 py-2.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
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
                className="px-3.5 py-2.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
              >
                <option value="default">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>

          {/* Category Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setCategory("ALL")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                category === "ALL"
                  ? "bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110]"
                  : "bg-[#efece4] dark:bg-[#1e2320] text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
              }`}
            >
              All ({products.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  category === cat
                    ? "bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110]"
                    : "bg-[#efece4] dark:bg-[#1e2320] text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Product Grid */}
        {paginated.length === 0 ? (
          <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] py-16 text-center text-[#5d6560] dark:text-[#98a09b]">
            <p className="font-medium text-[#161917] dark:text-[#f2efe9]">
              No matching products available right now.
            </p>
            <p className="text-xs mt-1">
              Try clearing your search or category filter.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
              {paginated.map((p) => {
                const isLow =
                  Number(p.qty) <= Number(p.low_stock_threshold || 3);
                const hasOffer =
                  p.offer_price !== null &&
                  p.offer_price !== undefined &&
                  Number(p.offer_price) < Number(p.unit_price);
                const displayPrice = getEffectivePrice(p);

                return (
                  <div
                    key={p.id}
                    className="group bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden flex flex-col justify-between hover:border-[#0f5c4d]/40 dark:hover:border-[#2ca58d]/40 hover:shadow-md transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProduct(p);
                        setActivePhotoIdx(0);
                      }}
                      className="text-left block w-full"
                    >
                      <div className="relative aspect-[4/3] bg-[#efece4] dark:bg-[#1e2320] flex items-center justify-center overflow-hidden">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <ImageIcon className="w-8 h-8 text-[#5d6560]/40 dark:text-[#98a09b]/40" />
                        )}
                        {p.image_urls && p.image_urls.length > 1 && (
                          <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium backdrop-blur-xs">
                            {p.image_urls.length} photos
                          </span>
                        )}
                        {hasOffer && (
                          <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#b87a1e] text-white text-[10px] font-bold tracking-wide shadow-xs">
                            {p.offer_label || "OFFER"}
                          </span>
                        )}
                        <span
                          className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-semibold backdrop-blur-xs ${
                            p.condition === "Used"
                              ? "bg-amber-100/95 text-amber-900 dark:bg-amber-900/80 dark:text-amber-200"
                              : "bg-white/90 text-[#0f5c4d] dark:bg-[#0e1110]/85 dark:text-[#2ca58d]"
                          }`}
                        >
                          {p.condition}
                        </span>
                      </div>

                      <div className="p-4 pb-2.5">
                        <p className="text-[11px] font-medium text-[#5d6560] dark:text-[#98a09b] truncate">
                          {p.category}
                          {p.sub_category ? ` • ${p.sub_category}` : ""}
                        </p>
                        <h3 className="font-semibold text-[#161917] dark:text-[#f2efe9] mt-1 line-clamp-2 leading-snug">
                          {formatProductTitle(p.name, p.brand)}
                        </h3>
                        <p className="text-xs text-[#5d6560] dark:text-[#98a09b] mt-1 truncate">
                          {[
                            p.brand && p.brand.toLowerCase() !== "unbranded"
                              ? p.brand
                              : null,
                            p.variant,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "\u00A0"}
                        </p>
                      </div>
                    </button>

                    <div className="p-4 pt-2.5 border-t border-[#e3dfd5]/70 dark:border-[#2a302c]/70 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span className="text-lg font-bold text-[#161917] dark:text-[#f2efe9]">
                            {shop.currency_symbol}
                            {displayPrice.toLocaleString("en-IN")}
                          </span>
                          {hasOffer && (
                            <span className="text-xs text-[#5d6560] dark:text-[#98a09b] line-through">
                              {shop.currency_symbol}
                              {Number(p.unit_price).toLocaleString("en-IN")}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-semibold tabular-nums ${
                            isLow
                              ? "text-[#b87a1e] dark:text-[#d99b38]"
                              : "text-[#0f5c4d] dark:text-[#2ca58d]"
                          }`}
                        >
                          {isLow ? `Only ${p.qty} left` : "In Stock"}
                        </span>
                      </div>

                      <div className="flex gap-2">
                        <button
                          onClick={() => addToCart(p)}
                          className="flex-1 py-2 px-3 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] text-xs font-semibold text-[#161917] dark:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
                        >
                          + Add to Cart
                        </button>
                        <button
                          onClick={() => handleSingleWhatsApp(p)}
                          className="py-2 px-3 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          title="Order via WhatsApp"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Inquire
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden">
              <Pagination
                page={page}
                totalPages={totalPages}
                totalItems={filtered.length}
                pageSize={STORE_PAGE_SIZE}
                onPageChange={setPage}
              />
            </div>
          </div>
        )}
      </main>

      <footer className="bg-white dark:bg-[#161a18] border-t border-[#e3dfd5] dark:border-[#2a302c] py-6 text-center text-xs text-[#5d6560] dark:text-[#98a09b]">
        <p className="font-semibold text-[#161917] dark:text-[#f2efe9]">
          {shop.name}
        </p>
        {shop.address && <p className="mt-1">{shop.address}</p>}
      </footer>

      {/* Product Details Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedProduct(null)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-[#5d6560] dark:text-[#98a09b]">
                  {selectedProduct.category}
                  {selectedProduct.sub_category
                    ? ` • ${selectedProduct.sub_category}`
                    : ""}
                </span>
                <h2 className="text-xl font-semibold tracking-tight mt-0.5">
                  {formatProductTitle(selectedProduct.name, selectedProduct.brand)}
                </h2>
              </div>
              <button
                onClick={() => setSelectedProduct(null)}
                aria-label="Close product details"
                className="p-1.5 rounded-lg text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const gallery =
                selectedProduct.image_urls &&
                selectedProduct.image_urls.length > 0
                  ? selectedProduct.image_urls
                  : selectedProduct.image_url
                    ? [selectedProduct.image_url]
                    : [];
              if (gallery.length === 0) return null;
              const currentSrc = gallery[activePhotoIdx] || gallery[0];
              return (
                <div className="space-y-2.5">
                  <img
                    src={currentSrc}
                    alt={selectedProduct.name}
                    className="w-full h-64 object-contain bg-[#efece4]/60 dark:bg-[#0e1110] rounded-xl border border-[#e3dfd5] dark:border-[#2a302c]"
                  />
                  {gallery.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {gallery.map((url, idx) => (
                        <button
                          key={`${url}-${idx}`}
                          type="button"
                          onClick={() => setActivePhotoIdx(idx)}
                          className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-opacity ${
                            idx === activePhotoIdx
                              ? "border-[#0f5c4d] dark:border-[#2ca58d]"
                              : "border-[#e3dfd5] dark:border-[#2a302c] opacity-65 hover:opacity-100"
                          }`}
                        >
                          <img
                            src={url}
                            alt={`Angle ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#efece4] dark:bg-[#1e2320] font-medium">
                {selectedProduct.condition}
              </span>
              {selectedProduct.brand &&
                selectedProduct.brand.toLowerCase() !== "unbranded" && (
                  <span className="px-2.5 py-1 rounded-lg bg-[#efece4] dark:bg-[#1e2320]">
                    Brand: {selectedProduct.brand}
                  </span>
                )}
              {selectedProduct.variant && (
                <span className="px-2.5 py-1 rounded-lg bg-[#efece4] dark:bg-[#1e2320]">
                  {selectedProduct.variant}
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-[#efece4] dark:bg-[#1e2320] text-[#5d6560] dark:text-[#98a09b] font-mono">
                {selectedProduct.sku}
              </span>
            </div>

            {selectedProduct.description && (
              <div className="bg-[#f7f5f0] dark:bg-[#0e1110] border border-[#e3dfd5] dark:border-[#2a302c] p-3.5 rounded-xl text-sm text-[#5d6560] dark:text-[#98a09b] whitespace-pre-line leading-relaxed">
                {selectedProduct.description}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[#e3dfd5] dark:border-[#2a302c]">
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {shop.currency_symbol}
                  {getEffectivePrice(selectedProduct).toLocaleString("en-IN")}
                </p>
                {selectedProduct.pack_price && selectedProduct.pack_size && (
                  <p className="text-xs text-[#0f5c4d] dark:text-[#2ca58d] font-medium mt-0.5">
                    Also available in {selectedProduct.pack_unit || "pack"} of{" "}
                    {selectedProduct.pack_size} for {shop.currency_symbol}
                    {Number(selectedProduct.pack_price).toLocaleString("en-IN")}
                  </p>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    addToCart(selectedProduct);
                    setSelectedProduct(null);
                  }}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] text-sm font-semibold hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
                >
                  + Add to Cart
                </button>
                <button
                  onClick={() => handleSingleWhatsApp(selectedProduct)}
                  className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Order
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp Inquiry Cart Drawer */}
      {isCartOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end"
          onClick={() => setIsCartOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border-l border-[#e3dfd5] dark:border-[#2a302c] w-full max-w-md h-full flex flex-col justify-between p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="min-h-0 flex flex-col flex-1">
              <div className="flex items-center justify-between pb-4 border-b border-[#e3dfd5] dark:border-[#2a302c]">
                <h2 className="font-semibold text-lg flex items-center gap-2">
                  <ShoppingBag className="w-5 h-5 text-[#0f5c4d] dark:text-[#2ca58d]" />
                  Your Inquiry Cart
                </h2>
                <button
                  onClick={() => setIsCartOpen(false)}
                  aria-label="Close cart"
                  className="p-1.5 rounded-lg text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c] flex-1 overflow-y-auto my-4 pr-1">
                {cart.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#5d6560] dark:text-[#98a09b]">
                    Your cart is empty. Add items to inquire or order via
                    WhatsApp.
                  </p>
                ) : (
                  cart.map((c) => (
                    <div
                      key={c.product.id}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-sm truncate">
                          {formatProductTitle(c.product.name, c.product.brand)}
                        </p>
                        <p className="text-xs text-[#5d6560] dark:text-[#98a09b] tabular-nums mt-0.5">
                          {shop.currency_symbol}
                          {getEffectivePrice(c.product).toLocaleString(
                            "en-IN"
                          )}{" "}
                          × {c.qty}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(c.product.id, -1)}
                          aria-label="Decrease quantity"
                          className="p-1.5 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-6 text-center text-sm font-medium tabular-nums">
                          {c.qty}
                        </span>
                        <button
                          onClick={() => updateQty(c.product.id, 1)}
                          aria-label="Increase quantity"
                          className="p-1.5 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[#e3dfd5] dark:border-[#2a302c] space-y-3">
              <div className="flex justify-between font-semibold text-base tabular-nums">
                <span>Estimated Total</span>
                <span>
                  {shop.currency_symbol}
                  {cartTotal.toLocaleString("en-IN")}
                </span>
              </div>
              <button
                onClick={handleCartWhatsApp}
                disabled={cart.length === 0}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold text-sm transition-colors disabled:opacity-40"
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
