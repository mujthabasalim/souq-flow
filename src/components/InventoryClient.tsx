"use client";

import { useState, useMemo } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  Plus,
  Upload,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  Package,
  X,
} from "lucide-react";

export type Product = {
  id: string;
  shop_id: string;
  sku: string;
  category: string;
  sub_category: string | null;
  brand: string | null;
  name: string;
  variant: string | null;
  condition: "New" | "Used";
  qty: number | null;
  unit: string;
  cost_price: number | null;
  unit_price: number | null;
  low_stock_threshold: number;
  needs_audit: boolean;
  is_public: boolean;
};

function getStockStatus(p: Product) {
  if (p.needs_audit || p.qty === null || p.unit_price === null) {
    if (p.qty === 0) return "Out of Stock";
    return "Needs Audit";
  }
  if (p.qty <= 0) return "Out of Stock";
  if (p.qty <= p.low_stock_threshold) return "Low Stock";
  return "In Stock";
}

const STATUS_BADGE: Record<string, string> = {
  "In Stock": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Low Stock": "bg-amber-50 text-amber-700 border-amber-200",
  "Out of Stock": "bg-red-50 text-red-700 border-red-200",
  "Needs Audit": "bg-purple-50 text-purple-700 border-purple-200",
};

export default function InventoryClient({
  shopId,
  initialProducts,
}: {
  shopId: string;
  initialProducts: Product[];
}) {
  const supabase = createClient();
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);

  // CSV Import state
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Form state
  const [form, setForm] = useState({
    sku: "",
    category: "",
    sub_category: "",
    brand: "Unbranded",
    name: "",
    variant: "",
    condition: "New" as "New" | "Used",
    qty: "",
    unit: "nos",
    cost_price: "",
    unit_price: "",
    low_stock_threshold: "3",
    is_public: true,
  });

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort();
  }, [products]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === "ALL" || p.category === categoryFilter;
      const matchesCond =
        conditionFilter === "ALL" || p.condition === conditionFilter;
      const status = getStockStatus(p);
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      return matchesSearch && matchesCat && matchesCond && matchesStatus;
    });
  }, [products, search, categoryFilter, conditionFilter, statusFilter]);

  const stats = useMemo(() => {
    let totalUnits = 0;
    let totalValue = 0;
    let needsAudit = 0;
    for (const p of products) {
      const q = Number(p.qty || 0);
      const price = Number(p.unit_price || 0);
      totalUnits += q;
      totalValue += q * price;
      if (getStockStatus(p) === "Needs Audit") needsAudit++;
    }
    return {
      totalSkus: products.length,
      totalUnits,
      totalValue,
      needsAudit,
    };
  }, [products]);

  function openAdd() {
    setEditing(null);
    setForm({
      sku: `MB-${String(products.length + 1).padStart(3, "0")}`,
      category: categories[0] || "General",
      sub_category: "",
      brand: "Unbranded",
      name: "",
      variant: "",
      condition: "New",
      qty: "1",
      unit: "nos",
      cost_price: "",
      unit_price: "",
      low_stock_threshold: "3",
      is_public: true,
    });
    setIsModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      sku: p.sku,
      category: p.category,
      sub_category: p.sub_category || "",
      brand: p.brand || "Unbranded",
      name: p.name,
      variant: p.variant || "",
      condition: p.condition,
      qty: p.qty !== null ? String(p.qty) : "",
      unit: p.unit || "nos",
      cost_price: p.cost_price !== null ? String(p.cost_price) : "",
      unit_price: p.unit_price !== null ? String(p.unit_price) : "",
      low_stock_threshold: String(p.low_stock_threshold ?? 3),
      is_public: p.is_public,
    });
    setIsModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);

    const qtyVal = form.qty.trim() === "" ? null : Number(form.qty);
    const priceVal =
      form.unit_price.trim() === "" ? null : Number(form.unit_price);
    const costVal =
      form.cost_price.trim() === "" ? null : Number(form.cost_price);

    const payload = {
      shop_id: shopId,
      sku: form.sku.trim(),
      category: form.category.trim(),
      sub_category: form.sub_category.trim() || null,
      brand: form.brand.trim() || "Unbranded",
      name: form.name.trim(),
      variant: form.variant.trim() || null,
      condition: form.condition,
      qty: qtyVal,
      unit: form.unit.trim() || "nos",
      cost_price: costVal,
      unit_price: priceVal,
      low_stock_threshold: Number(form.low_stock_threshold || 3),
      needs_audit: qtyVal === null || priceVal === null,
      is_public: form.is_public,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { data, error } = await supabase
        .from("products")
        .update(payload)
        .eq("id", editing.id)
        .select()
        .single();
      if (!error && data) {
        setProducts((prev) =>
          prev.map((item) => (item.id === editing.id ? data : item))
        );
        setIsModalOpen(false);
      } else {
        alert(error?.message || "Failed to update product");
      }
    } else {
      const { data, error } = await supabase
        .from("products")
        .insert(payload)
        .select()
        .single();
      if (!error && data) {
        setProducts((prev) => [...prev, data]);
        setIsModalOpen(false);
      } else {
        alert(error?.message || "Failed to add product");
      }
    }
    setSaving(false);
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this product?")) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (!error) {
      setProducts((prev) => prev.filter((p) => p.id !== id));
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportMsg(null);

    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      // Find header row (looks for SKU and Product Name)
      const headerIdx = lines.findIndex(
        (l) => l.toLowerCase().includes("sku") && l.toLowerCase().includes("product")
      );
      if (headerIdx === -1) {
        setImportMsg("Could not find header row with 'SKU' and 'Product Name'.");
        setImporting(false);
        return;
      }

      const parseRow = (row: string) => {
        const result: string[] = [];
        let current = "";
        let inQuotes = false;
        for (let i = 0; i < row.length; i++) {
          const ch = row[i];
          if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === "," && !inQuotes) {
            result.push(current.trim());
            current = "";
          } else {
            current += ch;
          }
        }
        result.push(current.trim());
        return result;
      };

      const rowsToUpsert = [];
      for (let i = headerIdx + 1; i < lines.length; i++) {
        const cols = parseRow(lines[i]);
        const sku = cols[0];
        if (!sku || !sku.startsWith("MB-")) continue;

        const category = cols[1] || "General";
        const sub_category = cols[2] || null;
        const brand = cols[3] || "Unbranded";
        const name = cols[4] || sku;
        const variant = cols[5] || null;
        const condition = cols[6]?.toLowerCase() === "used" ? "Used" : "New";
        const rawQty = cols[7]?.replace(/[^0-9.]/g, "");
        const qty = rawQty ? Number(rawQty) : null;
        const unit = cols[8] || "nos";
        const rawPrice = cols[9]?.replace(/[^0-9.]/g, "");
        const unit_price = rawPrice ? Number(rawPrice) : null;

        rowsToUpsert.push({
          shop_id: shopId,
          sku,
          category,
          sub_category,
          brand,
          name,
          variant,
          condition,
          qty,
          unit,
          unit_price,
          needs_audit: qty === null || unit_price === null,
          is_public: true,
        });
      }

      if (rowsToUpsert.length === 0) {
        setImportMsg("No valid product rows found (expected SKUs starting with MB-).");
        setImporting(false);
        return;
      }

      const { error } = await supabase
        .from("products")
        .upsert(rowsToUpsert, { onConflict: "shop_id,sku" });

      if (error) {
        setImportMsg(`Import error: ${error.message}`);
      } else {
        const { data: refreshed } = await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId)
          .order("sku", { ascending: true });
        if (refreshed) setProducts(refreshed);
        setImportMsg(`Successfully imported/updated ${rowsToUpsert.length} products!`);
      }
    } catch (err) {
      setImportMsg(`Failed to parse CSV: ${String(err)}`);
    }
    setImporting(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage new & used items, stock levels, and audit alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setImportMsg(null);
              setIsImportOpen(true);
            }}
            className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition"
          >
            <Upload className="w-4 h-4" />
            Import CSV
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase">Total SKUs</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.totalSkus}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase">Total Units</p>
          <p className="text-2xl font-bold text-slate-900 mt-1">{stats.totalUnits}</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase">Stock Value</p>
          <p className="text-2xl font-bold text-teal-700 mt-1">
            ₹{stats.totalValue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500 uppercase flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-purple-600" />
            Needs Audit
          </p>
          <p className="text-2xl font-bold text-purple-700 mt-1">{stats.needsAudit}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search SKU, name, brand..."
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
        <select
          value={conditionFilter}
          onChange={(e) => setConditionFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="ALL">All Conditions</option>
          <option value="New">New</option>
          <option value="Used">Used</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
          <option value="Needs Audit">Needs Audit</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Condition</th>
                <th className="px-4 py-3 text-right">Stock</th>
                <th className="px-4 py-3 text-right">Price (₹)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    <Package className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                    No products found. Add a product or import your CSV!
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const status = getStockStatus(p);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-600">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {[p.brand, p.variant].filter(Boolean).join(" • ")}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.category}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-xs font-medium ${
                            p.condition === "Used"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {p.condition}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {p.qty !== null ? `${p.qty} ${p.unit}` : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-medium">
                        {p.unit_price !== null
                          ? `₹${Number(p.unit_price).toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_BADGE[status]}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-500 hover:text-teal-600 rounded"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(p.id)}
                            className="p-1.5 text-slate-500 hover:text-red-600 rounded"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">
                {editing ? "Edit Product" : "Add Product"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">SKU *</label>
                  <input
                    required
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Condition</label>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({ ...form, condition: e.target.value as "New" | "Used" })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Category *
                  </label>
                  <input
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Brand</label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Qty</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Unit</label>
                  <input
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="nos, pack, kg"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.unit_price}
                    onChange={(e) => setForm({ ...form, unit_price: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="is_public"
                  checked={form.is_public}
                  onChange={(e) => setForm({ ...form, is_public: e.target.checked })}
                />
                <label htmlFor="is_public" className="text-slate-700">
                  Show on public website
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-bold">Import Inventory CSV</h2>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600 mb-4">
              Export your Excel sheet as <strong>.csv</strong> and upload it here.
              Items missing quantity or price will automatically be marked as{" "}
              <span className="text-purple-700 font-medium">Needs Audit</span>.
            </p>
            <input
              type="file"
              accept=".csv"
              disabled={importing}
              onChange={handleCsvUpload}
              className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100"
            />
            {importing && (
              <p className="text-sm text-slate-500 mt-3">Importing products...</p>
            )}
            {importMsg && (
              <div className="mt-3 p-3 rounded-lg bg-slate-100 text-sm text-slate-800">
                {importMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
