import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const AUTH_COOKIE = "docu_auth";
const SIGN_IN_PATH = "/sign-in";
const DASHBOARD_PATH = "/dashboard";

export function middleware(request: NextRequest) {
  const hasAuth = request.cookies.has(AUTH_COOKIE);
  const { pathname } = request.nextUrl;

  if (pathname === SIGN_IN_PATH) {
    if (hasAuth) {
      return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
    }
    return NextResponse.next();
  }

  if (pathname === "/") {
    if (hasAuth) {
      return NextResponse.redirect(new URL(DASHBOARD_PATH, request.url));
    }
    return NextResponse.redirect(new URL(SIGN_IN_PATH, request.url));
  }

  if (pathname.startsWith(DASHBOARD_PATH) && !hasAuth) {
    return NextResponse.redirect(new URL(SIGN_IN_PATH, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/sign-in", "/dashboard", "/dashboard/:path*"],
};
