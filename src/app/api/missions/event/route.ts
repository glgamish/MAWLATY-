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
    const { hostId, event, amount = 1 } = await req.json();
    if (!hostId || !event) {
      return NextResponse.json({ error: "missing params" }, { status: 400 });
    }

    const missions: string[] = [];
    if (EVENT_TO_MISSION[event]) missions.push(EVENT_TO_MISSION[event]);
    if (EVENT_TO_WEEKLY[event]) missions.push(EVENT_TO_WEEKLY[event]);

    for (const code of missions) {
      await supabaseAdmin.rpc("increment_mission_progress", {
        p_host_id: hostId,
        p_mission_code: code,
        p_amount: amount,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}