import { NextResponse } from "next/server";
import { getAdminSession, isUsingDefaultAdminPassword } from "@/lib/auth";
import { isDatabaseConfigured } from "@/lib/mongodb";

export async function GET() {
  const session = await getAdminSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    admin: session
      ? {
          username: session.username,
          displayName: session.displayName,
        }
      : null,
    dbConfigured: isDatabaseConfigured(),
    usingDefaultPassword: session ? isUsingDefaultAdminPassword() : false,
  });
}
