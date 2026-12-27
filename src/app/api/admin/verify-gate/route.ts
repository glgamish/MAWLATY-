import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

// Simple in-memory rate limit (per process)
const attempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 60000 });
    return true;
  }
  if (entry.count >= 5) return false;
  entry.count++;
  return true;
}

function constantTimeEqual(a: string, b: string): boolean {
  const ha = crypto.createHash("sha256").update(a).digest();
  const hb = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest) {
  try {
    const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    if (!checkRateLimit(ip)) {
      return NextResponse.json({ ok: false, error: "too many attempts" }, { status: 429 });
    }

    const { code } = await req.json().catch(() => ({}));
    if (typeof code !== "string" || !code) {
      return NextResponse.json({ ok: false, error: "code required" }, { status: 400 });
    }

    const expected = process.env.ADMIN_GATE_CODE;
    if (!expected) {
      console.error("[verify-gate] ADMIN_GATE_CODE not configured");
      return NextResponse.json({ ok: false, error: "not configured" }, { status: 500 });
    }

    if (!constantTimeEqual(code, expected)) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}