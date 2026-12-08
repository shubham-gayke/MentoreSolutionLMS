import { NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, isSameSiteSafeRequest } from "@/lib/auth";

export async function POST(request: Request) {
  if (!isSameSiteSafeRequest(request)) {
    return NextResponse.json({ error: "Forbidden cross-site request." }, { status: 403 });
  }

  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.headers.set("Clear-Site-Data", '"cookies"');
  return response;
}
