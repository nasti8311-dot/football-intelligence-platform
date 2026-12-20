import { NextResponse } from "next/server";

/**
 * Protect scheduled jobs from public invocation.
 * Configure the same CRON_SECRET in the deployment environment so the
 * hosting platform can send Authorization: Bearer <secret>.
 */
export function authorizeCron(request: Request) {
  const secret = process.env.CRON_SECRET;

  if (!secret) {
    if (process.env.NODE_ENV !== "production") return null;
    return NextResponse.json(
      { ok: false, error: "CRON_SECRET is not configured" },
      { status: 503 },
    );
  }

  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  return null;
}
