"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { ThemeToggle } from "@/components/ThemeProvider";
import {
  Package,
  ShoppingCart,
  ArrowLeftRight,
  Store,
  LogOut,
  ExternalLink,
  Settings,
  BarChart3,
  CreditCard,
  Menu,
  X,
} from "lucide-react";

const navItems = [
  { href: "/admin/inventory", label: "Inventory", icon: Package },
  { href: "/admin/pos", label: "POS / Billing", icon: ShoppingCart },
  { href: "/admin/credits", label: "Credits", icon: CreditCard },
  { href: "/admin/exchange", label: "Money Exchange", icon: ArrowLeftRight },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  const currentNav = navItems.find((n) => pathname.startsWith(n.href));

  function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
    return (
      <>
        <div>
          <div className="px-5 py-4 border-b border-[#e3dfd5] dark:border-[#2a302c] flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110] flex items-center justify-center shrink-0">
                <Store className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm leading-tight tracking-tight truncate">
                  Muscat Bazar
                </p>
                <p className="text-[11px] text-[#5d6560] dark:text-[#98a09b]">
                  Operations Desk
                </p>
              </div>
            </div>
            <ThemeToggle className="hidden md:inline-flex" />
          </div>

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#0f5c4d] text-white dark:bg-[#2ca58d] dark:text-[#0e1110]"
                      : "text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320] hover:text-[#161917] dark:hover:text-[#f2efe9]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3 border-t border-[#e3dfd5] dark:border-[#2a302c] space-y-1">
          <Link
            href="/"
            target="_blank"
            onClick={onNavigate}
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320] hover:text-[#161917] dark:hover:text-[#f2efe9] transition-colors"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span>Public Storefront</span>
          </Link>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="h-dvh overflow-hidden flex flex-col md:flex-row bg-[#f7f5f0] dark:bg-[#0e1110] text-[#161917] dark:text-[#f2efe9] print:h-auto print:overflow-visible print:block">
      {/* Mobile Top Bar */}
      <header className="md:hidden shrink-0 bg-white dark:bg-[#161a18] border-b border-[#e3dfd5] dark:border-[#2a302c] px-4 py-3 flex items-center justify-between gap-3 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-1 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] text-[#161917] dark:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div className="w-7 h-7 rounded-lg bg-[#0f5c4d] dark:bg-[#2ca58d] text-white dark:text-[#0e1110] flex items-center justify-center shrink-0">
            <Store className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-sm leading-tight truncate">
              {currentNav?.label || "Muscat Bazar"}
            </p>
          </div>
        </div>
        <ThemeToggle />
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/50 backdrop-blur-xs flex print:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="w-72 max-w-[85vw] bg-white dark:bg-[#161a18] border-r border-[#e3dfd5] dark:border-[#2a302c] h-full flex flex-col justify-between shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#e3dfd5] dark:border-[#2a302c] md:hidden">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5d6560] dark:text-[#98a09b]">
                Navigation
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-[#5d6560] dark:text-[#98a09b] hover:bg-[#efece4] dark:hover:bg-[#1e2320]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 flex flex-col justify-between overflow-y-auto">
              <SidebarContent onNavigate={() => setMobileNavOpen(false)} />
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Pinned Sidebar (does not scroll with main content) */}
      <aside className="hidden md:flex w-60 bg-white dark:bg-[#161a18] border-r border-[#e3dfd5] dark:border-[#2a302c] flex-col justify-between shrink-0 h-dvh print:hidden">
        <SidebarContent />
      </aside>

      {/* Scrollable Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 lg:p-8 print:p-0 print:overflow-visible">
        {children}
      </main>
    </div>
  );
}
