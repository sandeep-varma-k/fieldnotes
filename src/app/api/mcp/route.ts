import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOwnerId } from "@/lib/owner";
import { handleRpc } from "@/lib/mcp/rpc";

export const dynamic = "force-dynamic";

function authorized(req: NextRequest): boolean {
  const expected = Buffer.from(env.mcpServerSecret);
  const header = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? req.headers.get("x-mcp-secret");
  // Query param is accepted because some connector UIs only take a URL. It can appear in access logs.
  const given = header ?? req.nextUrl.searchParams.get("key") ?? "";
  const a = Buffer.from(given);
  return a.length === expected.length && timingSafeEqual(a, expected);
}

export async function POST(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 });
  }

  let ctx: Promise<{ db: ReturnType<typeof createAdminClient>; userId: string }> | undefined;
  const getCtx = () =>
    (ctx ??= (async () => {
      const db = createAdminClient();
      return { db, userId: await getOwnerId(db) };
    })());

  const messages = Array.isArray(body) ? body : [body];
  const results = (await Promise.all(messages.map((m) => handleRpc(m, getCtx)))).filter((r) => r !== null);
  if (results.length === 0) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(body) ? results : results[0]);
}

// Stateless server: no SSE stream.
export function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}
