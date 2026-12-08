import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AdminDomainsTable } from "@/components/admin-domains-table";
import { listDomainsForReview } from "@/server/account/domain-service";
import { getCurrentSession } from "@/server/auth/session";

export const metadata: Metadata = { title: "Domain review", robots: { index: false, follow: false } };

export default async function AdminDomainsPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login?returnTo=/admin/domains");
  if (session.user.role !== "ADMIN") redirect("/dashboard");

  const domains = await listDomainsForReview(session);

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-black tracking-tight text-fg">Dealer domain review</h1>
      <p className="mt-2 text-sm leading-6 text-muted-fg">
        DNS-verified domains waiting for activation. Activating a domain does not yet serve traffic — hostname
        routing is a later phase of the white-label plan.
      </p>
      <div className="mt-8">
        <AdminDomainsTable
          domains={domains.map((domain) => ({
            id: domain.id,
            hostname: domain.hostname,
            status: domain.status,
            handle: domain.profile.handle,
            brandName: domain.profile.brandName,
            createdAt: domain.createdAt.toISOString(),
          }))}
        />
      </div>
    </section>
  );
}
