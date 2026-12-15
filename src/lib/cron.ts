import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { secretsMatch } from "@/lib/secret";

/**
 * Every cron route calls this first. cronjob.org must send the secret in the
 * `x-cron-secret` header (or `Authorization: Bearer`). Returns a response to send
 * back when the request is rejected, or null when it may proceed.
 */
export function rejectUnlessCron(req: NextRequest): NextResponse | null {
  const given = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!given || !secretsMatch(given, env.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
