import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const EVENT_TO_MISSION: Record<string, string> = {
  daily_login: "daily_login",
  call_completed: "daily_calls",
  gift_received: "daily_gift",
};

const EVENT_TO_WEEKLY: Record<string, string> = {
  call_completed: "weekly_calls",
  gift_received: "weekly_gifts",
  online_minutes: "weekly_online",
};

export async function POST(req: NextRequest) {
  try {
    // 1) Auth
    const auth = req.headers.get("authorization");
    if (!auth?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    const token = auth.slice(7);
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json({ error: "invalid token" }, { status: 401 });
    }

    // 2) Host only
    const { data: wallet } = await supabaseAdmin
      .from("wallets")
      .select("role")
      .eq("user_id", user.id)
      .maybeSingle();

    if (wallet?.role !== "host") {
      return NextResponse.json({ error: "only hosts earn missions" }, { status: 403 });
    }

    // 3) Use authenticated user ID (ignore client-sent hostId)
    const hostId = user.id;
    const { event, amount = 1 } = await req.json();
    if (!event) return NextResponse.json({ error: "missing event" }, { status: 400 });
    const safeAmount = Math.max(1, Math.min(100, Number(amount) || 1));

    const missions: string[] = [];
    if (EVENT_TO_MISSION[event]) missions.push(EVENT_TO_MISSION[event]);
    if (EVENT_TO_WEEKLY[event]) missions.push(EVENT_TO_WEEKLY[event]);

    for (const code of missions) {
      await supabaseAdmin.rpc("increment_mission_progress", {
        p_host_id: hostId,
        p_mission_code: code,
        p_amount: safeAmount,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}