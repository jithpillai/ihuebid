"use client";

import { useState } from "react";

type Status = "PENDING_DNS" | "VERIFIED" | "ACTIVE" | "FAILED" | "DISABLED";

type Row = {
  id: string;
  hostname: string;
  status: Status;
  handle: string | null;
  brandName: string | null;
  createdAt: string;
};

export function AdminDomainsTable({ domains: initialDomains }: { domains: Row[] }) {
  const [domains, setDomains] = useState(initialDomains);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function act(id: string, action: "activate" | "disable") {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/domains/${id}/${action}`, { method: "POST" });
      if (!response.ok) return;
      setDomains((prev) =>
        prev.map((row) => (row.id === id ? { ...row, status: action === "activate" ? "ACTIVE" : "DISABLED" } : row)),
      );
    } finally {
      setBusyId(null);
    }
  }

  if (domains.length === 0) {
    return <p className="text-sm text-muted-fg">No domains are waiting for review.</p>;
  }

  return (
    <ul className="flex flex-col gap-3">
      {domains.map((row) => (
        <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-fg">{row.hostname}</p>
            <p className="truncate text-xs text-subtle-fg">
              {row.brandName ?? row.handle ?? "—"} · {row.status}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {row.status === "VERIFIED" && (
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={() => act(row.id, "activate")}
                className="rounded-xl bg-fg px-3 py-1.5 text-xs font-bold text-bg disabled:opacity-50"
              >
                Activate
              </button>
            )}
            {row.status !== "DISABLED" && (
              <button
                type="button"
                disabled={busyId === row.id}
                onClick={() => act(row.id, "disable")}
                className="text-xs font-bold text-red-600 disabled:opacity-50"
              >
                Disable
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
