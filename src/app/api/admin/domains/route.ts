import { AuthError } from "@/server/auth/auth-service";
import { authErrorResponse } from "@/server/auth/http";
import { getCurrentSession } from "@/server/auth/session";
import { listDomainsForReview } from "@/server/account/domain-service";

export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session) throw new AuthError("AUTH_REQUIRED", "Sign in.", 401);
    const domains = await listDomainsForReview(session);
    return Response.json({
      ok: true,
      domains: domains.map((domain) => ({
        id: domain.id,
        hostname: domain.hostname,
        status: domain.status,
        verifiedAt: domain.verifiedAt,
        activatedAt: domain.activatedAt,
        createdAt: domain.createdAt,
        handle: domain.profile.handle,
        brandName: domain.profile.brandName,
      })),
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
