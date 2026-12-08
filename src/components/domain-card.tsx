"use client";

import { FormEvent, useState } from "react";

type Status = "PENDING_DNS" | "VERIFIED" | "ACTIVE" | "FAILED" | "DISABLED";

type Domain = {
  id: string;
  hostname: string;
  status: Status;
  lastVerificationError: string | null;
  verificationRecord: { name: string; type: "TXT"; value: string };
};

const STATUS_LABEL: Record<Status, string> = {
  PENDING_DNS: "Waiting for DNS",
  VERIFIED: "Verified — pending iHue review",
  ACTIVE: "Active",
  FAILED: "Failed",
  DISABLED: "Disabled",
};

const STATUS_STYLE: Record<Status, string> = {
  PENDING_DNS: "bg-amber-500/12 text-amber-700 dark:text-amber-300",
  VERIFIED: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  ACTIVE: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  FAILED: "bg-red-500/12 text-red-700 dark:text-red-300",
  DISABLED: "bg-muted text-muted-fg",
};

export function DomainCard({ initialDomain }: { initialDomain: Domain | null }) {
  const [domain, setDomain] = useState(initialDomain);
  const [hostname, setHostname] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);

  async function add(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/account/domains", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ hostname }),
      });
      const result = (await response.json()) as { ok: boolean; message?: string; domain?: Domain };
      if (!response.ok || !result.ok || !result.domain) throw new Error(result.message ?? "Unable to add this domain.");
      setDomain(result.domain);
      setHostname("");
    } catch (addError) {
      setError(addError instanceof Error ? addError.message : "Unable to add this domain.");
    } finally {
      setLoading(false);
    }
  }

  async function recheck() {
    if (!domain) return;
    setChecking(true);
    setError("");
    try {
      const response = await fetch(`/api/account/domains/${domain.id}/recheck`, { method: "POST" });
      const result = (await response.json()) as { ok: boolean; message?: string; domain?: Domain };
      if (!response.ok || !result.ok || !result.domain) throw new Error(result.message ?? "Unable to re-check this domain.");
      setDomain(result.domain);
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : "Unable to re-check this domain.");
    } finally {
      setChecking(false);
    }
  }

  async function remove() {
    if (!domain) return;
    const previous = domain;
    setDomain(null);
    const response = await fetch(`/api/account/domains/${previous.id}`, { method: "DELETE" });
    if (!response.ok) setDomain(previous);
  }

  if (!domain) {
    return (
      <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={hostname}
          onChange={(event) => setHostname(event.target.value)}
          required
          placeholder="dealer-example.com"
          className="flex-1 rounded-2xl border border-border-strong bg-surface px-4 py-2.5 text-sm text-fg outline-none placeholder:text-subtle-fg focus:border-accent"
        />
        <button disabled={loading || !hostname} type="submit" className="rounded-2xl bg-fg px-4 py-2.5 text-sm font-bold text-bg disabled:cursor-not-allowed disabled:opacity-40">
          {loading ? "Adding…" : "Add domain"}
        </button>
        {error && <p role="alert" className="text-sm font-semibold text-red-600 sm:basis-full">{error}</p>}
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
        <p className="truncate text-sm font-bold text-fg">{domain.hostname}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${STATUS_STYLE[domain.status]}`}>
          {STATUS_LABEL[domain.status]}
        </span>
      </div>

      {domain.status === "PENDING_DNS" && (
        <div className="rounded-2xl border border-border bg-muted/40 p-4 text-sm">
          <p className="font-semibold text-fg">Add this DNS record at your domain registrar, then re-check:</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="font-bold text-subtle-fg">Type</dt>
            <dd className="font-mono text-fg">{domain.verificationRecord.type}</dd>
            <dt className="font-bold text-subtle-fg">Name</dt>
            <dd className="break-all font-mono text-fg">{domain.verificationRecord.name}</dd>
            <dt className="font-bold text-subtle-fg">Value</dt>
            <dd className="break-all font-mono text-fg">{domain.verificationRecord.value}</dd>
          </dl>
          {domain.lastVerificationError && (
            <p className="mt-3 text-xs font-semibold text-amber-700 dark:text-amber-300">{domain.lastVerificationError}</p>
          )}
        </div>
      )}

      {domain.status === "VERIFIED" && (
        <p className="text-xs text-subtle-fg">
          DNS ownership confirmed. An iHue admin reviews and activates new domains before they go live.
        </p>
      )}

      {domain.status === "FAILED" && domain.lastVerificationError && (
        <p className="text-xs font-semibold text-red-600">{domain.lastVerificationError}</p>
      )}

      <div className="flex items-center gap-4">
        {(domain.status === "PENDING_DNS" || domain.status === "FAILED") && (
          <button type="button" onClick={recheck} disabled={checking} className="text-xs font-bold text-accent disabled:opacity-50">
            {checking ? "Checking…" : "Re-check DNS"}
          </button>
        )}
        {domain.status !== "ACTIVE" && (
          <button type="button" onClick={remove} className="text-xs font-bold text-red-600">
            Remove domain
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
    </div>
  );
}
