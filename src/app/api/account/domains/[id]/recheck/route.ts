import { AuthError } from "@/server/auth/auth-service";
import { assertSameOrigin, authErrorResponse } from "@/server/auth/http";
import { getCurrentSession } from "@/server/auth/session";
import { recheckDealerDomain, verificationRecordFor } from "@/server/account/domain-service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await getCurrentSession();
    if (!session) throw new AuthError("AUTH_REQUIRED", "Sign in to re-check a domain.", 401);
    const { id } = await params;
    const domain = await recheckDealerDomain(session.userId, session, id);
    return Response.json({
      ok: true,
      domain: {
        id: domain.id,
        hostname: domain.hostname,
        kind: domain.kind,
        status: domain.status,
        lastVerificationError: domain.lastVerificationError,
        lastCheckedAt: domain.lastCheckedAt,
        createdAt: domain.createdAt,
        verificationRecord: verificationRecordFor(domain.hostname, domain.verificationToken),
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
