import { env } from "node:process";
import { NextRequest, NextResponse } from "next/server";

export function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const destination = new URL("/manage", env.NEXT_PUBLIC_APP_URL ?? request.url);
  if (!token || !/^[A-Za-z0-9_-]{43}$/u.test(token)) destination.searchParams.set("access", "invalid");
  const response = NextResponse.redirect(destination, { headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  if (token && !destination.searchParams.has("access")) {
    response.cookies.set("oneflash-billing-access", token, {
      httpOnly: true, secure: destination.protocol === "https:", sameSite: "lax", maxAge: 15 * 60, path: "/",
    });
  }
  return response;
}
