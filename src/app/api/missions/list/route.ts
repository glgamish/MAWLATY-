import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "../../../../utils/supabaseAdmin";
export const dynamic = "force-dynamic";

function periodKey(type: string) {
  const now = new Date();
  if (type === "daily") return now.toISOString().slice(0, 10);
  const start = new Date(now);
  const day = start.getUTCDay() || 7;
  start.setUTCDate(start.getUTCDate() - day + 1);
  return start.toISOString().slice(0, 10);
}

async function getAuthedHost(req: NextRequest): Promise<{ userId: string } | { error: string; status: number }> {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return { error: "unauthorized", status: 401 };

  const supabaseAdmin = getSupabaseAdmin();

  const token = auth.slice(7);
  const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !user) return { error: "invalid token", status: 401 };

  const { data: wallet } = await supabaseAdmin
    .from("wallets")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (wallet?.role !== "host") return { error: "only hosts", status: 403 };

  return { userId: user.id };
}

export async function GET(req: NextRequest) {
  const auth = await getAuthedHost(req);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const hostId = auth.userId;
  const supabaseAdmin = getSupabaseAdmin();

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
    const p = (progress || []).find((x: any) => x.mission_id === m.id && x.period_key === key);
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
  const auth = await getAuthedHost(req);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const hostId = auth.userId;
  const supabaseAdmin = getSupabaseAdmin();

  try {
    const { missionId, periodKey: key } = await req.json();
    if (!missionId || !key) {
      return NextResponse.json({ error: "missing params" }, { status: 400 });
    }

    // 🔒 السعر من قاعدة البيانات، لا من العميل
    const { data: mission } = await supabaseAdmin
      .from("host_missions")
      .select("reward_coins")
      .eq("id", missionId)
      .eq("active", true)
      .maybeSingle();

    if (!mission) {
      return NextResponse.json({ error: "mission not found" }, { status: 404 });
    }
    const rewardCoins = mission.reward_coins;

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

    await supabaseAdmin.from("ledger_entries").insert([
      {
        wallet_id: hostId,
        amount_coins: rewardCoins,
        entry_type: "mission_reward",
      },
    ]);

    return NextResponse.json({ ok: true, added: rewardCoins });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "server error" }, { status: 500 });
  }
}