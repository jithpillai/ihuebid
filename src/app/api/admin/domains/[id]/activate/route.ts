import { AuthError } from "@/server/auth/auth-service";
import { assertSameOrigin, authErrorResponse } from "@/server/auth/http";
import { getCurrentSession } from "@/server/auth/session";
import { activateDealerDomain } from "@/server/account/domain-service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const session = await getCurrentSession();
    if (!session) throw new AuthError("AUTH_REQUIRED", "Sign in.", 401);
    const { id } = await params;
    await activateDealerDomain(session, id);
    return Response.json({ ok: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
