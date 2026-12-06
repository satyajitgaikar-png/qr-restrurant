import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "./lib/crypto-auth";

const PROTECTED_PREFIXES: { prefix: string; roles: string[] }[] = [
  { prefix: "/admin", roles: ["super_admin"] },
  { prefix: "/dashboard", roles: ["super_admin", "owner"] },
  { prefix: "/kitchen", roles: ["super_admin", "owner", "kitchen"] },
  { prefix: "/staff", roles: ["super_admin", "owner", "staff"] },
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const matched = PROTECTED_PREFIXES.find((rule) => pathname.startsWith(rule.prefix));
  if (!matched) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const session = await verifySessionToken(token);
  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!matched.roles.includes(session.role)) {
    const fallbackByRole: Record<string, string> = {
      super_admin: "/admin",
      owner: "/dashboard",
      kitchen: "/kitchen",
      staff: "/staff",
    };
    return NextResponse.redirect(
      new URL(fallbackByRole[session.role] || "/", request.url)
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/dashboard/:path*", "/kitchen/:path*", "/staff/:path*"],
};
