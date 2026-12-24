"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useFeedback } from "@/components/FeedbackProvider";
import Pagination from "@/components/Pagination";
import { formatProductTitle } from "@/lib/format";
import {
  Plus,
  Upload,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  Package,
  X,
  Camera,
  Tag,
  Image as ImageIcon,
  Download,
  Zap,
  Printer,
  Check,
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
  pack_size?: number | null;
  pack_price?: number | null;
  pack_unit?: string | null;
  offer_price?: number | null;
  offer_label?: string | null;
  description?: string | null;
  image_url?: string | null;
  image_urls?: string[] | null;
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
  "In Stock":
    "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60",
  "Low Stock":
    "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
  "Out of Stock":
    "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60",
  "Needs Audit":
    "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800/60",
};

const PAGE_SIZE = 25;

export default function InventoryClient({
  shopId,
  initialProducts,
}: {
  shopId: string;
  initialProducts: Product[];
}) {
  const supabase = createClient();
  const router = useRouter();
  const { toast, confirm } = useFeedback();

  const [products, setProducts] = useState<Product[]>(initialProducts);
  useEffect(() => {
    setProducts(initialProducts);
  }, [initialProducts]);

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [conditionFilter, setConditionFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingImg, setUploadingImg] = useState(false);

  // CSV Import state
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Camera Scanner state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Quick Audit Mode & Price Tag Modal
  const [auditMode, setAuditMode] = useState(false);
  const [auditDrafts, setAuditDrafts] = useState<
    Record<string, { qty: string; price: string }>
  >({});
  const [savingAuditId, setSavingAuditId] = useState<string | null>(null);
  const [tagProduct, setTagProduct] = useState<Product | null>(null);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [isNewSubCategory, setIsNewSubCategory] = useState(false);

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
    pack_size: "",
    pack_price: "",
    pack_unit: "pack",
    offer_price: "",
    offer_label: "",
    description: "",
    image_url: "",
    image_urls: [] as string[],
    low_stock_threshold: "3",
    is_public: true,
  });

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean));
    return Array.from(set).sort();
  }, [products]);

  const subCategoriesForSelected = useMemo(() => {
    const set = new Set(
      products
        .filter((p) => !form.category || p.category === form.category)
        .map((p) => p.sub_category)
        .filter((s): s is string => Boolean(s))
    );
    return Array.from(set).sort();
  }, [products, form.category]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      const q = search.toLowerCase();
      const matchesSearch =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.brand || "").toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.sub_category || "").toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === "ALL" || p.category === categoryFilter;
      const matchesCond =
        conditionFilter === "ALL" || p.condition === conditionFilter;
      const status = getStockStatus(p);
      const matchesStatus = statusFilter === "ALL" || status === statusFilter;
      return matchesSearch && matchesCat && matchesCond && matchesStatus;
    });
  }, [products, search, categoryFilter, conditionFilter, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, categoryFilter, conditionFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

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
    const maxSkuNum = products.reduce((max, p) => {
      const match = p.sku.match(/^MB-(\d+)$/i);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 0);
    setEditing(null);
    setIsNewCategory(categories.length === 0);
    setIsNewSubCategory(false);
    setForm({
      sku: `MB-${String(maxSkuNum + 1).padStart(3, "0")}`,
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
      pack_size: "",
      pack_price: "",
      pack_unit: "pack",
      offer_price: "",
      offer_label: "",
      description: "",
      image_url: "",
      image_urls: [],
      low_stock_threshold: "3",
      is_public: true,
    });
    setIsModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setIsNewCategory(false);
    setIsNewSubCategory(false);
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
      pack_size: p.pack_size !== null && p.pack_size !== undefined ? String(p.pack_size) : "",
      pack_price: p.pack_price !== null && p.pack_price !== undefined ? String(p.pack_price) : "",
      pack_unit: p.pack_unit || "pack",
      offer_price: p.offer_price !== null && p.offer_price !== undefined ? String(p.offer_price) : "",
      offer_label: p.offer_label || "",
      description: p.description || "",
      image_url: p.image_url || "",
      image_urls:
        p.image_urls && p.image_urls.length > 0
          ? p.image_urls
          : p.image_url
          ? [p.image_url]
          : [],
      low_stock_threshold: String(p.low_stock_threshold ?? 3),
      is_public: p.is_public,
    });
    setIsModalOpen(true);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setUploadingImg(true);

    const uploadedUrls: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${shopId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

      const { error } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: true });

      if (error) {
        toast(`Image upload failed (${file.name}): ${error.message}`, "error");
      } else {
        const { data } = supabase.storage
          .from("product-images")
          .getPublicUrl(filePath);
        uploadedUrls.push(data.publicUrl);
      }
    }

    if (uploadedUrls.length > 0) {
      setForm((prev) => {
        const nextUrls = [...prev.image_urls, ...uploadedUrls];
        return {
          ...prev,
          image_urls: nextUrls,
          image_url: nextUrls[0] || prev.image_url,
        };
      });
      toast(`Uploaded ${uploadedUrls.length} image(s)!`, "success");
    }
    setUploadingImg(false);
  }

  function removeImage(idx: number) {
    setForm((prev) => {
      const nextUrls = prev.image_urls.filter((_, i) => i !== idx);
      return {
        ...prev,
        image_urls: nextUrls,
        image_url: nextUrls[0] || "",
      };
    });
  }

  function setCoverImage(idx: number) {
    setForm((prev) => {
      const chosen = prev.image_urls[idx];
      if (!chosen) return prev;
      const nextUrls = [chosen, ...prev.image_urls.filter((_, i) => i !== idx)];
      return {
        ...prev,
        image_urls: nextUrls,
        image_url: chosen,
      };
    });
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
      sku: editing ? editing.sku : form.sku.trim(),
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
      pack_size: form.pack_size.trim() ? Number(form.pack_size) : null,
      pack_price: form.pack_price.trim() ? Number(form.pack_price) : null,
      pack_unit: form.pack_unit.trim() || "pack",
      offer_price: form.offer_price.trim() ? Number(form.offer_price) : null,
      offer_label: form.offer_label.trim() || null,
      description: form.description.trim() || null,
      image_url: (form.image_urls[0] || form.image_url.trim()) || null,
      image_urls:
        form.image_urls.length > 0
          ? form.image_urls
          : form.image_url.trim()
          ? [form.image_url.trim()]
          : [],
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
        toast("Product updated successfully!", "success");
        router.refresh();
      } else {
        toast(error?.message || "Failed to update product", "error");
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
        toast("Product added to inventory!", "success");
        router.refresh();
      } else {
        toast(error?.message || "Failed to add product", "error");
      }
    }
    setSaving(false);
  }

  async function handleDelete(p: Product) {
    const ok = await confirm({
      title: "Delete Product",
      message: `Are you sure you want to delete "${p.name}" (${p.sku})? This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;

    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (!error) {
      setProducts((prev) => prev.filter((item) => item.id !== p.id));
      toast("Product deleted.", "success");
      router.refresh();
    } else {
      toast(error.message, "error");
    }
  }

  async function startCameraSearch() {
    setIsCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Use native BarcodeDetector if available
      if ("BarcodeDetector" in window) {
        const Detector = (window as unknown as { BarcodeDetector: new () => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
        const detector = new Detector();
        const interval = setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            clearInterval(interval);
            return;
          }
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              setSearch(codes[0].rawValue);
              toast(`Scanned: ${codes[0].rawValue}`, "success");
              stopCameraSearch();
              clearInterval(interval);
            }
          } catch {
            // ignore frame errors
          }
        }, 500);
      } else {
        toast("Camera opened. Note: BarcodeDetector is supported in Chrome/Edge on Android & Desktop.", "info");
      }
    } catch {
      toast("Could not access camera. Please allow camera permissions.", "error");
      setIsCameraOpen(false);
    }
  }

  function stopCameraSearch() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraOpen(false);
  }

  async function handleQuickAuditSave(p: Product) {
    const draft = auditDrafts[p.id];
    const nextQtyStr = draft?.qty ?? (p.qty !== null ? String(p.qty) : "");
    const nextPriceStr =
      draft?.price ?? (p.unit_price !== null ? String(p.unit_price) : "");

    const qtyVal = nextQtyStr.trim() === "" ? null : Number(nextQtyStr);
    const priceVal = nextPriceStr.trim() === "" ? null : Number(nextPriceStr);

    setSavingAuditId(p.id);
    const { data, error } = await supabase
      .from("products")
      .update({
        qty: qtyVal,
        unit_price: priceVal,
        needs_audit: qtyVal === null || priceVal === null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id)
      .select()
      .single();

    setSavingAuditId(null);
    if (error) {
      toast(error.message, "error");
    } else if (data) {
      setProducts((prev) => prev.map((item) => (item.id === p.id ? data : item)));
      toast(`Saved ${p.sku}`, "success");
      router.refresh();
    }
  }

  function handleExportCsv() {
    const headers = [
      "SKU",
      "Category",
      "Sub-Category",
      "Brand",
      "Product Name",
      "Variant",
      "Condition",
      "Qty",
      "Unit",
      "Cost Price",
      "Selling Price",
      "Offer Price",
      "Status",
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const rows = products.map((p) =>
      [
        p.sku,
        p.category,
        p.sub_category || "",
        p.brand || "",
        p.name,
        p.variant || "",
        p.condition,
        p.qty ?? "",
        p.unit,
        p.cost_price ?? "",
        p.unit_price ?? "",
        p.offer_price ?? "",
        getStockStatus(p),
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `muscat-bazar-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Inventory CSV exported!", "success");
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
        toast(error.message, "error");
      } else {
        const { data: refreshed } = await supabase
          .from("products")
          .select("*")
          .eq("shop_id", shopId)
          .order("sku", { ascending: true });
        if (refreshed) setProducts(refreshed);
        setImportMsg(`Successfully imported/updated ${rowsToUpsert.length} products!`);
        toast(`Imported ${rowsToUpsert.length} products!`, "success");
        router.refresh();
      }
    } catch (err) {
      setImportMsg(`Failed to parse CSV: ${String(err)}`);
    }
    setImporting(false);
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Inventory</h1>
          <p className="text-sm text-[#5d6560] dark:text-[#98a09b]">
            Manage new &amp; used items, pack pricing, offers, and audit alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setAuditMode((prev) => !prev);
              if (!auditMode) setStatusFilter("Needs Audit");
              else setStatusFilter("ALL");
            }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-sm font-medium transition-colors ${
              auditMode
                ? "bg-purple-600 text-white border-purple-600"
                : "border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
            }`}
          >
            <Zap className="w-4 h-4" />
            {auditMode ? "Exit Audit Mode" : "Quick Audit"}
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18] text-sm font-medium hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={() => {
              setImportMsg(null);
              setIsImportOpen(true);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18] text-sm font-medium hover:bg-[#efece4] dark:hover:bg-[#1e2320] transition-colors"
          >
            <Upload className="w-4 h-4" />
            Import CSV
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] text-sm font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider">
            Total SKUs
          </p>
          <p className="text-2xl font-bold mt-1.5 tabular-nums">
            {stats.totalSkus}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider">
            Total Units
          </p>
          <p className="text-2xl font-bold mt-1.5 tabular-nums">
            {stats.totalUnits}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider">
            Stock Value
          </p>
          <p className="text-2xl font-bold text-[#0f5c4d] dark:text-[#2ca58d] mt-1.5 tabular-nums">
            ₹{stats.totalValue.toLocaleString("en-IN")}
          </p>
        </div>
        <div className="bg-white dark:bg-[#161a18] p-5 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c]">
          <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase tracking-wider flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
            Needs Audit
          </p>
          <p className="text-2xl font-bold text-purple-700 dark:text-purple-400 mt-1.5 tabular-nums">
            {stats.needsAudit}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#161a18] p-4 rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] flex flex-wrap gap-3 items-center print:hidden">
        <div className="relative flex-1 min-w-[220px] flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#5d6560] dark:text-[#98a09b] absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search SKU, name, brand, sub-category..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-[#f7f5f0]/60 dark:bg-[#0e1110] focus:outline-none focus:ring-2 focus:ring-[#0f5c4d] dark:focus:ring-[#2ca58d]"
            />
          </div>
          <button
            type="button"
            onClick={startCameraSearch}
            className="px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320] flex items-center gap-1.5 text-sm transition-colors"
            title="Scan Barcode with Camera"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden sm:inline">Scan</span>
          </button>
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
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
          className="px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
        >
          <option value="ALL">All Conditions</option>
          <option value="New">New</option>
          <option value="Used">Used</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl text-sm bg-white dark:bg-[#0e1110]"
        >
          <option value="ALL">All Statuses</option>
          <option value="In Stock">In Stock</option>
          <option value="Low Stock">Low Stock</option>
          <option value="Out of Stock">Out of Stock</option>
          <option value="Needs Audit">Needs Audit</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-[#161a18] rounded-2xl border border-[#e3dfd5] dark:border-[#2a302c] overflow-hidden print:hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#efece4]/60 dark:bg-[#1e2320] border-b border-[#e3dfd5] dark:border-[#2a302c] text-xs uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b] font-semibold">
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
            <tbody className="divide-y divide-[#e3dfd5] dark:divide-[#2a302c]">
              {paginated.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-[#5d6560] dark:text-[#98a09b]"
                  >
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    No products found. Add a product or import your CSV!
                  </td>
                </tr>
              ) : (
                paginated.map((p) => {
                  const status = getStockStatus(p);
                  return (
                    <tr
                      key={p.id}
                      className="hover:bg-[#f7f5f0]/60 dark:hover:bg-[#1e2320]/60 transition-colors"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-[#5d6560] dark:text-[#98a09b]">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {p.image_url ? (
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-9 h-9 rounded-lg object-cover border border-[#e3dfd5] dark:border-[#2a302c] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[#efece4] dark:bg-[#1e2320] flex items-center justify-center text-[#5d6560] dark:text-[#98a09b] shrink-0">
                              <ImageIcon className="w-4 h-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-medium flex items-center gap-1.5">
                              {p.name}
                              {p.offer_price && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                                  {p.offer_label || "Offer"}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#5d6560] dark:text-[#98a09b]">
                              {[p.brand, p.variant].filter(Boolean).join(" • ")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#5d6560] dark:text-[#98a09b]">
                        <div>{p.category}</div>
                        {p.sub_category && (
                          <div className="text-xs opacity-75">
                            {p.sub_category}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                            p.condition === "Used"
                              ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-200"
                              : "bg-[#efece4] text-[#5d6560] dark:bg-[#1e2320] dark:text-[#98a09b]"
                          }`}
                        >
                          {p.condition}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {auditMode ? (
                          <input
                            type="number"
                            step="0.01"
                            value={
                              auditDrafts[p.id]?.qty ??
                              (p.qty !== null ? String(p.qty) : "")
                            }
                            onChange={(e) =>
                              setAuditDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  qty: e.target.value,
                                  price:
                                    prev[p.id]?.price ??
                                    (p.unit_price !== null
                                      ? String(p.unit_price)
                                      : ""),
                                },
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleQuickAuditSave(p);
                            }}
                            className="w-20 px-2 py-1 border border-purple-300 dark:border-purple-700 rounded-lg text-right text-sm bg-purple-50/40 dark:bg-purple-950/30"
                          />
                        ) : p.qty !== null ? (
                          `${p.qty} ${p.unit}`
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-medium tabular-nums">
                        {auditMode ? (
                          <input
                            type="number"
                            step="0.01"
                            value={
                              auditDrafts[p.id]?.price ??
                              (p.unit_price !== null
                                ? String(p.unit_price)
                                : "")
                            }
                            onChange={(e) =>
                              setAuditDrafts((prev) => ({
                                ...prev,
                                [p.id]: {
                                  qty:
                                    prev[p.id]?.qty ??
                                    (p.qty !== null ? String(p.qty) : ""),
                                  price: e.target.value,
                                },
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") handleQuickAuditSave(p);
                            }}
                            className="w-24 px-2 py-1 border border-purple-300 dark:border-purple-700 rounded-lg text-right text-sm bg-purple-50/40 dark:bg-purple-950/30"
                          />
                        ) : p.unit_price !== null ? (
                          <div>
                            <span>
                              ₹{Number(p.unit_price).toLocaleString("en-IN")}
                            </span>
                            {p.pack_price && p.pack_size && (
                              <div className="text-[11px] text-[#0f5c4d] dark:text-[#2ca58d]">
                                {p.pack_unit || "Pack"} ({p.pack_size}): ₹
                                {Number(p.pack_price).toLocaleString("en-IN")}
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${STATUS_BADGE[status]}`}
                        >
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {auditMode && (
                            <button
                              onClick={() => handleQuickAuditSave(p)}
                              disabled={savingAuditId === p.id}
                              className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg"
                              title="Save Qty & Price"
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setTagProduct(p)}
                            className="p-1.5 text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9] rounded-lg"
                            title="Print Price Tag"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-[#5d6560] dark:text-[#98a09b] hover:text-[#0f5c4d] dark:hover:text-[#2ca58d] rounded-lg"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(p)}
                            className="p-1.5 text-[#5d6560] dark:text-[#98a09b] hover:text-red-600 dark:hover:text-red-400 rounded-lg"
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
        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">
                {editing ? `Edit Product (${editing.sku})` : "Add Product"}
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 text-[#5d6560] dark:text-[#98a09b] hover:text-[#161917] dark:hover:text-[#f2efe9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    SKU *{" "}
                    {editing && (
                      <span className="text-[11px] opacity-75">(Locked)</span>
                    )}
                  </label>
                  <input
                    required
                    disabled={Boolean(editing)}
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] font-mono disabled:opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Condition
                  </label>
                  <select
                    value={form.condition}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        condition: e.target.value as "New" | "Used",
                      })
                    }
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                  >
                    <option value="New">New</option>
                    <option value="Used">Used</option>
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Brand
                  </label>
                  <input
                    value={form.brand}
                    onChange={(e) =>
                      setForm({ ...form, brand: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Product Name *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Variant / Size
                  </label>
                  <input
                    value={form.variant}
                    onChange={(e) =>
                      setForm({ ...form, variant: e.target.value })
                    }
                    placeholder="e.g. 137g, 16GB/512GB"
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Category *
                  </label>
                  {isNewCategory ? (
                    <div className="flex gap-1.5">
                      <input
                        required
                        autoFocus
                        value={form.category}
                        onChange={(e) =>
                          setForm({ ...form, category: e.target.value })
                        }
                        placeholder="New category name"
                        className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                      />
                      {categories.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsNewCategory(false);
                            setForm({
                              ...form,
                              category: categories[0] || "",
                            });
                          }}
                          className="px-2.5 py-2 text-xs rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320] shrink-0"
                        >
                          List
                        </button>
                      )}
                    </div>
                  ) : (
                    <select
                      required
                      value={form.category}
                      onChange={(e) => {
                        if (e.target.value === "__NEW__") {
                          setIsNewCategory(true);
                          setForm({ ...form, category: "", sub_category: "" });
                        } else {
                          setForm({ ...form, category: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                    >
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                      <option value="__NEW__">+ Add New Category...</option>
                    </select>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Sub-Category (optional)
                  </label>
                  {isNewSubCategory ? (
                    <div className="flex gap-1.5">
                      <input
                        autoFocus
                        value={form.sub_category}
                        onChange={(e) =>
                          setForm({ ...form, sub_category: e.target.value })
                        }
                        placeholder="New sub-category"
                        className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewSubCategory(false);
                          setForm({ ...form, sub_category: "" });
                        }}
                        className="px-2.5 py-2 text-xs rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320] shrink-0"
                      >
                        List
                      </button>
                    </div>
                  ) : (
                    <select
                      value={form.sub_category}
                      onChange={(e) => {
                        if (e.target.value === "__NEW__") {
                          setIsNewSubCategory(true);
                          setForm({ ...form, sub_category: "" });
                        } else {
                          setForm({ ...form, sub_category: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                    >
                      <option value="">None</option>
                      {subCategoriesForSelected.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                      <option value="__NEW__">+ Add New Sub-Category...</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Qty
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: e.target.value })}
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Unit
                  </label>
                  <input
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="nos, pcs, kg"
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Cost Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.cost_price}
                    onChange={(e) =>
                      setForm({ ...form, cost_price: e.target.value })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.unit_price}
                    onChange={(e) =>
                      setForm({ ...form, unit_price: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#0e1110] tabular-nums"
                  />
                </div>
              </div>

              {/* Pack Pricing */}
              <div className="p-3.5 bg-[#f7f5f0] dark:bg-[#0e1110] rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] space-y-2">
                <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase">
                  Optional Pack Pricing (when selling a pack cheaper than
                  singles)
                </p>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Units per Pack
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 6"
                      value={form.pack_size}
                      onChange={(e) =>
                        setForm({ ...form, pack_size: e.target.value })
                      }
                      className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Pack Price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="e.g. 230"
                      value={form.pack_price}
                      onChange={(e) =>
                        setForm({ ...form, pack_price: e.target.value })
                      }
                      className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Pack Label
                    </label>
                    <input
                      placeholder="pack / box"
                      value={form.pack_unit}
                      onChange={(e) =>
                        setForm({ ...form, pack_unit: e.target.value })
                      }
                      className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18]"
                    />
                  </div>
                </div>
              </div>

              {/* Offers & Storefront Details */}
              <div className="p-3.5 bg-[#f7f5f0] dark:bg-[#0e1110] rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] space-y-3">
                <p className="text-xs font-semibold text-[#5d6560] dark:text-[#98a09b] uppercase flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#b87a1e] dark:text-[#d99b38]" />
                  Storefront Details, Image &amp; Offers
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Offer Price (₹, optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Discounted price"
                      value={form.offer_price}
                      onChange={(e) =>
                        setForm({ ...form, offer_price: e.target.value })
                      }
                      className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18] tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Offer Badge (optional)
                    </label>
                    <input
                      placeholder="e.g. 15% OFF, Hot Deal"
                      value={form.offer_label}
                      onChange={(e) =>
                        setForm({ ...form, offer_label: e.target.value })
                      }
                      className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                    Detailed Description (for laptops, phones, watches, etc.)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Specs, condition notes, warranty, accessories included..."
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Upload Photos (Multiple angles supported)
                    </label>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={uploadingImg}
                      onChange={handleImageUpload}
                      className="block w-full text-xs text-[#5d6560] dark:text-[#98a09b] file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-[#0f5c4d]/10 dark:file:bg-[#2ca58d]/15 file:text-[#0f5c4d] dark:file:text-[#2ca58d]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5d6560] dark:text-[#98a09b] mb-1">
                      Or Add Image URL
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        placeholder="https://..."
                        value={form.image_url}
                        onChange={(e) =>
                          setForm({ ...form, image_url: e.target.value })
                        }
                        className="w-full px-3 py-1.5 border border-[#e3dfd5] dark:border-[#2a302c] rounded-xl bg-white dark:bg-[#161a18] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!form.image_url.trim()) return;
                          setForm((prev) => ({
                            ...prev,
                            image_urls: Array.from(
                              new Set([
                                ...prev.image_urls,
                                prev.image_url.trim(),
                              ])
                            ),
                          }));
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-[#efece4] dark:bg-[#1e2320] hover:opacity-80 text-xs font-medium shrink-0"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {form.image_urls.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {form.image_urls.map((url, idx) => (
                      <div
                        key={`${url}-${idx}`}
                        className="relative group w-20 h-20 rounded-xl overflow-hidden border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18]"
                      >
                        <img
                          src={url}
                          alt={`Photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 ? (
                          <span className="absolute bottom-0 inset-x-0 bg-[#0f5c4d]/90 text-white text-[9px] text-center py-0.5 font-semibold">
                            Cover
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCoverImage(idx)}
                            className="absolute bottom-0 inset-x-0 bg-black/70 text-white text-[9px] text-center py-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            Set Cover
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeImage(idx)}
                          className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px]"
                          title="Remove"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  id="is_public"
                  checked={form.is_public}
                  onChange={(e) =>
                    setForm({ ...form, is_public: e.target.checked })
                  }
                  className="accent-[#0f5c4d] dark:accent-[#2ca58d]"
                />
                <span>Show on public website</span>
              </label>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#e3dfd5] dark:border-[#2a302c] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingImg}
                  className="px-4 py-2 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] dark:bg-[#2ca58d] dark:hover:bg-[#248a75] text-white dark:text-[#0e1110] font-semibold disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Barcode Modal */}
      {isCameraOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={stopCameraSearch}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-md p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Camera Barcode Scanner</h3>
              <button
                onClick={stopCameraSearch}
                className="p-1 text-[#5d6560] dark:text-[#98a09b]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <video
              ref={videoRef}
              className="w-full rounded-xl bg-black aspect-video object-cover"
              muted
              playsInline
            />
            <p className="text-xs text-[#5d6560] dark:text-[#98a09b] text-center">
              Point your camera at a product barcode or SKU label.
            </p>
          </div>
        </div>
      )}

      {/* Printable Price Tag Modal (always crisp white for printing) */}
      {tagProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4 print:static print:bg-white print:p-0"
          onClick={() => setTagProduct(null)}
        >
          <div
            className="bg-white text-slate-900 rounded-2xl w-full max-w-xs p-5 space-y-4 shadow-2xl print:shadow-none print:rounded-none print:p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between print:hidden">
              <h3 className="font-semibold text-slate-900 text-sm">
                Price Tag Preview
              </h3>
              <button
                onClick={() => setTagProduct(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="border-2 border-dashed border-slate-400 rounded-lg p-4 text-center space-y-1 print:border-slate-900">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                Muscat Bazar
              </p>
              <p className="font-bold text-sm text-slate-900 leading-snug">
                {formatProductTitle(tagProduct.name, tagProduct.brand)}
              </p>
              <p className="text-[11px] text-slate-500 font-mono">
                {tagProduct.sku} • {tagProduct.condition}
              </p>
              <p className="text-2xl font-extrabold text-slate-900 pt-1 tabular-nums">
                {tagProduct.unit_price !== null
                  ? `₹${Number(tagProduct.offer_price ?? tagProduct.unit_price).toLocaleString("en-IN")}`
                  : "Price N/A"}
              </p>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#0f5c4d] hover:bg-[#0b473b] text-white text-sm font-semibold print:hidden"
            >
              <Printer className="w-4 h-4" />
              Print Tag
            </button>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {isImportOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsImportOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#161a18] border border-[#e3dfd5] dark:border-[#2a302c] rounded-2xl w-full max-w-md p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold">Import Inventory CSV</h2>
              <button
                onClick={() => setIsImportOpen(false)}
                className="p-1 text-[#5d6560] dark:text-[#98a09b]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#5d6560] dark:text-[#98a09b] mb-4 leading-relaxed">
              Export your Excel sheet as{" "}
              <strong className="text-[#161917] dark:text-[#f2efe9]">
                .csv
              </strong>{" "}
              and upload it here. Items missing quantity or price will
              automatically be marked as{" "}
              <span className="text-purple-700 dark:text-purple-400 font-medium">
                Needs Audit
              </span>
              .
            </p>
            <input
              type="file"
              accept=".csv"
              disabled={importing}
              onChange={handleCsvUpload}
              className="block w-full text-sm text-[#5d6560] dark:text-[#98a09b] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-semibold file:bg-[#0f5c4d]/10 dark:file:bg-[#2ca58d]/15 file:text-[#0f5c4d] dark:file:text-[#2ca58d]"
            />
            {importing && (
              <p className="text-sm text-[#5d6560] dark:text-[#98a09b] mt-3">
                Importing products...
              </p>
            )}
            {importMsg && (
              <div className="mt-3 p-3 rounded-xl bg-[#efece4] dark:bg-[#1e2320] text-sm">
                {importMsg}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
