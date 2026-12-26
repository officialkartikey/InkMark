import { NextResponse, NextRequest } from "next/server";
export function proxy(req: NextRequest) {
  if (!req.cookies.has("inkmark"))
    return NextResponse.redirect(new URL("/login", req.url));
  return NextResponse.next();
}
export const config = {
  matcher: [
    "/",
    "/admin/:path*",
    "/profile",
    "/blogs/:path*",
    "/my-blogs/:path*",
    "/ai-detector",
    "/create-blog",
  ],
};
