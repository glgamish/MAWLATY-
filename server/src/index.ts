import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import { WebhookReceiver } from 'livekit-server-sdk';
import { generateToken, getLiveKitUrl } from './token';
import {
  findBestMatch,
  acceptMatch,
  cancelMatch,
  trackRoom,
  removeRoom,
  getQueuedUser,
  withMatchLock,
} from './matching';
import { supabase } from './supabase';
import { requireAuth, requireAdmin, AuthedRequest } from './auth';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3001;

const corsOptions = {
  origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
    if (
      !origin ||
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin.includes('192.168.') ||
      origin.includes('ngrok-free') ||
      origin.includes('vercel.app')
    ) {
      callback(null, true);
    } else {
      console.log(`CORS blocked request from: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  methods: ['GET', 'POST'],
  credentials: true,
};

app.use(cors(corsOptions));

const webhookReceiver = new WebhookReceiver(
  process.env.LIVEKIT_API_KEY!,
  process.env.LIVEKIT_API_SECRET!
);

async function settleSessionAllMinutes(roomName: string) {
  const { data: session } = await supabase
    .from('call_sessions')
    .select('*')
    .eq('room_name', roomName)
    .eq('status', 'ongoing')
    .maybeSingle();
  if (!session) return;

  const start = new Date(session.start_time).getTime();
  const totalMinutes = Math.ceil((Date.now() - start) / 60000);

  const { data: ticks } = await supabase
    .from('call_billing_ticks')
    .select('minute_index')
    .eq('session_id', session.id);
  const charged = new Set((ticks || []).map((t: any) => t.minute_index));

  for (let i = 0; i < totalMinutes; i++) {
    if (charged.has(i)) continue;
    await supabase.rpc('settle_call_charge', {
      p_session_id: session.id,
      p_minute_index: i,
    });
  }

  await supabase
    .from('call_sessions')
    .update({ status: 'completed', end_time: new Date().toISOString() })
    .eq('id', session.id);
}

app.post('/api/webhooks/livekit', express.raw({ type: '*/*' }), async (req, res) => {
  try {
    const rawBody = (req.body as Buffer).toString('utf8');
    const authHeader = req.get('Authorization') || '';
    const event = await webhookReceiver.receive(rawBody, authHeader);
    console.log('[WEBHOOK]', event.event, event.room?.name);
    if (event.event === 'room_finished' || event.event === 'participant_left') {
      const roomName = event.room?.name;
      if (roomName) await settleSessionAllMinutes(roomName);
    }
    res.json({ ok: true });
  } catch (e: any) {
    console.error('[WEBHOOK ERROR]', e?.message || e);
    res.status(401).json({ error: e?.message || 'invalid webhook' });
  }
});

app.use(express.json());

const userRooms: Record<string, { roomName: string; matchedUserId: string }> = {};

// ============================
// attemptMatch helper
// ============================
interface AttemptResult {
  matched: boolean;
  token?: string;
  roomName?: string;
  url?: string;
  partnerId?: string;
  message?: string;
}

async function attemptMatch(
  userId: string,
  role: 'user' | 'host',
  myCountry?: string,
  myLanguage?: string,
  wantCountry?: string,
  wantLanguage?: string
): Promise<AttemptResult> {
  return withMatchLock(async () => {
    const candidateId = findBestMatch(userId, role, myCountry, myLanguage, wantCountry, wantLanguage);
    if (!candidateId) return { matched: false };

    const { data: userWallet } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
    const { data: partnerWallet } = await supabase.from('wallets').select('*').eq('user_id', candidateId).maybeSingle();
    if (!userWallet || !partnerWallet) {
      cancelMatch(userId);
      cancelMatch(candidateId);
      return { matched: false, message: 'Wallet not found' };
    }

    const isUserHost = userWallet.role === 'host';
    const isPartnerHost = partnerWallet.role === 'host';

    if (isUserHost === isPartnerHost) {
      cancelMatch(candidateId);
      return { matched: false, message: 'Same role' };
    }

    if (isPartnerHost && partnerWallet.onboarding_status !== 'approved') {
      cancelMatch(candidateId);
      return { matched: false, message: 'Partner host not approved' };
    }
    if (isUserHost && userWallet.onboarding_status !== 'approved') {
      cancelMatch(userId);
      return { matched: false, message: 'Host not approved' };
    }

    const callerId = isUserHost ? candidateId : userId;
    const hostId = isUserHost ? userId : candidateId;
    const callerWallet = callerId === userId ? userWallet : partnerWallet;

    if (callerWallet.balance_coins < 50) {
      cancelMatch(callerId);
      return { matched: false, message: 'Insufficient balance' };
    }

    const roomName = `room-${uuidv4().substring(0, 8)}`;
    const token = generateToken(roomName, userId);

    await supabase.from('call_sessions').insert([{
      caller_id: callerId,
      host_id: hostId,
      room_name: roomName,
      rate_per_minute: 10,
      status: 'ongoing',
    }]);

    trackRoom(roomName, [callerId, hostId]);
    acceptMatch(userId, candidateId);
    userRooms[candidateId] = { roomName, matchedUserId: userId };

    console.log(`[MATCH SUCCESS] Room ${roomName} (caller=${callerId}, host=${hostId})`);
    return { matched: true, token, roomName, url: getLiveKitUrl(), partnerId: candidateId };
  });
}

app.post('/api/match', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const { wantCountry, wantLanguage } = req.body || {};

  const { data: userWallet } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
  if (!userWallet) return res.status(404).json({ error: 'User not found' });

  if (userWallet.role !== 'host' && userWallet.role !== 'user') {
    return res.status(403).json({ error: 'Invalid role for matching' });
  }
  if (userWallet.role === 'host' && userWallet.onboarding_status !== 'approved') {
    return res.status(400).json({ error: 'Host not approved' });
  }
  if (userWallet.role === 'user' && userWallet.balance_coins < 50) {
    return res.status(400).json({ error: 'Insufficient balance' });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('country, language')
    .eq('id', userId)
    .maybeSingle();

  const myCountry = profile?.country || undefined;
  const myLanguage = profile?.language || undefined;

  const result = await attemptMatch(
    userId,
    userWallet.role,
    myCountry,
    myLanguage,
    wantCountry || undefined,
    wantLanguage || undefined
  );

  if (result.matched) return res.json(result);

  const waitingRoomName = `waiting-${userId}`;
  const token = generateToken(waitingRoomName, userId);
  res.json({
    token,
    url: getLiveKitUrl(),
    roomName: waitingRoomName,
    matched: false,
    userId,
    message: result.message,
  });
});

app.get('/api/status/:userId', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.params.userId;
  if (userId !== req.userId) return res.status(403).json({ error: 'forbidden' });

  if (userRooms[userId]) {
    const { roomName, matchedUserId } = userRooms[userId];
    delete userRooms[userId];
    const token = generateToken(roomName, userId);
    return res.json({ matched: true, token, roomName, url: getLiveKitUrl(), partnerId: matchedUserId });
  }

  const queued = getQueuedUser(userId);
  if (queued) {
    const { data: userWallet } = await supabase.from('wallets').select('role').eq('user_id', userId).maybeSingle();
    if (userWallet && (userWallet.role === 'host' || userWallet.role === 'user')) {
      const result = await attemptMatch(
        userId,
        userWallet.role,
        queued.myCountry,
        queued.myLanguage,
        queued.wantCountry,
        queued.wantLanguage
      );
      if (result.matched) return res.json(result);
    }
  }

  res.json({ matched: false });
});

app.post('/api/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  delete userRooms[userId];
  res.json({ success: cancelMatch(userId) });
});

app.post('/api/call/heartbeat', requireAuth, async (req: AuthedRequest, res) => {
  const { roomName } = req.body;
  const userId = req.userId!;
  if (!roomName) return res.status(400).json({ error: 'missing roomName' });

  const { data: session } = await supabase
    .from('call_sessions')
    .select('*')
    .eq('room_name', roomName)
    .eq('status', 'ongoing')
    .maybeSingle();
  if (!session) return res.json({ ok: false });
  if (session.caller_id !== userId && session.host_id !== userId) {
    return res.status(403).json({ error: 'not in this room' });
  }

  const completeMinutes = Math.floor((Date.now() - new Date(session.start_time).getTime()) / 60000);
  const { data: ticks } = await supabase
    .from('call_billing_ticks')
    .select('minute_index')
    .eq('session_id', session.id);
  const charged = new Set((ticks || []).map((t: any) => t.minute_index));

  for (let i = 0; i < completeMinutes; i++) {
    if (charged.has(i)) continue;
    await supabase.rpc('settle_call_charge', { p_session_id: session.id, p_minute_index: i });
  }
  res.json({ ok: true });
});

app.post('/api/leave', requireAuth, async (req: AuthedRequest, res) => {
  const { roomName } = req.body;
  if (!roomName) return res.status(400).json({ error: 'roomName required' });
  try {
    await settleSessionAllMinutes(roomName);
    removeRoom(roomName);
    res.json({ success: true });
  } catch (error) {
    console.error('Leave error:', error);
    res.status(500).json({ error: 'Failed to settle' });
  }
});

app.post('/api/onboard', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  try {
    const { data: existing } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
    if (existing) {
      await supabase.from('wallets').update({ role: 'host', onboarding_status: 'pending' }).eq('user_id', userId);
    } else {
      await supabase.from('wallets').insert([{ user_id: userId, role: 'host', onboarding_status: 'pending', balance_coins: 0 }]);
    }
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed' }); }
});

app.get('/api/admin/pending', requireAuth, requireAdmin, async (req, res) => {
  const { data, error } = await supabase
    .from('wallets')
    .select('user_id, updated_at')
    .eq('role', 'host')
    .eq('onboarding_status', 'pending');
  if (error) return res.status(500).json({ error: error.message });
  res.json({ hosts: data });
});

app.post('/api/admin/evaluate', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const { hostId, status, notes } = req.body;
  const adminId = req.userId!;
  try {
    await supabase.from('wallets').update({ onboarding_status: status, assigned_admin_id: adminId }).eq('user_id', hostId);
    await supabase.from('onboarding_evaluations').insert([{ host_id: hostId, admin_id: adminId, status, notes: notes || '' }]);
    res.json({ success: true });
  } catch { res.status(500).json({ error: 'Failed' }); }
});

// ============================================
// GIFTS — قائمة الهدايا من قاعدة البيانات
// ============================================
app.get('/api/gifts', async (req, res) => {
  const { data, error } = await supabase
    .from('gifts')
    .select('id, name, icon, cost_coins, sort_order')
    .eq('active', true)
    .order('sort_order', { ascending: true });

  if (error) {
    console.error('[GIFTS] fetch error:', error.message);
    return res.status(500).json({ error: error.message });
  }

  res.json({ gifts: data || [] });
});

app.post('/api/gift', requireAuth, async (req: AuthedRequest, res) => {
  const { roomName, giftId } = req.body;
  const senderId = req.userId!;

  if (!roomName || !giftId) {
    return res.status(400).json({ error: 'Missing fields' });
  }

  try {
    const { data: gift } = await supabase
      .from('gifts')
      .select('cost_coins, icon')
      .eq('id', giftId)
      .eq('active', true)
      .maybeSingle();

    if (!gift) {
      return res.status(400).json({ error: 'هدية غير صالحة' });
    }

    const serverCost = gift.cost_coins;

    const { data: session } = await supabase
      .from('call_sessions')
      .select('caller_id, host_id')
      .eq('room_name', roomName)
      .eq('status', 'ongoing')
      .maybeSingle();

    if (!session) {
      return res.status(404).json({ error: 'لا توجد جلسة نشطة' });
    }

    const receiverId = session.caller_id === senderId ? session.host_id : session.caller_id;

    const { data } = await supabase.rpc('send_gift_atomic', {
      p_sender: senderId,
      p_receiver: receiverId,
      p_cost: serverCost,
      p_gift_id: giftId,
    });

    if (!data?.ok) {
      const reason = data?.reason;
      const message =
        reason === 'insufficient'
          ? 'رصيدك غير كافٍ لإرسال هذه الهدية'
          : reason === 'sender_not_found'
          ? 'المحفظة غير موجودة'
          : 'فشل إرسال الهدية';
      return res.status(400).json({ error: message });
    }

    res.json({
      success: true,
      earned: data.earned,
      charged: serverCost,
      icon: gift.icon,
    });
  } catch (error) {
    console.error('Gift error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

app.post('/api/message/send', requireAuth, async (req: AuthedRequest, res) => {
  const { receiverId, content } = req.body;
  const senderId = req.userId!;
  if (!receiverId || !content) return res.status(400).json({ error: 'Missing fields' });
  try {
    const { data } = await supabase.rpc('send_message_atomic', {
      p_sender: senderId,
      p_receiver: receiverId,
      p_content: content,
      p_cost: 5,
    });
    if (!data?.ok) {
      const msg = data?.reason === 'insufficient'
        ? 'رصيدك غير كافٍ لإرسال رسالة (تكلفة الرسالة 5 عملات)'
        : data?.reason || 'Failed to send message';
      return res.status(400).json({ error: msg });
    }
    res.json({ success: true, newBalance: data.newBalance, free: !!data.free });
  } catch (error) {
    console.error('Message Error:', error);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

app.post('/api/topup', requireAuth, async (req: AuthedRequest, res) => {
  const { amountUsd, coins } = req.body;
  const userId = req.userId!;
  if (!amountUsd || !coins) return res.status(400).json({ error: 'Missing fields' });
  if (coins <= 0 || coins > 100000) return res.status(400).json({ error: 'Invalid coin amount' });
  try {
    const { data: wallet } = await supabase.from('wallets').select('balance_coins').eq('user_id', userId).single();
    if (!wallet) return res.status(404).json({ error: 'Wallet not found' });
    await supabase.from('wallets').update({ balance_coins: wallet.balance_coins + coins }).eq('user_id', userId);
    await supabase.from('ledger_entries').insert([{ wallet_id: userId, amount_coins: coins, entry_type: 'top_up' }]);
    await supabase.from('topup_transactions').insert([{ user_id: userId, amount_usd: amountUsd, coins_added: coins }]);
    res.json({ success: true, message: 'تم شحن الرصيد بنجاح!' });
  } catch { res.status(500).json({ error: 'Failed to topup' }); }
});

app.post('/api/admin/evaluate-levels', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { data: hosts } = await supabase.from('wallets').select('user_id, total_earned_coins').eq('role', 'host');
    if (!hosts) return res.status(404).json({ error: 'No hosts found' });
    const { data: sessions } = await supabase.from('call_sessions').select('host_id, duration_seconds').eq('status', 'completed');
    let updatedCount = 0;
    for (const host of hosts) {
      const hostSessions = sessions?.filter((s) => s.host_id === host.user_id) || [];
      const totalHours = hostSessions.reduce((sum, s) => sum + (s.duration_seconds || 0), 0) / 3600;
      const earned = host.total_earned_coins || 0;
      let newLevel = 1, newRate = 0.45;
      if (earned >= 50000 && totalHours >= 30) { newLevel = 4; newRate = 0.55; }
      else if (earned >= 20000 && totalHours >= 10) { newLevel = 3; newRate = 0.50; }
      else if (earned >= 5000 && totalHours >= 2) { newLevel = 2; newRate = 0.48; }
      await supabase.from('wallets').update({ level: newLevel, commission_rate: newRate }).eq('user_id', host.user_id);
      updatedCount++;
    }
    res.json({ success: true, message: `تم تقييم ${updatedCount} مضيفة.` });
  } catch (error) {
    console.error('Evaluate Levels Error:', error);
    res.status(500).json({ error: 'Failed to evaluate levels' });
  }
});

app.get('/api/admin/financials', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { data: wallets } = await supabase.from('wallets').select('balance_coins, total_earned_coins, role');
    const totalWalletBalance = wallets?.reduce((sum, w) => sum + w.balance_coins, 0) || 0;
    const totalHostEarnings = wallets?.filter((w) => w.role === 'host').reduce((sum, w) => sum + w.total_earned_coins, 0) || 0;
    const { data: calls } = await supabase.from('call_sessions').select('platform_fee_coins');
    const callPlatformRevenue = calls?.reduce((sum, c) => sum + (c.platform_fee_coins || 0), 0) || 0;
    const { data: gifts } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['gift_sent', 'gift_received']);
    const giftSent = gifts?.filter((l) => l.entry_type === 'gift_sent').reduce((s, l) => s + Math.abs(l.amount_coins), 0) || 0;
    const giftRecv = gifts?.filter((l) => l.entry_type === 'gift_received').reduce((s, l) => s + l.amount_coins, 0) || 0;
    const giftPlatformRevenue = giftSent - giftRecv;
    const { data: msgs } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['message_charge', 'message_earning']);
    const msgSent = msgs?.filter((l) => l.entry_type === 'message_charge').reduce((s, l) => s + Math.abs(l.amount_coins), 0) || 0;
    const msgRecv = msgs?.filter((l) => l.entry_type === 'message_earning').reduce((s, l) => s + l.amount_coins, 0) || 0;
    const msgPlatformRevenue = msgSent - msgRecv;
    const { data: topups } = await supabase.from('topup_transactions').select('amount_usd');
    const totalTopupUsd = topups?.reduce((sum, t) => sum + t.amount_usd, 0) || 0;
    res.json({
      totalWalletBalance,
      totalHostEarnings,
      totalPlatformRevenue: callPlatformRevenue + giftPlatformRevenue + msgPlatformRevenue,
      totalTopupUsd,
      callPlatformRevenue,
      giftPlatformRevenue,
      msgPlatformRevenue,
    });
  } catch { res.status(500).json({ error: 'Failed to fetch financials' }); }
});

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use((req, res) => { res.status(404).json({ error: 'Not found' }); });
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: err?.message || 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});