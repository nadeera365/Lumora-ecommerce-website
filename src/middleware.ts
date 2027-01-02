// This file protects Lumora pages and admin APIs at the Next.js Edge boundary.
import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifyLumoraJwt,
} from "@/lib/jwt";

// This function sends unauthorized page or API visitors to the correct login route.
function unauthorizedResponse(request: NextRequest): NextResponse {
  // This block distinguishes admin/API paths from customer account page paths.
  if (request.nextUrl.pathname.startsWith("/api/admin")) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Authentication required." } },
      { status: 401 },
    );
  }

  if (request.nextUrl.pathname.startsWith("/admin")) {
    const loginUrl = new URL("/admin/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

// This function sends authenticated users without the required role to a forbidden API response.
function forbiddenApiResponse(): NextResponse {
  // This block never exposes the user's identity or role to the browser.
  return NextResponse.json(
    { error: { code: "FORBIDDEN", message: "Administrator access is required." } },
    { status: 403 },
  );
}

// This function applies Edge JWT checks before protected routes execute.
export async function middleware(request: NextRequest): Promise<NextResponse> {
  // This block allows the public admin login page but protects every other admin route.
  const pathname = request.nextUrl.pathname;
  if (pathname === "/admin/login") return NextResponse.next();

  const isProtectedAdminPage = pathname === "/admin" || pathname.startsWith("/admin/");
  const isProtectedAdminApi = pathname.startsWith("/api/admin/");
  const isProtectedAccount = pathname === "/account" || pathname.startsWith("/account/");
  const isProtectedCheckout = pathname === "/checkout" || pathname.startsWith("/checkout/");
  if (!isProtectedAdminPage && !isProtectedAdminApi && !isProtectedAccount && !isProtectedCheckout) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return unauthorizedResponse(request);

  try {
    const payload = await verifyLumoraJwt(token);
    if (payload.tokenType !== "session") return unauthorizedResponse(request);

    if (isProtectedAdminPage || isProtectedAdminApi) {
      if (payload.role !== "ADMIN") {
        if (isProtectedAdminApi) return forbiddenApiResponse();
        return NextResponse.redirect(new URL("/", request.url));
      }
    }

    if (isProtectedAccount && payload.role !== "CUSTOMER") {
      return NextResponse.redirect(new URL("/", request.url));
    }

    return NextResponse.next();
  } catch {
    // This block fails closed for malformed, expired, or incorrectly signed JWTs.
    return unauthorizedResponse(request);
  }
}

// This matcher limits Edge middleware work to protected admin, account, and checkout routes only.
export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/account/:path*", "/checkout", "/checkout/:path*"],
};
