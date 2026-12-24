import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

function periodKey(type: string) {
  const now = new Date();
  if (type === "daily") return now.toISOString().slice(0, 10);
  const start = new Date(now);
  const day = start.getUTCDay() || 7;
  start.setUTCDate(start.getUTCDate() - day + 1);
  return start.toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const hostId = req.nextUrl.searchParams.get("hostId");
  if (!hostId) {
    return NextResponse.json({ error: "missing hostId" }, { status: 400 });
  }

  const { data: missions } = await supabaseAdmin
    .from("host_missions")
    .select("*")
    .eq("active", true)
    .order("sort_order");

  const { data: progress } = await supabaseAdmin
    .from("host_mission_progress")
    .select("*")
    .eq("host_id", hostId);

  const result = (missions || []).map((m: any) => {
    const key = periodKey(m.type);
    const p = (progress || []).find(
      (x: any) => x.mission_id === m.id && x.period_key === key
    );
    return {
      ...m,
      current: p?.current ?? 0,
      completed: p?.completed ?? false,
      claimed: p?.claimed ?? false,
    };
  });

  return NextResponse.json({ missions: result });
}

export async function POST(req: NextRequest) {
  try {
    const {
      hostId,
      missionId,
      periodKey: key,
      rewardCoins,
    } = await req.json();

    if (!hostId || !missionId || !key || !rewardCoins) {
      return NextResponse.json({ error: "missing params" }, { status: 400 });
    }

    const { data: progress } = await supabaseAdmin
      .from("host_mission_progress")
      .select("*")
      .eq("host_id", hostId)
      .eq("mission_id", missionId)
      .eq("period_key", key)
      .maybeSingle();

    if (!progress || !progress.completed || progress.claimed) {
      return NextResponse.json({ error: "not claimable" }, { status: 400 });
    }

    await supabaseAdmin
      .from("host_mission_progress")
      .update({ claimed: true, claimed_at: new Date().toISOString() })
      .eq("id", progress.id);

    const { data: wallet } = await supabaseAdmin
      .from("wallets")
      .select("balance_coins, total_earned_coins")
      .eq("user_id", hostId)
      .single();

    await supabaseAdmin
      .from("wallets")
      .update({
        balance_coins: (wallet?.balance_coins || 0) + rewardCoins,
        total_earned_coins: (wallet?.total_earned_coins || 0) + rewardCoins,
      })
      .eq("user_id", hostId);

    return NextResponse.json({ ok: true, added: rewardCoins });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}