import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import dotenv from 'dotenv';
import { generateToken, getLiveKitUrl } from './token';
import { findMatch, cancelMatch, trackRoom, removeRoom, getStats } from './matching';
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

// ==========================================
// LiveKit webhook (needs raw body BEFORE json)
// ==========================================
function verifyLiveKitSignature(rawBody: Buffer, authHeader: string, apiSecret: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7);
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [header, payload, signature] = parts;
  const data = `${header}.${payload}`;
  const expected = crypto.createHmac('sha256', apiSecret).update(data).digest('base64url');
  try {
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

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
    const auth = (req.headers['authorization'] as string) || '';
    const secret = process.env.LIVEKIT_API_SECRET || '';
    if (!verifyLiveKitSignature(req.body as Buffer, auth, secret)) {
      console.log('[WEBHOOK] invalid signature');
      return res.status(401).json({ error: 'invalid signature' });
    }

    const event = JSON.parse((req.body as Buffer).toString());
    console.log('[WEBHOOK]', event.event, event.room?.name);

    if (event.event === 'room_finished' || event.event === 'participant_left') {
      const roomName = event.room?.name;
      if (roomName) await settleSessionAllMinutes(roomName);
    }

    res.json({ ok: true });
  } catch (e: any) {
    console.error('[WEBHOOK ERROR]', e);
    res.status(500).json({ error: e.message });
  }
});

// ==========================================
// JSON body parser for everything else
// ==========================================
app.use(express.json());

const userRooms: Record<string, { roomName: string; matchedUserId: string }> = {};

// ==========================================
// MATCH
// ==========================================
app.post('/api/match', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  const { data: userWallet } = await supabase.from('wallets').select('*').eq('user_id', userId).maybeSingle();
  if (!userWallet) return res.status(404).json({ error: 'User not found' });

  const matchedUserId = findMatch(userId);
  console.log(`[MATCH] User ${userId} (${userWallet.role}) searching. Found: ${matchedUserId}`);

  if (matchedUserId) {
    const { data: partnerWallet } = await supabase.from('wallets').select('*').eq('user_id', matchedUserId).maybeSingle();

    const isUserHost = userWallet.role === 'host';
    const isPartnerHost = partnerWallet?.role === 'host';

    if (isUserHost === isPartnerHost) {
      findMatch(userId);
      findMatch(matchedUserId);
      return res.json({ matched: false, message: 'Waiting for suitable match' });
    }

    if (isUserHost && userWallet.onboarding_status !== 'approved') {
      findMatch(userId);
      findMatch(matchedUserId);
      return res.json({ matched: false, message: 'Host not approved' });
    }
    if (isPartnerHost && partnerWallet?.onboarding_status !== 'approved') {
      findMatch(userId);
      findMatch(matchedUserId);
      return res.json({ matched: false, message: 'Partner host not approved' });
    }

    const callerId = isUserHost ? matchedUserId : userId;
    const hostId = isUserHost ? userId : matchedUserId;

    const roomName = `room-${uuidv4().substring(0, 8)}`;
    const token = generateToken(roomName, userId);

    try {
      let { data: callerWallet } = await supabase.from('wallets').select('*').eq('user_id', callerId).maybeSingle();
      if (!callerWallet) {
        const { data: nw } = await supabase.from('wallets').insert([{ user_id: callerId, balance_coins: 1000 }]).select().single();
        callerWallet = nw;
      }

      const { data: hostWalletExisting } = await supabase.from('wallets').select('*').eq('user_id', hostId).maybeSingle();
      if (!hostWalletExisting) {
        await supabase.from('wallets').insert([{ user_id: hostId, balance_coins: 1000 }]);
      }

      if (callerWallet && callerWallet.balance_coins < 50) {
        findMatch(userId);
        findMatch(matchedUserId);
        return res.status(400).json({ error: 'Insufficient balance' });
      }

      await supabase.from('call_sessions').insert([{
        caller_id: callerId,
        host_id: hostId,
        room_name: roomName,
        rate_per_minute: 10,
        status: 'ongoing'
      }]);

      trackRoom(roomName, [callerId, hostId]);
      userRooms[matchedUserId] = { roomName, matchedUserId: userId };

      console.log(`[MATCH SUCCESS] Room ${roomName}`);
      res.json({ token, url: getLiveKitUrl(), roomName, matched: true, partnerId: matchedUserId });
    } catch (error) {
      console.error('DB Error /api/match:', error);
      res.status(500).json({ error: 'Internal Server Error' });
    }
  } else {
    const waitingRoomName = `waiting-${userId}`;
    const token = generateToken(waitingRoomName, userId);
    res.json({ token, url: getLiveKitUrl(), roomName: waitingRoomName, matched: false });
  }
});

app.get('/api/status/:userId', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.params.userId;
  if (userId !== req.userId) {
    return res.status(403).json({ error: 'forbidden' });
  }
  if (userRooms[userId]) {
    const { roomName, matchedUserId } = userRooms[userId];
    delete userRooms[userId];
    const token = generateToken(roomName, userId);
    return res.json({ matched: true, token, roomName, url: getLiveKitUrl(), partnerId: matchedUserId });
  }
  res.json({ matched: false });
});

app.post('/api/cancel', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.userId!;
  delete userRooms[userId];
  res.json({ success: cancelMatch(userId) });
});

// ==========================================
// HEARTBEAT — charges complete minutes only
// ==========================================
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
    await supabase.rpc('settle_call_charge', {
      p_session_id: session.id,
      p_minute_index: i,
    });
  }
  res.json({ ok: true });
});

// ==========================================
// LEAVE — settles any remaining minutes
// ==========================================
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

// ==========================================
// ONBOARD & ADMIN
// ==========================================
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

// ==========================================
// GIFT — atomic via SQL
// ==========================================
app.post('/api/gift', requireAuth, async (req: AuthedRequest, res) => {
  const { roomName, giftId, costCoins } = req.body;
  const senderId = req.userId!;
  if (!roomName || !giftId || !costCoins) return res.status(400).json({ error: 'Missing fields' });

  try {
    const { data: session } = await supabase
      .from('call_sessions')
      .select('caller_id, host_id')
      .eq('room_name', roomName)
      .eq('status', 'ongoing')
      .maybeSingle();
    if (!session) return res.status(404).json({ error: 'No ongoing session' });

    const receiverId = session.caller_id === senderId ? session.host_id : session.caller_id;

    const { data } = await supabase.rpc('send_gift_atomic', {
      p_sender: senderId,
      p_receiver: receiverId,
      p_cost: costCoins,
      p_gift_id: giftId,
    });

    if (!data?.ok) {
      return res.status(400).json({ error: data?.reason || 'failed' });
    }
    res.json({ success: true, earned: data.earned });
  } catch (error) {
    console.error('Gift error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==========================================
// MESSAGE — atomic via SQL (host free)
// ==========================================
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

// ==========================================
// TOPUP — protected
// ==========================================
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
  } catch {
    res.status(500).json({ error: 'Failed to topup' });
  }
});

// ==========================================
// ADMIN LEVELS & FINANCIALS
// ==========================================
app.post('/api/admin/evaluate-levels', requireAuth, requireAdmin, async (req, res) => {
  try {
    const { data: hosts } = await supabase.from('wallets').select('user_id, total_earned_coins').eq('role', 'host');
    if (!hosts) return res.status(404).json({ error: 'No hosts found' });

    const { data: sessions } = await supabase.from('call_sessions').select('host_id, duration_seconds').eq('status', 'completed');

    let updatedCount = 0;
    for (const host of hosts) {
      const hostSessions = sessions?.filter(s => s.host_id === host.user_id) || [];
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
    const totalHostEarnings = wallets?.filter(w => w.role === 'host').reduce((sum, w) => sum + w.total_earned_coins, 0) || 0;

    const { data: calls } = await supabase.from('call_sessions').select('platform_fee_coins');
    const callPlatformRevenue = calls?.reduce((sum, c) => sum + (c.platform_fee_coins || 0), 0) || 0;

    const { data: gifts } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['gift_sent', 'gift_received']);
    const giftSent = gifts?.filter(l => l.entry_type === 'gift_sent').reduce((s, l) => s + Math.abs(l.amount_coins), 0) || 0;
    const giftRecv = gifts?.filter(l => l.entry_type === 'gift_received').reduce((s, l) => s + l.amount_coins, 0) || 0;
    const giftPlatformRevenue = giftSent - giftRecv;

    const { data: msgs } = await supabase.from('ledger_entries').select('amount_coins, entry_type').in('entry_type', ['message_charge', 'message_earning']);
    const msgSent = msgs?.filter(l => l.entry_type === 'message_charge').reduce((s, l) => s + Math.abs(l.amount_coins), 0) || 0;
    const msgRecv = msgs?.filter(l => l.entry_type === 'message_earning').reduce((s, l) => s + l.amount_coins, 0) || 0;
    const msgPlatformRevenue = msgSent - msgRecv;

    const { data: topups } = await supabase.from('topup_transactions').select('amount_usd');
    const totalTopupUsd = topups?.reduce((sum, t) => sum + t.amount_usd, 0) || 0;

    const totalPlatformRevenue = callPlatformRevenue + giftPlatformRevenue + msgPlatformRevenue;

    res.json({
      totalWalletBalance, totalHostEarnings, totalPlatformRevenue,
      totalTopupUsd, callPlatformRevenue, giftPlatformRevenue, msgPlatformRevenue,
    });
  } catch {
    res.status(500).json({ error: 'Failed to fetch financials' });
  }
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