import { AuthError } from "@/server/auth/auth-service";
import { assertSameOrigin, authErrorResponse } from "@/server/auth/http";
import { getCurrentSession } from "@/server/auth/session";
import { listDealerDomains, submitDealerDomain, verificationRecordFor } from "@/server/account/domain-service";

function toPublicShape(domain: Awaited<ReturnType<typeof listDealerDomains>>[number]) {
  return {
    id: domain.id,
    hostname: domain.hostname,
    kind: domain.kind,
    status: domain.status,
    lastVerificationError: domain.lastVerificationError,
    lastCheckedAt: domain.lastCheckedAt,
    createdAt: domain.createdAt,
    verificationRecord: verificationRecordFor(domain.hostname, domain.verificationToken),
  };
}

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) throw new AuthError("AUTH_REQUIRED", "Sign in to manage domains.", 401);
    const domains = await listDealerDomains(session.userId, session);
    return Response.json({ ok: true, domains: domains.map(toPublicShape) });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await getCurrentSession();
    if (!session) throw new AuthError("AUTH_REQUIRED", "Sign in to add a domain.", 401);
    const body = (await request.json()) as { hostname?: unknown };
    const domain = await submitDealerDomain(session.userId, session, body.hostname);
    return Response.json({ ok: true, domain: toPublicShape(domain) });
  } catch (error) {
    return authErrorResponse(error);
  }
}
