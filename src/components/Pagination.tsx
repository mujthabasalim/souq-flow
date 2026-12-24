"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, totalItems);

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#161a18] text-xs text-[#5d6560] dark:text-[#98a09b] print:hidden">
      <span className="tabular-nums">
        Showing{" "}
        <strong className="text-[#161917] dark:text-[#f2efe9] font-semibold">
          {start}
        </strong>
        –
        <strong className="text-[#161917] dark:text-[#f2efe9] font-semibold">
          {end}
        </strong>{" "}
        of{" "}
        <strong className="text-[#161917] dark:text-[#f2efe9] font-semibold">
          {totalItems}
        </strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#1e2320] text-[#161917] dark:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#262c28] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          Prev
        </button>
        <span className="px-2.5 font-medium tabular-nums text-[#161917] dark:text-[#f2efe9]">
          {page} / {totalPages}
        </span>
        <button
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e3dfd5] dark:border-[#2a302c] bg-white dark:bg-[#1e2320] text-[#161917] dark:text-[#f2efe9] hover:bg-[#efece4] dark:hover:bg-[#262c28] disabled:opacity-40 disabled:pointer-events-none transition-colors"
        >
          Next
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
