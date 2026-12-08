import "server-only";

import { randomBytes } from "node:crypto";
import { resolveTxt } from "node:dns/promises";

import { db } from "@/lib/db";
import { AuthError } from "@/server/auth/auth-service";
import { isAccountManager } from "@/server/account/collaborator-service";

// Hostnames iHue itself owns or will own. A dealer can never claim these —
// the entire white-label point is that the customer journey never exposes
// bid.ihue.in (docs/white-label-dealer-hosting-plan.md).
const DENYLISTED_HOSTNAME_SUFFIXES = ["ihue.in"];

export type HostnameValidation =
  | { ok: true; hostname: string }
  | { ok: false; code: "INVALID_HOSTNAME" | "HOSTNAME_RESERVED" };

// Normalizes and validates a dealer-submitted hostname. Pure — no DB access —
// so it can be unit-tested without a database.
export function validateHostnameFormat(raw: unknown): HostnameValidation {
  if (typeof raw !== "string") return { ok: false, code: "INVALID_HOSTNAME" };

  let hostname = raw.trim().toLowerCase();
  // Tolerate a pasted URL instead of a bare hostname.
  hostname = hostname.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/:\d+\.?$/, "");
  hostname = hostname.replace(/\.$/, "");

  if (hostname.length === 0 || hostname.length > 253) return { ok: false, code: "INVALID_HOSTNAME" };
  // Labels of lowercase letters/digits/hyphens, at least one dot, no leading/trailing hyphen per label.
  const labelPattern = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
  const labels = hostname.split(".");
  if (labels.length < 2 || !labels.every((label) => labelPattern.test(label))) {
    return { ok: false, code: "INVALID_HOSTNAME" };
  }
  // Reject bare IPv4-shaped hostnames.
  if (labels.every((label) => /^\d+$/.test(label))) return { ok: false, code: "INVALID_HOSTNAME" };

  if (DENYLISTED_HOSTNAME_SUFFIXES.some((suffix) => hostname === suffix || hostname.endsWith(`.${suffix}`))) {
    return { ok: false, code: "HOSTNAME_RESERVED" };
  }

  return { ok: true, hostname };
}

export function generateVerificationToken() {
  return randomBytes(20).toString("hex");
}

// Required DNS verification record for a given hostname/token pair.
export function verificationRecordFor(hostname: string, token: string) {
  return { name: `_ihue-verify.${hostname}`, type: "TXT" as const, value: token };
}

type ManagerSession = { userId: string; user: { role: string } };

export type DealerDomainRow = {
  id: string;
  hostname: string;
  kind: "PRIMARY" | "ALIAS" | "REDIRECT";
  status: "PENDING_DNS" | "VERIFIED" | "ACTIVE" | "FAILED" | "DISABLED";
  verificationToken: string;
  verifiedAt: Date | null;
  activatedAt: Date | null;
  lastVerificationError: string | null;
  lastCheckedAt: Date | null;
  createdAt: Date;
};

async function requireOwnerProfile(ownerId: string, session: ManagerSession) {
  const allowed = await isAccountManager(ownerId, session);
  if (!allowed) throw new AuthError("FORBIDDEN", "You don't have access to this account.", 403);

  const profile = await db.userProfile.findUnique({ where: { userId: ownerId }, select: { id: true, handle: true } });
  if (!profile?.handle) {
    throw new AuthError("HANDLE_REQUIRED", "Set up your public handle before adding a custom domain.", 409);
  }
  return profile;
}

export async function listDealerDomains(ownerId: string, session: ManagerSession): Promise<DealerDomainRow[]> {
  const profile = await requireOwnerProfile(ownerId, session);
  return db.dealerDomain.findMany({ where: { profileId: profile.id }, orderBy: { createdAt: "asc" } });
}

// First release allows one primary public domain per dealer (plan §Rules).
export async function submitDealerDomain(ownerId: string, session: ManagerSession, rawHostname: unknown) {
  const profile = await requireOwnerProfile(ownerId, session);

  const validated = validateHostnameFormat(rawHostname);
  if (!validated.ok) {
    throw new AuthError(
      validated.code,
      validated.code === "HOSTNAME_RESERVED" ? "That domain is reserved for iHue." : "Enter a valid domain, e.g. dealer-example.com.",
    );
  }

  const existingPrimary = await db.dealerDomain.findFirst({
    where: { profileId: profile.id, kind: "PRIMARY" },
    select: { id: true },
  });
  if (existingPrimary) {
    throw new AuthError("DOMAIN_EXISTS", "Remove your current domain before adding a new primary domain.", 409);
  }

  const taken = await db.dealerDomain.findUnique({ where: { hostname: validated.hostname }, select: { id: true } });
  if (taken) throw new AuthError("HOSTNAME_TAKEN", "That domain is already connected to another account.", 409);

  return db.dealerDomain.create({
    data: {
      profileId: profile.id,
      hostname: validated.hostname,
      kind: "PRIMARY",
      status: "PENDING_DNS",
      verificationToken: generateVerificationToken(),
    },
  });
}

export async function removeDealerDomain(ownerId: string, session: ManagerSession, domainId: string) {
  const profile = await requireOwnerProfile(ownerId, session);
  const result = await db.dealerDomain.deleteMany({ where: { id: domainId, profileId: profile.id } });
  if (result.count === 0) throw new AuthError("NOT_FOUND", "That domain could not be found.", 404);
}

// Re-checks the DNS TXT record and advances PENDING_DNS -> VERIFIED on a
// match. Never flips a domain to ACTIVE — that still requires explicit
// platform-admin review (activateDealerDomain below), since nothing in
// Phase 1 wires routing/TLS to actually serve this hostname yet.
export async function recheckDealerDomain(ownerId: string, session: ManagerSession, domainId: string) {
  const profile = await requireOwnerProfile(ownerId, session);
  const domain = await db.dealerDomain.findFirst({ where: { id: domainId, profileId: profile.id } });
  if (!domain) throw new AuthError("NOT_FOUND", "That domain could not be found.", 404);
  if (domain.status === "ACTIVE" || domain.status === "DISABLED") return domain;

  const record = verificationRecordFor(domain.hostname, domain.verificationToken);
  try {
    const found = await resolveTxt(record.name);
    const matched = found.some((chunks) => chunks.join("").trim() === record.value);
    if (!matched) {
      return db.dealerDomain.update({
        where: { id: domain.id },
        data: { status: "PENDING_DNS", lastCheckedAt: new Date(), lastVerificationError: `No matching TXT record found at ${record.name}.` },
      });
    }
    return db.dealerDomain.update({
      where: { id: domain.id },
      data: { status: "VERIFIED", verifiedAt: new Date(), lastCheckedAt: new Date(), lastVerificationError: null },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "DNS lookup failed.";
    return db.dealerDomain.update({
      where: { id: domain.id },
      data: { status: "PENDING_DNS", lastCheckedAt: new Date(), lastVerificationError: message },
    });
  }
}

// --- Platform-admin review -------------------------------------------------

function assertAdmin(session: ManagerSession) {
  if (session.user.role !== "ADMIN") throw new AuthError("FORBIDDEN", "Admin access required.", 403);
}

export async function listDomainsForReview(session: ManagerSession) {
  assertAdmin(session);
  return db.dealerDomain.findMany({
    where: { status: { in: ["VERIFIED", "ACTIVE", "FAILED"] } },
    orderBy: { createdAt: "asc" },
    include: { profile: { select: { handle: true, brandName: true } } },
  });
}

export async function activateDealerDomain(session: ManagerSession, domainId: string) {
  assertAdmin(session);
  const domain = await db.dealerDomain.findUnique({ where: { id: domainId } });
  if (!domain) throw new AuthError("NOT_FOUND", "That domain could not be found.", 404);
  if (domain.status !== "VERIFIED") {
    throw new AuthError("NOT_VERIFIED", "Only a DNS-verified domain can be activated.", 409);
  }
  return db.dealerDomain.update({ where: { id: domainId }, data: { status: "ACTIVE", activatedAt: new Date() } });
}

export async function disableDealerDomain(session: ManagerSession, domainId: string) {
  assertAdmin(session);
  const domain = await db.dealerDomain.update({ where: { id: domainId }, data: { status: "DISABLED" } }).catch(() => null);
  if (!domain) throw new AuthError("NOT_FOUND", "That domain could not be found.", 404);
  return domain;
}
