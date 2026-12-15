import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { authorizeUrl } from "@/lib/linkedin";

export const dynamic = "force-dynamic";

// Requires the owner's session (the proxy redirects signed-out visitors to /login).
export async function GET() {
  const state = randomBytes(24).toString("hex");
  const res = NextResponse.redirect(authorizeUrl(state));
  res.cookies.set("li_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/linkedin" });
  return res;
}
