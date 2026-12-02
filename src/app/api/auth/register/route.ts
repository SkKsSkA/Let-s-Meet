import { NextResponse } from "next/server";
import { getServerSupabase } from "@/lib/supabase/server";
import { rateLimited } from "@/lib/stripe";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  if (rateLimited(req, "register", 5)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const sb = getServerSupabase();
  if (!sb) return NextResponse.json({ error: "not_configured" }, { status: 503 });

  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!EMAIL.test(email) || email.length > 254) return NextResponse.json({ error: "bad_email" }, { status: 400 });
  if (password.length < 8 || password.length > 72) return NextResponse.json({ error: "weak_password" }, { status: 400 });

  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return NextResponse.json({ error: "exists" }, { status: 409 });
    console.error("register failed:", error.message);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
  return NextResponse.json({ ok: true, requiresConfirmation: !data.session });
}
